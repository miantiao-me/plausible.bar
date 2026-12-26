import assert from "node:assert/strict";
import { beforeEach, test, vi } from "vite-plus/test";
import type { TreeNode } from "../src/bridge.ts";
import { bucketize, count, percent, SPANS, spanWindow } from "../src/format.ts";
import { event, render, scheduled } from "../src/index.ts";
import {
  activeSpike,
  dashboardURL,
  notifyDraft,
  notifyError,
  openExternalURL,
  patchCfg,
  refresh,
  refreshLive,
  site,
  sparkline24h,
} from "../src/state.ts";

const mediaState = vi.hoisted(() => {
  const darkQuery = Object.assign(new EventTarget(), { matches: false });
  const motionQuery = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", (q: string) =>
    q.includes("reduced-motion") ? motionQuery : darkQuery,
  );
  return { darkQuery, motionQuery };
});
const media = mediaState.darkQuery;

function openSettingsView(panel: TreeNode): void {
  const btn = findNode(panel, (n) => n.key === "settings");
  assert.ok(btn && typeof btn.props.onClick === "function", "expected settings button");
  (btn.props.onClick as () => void)();
}

function assertCleanUiContract(view: {
  panel: TreeNode;
  notch?: {
    compact?: { leading?: TreeNode; trailing?: TreeNode | null };
    minimal?: TreeNode;
    expanded?: TreeNode;
  };
  tray?: { content?: TreeNode };
  widget?: Record<string, TreeNode>;
}): void {
  const forbiddenTypes = new Set(["Button", "PrimaryButton", "Select", "Switch", "Divider"]);
  const checkNode = (node: TreeNode, surface: string): void => {
    if (surface === "panel" || surface === "notch") {
      assert.equal(
        forbiddenTypes.has(node.type),
        false,
        `${surface} must not render bare native ${node.type}`,
      );
    }
    if (node.props.shortcuts && typeof node.props.shortcuts === "object") {
      for (const shortcut of Object.keys(node.props.shortcuts as Record<string, unknown>)) {
        assert.notEqual(
          shortcut.toLowerCase().replaceAll(" ", ""),
          "cmdorctrl+,",
          "must not bind host CmdOrCtrl+, shortcut",
        );
      }
    }
    if (node.type === "Chart") {
      assert.ok(
        typeof node.props.label === "string" && node.props.label.trim().length > 0,
        `${surface} Chart must have a non-empty accessible label`,
      );
    }
    if (node.props.disabled) {
      assert.equal(node.props.hover, undefined, `${surface} disabled node must not define hover`);
      assert.equal(
        node.props.pressed,
        undefined,
        `${surface} disabled node must not define pressed`,
      );
    }
    if (node.type === "SwitchBase") {
      assert.equal(
        node.props.tooltip,
        undefined,
        `${surface} SwitchBase should not duplicate row label as tooltip`,
      );
    }
    if (node.type === "ButtonBase") {
      const tip = typeof node.props.tooltip === "string" ? node.props.tooltip.trim() : "";
      const visibleText = collectText(node).trim();
      if (tip && visibleText) {
        assert.notEqual(tip, visibleText, `${surface} ButtonBase tooltip duplicates visible text`);
      }
    }
    if (node.type === "Text" && typeof node.props.tooltip === "string") {
      const visibleText = collectText(node).trim();
      if (visibleText && visibleText.length <= 25) {
        assert.notEqual(
          node.props.tooltip.trim(),
          visibleText,
          `${surface} Text tooltip duplicates short visible text: ${visibleText}`,
        );
      }
    }
    for (const child of node.children) {
      if (typeof child !== "string") checkNode(child, surface);
    }
  };

  checkNode(view.panel, "panel");
  if (view.notch?.expanded) checkNode(view.notch.expanded, "notch");
  if (view.tray?.content) checkNode(view.tray.content, "tray");

  if (view.widget) {
    const assertNoCallbacks = (node: TreeNode): void => {
      for (const [k, v] of Object.entries(node.props)) {
        assert.notEqual(
          typeof v,
          "function",
          `widget node ${node.type} must not have callback ${k}`,
        );
      }
      if (node.type === "Chart") {
        assert.ok(
          typeof node.props.label === "string" && node.props.label.trim().length > 0,
          "widget Chart must have a non-empty label",
        );
      }
      for (const child of node.children) {
        if (typeof child !== "string") assertNoCallbacks(child);
      }
    };
    for (const w of Object.values(view.widget)) assertNoCallbacks(w);
  }
}

function collectText(node: TreeNode | string | null | undefined): string {
  if (!node) return "";
  if (typeof node === "string") return node;
  return node.children.map((child) => collectText(child)).join(" ");
}

function findNode(
  node: TreeNode | string | null | undefined,
  predicate: (n: TreeNode) => boolean,
): TreeNode | null {
  if (!node || typeof node === "string") return null;
  if (predicate(node)) return node;
  for (const child of node.children) {
    const found = findNode(child, predicate);
    if (found) return found;
  }
  return null;
}

interface MockNotificationCall {
  title: string;
  options: NotificationOptions | undefined;
}

function setupHost(
  options: {
    secret?: string;
    locale?: string;
    platform?: string;
    notch?: string;
  } = {},
) {
  const storage = new Map<string, string>();
  const notifications: MockNotificationCall[] = [];
  let notchState = options.notch;

  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  });

  vi.stubGlobal("navigator", {
    languages: ["en-US"],
    language: "en-US",
  });

  class MockNotification {
    constructor(title: string, opts?: NotificationOptions) {
      notifications.push({ title, options: opts });
    }
  }
  vi.stubGlobal("Notification", MockNotification);

  const invalidate = vi.fn<() => void>();
  const openURL = vi.fn<(url: string) => void>();
  const togglePanel = vi.fn<() => void>();
  const panelOpen = vi.fn<() => Promise<void>>(async () => {});
  const system = vi.fn<() => Promise<string>>(async () => options.locale ?? "en-US");

  vi.stubGlobal("$metrix", {
    platform: options.platform ?? "darwin",
    timeZone: "UTC",
    secret: (name: string) => (name === "apiKey" ? (options.secret ?? "") : ""),
    invalidate,
    openURL,
    togglePanel,
    panel: { open: panelOpen },
    outputs: () => (notchState ? { notch: notchState } : {}),
    caniuse: async (cap: string) => cap === "app.locale",
    system,
  });

  return {
    storage,
    notifications,
    invalidate,
    system,
    openURL,
    panelOpen,
    setNotch: (next: string | undefined) => {
      notchState = next;
    },
  };
}

function mockPlausibleFetch(opts: { live?: number } = {}) {
  let live = opts.live ?? 14;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
  const nowHour = `${today} ${pad(now.getUTCHours())}:00:00`;
  const requests: Array<Record<string, unknown>> = [];

  const fetchMock = vi.fn<(input: string | URL, init?: RequestInit) => Promise<Response>>(
    async (input, init) => {
      const url = new URL(String(input));
      assert.equal(url.pathname, "/api/v2/query");
      assert.equal(init?.method, "POST");
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        site_id?: string;
        metrics?: string[];
        dimensions?: string[];
        date_range?: [string, string];
      };
      requests.push(body);

      const dims = body.dimensions ?? [];
      const metrics = body.metrics ?? [];

      // Live visitors query (single visitors metric, no dimensions).
      if (dims.length === 0 && metrics.length === 1 && metrics[0] === "visitors") {
        return new Response(JSON.stringify({ results: [{ metrics: [live] }] }), { status: 200 });
      }

      // Aggregate current vs previous period stats.
      if (dims.length === 0 && metrics.length === 5) {
        const aggregateCalls = requests.filter(
          (r) =>
            (!Array.isArray(r.dimensions) || r.dimensions.length === 0) &&
            Array.isArray(r.metrics) &&
            r.metrics.length === 5,
        ).length;
        const isCurrent = aggregateCalls % 2 === 1;
        const values = isCurrent ? [1250, 1600, 3840, 42, 135] : [1000, 1400, 3200, 48, 120];
        return new Response(JSON.stringify({ results: [{ metrics: values }] }), { status: 200 });
      }

      // Time series.
      if (dims[0] === "time:hour") {
        return new Response(
          JSON.stringify({
            results: [{ dimensions: [nowHour], metrics: [95, 240] }],
          }),
          { status: 200 },
        );
      }
      if (dims[0] === "time:day") {
        return new Response(
          JSON.stringify({
            results: [{ dimensions: [today], metrics: [310, 820] }],
          }),
          { status: 200 },
        );
      }

      // Breakdowns.
      if (dims[0] === "event:page") {
        return new Response(
          JSON.stringify({
            results: [
              { dimensions: ["/docs"], metrics: [1420] },
              { dimensions: ["/pricing"], metrics: [610] },
            ],
          }),
          { status: 200 },
        );
      }
      if (dims[0] === "visit:source") {
        return new Response(
          JSON.stringify({
            results: [{ dimensions: ["GitHub"], metrics: [540] }],
          }),
          { status: 200 },
        );
      }
      if (dims[0] === "visit:country_name") {
        return new Response(
          JSON.stringify({
            results: [{ dimensions: ["United States"], metrics: [720] }],
          }),
          { status: 200 },
        );
      }

      throw new Error(`Unexpected Plausible query: ${JSON.stringify(body)}`);
    },
  );

  vi.stubGlobal("fetch", fetchMock);
  return {
    requests,
    setLive: (next: number) => {
      live = next;
    },
  };
}

beforeEach(async () => {
  await event("lifecycle", { type: "stop" });
  mediaState.darkQuery.matches = false;
  mediaState.motionQuery.matches = false;
  setupHost();
  patchCfg({
    range: 0,
    notifyEnabled: false,
    notifyThreshold: 100,
    trayStyle: "sparkline",
    notchSpikeAlert: true,
    notchSpikeExpand: false,
  });
  notifyDraft.value = "100";
  notifyError.value = "";
  await event("lifecycle", { type: "start" });
  render({ inputs: {} });
});

test("renders connect state and follows app.locale dynamically", async () => {
  const host = setupHost({ locale: "zh-Hans" });
  await event("lifecycle", { type: "start" });
  const zhView = render({ inputs: { baseURL: "https://plausible.io" } });
  assert.match(collectText(zhView.panel), /连接 Plausible/);
  assert.doesNotMatch(collectText(zhView.widget.small), /24H/);
  assert.match(collectText(zhView.widget.small), /在设置中配置账户/);

  const brandIcon = findNode(
    zhView.panel,
    (n) => n.type === "Icon" && typeof n.props.svg === "string" && n.props.svg.includes("viewBox"),
  );
  assert.ok(brandIcon, "expected inline SVG brand mark on connect screen");

  host.system.mockResolvedValue("ja-JP");
  await event("lifecycle", { type: "start" });
  const jaView = render({ inputs: { baseURL: "https://plausible.io" } });
  assert.match(collectText(jaView.panel), /Plausible に接続/);

  host.system.mockResolvedValue("en-US");
  await event("lifecycle", { type: "start" });
  const enView = render({ inputs: { baseURL: "https://plausible.io" } });
  for (const { tray } of [zhView, enView]) {
    assert.equal(tray.hideDefaultRefresh, true);
    assert.deepEqual(
      tray.menu.map((item) => item.id),
      ["open-panel", "refresh"],
    );
    for (const item of tray.menu) assert.match(item.icon, /^ri:.+/);
  }
  assert.deepEqual(
    zhView.tray.menu.map((item) => item.label),
    ["打开 Plausible", "刷新"],
  );
  assert.deepEqual(
    enView.tray.menu.map((item) => item.label),
    ["Open Plausible", "Refresh"],
  );
  assert.match(collectText(enView.panel), /Connect to Plausible/);
});

test("loads Stats API v2 metrics, chart, breakdowns, Iconify icons, and range switch", async () => {
  setupHost({ secret: "plausible-secret-key" });
  const api = mockPlausibleFetch({ live: 14 });
  const env = { inputs: { baseURL: "https://plausible.io", siteId: "example.com" } };

  await scheduled(env);
  const view = render(env);

  assert.equal(view.tray.title, "14");
  assert.equal(view.tray.tooltip, "14 visitors online");

  const panelText = collectText(view.panel);
  assert.match(panelText, /example\.com/);
  assert.match(panelText, /14 online/);
  assert.match(panelText, /1,250/);
  assert.match(panelText, /3,840/);
  const colors = new Set<string>();
  for (const dark of [true, false]) {
    media.matches = dark;
    media.dispatchEvent(new Event("change"));
    await Promise.resolve();
    const themed = render(env);
    const chart = findNode(themed.panel, (n) => n.type === "Chart");
    assert.equal(themed.panel.props.theme, dark ? "vantablack" : "white");
    assert.ok(chart);
    const accent = (chart.props.series as { color: string }[]).at(-1)!.color;
    colors.add(accent);
    assert.match(accent ?? "", /^#[0-9a-f]{6}$/i);
    const mark = findNode(themed.panel, (n) => n.type === "Icon" && !!n.props.svg);
    assert.equal(mark?.props.textColor, accent);
    for (const widget of Object.values(themed.widget)) {
      const trend = findNode(widget, (n) => n.type === "Chart");
      assert.ok(trend);
      assert.equal(trend.props.type, "bar");
      assert.equal(trend.props.strokeWidth, undefined);
      const series = (trend.props.series as { points: number[]; color: string }[])[0];
      assert.equal(series.points.length, 24);
      if (series.points.some((value) => value > 0)) assert.equal(series.color, accent);
    }
  }
  assert.equal(colors.size, 2);
  const tabs = findNode(view.panel, (n) => n.type === "TabsBase");
  assert.ok(tabs && typeof tabs.props.onChange === "function");
  const changeTab = tabs.props.onChange as (index: number) => void;
  const readTab = async (index: number, icon?: string) => {
    changeTab(index);
    await Promise.resolve();
    const panel = render(env).panel;
    if (icon) assert.ok(findNode(panel, (n) => n.type === "Icon" && n.props.name === icon));
    return collectText(panel);
  };
  const row = findNode(
    view.panel,
    (n) => n.type === "ButtonBase" && n.props.tooltip === "/docs · 1420",
  );
  assert.ok(row && typeof row.props.onClick === "function");
  (row.props.onClick as () => void)();
  await Promise.resolve();
  assert.match(collectText(render(env).panel), /1420/);
  assert.match(panelText, /\/docs/);
  assert.doesNotMatch(panelText, /GitHub/);
  assert.match(await readTab(1, "ri:links-line"), /GitHub/);
  assert.match(await readTab(2, "ri:global-line"), /United States/);
  const metrics = await readTab(3);
  assert.match(metrics, /42%/);
  assert.match(metrics, /2m 15s/);
  assert.equal(api.requests.length, 7);
  changeTab(0);

  const chart = findNode(view.panel, (n) => n.type === "Chart");
  assert.ok(chart);
  assert.equal(chart.props.xKind, "time");
  assert.deepEqual(chart.props.axes, { x: true, y: false });
  const series = chart.props.series as Array<{ name: string; points: unknown[] }>;
  assert.equal(series.length, 2);
  assert.equal(series[0].name, "Views");
  assert.equal(series[1].name, "Visitors");
  assert.equal(series[0].points.length, 24);

  // Panel icons use Iconify ri:* names.
  for (const iconName of [
    "ri:refresh-line",
    "ri:arrow-right-up-line",
    "ri:settings-3-line",
    "ri:file-text-line",
  ]) {
    assert.ok(
      findNode(view.panel, (n) => n.type === "Icon" && n.props.name === iconName),
      `expected Iconify icon ${iconName} in panel`,
    );
  }

  // Switch range to 7D triggers time:day query.
  const segmented = findNode(view.panel, (n) => n.type === "SegmentedBase");
  assert.ok(segmented && typeof segmented.props.onChange === "function");
  (segmented.props.onChange as (v: number) => void)(1);
  await vi.waitFor(() => {
    assert.ok(
      api.requests.some((r) => Array.isArray(r.dimensions) && r.dimensions[0] === "time:day"),
    );
  });
});

test("renders macOS/Windows widgets and compact/minimal/expanded notch views", async () => {
  const host = setupHost({ secret: "widget-key", platform: "darwin" });
  mockPlausibleFetch({ live: 9 });
  const env = { inputs: { baseURL: "https://plausible.io", siteId: "example.com" } };

  await scheduled(env);
  const macView = render(env);

  assert.match(collectText(macView.widget.small), /1,250/);
  assert.match(collectText(macView.widget.small), /9 online/);
  assert.match(collectText(macView.widget.medium), /Visits/);
  assert.match(collectText(macView.widget.large), /Top pages/);
  assert.match(collectText(macView.widget.large), /\/docs/);

  // Notch compact & minimal, expanded absent when not expanded.
  assert.ok(macView.notch);
  assert.equal(macView.notch.compact.leading.type, "Icon");
  assert.equal(collectText(macView.notch.compact.trailing), "9");
  assert.equal(macView.notch.minimal.type, "Icon");
  assert.equal(macView.notch.expanded, undefined);

  // Notch expanded when host reports notch === "expanded".
  host.setNotch("expanded");
  const expandedView = render(env);
  assert.ok(expandedView.notch?.expanded);
  const expandedText = collectText(expandedView.notch.expanded);
  assert.match(expandedText, /example\.com/);
  assert.match(expandedText, /9 online/);
  assert.match(expandedText, /1,250/);
  assert.ok(findNode(expandedView.notch.expanded, (n) => n.type === "Chart"));

  // The square Windows card prioritizes traffic and its trend over the secondary grid.
  setupHost({ secret: "widget-key", platform: "windows" });
  mockPlausibleFetch({ live: 9 });
  const winView = render(env);
  assert.equal(
    winView.widget.small.children[1] &&
      typeof winView.widget.small.children[1] === "object" &&
      winView.widget.small.children[1].type,
    "Row",
  );
  assert.match(collectText(winView.widget.medium), /1,250/);
  assert.match(collectText(winView.widget.medium), /9 online/);
  assert.ok(findNode(winView.widget.medium, (n) => n.type === "Chart"));
  assert.match(collectText(winView.widget.large), /Views per visit/);
  assert.match(collectText(winView.widget.large), /↑\s?14%/);
  assert.match(collectText(winView.widget.large), /Visit duration/);
});

test("redacts API key from server error messages and maps status codes", async () => {
  setupHost({ secret: "top-secret-plausible-key" });
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ error: "Invalid credentials: top-secret-plausible-key" }), {
          status: 400,
        }),
    ),
  );

  const env = { inputs: { baseURL: "https://plausible.io", siteId: "example.com" } };
  await scheduled(env);
  let view = render(env);
  const serialized = JSON.stringify(view);
  assert.equal(serialized.includes("top-secret-plausible-key"), false);
  assert.equal(serialized.includes("Invalid credentials: •••"), true);
  assert.match(collectText(view.panel), /Couldn't load stats/);

  // 401 and 402 map to friendly localized messages.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("", { status: 401 })),
  );
  const env401 = { inputs: { baseURL: "https://plausible.io", siteId: "other.example" } };
  await scheduled(env401);
  view = render(env401);
  assert.match(collectText(view.panel), /The API key was rejected\./);

  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("", { status: 402 })),
  );
  const env402 = { inputs: { baseURL: "https://plausible.io", siteId: "plan.example" } };
  await scheduled(env402);
  view = render(env402);
  assert.match(collectText(view.panel), /This Plausible plan has no Stats API access\./);
});

test("saves live visitor alert threshold, sends silent latched notifications, and handles click", async () => {
  const host = setupHost({ secret: "notify-key" });
  const api = mockPlausibleFetch({ live: 5 });
  const env = { inputs: { baseURL: "https://plausible.io", siteId: "example.com" } };

  await scheduled(env);
  let view = render(env);

  // Open Settings page.
  const settingsBtn = findNode(view.panel, (n) => n.key === "settings");
  assert.ok(settingsBtn && typeof settingsBtn.props.onClick === "function");
  (settingsBtn.props.onClick as () => void)();
  await Promise.resolve();
  view = render(env);
  assert.match(collectText(view.panel), /Settings/);
  assert.ok(
    findNode(view.panel, (n) => n.type === "Icon" && n.props.name === "ri:arrow-left-s-line"),
  );

  // Toggle live visitor alerts on.
  const toggle = findNode(view.panel, (n) => n.type === "SwitchBase");
  assert.ok(toggle && typeof toggle.props.onChange === "function");
  (toggle.props.onChange as (v: boolean) => void)(true);

  // Invalid threshold shows validation error.
  const thresholdInput = findNode(view.panel, (n) => n.type === "TextInputBase");
  assert.ok(thresholdInput && typeof thresholdInput.props.onChange === "function");
  (thresholdInput.props.onChange as (v: string) => void)("-3");
  await Promise.resolve();
  view = render(env);
  const saveBtn = findNode(view.panel, (n) => n.key === "notify-save");
  assert.ok(saveBtn && typeof saveBtn.props.onClick === "function");
  (saveBtn.props.onClick as () => void)();
  await Promise.resolve();
  view = render(env);
  assert.match(collectText(view.panel), /Enter a non-negative whole number\./);

  // Valid threshold saves to localStorage.
  const thresholdInput2 = findNode(view.panel, (n) => n.type === "TextInputBase");
  assert.ok(thresholdInput2 && typeof thresholdInput2.props.onChange === "function");
  (thresholdInput2.props.onChange as (v: string) => void)("10");
  await Promise.resolve();
  view = render(env);
  const saveBtn2 = findNode(view.panel, (n) => n.key === "notify-save");
  assert.ok(saveBtn2 && typeof saveBtn2.props.onClick === "function");
  (saveBtn2.props.onClick as () => void)();
  await Promise.resolve();
  view = render(env);
  assert.doesNotMatch(collectText(view.panel), /Enter a non-negative whole number\./);
  assert.deepEqual(JSON.parse(host.storage.get("plausible.cfg") ?? "{}"), {
    range: 0,
    notifyEnabled: true,
    notifyThreshold: 10,
    trayStyle: "sparkline",
    notchSpikeAlert: true,
    notchSpikeExpand: false,
  });

  // Exceeding threshold sends one silent notification, then latches.
  api.setLive(15);
  await refreshLive();
  assert.equal(host.notifications.length, 1);
  assert.equal(host.notifications[0].title, "Plausible · 15 online");
  assert.deepEqual(host.notifications[0].options, {
    body: "Above 10 on example.com.",
    tag: "live-visitors",
    silent: true,
  });

  api.setLive(22);
  await refreshLive();
  assert.equal(host.notifications.length, 1);

  // Dropping to threshold resets latch; rising above notifies again.
  api.setLive(10);
  await refreshLive();
  assert.equal(host.notifications.length, 1);

  api.setLive(12);
  await refreshLive();
  assert.equal(host.notifications.length, 2);
  assert.equal(host.notifications[1].title, "Plausible · 12 online");

  // Notification click navigates back from Settings to site overview and opens panel.
  await event("system", { type: "notification.click", tag: "live-visitors" });
  await Promise.resolve();
  view = render(env);
  assert.equal(host.panelOpen.mock.calls.length, 1);
  assert.ok(findNode(view.panel, (n) => n.type === "SegmentedBase"));
});

test("keeps the tray on 24 hourly points when starting in the 7D range", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost({ secret: "plausible-key" });
  const api = mockPlausibleFetch();
  const env = { inputs: { baseURL: "https://plausible.io", siteId: "example.com" } };
  patchCfg({ range: 1 });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });
  await scheduled(env);
  const view = render(env);
  const chart = findNode(view.tray.content, (n) => n.type === "Chart");
  assert.ok(chart);
  const series = chart.props.series as { points: unknown[] }[];
  assert.equal(series[0].points.length, 24);
  assert.ok(
    api.requests.some((r) => Array.isArray(r.dimensions) && r.dimensions[0] === "time:day"),
  );
  const countBefore = api.requests.length;
  api.setLive(42);
  await scheduled({ ...env, reason: "interval" });
  await vi.waitFor(() => assert.equal(render(env).tray.title, "42"));
  assert.equal(api.requests.length, countBefore + 1);
});

test("centers setup and respects host support for dashboard inputs", async () => {
  setupHost();
  const open = vi.fn<() => Promise<void>>(async () => {});
  Object.assign($metrix, { settings: { open }, caniuse: async () => false });
  await event("lifecycle", { type: "stop" });
  const env = { inputs: {} };
  const panel = () => render(env).panel;
  const action = () => findNode(panel(), (node) => node.key === "open-host-settings");
  assert.ok(
    findNode(panel(), (node) => node.props.safeArea === true && node.props.center === true),
  );
  assert.equal(findNode(panel(), (node) => node.key === "setup")?.props.maxWidth, 380);
  const button = action();
  assert.ok(button && typeof button.props.onClick === "function");
  button.props.onClick();
  assert.deepEqual(open.mock.calls, [[{ section: "inputs" }]]);
  await event("lifecycle", { type: "start" });
  assert.ok(!action());
});

test("opens dashboard inputs from the connection prompt", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost();
  const open = vi.fn<(opts?: { section?: string }) => Promise<void>>(async () => {});
  Object.assign($metrix, { caniuse: async () => true, settings: { open } });
  await event("lifecycle", { type: "start" });
  const panel = render({ inputs: {} }).panel;
  const button = findNode(panel, (n) => n.props.label === "Open Settings");
  assert.ok(button && typeof button.props.onClick === "function");
  button.props.onClick();
  assert.deepEqual(open.mock.calls, [[{ section: "inputs" }]]);
});

test("persists segment choices and links validation to the threshold field", async () => {
  await event("lifecycle", { type: "stop" });
  const host = setupHost({ secret: "fixture-key" });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });
  const env = { inputs: { baseURL: "https://analytics.example", siteId: "blog.example" } };
  const initialPanel = render(env).panel;
  const shortcuts = initialPanel.props.shortcuts as Record<string, () => void>;
  openSettingsView(initialPanel);
  const control = (key: string) => {
    const node = findNode(render(env).panel, (n) => n.key === key);
    assert.ok(node, key);
    return node.props;
  };
  const styles = ["count", "sparkline"];
  for (const [index, style] of styles.entries()) {
    (control("tray-style").onChange as (index: number) => void)(index);
    await Promise.resolve();
    assert.equal(control("tray-style").value, index);
    const saved = JSON.parse(host.storage.get("plausible.cfg") ?? "{}") as { trayStyle: string };
    assert.equal(saved.trayStyle, style);
  }
  (control("notify-enabled").onChange as (enabled: boolean) => void)(true);
  await Promise.resolve();
  assert.equal(control("notify-enabled").value, true);
  assert.equal(control("notify-save").disabled, true);
  (control("notify-threshold").onChange as (value: string) => void)("-1");
  await Promise.resolve();
  assert.equal(control("notify-save").disabled, false);
  (control("notify-save").onClick as () => void)();
  await Promise.resolve();
  const invalid = control("notify-threshold");
  assert.equal(invalid.invalid, true);
  assert.ok(findNode(render(env).panel, (n) => n.key === invalid.errorMessage && !!n.key));
  (invalid.onSubmit as (value: string) => void)("42");
  await Promise.resolve();
  assert.equal(control("notify-threshold").invalid, false);
  assert.equal(control("notify-save").disabled, true);
  shortcuts.Escape();
  await Promise.resolve();
  assert.ok(findNode(render(env).panel, (n) => n.key === "range"));
});

test("keeps extreme counts and changes readable in compact views", () => {
  assert.equal(count(0), "0");
  assert.equal(count(1_200_000_000_000), "1.2T");
  assert.equal(percent(100_000), "10M%");
  assert.equal(percent(0.00001), "<0.1%");
  assert.equal(count(Infinity), "—");
  assert.equal(percent(NaN), "—");
});

test("passes UI contracts, round-trips light/dark/light themes, isolates dark Notch colors, and disambiguates duplicate Unknown rows", async () => {
  await event("lifecycle", { type: "stop" });
  const host = setupHost({ secret: "contract-key", notch: "expanded" });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}`;
  const nowHour = `${today} ${pad(now.getUTCHours())}:00:00`;

  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string | URL, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        metrics?: string[];
        dimensions?: string[];
      };
      const dims = body.dimensions ?? [];
      if (dims.length === 0 && body.metrics?.length === 1) {
        return Response.json({ results: [{ metrics: [12000] }] });
      }
      if (dims.length === 0) {
        return Response.json({ results: [{ metrics: [320, 400, 900, 35, 110] }] });
      }
      if (dims[0] === "time:hour") {
        return Response.json({ results: [{ dimensions: [nowHour], metrics: [20, 45] }] });
      }
      if (dims[0] === "event:page") {
        // Two unnamed rows both display as "Unknown" and must receive distinct keys.
        return Response.json({
          results: [
            { dimensions: [""], metrics: [50] },
            { dimensions: [""], metrics: [25] },
          ],
        });
      }
      return Response.json({ results: [] });
    }),
  );

  patchCfg({ notifyThreshold: 10, notchSpikeAlert: true });
  const env = {
    openMode: "window" as const,
    viewport: { width: 800 },
    inputs: { baseURL: "stats.example.com", siteId: "example.com" },
  };
  await scheduled(env);
  for (const width of [760, 560, 320, 1280]) {
    const { panel } = render({ ...env, viewport: { width } });
    const split = findNode(
      panel,
      (n) => n.type === "Box" && n.props.width === 1 && n.props.fillHeight === true,
    );
    assert.equal(Boolean(split), width >= 760);
    assert.equal(panel.props.preferredWidth, width >= 760 ? 760 : 380);
  }
  assert.equal(render({ ...env, viewport: undefined }).panel.props.preferredWidth, 380);

  // Bare domain baseURL automatically receives https:// scheme.
  assert.equal(dashboardURL(), "https://stats.example.com/example.com");

  const light1 = render(env);
  assertCleanUiContract(light1);
  assert.equal(light1.tray.title, "12k");
  const trayText = findNode(light1.tray.content, (n) => n.type === "Text");
  assert.equal(trayText?.props.text, "12k");
  assert.equal(trayText?.props.fontFeatures, "tnum");

  // Duplicate "Unknown" rows get unique keys so expanding one does not expand the other.
  const unknownRows: TreeNode[] = [];
  const collectRows = (n: TreeNode): void => {
    if (
      n.type === "ButtonBase" &&
      typeof n.props.label === "string" &&
      n.props.label.startsWith("Unknown")
    ) {
      unknownRows.push(n);
    }
    for (const ch of n.children) if (typeof ch !== "string") collectRows(ch);
  };
  collectRows(light1.panel);
  assert.equal(unknownRows.length, 2);
  assert.notEqual(unknownRows[0].key, unknownRows[1].key);

  // Fixed dark Notch surface must never leak light-mode colors.
  assert.ok(light1.notch?.expanded);
  const inspectNotchColors = (node: TreeNode): void => {
    for (const key of ["textColor", "focusRingColor"]) {
      const val = node.props[key];
      if (typeof val === "string") {
        assert.equal(
          ["#1b1b21", "#62626d", "#107255", "#bb3430", "#4b38d8", "text"].includes(val),
          false,
          `Notch ${key} leaked light color: ${val}`,
        );
      }
    }
    if (typeof node.props.background === "string") {
      assert.equal(
        ["#1b1b2112", "#1b1b2122", "#fafafa", "#ffffff"].includes(node.props.background),
        false,
        `Notch background leaked light color: ${node.props.background}`,
      );
    }
    for (const ch of node.children) {
      if (typeof ch !== "string") inspectNotchColors(ch);
    }
  };
  inspectNotchColors(light1.notch.expanded);
  if (light1.notch.compact.trailing) inspectNotchColors(light1.notch.compact.trailing);

  // Light -> dark -> light round-trip restores original light theme tokens.
  mediaState.darkQuery.matches = true;
  mediaState.darkQuery.dispatchEvent(new Event("change"));
  const darkView = render(env);
  assertCleanUiContract(darkView);
  assert.equal(darkView.panel.props.theme, "vantablack");

  mediaState.darkQuery.matches = false;
  mediaState.darkQuery.dispatchEvent(new Event("change"));
  const light2 = render(env);
  assertCleanUiContract(light2);
  assert.equal(light2.panel.props.background, light1.panel.props.background);

  openSettingsView(light2.panel);
  assertCleanUiContract(render(env));
  assert.equal(host.openURL.mock.calls.length, 0);
});

test("hides Notch surface, settings, and spike expansion on Linux", async () => {
  await event("lifecycle", { type: "stop" });
  const setState = vi.fn<() => Promise<string>>(async () => "expanded");
  setupHost({ secret: "linux-key", platform: "linux", notch: "expanded" });
  Object.assign($metrix, { caniuse: async () => true, notch: { setState } });
  mockPlausibleFetch({ live: 250 });
  await event("lifecycle", { type: "start" });
  patchCfg({ notifyThreshold: 10, notchSpikeAlert: true, notchSpikeExpand: true });

  const env = { inputs: { baseURL: "https://plausible.io", siteId: "example.com" } };
  await scheduled(env);
  const view = render(env);

  assert.equal("notch" in view, false);
  assert.equal(activeSpike.value, null);
  assert.equal(setState.mock.calls.length, 0);

  openSettingsView(view.panel);
  const settingsPanel = render(env).panel;
  assert.equal(
    findNode(settingsPanel, (n) => n.key === "notch-spike-enabled"),
    null,
  );
  assert.equal(
    findNode(settingsPanel, (n) => n.key === "notch-spike-expand"),
    null,
  );
});

test("keeps failed initial breakdowns in error state instead of fake empty state, preserves sparkline24h on failure, and offers retry in banner", async () => {
  await event("lifecycle", { type: "stop" });
  setupHost({ secret: "plausible-secret-xyz" });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });

  let failBreakdowns = true;
  let failNetwork = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string | URL, init?: RequestInit) => {
      if (failNetwork) throw new Error("fetch failed plausible-secret-xyz");
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        metrics?: string[];
        dimensions?: string[];
      };
      const dims = body.dimensions ?? [];
      if (dims.length === 0 && body.metrics?.length === 1) {
        return Response.json({ results: [{ metrics: [8] }] });
      }
      if (dims.length === 0) {
        return Response.json({ results: [{ metrics: [100, 120, 300, 40, 90] }] });
      }
      if (dims[0] === "time:hour" || dims[0] === "time:day") {
        return Response.json({ results: [] });
      }
      if (failBreakdowns) {
        return new Response(JSON.stringify({ error: "boom plausible-secret-xyz" }), {
          status: 500,
        });
      }
      return Response.json({ results: [{ dimensions: ["/ok"], metrics: [10] }] });
    }),
  );

  const env = { inputs: { baseURL: "https://plausible.io", siteId: "partial.example" } };
  await scheduled(env);
  const view = render(env);

  // Initial breakdown failure keeps pages === null instead of [] ("Nothing in this range").
  assert.equal(site.value.pages, null);
  assert.doesNotMatch(collectText(view.panel), /Nothing in this range/);
  assert.ok(findNode(view.panel, (n) => n.key === "retry-banner"));
  assert.ok(findNode(view.panel, (n) => n.key === "retry-breakdown"));
  // Secret redacted everywhere in view.
  assert.equal(JSON.stringify(view).includes("plausible-secret-xyz"), false);
  // Zero-series DetailChart and widget Chart carry a positive yDomain.
  const detailChart = findNode(view.panel, (n) => n.type === "Chart");
  assert.deepEqual(detailChart?.props.yDomain, [0, 1.08]);
  const widgetChart = findNode(view.widget.small, (n) => n.type === "Chart");
  assert.deepEqual(widgetChart?.props.yDomain, [0, 1.08]);

  // Existing sparkline24h is preserved if a later refresh fails with network error.
  const savedSparkline = sparkline24h.value.slice();
  assert.equal(savedSparkline.length, 24);
  failNetwork = true;
  await refresh();
  assert.deepEqual(sparkline24h.value, savedSparkline);
  const errView = render(env);
  assert.match(collectText(errView.panel), /Could not reach the server\./);
  assert.equal(JSON.stringify(errView).includes("plausible-secret-xyz"), false);

  // Switching back to sparkline in 7D range triggers immediate 24h backfill.
  failNetwork = false;
  failBreakdowns = false;
  let hourlyCalls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string | URL, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        dimensions?: string[];
        metrics?: string[];
      };
      const dims = body.dimensions ?? [];
      if (dims[0] === "time:hour") {
        hourlyCalls++;
        return Response.json({ results: [] });
      }
      if (dims.length === 0 && body.metrics?.length === 1) {
        return Response.json({ results: [{ metrics: [4] }] });
      }
      if (dims.length === 0) {
        return Response.json({ results: [{ metrics: [10, 12, 20, 30, 50] }] });
      }
      return Response.json({ results: [] });
    }),
  );
  patchCfg({ range: 1, trayStyle: "count" });
  const env7d = { inputs: { baseURL: "https://plausible.io", siteId: "backfill.example" } };
  await scheduled(env7d);
  hourlyCalls = 0;
  patchCfg({ trayStyle: "sparkline" });
  await vi.waitFor(() => assert.ok(hourlyCalls > 0));
});

test("bucketizes non-UTC time zones, avoids DST fall-back collisions, and rejects illegal URLs", async () => {
  const tokyoNow = new Date("2026-06-16T02:30:00Z");
  const [, , dayBuckets] = spanWindow(SPANS[1], tokyoNow, "Asia/Tokyo");
  const dayCounts = bucketize(
    [{ x: "2026-06-15T16:00:00Z", y: 55 }],
    dayBuckets,
    false,
    "Asia/Tokyo",
  );
  assert.equal(dayCounts.at(-1), 55);

  const dstNow = new Date("2026-11-01T07:20:00Z");
  const [, , dstBuckets] = spanWindow(SPANS[0], dstNow, "America/New_York");
  const dstCounts = bucketize(
    [
      { x: "2026-11-01T01:00:00-04:00", y: 9 },
      { x: "2026-11-01T01:00:00-05:00", y: 21 },
    ],
    dstBuckets,
    true,
    "America/New_York",
  );
  assert.equal(dstCounts[dstCounts.length - 3], 9);
  assert.equal(dstCounts[dstCounts.length - 2], 21);

  const host = setupHost({ secret: "url-key" });
  const fetchSpy = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchSpy);
  for (const badURL of ["javascript:alert(1)", "file:///etc/passwd", "https://a:b@plausible.io"]) {
    const badEnv = { inputs: { baseURL: badURL, siteId: "example.com" } };
    await scheduled(badEnv);
    assert.equal(fetchSpy.mock.calls.length, 0);
    assert.equal(dashboardURL(), "");
    assert.match(collectText(render(badEnv).panel), /Invalid API base URL\./);
  }
  openExternalURL("javascript:alert(1)");
  assert.equal(host.openURL.mock.calls.length, 0);
});

test("deduplicates concurrent refreshLive, handles stale races, reduced motion, localStorage errors, and lifecycle stop cleanup", async () => {
  await event("lifecycle", { type: "stop" });
  const host = setupHost({ secret: "race-key" });
  Object.assign($metrix, { caniuse: async () => true });
  await event("lifecycle", { type: "start" });

  // Stale refresh race: first refresh resolves after second; fresh values win.
  let resolveSlow!: (res: Response) => void;
  let aggCalls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_input: string | URL, init?: RequestInit) => {
      const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
        dimensions?: string[];
        metrics?: string[];
      };
      const dims = body.dimensions ?? [];
      if (dims.length === 0 && body.metrics?.length === 5) {
        aggCalls++;
        if (aggCalls <= 2) {
          return new Promise<Response>((r) => {
            if (aggCalls === 1) resolveSlow = r;
            else r(Response.json({ results: [{ metrics: [1, 1, 1, 0, 1] }] }));
          });
        }
        return Response.json({ results: [{ metrics: [777, 800, 900, 20, 60] }] });
      }
      if (dims.length === 0 && body.metrics?.length === 1) {
        return Response.json({ results: [{ metrics: [12] }] });
      }
      return Response.json({ results: [] });
    }),
  );

  const env = { inputs: { baseURL: "https://plausible.io", siteId: "race.example" } };
  render(env);
  const r1 = refresh();
  const r2 = refresh();
  await r2;
  resolveSlow(Response.json({ results: [{ metrics: [111, 111, 111, 10, 10] }] }));
  await r1;
  assert.equal(site.value.cur.visitors, 777);

  // Reduced motion turns off chart appearDuration.
  mediaState.motionQuery.matches = true;
  mediaState.motionQuery.dispatchEvent(new Event("change"));
  await Promise.resolve();
  const chart = findNode(render(env).panel, (n) => n.type === "Chart");
  assert.equal(chart?.props.appear, false);
  assert.equal((chart?.props.theme as { appearDuration?: number })?.appearDuration, 0);

  // Concurrent refreshLive calls deduplicate to a single network request.
  let liveRequests = 0;
  let resolveLive!: (res: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      liveRequests++;
      return new Promise<Response>((r) => {
        resolveLive = r;
      });
    }),
  );
  const p1 = refreshLive();
  const p2 = refreshLive();
  assert.equal(liveRequests, 1);
  resolveLive(Response.json({ results: [{ metrics: [33] }] }));
  await Promise.all([p1, p2]);
  assert.equal(site.value.live, 33);

  // localStorage errors never crash patchCfg.
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("quota");
    },
    removeItem: () => {},
  });
  assert.doesNotThrow(() => patchCfg({ notifyThreshold: 88 }));

  // lifecycle: stop aborts in-flight live request and detaches matchMedia listeners.
  const signals: AbortSignal[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((_input: string | URL, init?: RequestInit) => {
      if (init?.signal) signals.push(init.signal);
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
    }),
  );
  const pendingLive = refreshLive();
  await event("lifecycle", { type: "stop" });
  await pendingLive;
  assert.ok(signals.length > 0 && signals.every((sig) => sig.aborted));

  const callsBefore = host.invalidate.mock.calls.length;
  mediaState.darkQuery.matches = true;
  mediaState.darkQuery.dispatchEvent(new Event("change"));
  assert.equal(host.invalidate.mock.calls.length, callsBefore);
});
