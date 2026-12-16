export interface Span {
  label: string;
  long: string;
  hours: boolean;
  n: number;
}

export interface SeriesPoint {
  x: string | number | null | undefined;
  y: unknown;
}

export const SPANS: readonly Span[] = [
  { label: "24H", long: "previous 24 hours", hours: true, n: 24 },
  { label: "7D", long: "previous 7 days", hours: false, n: 7 },
  { label: "30D", long: "previous 30 days", hours: false, n: 30 },
  { label: "90D", long: "previous 90 days", hours: false, n: 90 },
];

export function count(value: unknown): string {
  const v = Math.round(Number(value));
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const short = (x: number): string => {
    if (Math.abs(x) >= 100) return String(Math.floor(x));
    return (Math.floor(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
  };
  if (a < 1e4) return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (a < 1e6) return `${short(v / 1e3)}k`;
  if (a < 1e9) return `${short(v / 1e6)}M`;
  if (a < 1e12) return `${short(v / 1e9)}B`;
  if (a < 1e15) return `${short(v / 1e12)}T`;
  return v.toExponential(1);
}

export function percent(fraction: number): string {
  const p = Math.abs(fraction * 100);
  if (!Number.isFinite(p)) return "—";
  if (p >= 10000) return `${count(p)}%`;
  if (p >= 10 || p === 0) return `${Math.round(p)}%`;
  if (p >= 0.1) {
    const s = p.toFixed(1);
    return `${s.endsWith(".0") ? s.slice(0, -2) : s}%`;
  }
  return "<0.1%";
}

export function duration(sec: unknown): string {
  const s = Math.round(Number(sec) || 0);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

// change is how much cur grew from prev, as a fraction; ok is false when
// there was nothing before to compare with.
export function change(cur: number, prev: number): [number, boolean] {
  if (prev === 0 || Number.isNaN(prev)) return [0, false];
  return [(cur - prev) / prev, true];
}

export interface WallParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();

export function resolveTimeZone(timeZone?: string): string {
  const candidate = timeZone ?? (typeof $metrix !== "undefined" ? $metrix.timeZone : undefined);
  if (candidate) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: candidate });
      return candidate;
    } catch {
      // Fall back to runtime time zone on invalid IANA identifier.
    }
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function getZoneFormatter(tz: string): Intl.DateTimeFormat {
  let fmt = dtfCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    dtfCache.set(tz, fmt);
  }
  return fmt;
}

export function wallParts(ms: number, timeZone?: string): WallParts {
  const tz = resolveTimeZone(timeZone);
  const parts = getZoneFormatter(tz).formatToParts(new Date(ms));
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;
  for (const part of parts) {
    if (part.type === "year") year = Number(part.value);
    else if (part.type === "month") month = Number(part.value);
    else if (part.type === "day") day = Number(part.value);
    else if (part.type === "hour") hour = Number(part.value) % 24;
    else if (part.type === "minute") minute = Number(part.value);
    else if (part.type === "second") second = Number(part.value);
  }
  return { year, month, day, hour, minute, second };
}

export function tzOffsetMs(ms: number, timeZone?: string): number {
  const tz = resolveTimeZone(timeZone);
  const w = wallParts(ms, tz);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

function zonedToEpoch(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  timeZone?: string,
): number {
  const tz = resolveTimeZone(timeZone);
  const approx = Date.UTC(year, month - 1, day, hour, minute, second);
  const off1 = tzOffsetMs(approx, tz);
  const guess = approx - off1;
  const off2 = tzOffsetMs(guess, tz);
  return approx - off2;
}

function hourStartEpoch(ms: number, tz: string): number {
  const w = wallParts(ms, tz);
  return Math.floor(ms / 1000) * 1000 - (w.minute * 60 + w.second) * 1000;
}

export function spanWindow(sp: Span, now: Date, timeZone?: string): [number, number, Date[]] {
  const tz = resolveTimeZone(timeZone);
  const nowMs = now.getTime();
  const buckets: Date[] = [];
  if (sp.hours) {
    const curHour = hourStartEpoch(nowMs, tz);
    const from = curHour - (sp.n - 1) * 3_600_000;
    for (let i = 0; i < sp.n; i++) {
      buckets.push(new Date(from + i * 3_600_000));
    }
    return [from, nowMs, buckets];
  }
  const w = wallParts(nowMs, tz);
  for (let i = 0; i < sp.n; i++) {
    const cal = new Date(Date.UTC(w.year, w.month - 1, w.day - (sp.n - 1) + i));
    buckets.push(
      new Date(
        zonedToEpoch(cal.getUTCFullYear(), cal.getUTCMonth() + 1, cal.getUTCDate(), 0, 0, 0, tz),
      ),
    );
  }
  return [buckets[0]?.getTime() ?? nowMs, nowMs, buckets];
}

const EXPLICIT_TZ_RE = /(?:[zZ]|[+-]\d{2}:?\d{2})$/;
const WALL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseTime(raw: string | number | null | undefined, timeZone?: string): Date | null {
  if (raw == null) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? new Date(raw) : null;
  const s = String(raw).trim();
  if (!s) return null;
  if (EXPLICIT_TZ_RE.test(s)) {
    const parsed = new Date(s);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const wall = s.match(WALL_DATETIME_RE);
  if (wall) {
    return new Date(
      zonedToEpoch(+wall[1], +wall[2], +wall[3], +wall[4], +wall[5], +(wall[6] || 0), timeZone),
    );
  }
  const dateOnly = s.match(DATE_ONLY_RE);
  if (dateOnly)
    return new Date(zonedToEpoch(+dateOnly[1], +dateOnly[2], +dateOnly[3], 0, 0, 0, timeZone));
  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function bucketize(
  points: readonly SeriesPoint[] | null | undefined,
  buckets: readonly Date[],
  hours: boolean,
  timeZone?: string,
): number[] {
  const tz = resolveTimeZone(timeZone);
  const out = Array.from({ length: buckets.length }, () => 0);
  if (hours) {
    const byEpoch = new Map<number, number>();
    const byWall = new Map<string, number[]>();
    buckets.forEach((bucket, i) => {
      const ms = bucket.getTime();
      byEpoch.set(hourStartEpoch(ms, tz), i);
      const w = wallParts(ms, tz);
      const wk = `${w.year}-${w.month}-${w.day}-${w.hour}`;
      const slots = byWall.get(wk);
      if (slots) slots.push(i);
      else byWall.set(wk, [i]);
    });
    const wallSeen = new Map<string, number>();
    for (const point of points ?? []) {
      const val = Number(point.y) || 0;
      if (typeof point.x === "string") {
        const s = point.x.trim();
        const wall = !EXPLICIT_TZ_RE.test(s) ? s.match(WALL_DATETIME_RE) : null;
        if (wall) {
          const wk = `${+wall[1]}-${+wall[2]}-${+wall[3]}-${+wall[4]}`;
          const slots = byWall.get(wk);
          if (slots) {
            // Assign repeated wall-clock hours on DST fall-back days to successive physical buckets.
            const used = wallSeen.get(wk) ?? 0;
            const slot = slots[Math.min(used, slots.length - 1)];
            wallSeen.set(wk, used + 1);
            out[slot] += val;
            continue;
          }
        }
      }
      const time = parseTime(point.x, tz);
      if (!time) continue;
      const idx = byEpoch.get(hourStartEpoch(time.getTime(), tz));
      if (idx !== undefined) out[idx] += val;
    }
    return out;
  }
  const dayKey = (ms: number): string => {
    const w = wallParts(ms, tz);
    return `${w.year}-${w.month}-${w.day}`;
  };
  const byDay = new Map(buckets.map((bucket, i) => [dayKey(bucket.getTime()), i]));
  for (const point of points ?? []) {
    const time = parseTime(point.x, tz);
    if (!time) continue;
    const idx = byDay.get(dayKey(time.getTime()));
    if (idx !== undefined) out[idx] += Number(point.y) || 0;
  }
  return out;
}
