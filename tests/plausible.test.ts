import assert from "node:assert/strict";
import { beforeEach, test, vi } from "vite-plus/test";
import type { TreeNode } from "../src/bridge.ts";
import { event, render, scheduled } from "../src/index.ts";
import { notifyDraft, notifyError, patchCfg, refreshLive } from "../src/state.ts";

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

  const invalidate = vi.fn();
  const openURL = vi.fn();
  const togglePanel = vi.fn();
  const panelOpen = vi.fn(async () => {});
  const system = vi.fn(async () => options.locale ?? "en-US");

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
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const nowHour = `${today} ${pad(now.getHours())}:00:00`;
  const requests: Array<Record<string, unknown>> = [];

  const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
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
  });

  vi.stubGlobal("fetch", fetchMock);
  return {
    requests,
    setLive: (next: number) => {
      live = next;
    },
  };
}

beforeEach(async () => {
  setupHost();
  patchCfg({ range: 0, notifyEnabled: false, notifyThreshold: 100 });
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
  assert.match(collectText(zhView.widget.small), /打开 Plausible 看板以配置账户/);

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
  assert.match(panelText, /42%/);
  assert.match(panelText, /2m 15s/);
  assert.match(panelText, /\/docs/);
  assert.match(panelText, /GitHub/);
  assert.match(panelText, /United States/);

  // Chart renders Views and Visitors series.
  const chart = findNode(view.panel, (n) => n.type === "Chart");
  assert.ok(chart);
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
    "ri:links-line",
    "ri:global-line",
  ]) {
    assert.ok(
      findNode(view.panel, (n) => n.type === "Icon" && n.props.name === iconName),
      `expected Iconify icon ${iconName} in panel`,
    );
  }

  // Switch range to 7D triggers time:day query.
  const segmented = findNode(view.panel, (n) => n.type === "Segmented");
  assert.ok(segmented && typeof segmented.props.onChange === "function");
  (segmented.props.onChange as (v: string) => void)("7D");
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
  assert.equal(macView.notch.compact.leading.type, "Icon");
  assert.equal(collectText(macView.notch.compact.trailing), "9");
  assert.equal(macView.notch.minimal.type, "Icon");
  assert.equal(macView.notch.expanded, undefined);

  // Notch expanded when host reports notch === "expanded".
  host.setNotch("expanded");
  const expandedView = render(env);
  assert.ok(expandedView.notch.expanded);
  const expandedText = collectText(expandedView.notch.expanded);
  assert.match(expandedText, /example\.com/);
  assert.match(expandedText, /9 online/);
  assert.match(expandedText, /1,250/);
  assert.ok(findNode(expandedView.notch.expanded, (n) => n.type === "Chart"));

  // Windows small widget puts primary metric and trend side by side in a Row;
  // Windows medium uses full-width layout with deltas on secondary metrics.
  setupHost({ secret: "widget-key", platform: "windows" });
  mockPlausibleFetch({ live: 9 });
  const winView = render(env);
  assert.equal(
    winView.widget.small.children[1] &&
      typeof winView.widget.small.children[1] === "object" &&
      winView.widget.small.children[1].type,
    "Row",
  );
  assert.match(collectText(winView.widget.medium), /Views per visit/);
  assert.match(collectText(winView.widget.medium), /↑ 14%/);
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
  const toggle = findNode(view.panel, (n) => n.type === "Switch");
  assert.ok(toggle && typeof toggle.props.onChange === "function");
  (toggle.props.onChange as (v: boolean) => void)(true);

  // Invalid threshold shows validation error.
  const thresholdInput = findNode(view.panel, (n) => n.type === "TextInput");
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
  const thresholdInput2 = findNode(view.panel, (n) => n.type === "TextInput");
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
  assert.ok(findNode(view.panel, (n) => n.type === "Segmented"));
});

test("keeps the tray on 24 hourly points when starting in the 7D range", async () => {
  setupHost({ secret: "plausible-key" });
  const api = mockPlausibleFetch();
  const env = { inputs: { baseURL: "https://plausible.io", siteId: "example.com" } };
  vi.resetModules();
  const { event, render, scheduled } = await import("../src/index.ts");
  const state = await import("../src/state.ts");
  state.patchCfg({ range: 1 });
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
  const count = api.requests.length;
  api.setLive(42);
  await scheduled({ ...env, reason: "interval" });
  await vi.waitFor(() => assert.equal(render(env).tray.title, "42"));
  assert.equal(api.requests.length, count + 1);
});
