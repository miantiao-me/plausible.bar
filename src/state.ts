import { batch, signal } from "@preact/signals";
import { bucketize, SPANS, spanWindow, tzOffsetMs, wallParts, type Span } from "./format.ts";
import { fill, tr } from "./i18n.ts";
import type { MetrixEnv } from "./metrix.d.ts";

export interface StatsSummary {
  visitors: number;
  visits: number;
  pageviews: number;
  bounce_rate: number;
  visit_duration: number;
}

export interface RankRow {
  x: string;
  y: number;
}

export interface SiteState {
  cur: StatsSummary;
  prev: StatsSummary;
  views: number[];
  visitors: number[];
  live: number | null;
  pages: RankRow[] | null;
  sources: RankRow[] | null;
  countries: RankRow[] | null;
  loaded: boolean;
  statsAvailable: boolean;
  seriesAvailable: boolean;
  err: string;
}

export interface StoredConfig {
  range: number;
  notifyEnabled: boolean;
  notifyThreshold: number;
  trayStyle: "count" | "sparkline";
  notchSpikeAlert: boolean;
  notchSpikeExpand: boolean;
}

export interface TrafficSpike {
  id: string;
  live: number;
  topSource: string | null;
  topPage: string | null;
  expiresAt: number;
}

interface Session {
  key: string | null;
  rawBase: string;
  base: string;
  site: string;
  apiKey: string;
}

interface RangeSnapshot {
  site: SiteState;
  buckets: Date[];
  loadedAt: number;
}

interface QueryRow {
  metrics?: unknown[];
  dimensions?: unknown[];
}

const EMPTY_STATS: StatsSummary = {
  visitors: 0,
  visits: 0,
  pageviews: 0,
  bounce_rate: 0,
  visit_duration: 0,
};

const METRICS = ["visitors", "visits", "pageviews", "bounce_rate", "visit_duration"] as const;

function loadConfig(): StoredConfig {
  const base: StoredConfig = {
    range: 0,
    notifyEnabled: false,
    notifyThreshold: 100,
    trayStyle: "sparkline",
    notchSpikeAlert: true,
    notchSpikeExpand: false,
  };
  try {
    const parsed = JSON.parse(
      localStorage.getItem("plausible.cfg") || "{}",
    ) as Partial<StoredConfig>;
    Object.assign(base, parsed);
  } catch {
    // Use default config when localStorage is empty or unavailable.
  }
  base.range = Math.min(Math.max(base.range | 0, 0), SPANS.length - 1);
  base.notifyEnabled = base.notifyEnabled === true;
  if (!Number.isSafeInteger(base.notifyThreshold) || base.notifyThreshold < 0) {
    base.notifyThreshold = 100;
  }
  base.trayStyle = base.trayStyle === "count" ? "count" : "sparkline";
  base.notchSpikeAlert = base.notchSpikeAlert !== false;
  base.notchSpikeExpand = base.notchSpikeExpand === true;
  return base;
}

export const cfg = signal<StoredConfig>(loadConfig());

function saveCfg(): void {
  try {
    localStorage.setItem("plausible.cfg", JSON.stringify(cfg.value));
  } catch {
    // Ignore quota or disabled localStorage errors.
  }
}

let alertLatched = false;
export const activeSpike = signal<TrafficSpike | null>(null);
export const notifyDraft = signal(String(cfg.value.notifyThreshold));
export const notifyError = signal("");

export const isLinux = (): boolean =>
  typeof $metrix !== "undefined" && $metrix.platform === "linux";

function addDefaultScheme(s: string): string {
  if (s.includes("://")) return s;
  // Add https:// only for bare hosts or host:port, never wrapping non-HTTP schemes like javascript:.
  if (/^(?:[^/:?#]+(?::\d+)?|\[[^\]]+\](?::\d+)?)(?:[/?#]|$)/.test(s)) {
    return `https://${s}`;
  }
  return s;
}

export function parseSafeHttpURL(raw: string): URL | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  return u;
}

export function normalizeBaseURL(raw: unknown): string {
  const trimmed = (typeof raw === "string" ? raw : "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  const safe = parseSafeHttpURL(addDefaultScheme(trimmed));
  return safe ? safe.toString().replace(/\/+$/, "") : "";
}

export function openExternalURL(url: string): void {
  const safe = parseSafeHttpURL(url);
  if (!safe) return;
  $metrix.openURL(safe.toString());
}

export function patchCfg(patch: Partial<StoredConfig>): void {
  const old = cfg.value;
  const next: StoredConfig = { ...old, ...patch };
  if (
    old.notifyEnabled !== next.notifyEnabled ||
    old.notchSpikeAlert !== next.notchSpikeAlert ||
    old.notifyThreshold !== next.notifyThreshold
  ) {
    alertLatched = false;
    activeSpike.value = null;
  }
  cfg.value = next;
  saveCfg();
  if (
    old.trayStyle !== "sparkline" &&
    next.trayStyle === "sparkline" &&
    canTrayContent.value &&
    configured() &&
    sparkline24h.value.length < 2
  ) {
    launch(refreshHourly24h());
  }
}

export function saveThreshold(value: string = notifyDraft.value): void {
  notifyDraft.value = String(value);
  const n = Number(notifyDraft.value);
  if (!notifyDraft.value.trim() || !Number.isSafeInteger(n) || n < 0) {
    notifyError.value = tr("Enter a non-negative whole number.");
    return;
  }
  notifyError.value = "";
  if (n !== cfg.value.notifyThreshold) patchCfg({ notifyThreshold: n });
}

function optionalSecret(name: string): string {
  try {
    return $metrix.secret(name) || "";
  } catch {
    return "";
  }
}

export function emptySite(): SiteState {
  return {
    cur: { ...EMPTY_STATS },
    prev: { ...EMPTY_STATS },
    views: [],
    visitors: [],
    live: null,
    pages: null,
    sources: null,
    countries: null,
    loaded: false,
    statsAvailable: false,
    seriesAvailable: false,
    err: "",
  };
}

let session: Session = { key: null, rawBase: "", base: "", site: "", apiKey: "" };
export const site = signal<SiteState>(emptySite());
export const page = signal<"site" | "settings">("settings");
export const loading = signal(0);
export const loadedAt = signal(0);
export const buckets = signal<Date[]>([]);
export const sparkline24h = signal<number[]>([]);

export const canTrayContent = signal(false);
export const canTrayContentIcon = signal(false);
export const canNotchActivity = signal(false);
export const canNotchSetState = signal(false);
const settingsSupported = signal<boolean | undefined>(undefined);

export function canOpenSettings(): boolean {
  return (
    settingsSupported.value !== false &&
    typeof $metrix !== "undefined" &&
    typeof $metrix.settings?.open === "function"
  );
}

let capsInit: Promise<void> | null = null;

export function initCapabilities(): Promise<void> {
  if (capsInit) return capsInit;
  if (typeof $metrix === "undefined" || typeof $metrix.caniuse !== "function") {
    capsInit = Promise.resolve();
    return capsInit;
  }
  const probe = async (name: string): Promise<boolean> => {
    try {
      return Boolean(await $metrix.caniuse?.(name));
    } catch {
      return false;
    }
  };
  capsInit = Promise.all([
    probe("render.tray.content"),
    probe("render.tray.content.icon"),
    probe("render.notch.activity"),
    probe("notch.setState"),
    probe("settings.open"),
  ]).then(([trayContent, trayIcon, notchAct, notchState, settingsOpen]) => {
    batch(() => {
      canTrayContent.value = trayContent;
      canTrayContentIcon.value = trayIcon;
      canNotchActivity.value = notchAct;
      canNotchSetState.value = notchState;
      settingsSupported.value = settingsOpen;
    });
    $metrix.invalidate();
  });
  return capsInit;
}

export function openHostSettings(): void {
  if (!canOpenSettings()) return;
  try {
    void Promise.resolve($metrix.settings?.open?.({ section: "inputs" })).catch(() => {});
  } catch {
    // Older hosts may reject the request synchronously.
  }
}

let gen = 0;
let controller: AbortController | null = null;
let liveController: AbortController | null = null;
let hourlyController: AbortController | null = null;
let liveRequest: Promise<void> | null = null;
const activeTimers = new Set<ReturnType<typeof setTimeout>>();
const rangeCache = new Map<number, RangeSnapshot>();

function scheduleTimeout(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
  const id = setTimeout(() => {
    activeTimers.delete(id);
    fn();
  }, ms);
  activeTimers.add(id);
  return id;
}

function clearManagedTimeout(id: ReturnType<typeof setTimeout>): void {
  activeTimers.delete(id);
  clearTimeout(id);
}

function abortRequests(): void {
  for (const id of activeTimers) clearTimeout(id);
  activeTimers.clear();
  if (controller) controller.abort();
  if (liveController) liveController.abort();
  if (hourlyController) hourlyController.abort();
  controller = null;
  liveController = null;
  hourlyController = null;
  liveRequest = null;
}

export function stop(): void {
  settingsSupported.value = undefined;
  gen++;
  capsInit = null;
  abortRequests();
  loading.value = 0;
}

export const configured = (): boolean => Boolean(session.rawBase && session.site && session.apiKey);
export const sessionSite = (): string => session.site;
export const dashboardURL = (): string =>
  configured() && session.base
    ? (parseSafeHttpURL(`${session.base}/${encodeURIComponent(session.site)}`)?.toString() ?? "")
    : "";

export function showSettings(): void {
  page.value = "settings";
}

export function back(): void {
  page.value = "site";
}

export function initEndpoints(env?: MetrixEnv): void {
  const inputs = env?.inputs ?? {};
  const rawBase = (typeof inputs.baseURL === "string" ? inputs.baseURL : "").trim();
  const rawSite = inputs.siteId;
  const base = normalizeBaseURL(rawBase);
  const siteId = (typeof rawSite === "string" ? rawSite : "").trim();
  const apiKey = optionalSecret("apiKey").trim();
  const key = `${rawBase}\n${siteId}\n${apiKey}`;
  if (key === session.key) return;
  session = { key, rawBase, base, site: siteId, apiKey };
  gen++;
  abortRequests();
  rangeCache.clear();
  sparkline24h.value = [];
  activeSpike.value = null;
  alertLatched = false;
  batch(() => {
    site.value = emptySite();
    loadedAt.value = 0;
    loading.value = 0;
    page.value = configured() ? "site" : "settings";
  });
}

// Server text may echo the request, so the secret never reaches the panel.
function redact(msg: unknown, secret: string): string {
  const text = String(msg);
  return (secret ? text.split(secret).join("•••") : text).slice(0, 200);
}

function httpError(status: number, body: string): string {
  if (status === 401) return tr("The API key was rejected.");
  if (status === 402) return tr("This Plausible plan has no Stats API access.");
  if (status === 404) return tr("Plausible API not found. Check the API base URL.");
  if (status === 429) return tr("Plausible rate limit reached. Try again later.");
  try {
    const parsed = JSON.parse(body) as { error?: unknown };
    if (parsed.error) return redact(parsed.error, session.apiKey);
  } catch {
    // Ignore non-JSON error bodies.
  }
  return fill(tr("Plausible request failed: HTTP {status}"), { status });
}

async function query(body: Record<string, unknown>, signal: AbortSignal): Promise<QueryRow[]> {
  const endpoint = session.base ? parseSafeHttpURL(`${session.base}/api/v2/query`) : null;
  if (!endpoint) throw new Error(tr("Invalid API base URL."));
  let res: Response;
  try {
    res = await fetch(endpoint.toString(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ site_id: session.site, ...body }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw signal.reason ?? error;
    throw new Error(tr("Could not reach the server."));
  }
  let text: string;
  try {
    text = await res.text();
  } catch (error) {
    if (signal.aborted) throw signal.reason ?? error;
    throw new Error(tr("Could not reach the server."));
  }
  if (!res.ok) throw new Error(httpError(res.status, text));
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(tr("Invalid Plausible response."));
  }
  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray((data as { results?: unknown }).results)
  ) {
    throw new Error(tr("Invalid Plausible response."));
  }
  return (data as { results: QueryRow[] }).results;
}

const pad = (n: number): string => String(n).padStart(2, "0");

function day(ms: number, timeZone?: string): string {
  const w = wallParts(ms, timeZone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

// instant writes a zoned timestamp with its UTC offset, which Plausible reads as is.
function instant(ms: number, timeZone?: string): string {
  const w = wallParts(ms, timeZone);
  const offMin = Math.round(tzOffsetMs(ms, timeZone) / 60_000);
  const sign = offMin >= 0 ? "+" : "-";
  const a = Math.abs(offMin);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

// ranges: the span ending now, and the same span just before it. Days are
// calendar days in the host time zone; hours are zoned instants.
function ranges(
  sp: Span,
  from: number,
  now: Date,
  timeZone?: string,
): [[string, string], [string, string]] {
  const nowMs = now.getTime();
  if (sp.hours) {
    const len = nowMs - from;
    return [
      [instant(from, timeZone), instant(nowMs, timeZone)],
      [instant(from - len, timeZone), instant(from - 1000, timeZone)],
    ];
  }
  const w = wallParts(from, timeZone);
  const prevStart = new Date(Date.UTC(w.year, w.month - 1, w.day - sp.n));
  const prevEnd = new Date(Date.UTC(w.year, w.month - 1, w.day - 1));
  const fmtUtcDay = (d: Date): string =>
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  return [
    [day(from, timeZone), day(nowMs, timeZone)],
    [fmtUtcDay(prevStart), fmtUtcDay(prevEnd)],
  ];
}

function metric(value: unknown): number {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === "" ||
    !Number.isFinite(Number(value)) ||
    Number(value) < 0
  ) {
    throw new Error(tr("Invalid Plausible response."));
  }
  return Number(value);
}

function statsOf(rows: QueryRow[]): StatsSummary {
  const m = rows[0]?.metrics;
  // An aggregate always answers one row; anything else is a changed format.
  if (!Array.isArray(m) || m.length < METRICS.length) {
    throw new Error(tr("Invalid Plausible response."));
  }
  return {
    visitors: metric(m[0]),
    visits: metric(m[1]),
    pageviews: metric(m[2]),
    bounce_rate: metric(m[3]),
    visit_duration: metric(m[4]),
  };
}

async function liveCount(signal: AbortSignal): Promise<number> {
  const now = Date.now();
  const rows = await query(
    {
      metrics: ["visitors"],
      date_range: [instant(now - 5 * 60e3, $metrix.timeZone), instant(now, $metrix.timeZone)],
    },
    signal,
  );
  return metric(rows[0]?.metrics?.[0]);
}

const textValue = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const timeValue = (value: unknown): string | number | null =>
  typeof value === "string" || typeof value === "number" ? value : null;

async function top(
  dimension: string,
  metricName: string,
  range: [string, string],
  signal: AbortSignal,
): Promise<RankRow[]> {
  const rows = await query(
    {
      metrics: [metricName],
      date_range: range,
      dimensions: [dimension],
      order_by: [[metricName, "desc"]],
      pagination: { limit: 6 },
    },
    signal,
  );
  return rows.map((row) => ({
    x: textValue(row.dimensions?.[0]),
    y: metric(row.metrics?.[0]),
  }));
}

function patchSite(patch: Partial<SiteState>): void {
  site.value = { ...site.value, ...patch };
}

export const stale = (): boolean => loadedAt.value === 0 || Date.now() - loadedAt.value > 60e3;

function launch(task: Promise<void>): void {
  // UI handlers return immediately so the host can render the loading frame.
  void Promise.resolve(task).catch(() => {});
}

export function launchRefresh(): void {
  launch(refresh());
}

export function launchLiveRefresh(): void {
  launch(refreshLive());
}

// evaluateAlert notifies once when live visitors rise above the threshold,
// and again only after they have fallen back to it.
function evaluateAlert(n: number): void {
  const wantNotif = cfg.value.notifyEnabled;
  const wantNotch = !isLinux() && cfg.value.notchSpikeAlert && canNotchActivity.value;
  if (!wantNotif && !wantNotch) return;
  if (n <= cfg.value.notifyThreshold) {
    alertLatched = false;
    if (activeSpike.value) {
      activeSpike.value = null;
      $metrix.invalidate();
    }
    return;
  }
  if (alertLatched) return;
  alertLatched = true;
  if (wantNotif && typeof Notification === "function") {
    const body = fill(tr("Above {threshold} on {site}."), {
      threshold: cfg.value.notifyThreshold,
      site: session.site,
    });
    try {
      void new Notification(`Plausible · ${fill(tr("{n} online"), { n })}`, {
        body,
        tag: "live-visitors",
        silent: true,
      });
    } catch {
      // Ignore notification errors when host permission is unavailable.
    }
  }
  if (wantNotch) {
    activeSpike.value = {
      id: `spike-${Date.now()}`,
      live: n,
      topSource: site.value.sources?.[0]?.x || null,
      topPage: site.value.pages?.[0]?.x || null,
      expiresAt: Date.now() + 120_000,
    };
    $metrix.invalidate();
    if (cfg.value.notchSpikeExpand && canNotchSetState.value) {
      void $metrix.notch?.setState("expanded", { durationMs: 8000 }).catch(() => {});
    }
  }
}

async function hourlyVisitors(now: Date, signal: AbortSignal): Promise<number[]> {
  const [from, , hourBuckets] = spanWindow(SPANS[0], now, $metrix.timeZone);
  const [range] = ranges(SPANS[0], from, now, $metrix.timeZone);
  const rows = await query(
    { metrics: ["visitors"], date_range: range, dimensions: ["time:hour"] },
    signal,
  );
  return bucketize(
    rows.map((row) => ({ x: timeValue(row.dimensions?.[0]), y: row.metrics?.[0] })),
    hourBuckets,
    true,
    $metrix.timeZone,
  );
}

async function refreshHourly24h(): Promise<void> {
  if (!configured()) return;
  if (cfg.value.range === 0 && site.value.seriesAvailable && site.value.visitors.length >= 2) {
    sparkline24h.value = site.value.visitors;
    $metrix.invalidate();
    return;
  }
  if (hourlyController) hourlyController.abort();
  const ctl = new AbortController();
  hourlyController = ctl;
  const currentGen = gen;
  const timer = scheduleTimeout(() => ctl.abort(), 15_000);
  try {
    const hourly = await hourlyVisitors(new Date(), ctl.signal);
    if (currentGen !== gen || hourlyController !== ctl) return;
    sparkline24h.value = hourly;
    $metrix.invalidate();
  } catch {
    // Keep existing sparkline data when background 24h fetch fails.
  } finally {
    clearManagedTimeout(timer);
    if (hourlyController === ctl) hourlyController = null;
  }
}

export async function refresh(): Promise<void> {
  if (!configured()) return;
  abortRequests();
  const ctl = new AbortController();
  controller = ctl;
  const timer = scheduleTimeout(() => ctl.abort(new Error(tr("The request timed out."))), 15_000);
  const currentGen = ++gen;
  const sp = SPANS[cfg.value.range];
  const now = new Date();
  const [from, , bks] = spanWindow(sp, now, $metrix.timeZone);
  const [cur, prev] = ranges(sp, from, now, $metrix.timeZone);
  loading.value = 1;
  $metrix.invalidate();
  const sig = ctl.signal;
  const [curRes, prevRes, seriesRes, liveRes, pagesRes, sourcesRes, countriesRes] =
    await Promise.allSettled([
      query({ metrics: METRICS, date_range: cur }, sig).then(statsOf),
      query({ metrics: METRICS, date_range: prev }, sig).then(statsOf),
      query(
        {
          metrics: ["visitors", "pageviews"],
          date_range: cur,
          dimensions: [sp.hours ? "time:hour" : "time:day"],
        },
        sig,
      ),
      liveCount(sig),
      top("event:page", "pageviews", cur, sig),
      top("visit:source", "visitors", cur, sig),
      top("visit:country_name", "visitors", cur, sig),
    ]);
  const hourly =
    currentGen === gen && !sp.hours && canTrayContent.value && cfg.value.trayStyle === "sparkline"
      ? await hourlyVisitors(now, sig).catch(() => null)
      : null;
  clearManagedTimeout(timer);
  if (controller === ctl) controller = null;
  if (currentGen !== gen) return;

  const all = [curRes, prevRes, seriesRes, liveRes, pagesRes, sourcesRes, countriesRes];
  const failed = all.find((item): item is PromiseRejectedResult => item.status === "rejected");
  const prevSite = site.value;
  const reason = failed?.reason as { message?: unknown } | undefined;
  const next: Partial<SiteState> = {
    loaded: true,
    err: failed ? redact(reason?.message || failed.reason, session.apiKey) : "",
  };

  if (curRes.status === "fulfilled" && prevRes.status === "fulfilled") {
    next.cur = curRes.value;
    next.prev = prevRes.value;
    next.statsAvailable = true;
  }

  const nextBuckets = seriesRes.status === "fulfilled" ? bks : null;
  if (seriesRes.status === "fulfilled") {
    const rows = seriesRes.value;
    const pts = (k: number) =>
      rows.map((row) => ({ x: timeValue(row.dimensions?.[0]), y: row.metrics?.[k] }));
    next.visitors = bucketize(pts(0), bks, sp.hours, $metrix.timeZone);
    next.views = bucketize(pts(1), bks, sp.hours, $metrix.timeZone);
    next.seriesAvailable = true;
  }
  if (sp.hours) {
    if (seriesRes.status === "fulfilled" && next.visitors) {
      sparkline24h.value = next.visitors;
    }
  } else if (hourly) {
    sparkline24h.value = hourly;
  }

  if (liveRes.status === "fulfilled") next.live = liveRes.value;
  if (pagesRes.status === "fulfilled") next.pages = pagesRes.value;
  if (sourcesRes.status === "fulfilled") next.sources = sourcesRes.value;
  if (countriesRes.status === "fulfilled") next.countries = countriesRes.value;

  batch(() => {
    loading.value = 0;
    if (nextBuckets) buckets.value = nextBuckets;
    site.value = { ...prevSite, ...next };
    if (!failed) loadedAt.value = Date.now();
  });
  if (liveRes.status === "fulfilled") evaluateAlert(liveRes.value);
  $metrix.invalidate();
}

export async function refreshLive(): Promise<void> {
  if (!configured() || loading.value > 0) return;
  if (liveRequest) return liveRequest;
  const currentGen = gen;
  if (liveController) liveController.abort();
  const ctl = new AbortController();
  liveController = ctl;
  const timer = scheduleTimeout(() => ctl.abort(), 15_000);
  const task = (async () => {
    try {
      const n = await liveCount(ctl.signal);
      if (currentGen !== gen || ctl.signal.aborted) return;
      patchSite({ live: n });
      evaluateAlert(n);
      $metrix.invalidate();
    } catch {
      // Keep last known live count on background poll failure.
    }
  })();
  liveRequest = task;
  try {
    await task;
  } finally {
    clearManagedTimeout(timer);
    if (liveController === ctl) liveController = null;
    if (liveRequest === task) liveRequest = null;
  }
}

export function setRange(index: number): void {
  if (index < 0 || index >= SPANS.length || index === cfg.value.range) return;
  rangeCache.set(cfg.value.range, {
    site: site.value,
    buckets: buckets.value,
    loadedAt: loadedAt.value,
  });
  patchCfg({ range: index });
  const hit = rangeCache.get(index);
  gen++;
  abortRequests();
  batch(() => {
    loading.value = 0;
    site.value = hit ? hit.site : { ...emptySite(), live: site.value.live };
    buckets.value = hit ? hit.buckets : [];
    loadedAt.value = hit ? hit.loadedAt : 0;
  });
  if (stale()) launchRefresh();
  $metrix.invalidate();
}
