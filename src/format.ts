export interface Span {
  label: string;
  hours: boolean;
  n: number;
}

export interface SeriesPoint {
  x: string | number | null | undefined;
  y: unknown;
}

export const SPANS: readonly Span[] = [
  { label: "24H", hours: true, n: 24 },
  { label: "7D", hours: false, n: 7 },
  { label: "30D", hours: false, n: 30 },
  { label: "90D", hours: false, n: 90 },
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

export function spanWindow(sp: Span, now: Date): [number, number, Date[]] {
  const from = new Date(now);
  const buckets: Date[] = [];
  if (sp.hours) {
    from.setMinutes(0, 0, 0);
    from.setHours(from.getHours() - (sp.n - 1));
  } else {
    from.setHours(0, 0, 0, 0);
    from.setDate(from.getDate() - (sp.n - 1));
  }
  for (let i = 0; i < sp.n; i++) {
    const bucket = new Date(from);
    if (sp.hours) bucket.setHours(from.getHours() + i);
    else bucket.setDate(from.getDate() + i);
    buckets.push(bucket);
  }
  return [from.getTime(), now.getTime(), buckets];
}

export function parseTime(raw: string | number | null | undefined): Date | null {
  if (raw == null) return null;
  if (typeof raw === "number") return new Date(raw);
  const s = String(raw).trim();
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && (s.includes("T") || s.includes("Z"))) return parsed;
  const wall = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (wall) {
    return new Date(+wall[1], +wall[2] - 1, +wall[3], +wall[4], +wall[5], +(wall[6] || 0));
  }
  const dateOnly = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return new Date(+dateOnly[1], +dateOnly[2] - 1, +dateOnly[3]);
  return null;
}

export function bucketize(
  points: readonly SeriesPoint[] | null | undefined,
  buckets: readonly Date[],
  hours: boolean,
): number[] {
  const out = Array.from({ length: buckets.length }, () => 0);
  const key = (d: Date): string =>
    hours
      ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`
      : `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const idx = new Map(buckets.map((bucket, i) => [key(bucket), i]));
  for (const point of points ?? []) {
    const time = parseTime(point.x);
    if (!time) continue;
    const i = idx.get(key(time));
    if (i !== undefined) out[i] += Number(point.y) || 0;
  }
  return out;
}
