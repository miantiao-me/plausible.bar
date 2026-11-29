import { batch, signal } from "@preact/signals";
import { bucketize, SPANS, spanWindow, type Span } from "./format.ts";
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
}

interface Session {
  key: string | null;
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
  const base: StoredConfig = { range: 0, notifyEnabled: false, notifyThreshold: 100 };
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
export const notifyDraft = signal(String(cfg.value.notifyThreshold));
export const notifyError = signal("");

export function patchCfg(patch: Partial<StoredConfig>): void {
  const old = cfg.value;
  const next: StoredConfig = { ...old, ...patch };
  if (old.notifyEnabled !== next.notifyEnabled || old.notifyThreshold !== next.notifyThreshold) {
    alertLatched = false;
  }
  cfg.value = next;
  saveCfg();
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

let session: Session = { key: null, base: "", site: "", apiKey: "" };
export const site = signal<SiteState>(emptySite());
export const page = signal<"site" | "settings">("settings");
export const loading = signal(0);
export const loadedAt = signal(0);
export const buckets = signal<Date[]>([]);
let gen = 0;
let controller: AbortController | null = null;
const rangeCache = new Map<number, RangeSnapshot>();

export const configured = (): boolean => Boolean(session.base && session.site && session.apiKey);
export const sessionSite = (): string => session.site;
export const dashboardURL = (): string =>
  configured() ? `${session.base}/${encodeURIComponent(session.site)}` : "";

export function showSettings(): void {
  page.value = "settings";
}

export function back(): void {
  page.value = "site";
}

export function initEndpoints(env?: MetrixEnv): void {
  const inputs = env?.inputs ?? {};
  const rawBase = inputs.baseURL;
  const rawSite = inputs.siteId;
  const base = (typeof rawBase === "string" ? rawBase : "").trim().replace(/\/+$/, "");
  const siteId = (typeof rawSite === "string" ? rawSite : "").trim();
  const apiKey = optionalSecret("apiKey").trim();
  const key = `${base}\n${siteId}\n${apiKey}`;
  if (key === session.key) return;
  session = { key, base, site: siteId, apiKey };
  gen++;
  if (controller) controller.abort();
  controller = null;
  rangeCache.clear();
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
  const res = await fetch(`${session.base}/api/v2/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ site_id: session.site, ...body }),
    signal,
  });
  const text = await res.text();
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
const day = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// instant writes a local time with its offset, which Plausible reads as is.
function instant(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const a = Math.abs(off);
  return `${day(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

// ranges: the span ending now, and the same span just before it. Days are
// the site's calendar days; hours are instants.
function ranges(sp: Span, from: number, now: Date): [[string, string], [string, string]] {
  if (sp.hours) {
    const len = now.getTime() - from;
    return [
      [instant(new Date(from)), instant(now)],
      [instant(new Date(from - len)), instant(new Date(from - 1000))],
    ];
  }
  const a = new Date(from);
  const b = new Date(from);
  a.setDate(a.getDate() - sp.n);
  b.setDate(b.getDate() - 1);
  return [
    [day(new Date(from)), day(now)],
    [day(a), day(b)],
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
  const now = new Date();
  const rows = await query(
    {
      metrics: ["visitors"],
      date_range: [instant(new Date(now.getTime() - 5 * 60e3)), instant(now)],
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
  if (!cfg.value.notifyEnabled) return;
  if (n <= cfg.value.notifyThreshold) {
    alertLatched = false;
    return;
  }
  if (alertLatched) return;
  alertLatched = true;
  if (typeof Notification !== "function") return;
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

export async function refresh(): Promise<void> {
  if (!configured()) return;
  if (controller) controller.abort();
  const ctl = new AbortController();
  controller = ctl;
  const timer = setTimeout(() => ctl.abort(new Error(tr("The request timed out."))), 15_000);
  const currentGen = ++gen;
  const sp = SPANS[cfg.value.range];
  const now = new Date();
  const [from, , bks] = spanWindow(sp, now);
  const [cur, prev] = ranges(sp, from, now);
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
  clearTimeout(timer);
  if (currentGen !== gen) return;
  controller = null;

  const all = [curRes, prevRes, seriesRes, liveRes, pagesRes, sourcesRes, countriesRes];
  const failed = all.find((item): item is PromiseRejectedResult => item.status === "rejected");
  const prevSite = site.value;
  const reason = failed?.reason as { message?: unknown } | undefined;
  const next: Partial<SiteState> = {
    loaded: true,
    err: failed ? String(reason?.message || failed.reason) : "",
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
    next.visitors = bucketize(pts(0), bks, sp.hours);
    next.views = bucketize(pts(1), bks, sp.hours);
    next.seriesAvailable = true;
  }

  if (liveRes.status === "fulfilled") next.live = liveRes.value;
  next.pages = pagesRes.status === "fulfilled" ? pagesRes.value : (prevSite.pages ?? []);
  next.sources = sourcesRes.status === "fulfilled" ? sourcesRes.value : (prevSite.sources ?? []);
  next.countries =
    countriesRes.status === "fulfilled" ? countriesRes.value : (prevSite.countries ?? []);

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
  const currentGen = gen;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const n = await liveCount(ctl.signal);
    if (currentGen !== gen) return;
    patchSite({ live: n });
    evaluateAlert(n);
    $metrix.invalidate();
  } catch {
    // Keep last known live count on background poll failure.
  } finally {
    clearTimeout(timer);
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
  if (controller) controller.abort();
  controller = null;
  batch(() => {
    loading.value = 0;
    site.value = hit ? hit.site : { ...emptySite(), live: site.value.live };
    buckets.value = hit ? hit.buckets : [];
    loadedAt.value = hit ? hit.loadedAt : 0;
  });
  if (stale()) launchRefresh();
  $metrix.invalidate();
}
