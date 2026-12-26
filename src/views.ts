import { computed, signal } from "@preact/signals";
import { h, type ComponentChildren } from "preact";
import { C, renderRootChildren, type TreeNode } from "./bridge.ts";
import { change, count, duration, percent, SPANS } from "./format.ts";
import { fill, tr } from "./i18n.ts";
import { BRAND, ICON } from "./icons.ts";
import {
  activeSpike,
  back,
  buckets,
  canNotchActivity,
  canNotchSetState,
  canOpenSettings,
  canTrayContent,
  canTrayContentIcon,
  cfg,
  configured,
  dashboardURL,
  isLinux,
  launchRefresh,
  loading,
  notifyDraft,
  notifyError,
  openExternalURL,
  openHostSettings,
  page,
  patchCfg,
  saveThreshold,
  sessionSite,
  setRange,
  showSettings,
  site,
  sparkline24h,
  type RankRow,
  type SiteState,
  type StatsSummary,
} from "./state.ts";

interface MediaQuery {
  matches: boolean;
  addEventListener?: (type: "change", handler: () => void) => void;
  removeEventListener?: (type: "change", handler: () => void) => void;
}

const dark = signal(false);
const reducedMotion = signal(false);
let appearanceQuery: MediaQuery | null = null;
let motionQuery: MediaQuery | null = null;
let onAppearanceChange: (() => void) | null = null;
let onMotionChange: (() => void) | null = null;

export function initViews(): void {
  const match = (globalThis as { matchMedia?: (query: string) => MediaQuery }).matchMedia;
  if (typeof match !== "function") return;
  if (!appearanceQuery) {
    appearanceQuery = match("(prefers-color-scheme: dark)");
    dark.value = Boolean(appearanceQuery?.matches);
    onAppearanceChange = () => {
      dark.value = Boolean(appearanceQuery?.matches);
      if (typeof $metrix !== "undefined") $metrix.invalidate();
    };
    appearanceQuery?.addEventListener?.("change", onAppearanceChange);
  }
  if (!motionQuery) {
    motionQuery = match("(prefers-reduced-motion: reduce)");
    reducedMotion.value = Boolean(motionQuery?.matches);
    onMotionChange = () => {
      reducedMotion.value = Boolean(motionQuery?.matches);
      if (typeof $metrix !== "undefined") $metrix.invalidate();
    };
    motionQuery?.addEventListener?.("change", onMotionChange);
  }
}

export function disposeViews(): void {
  if (appearanceQuery && onAppearanceChange) {
    appearanceQuery.removeEventListener?.("change", onAppearanceChange);
  }
  if (motionQuery && onMotionChange) {
    motionQuery.removeEventListener?.("change", onMotionChange);
  }
  appearanceQuery = null;
  motionQuery = null;
  onAppearanceChange = null;
  onMotionChange = null;
}

initViews();

const K = {
  get canvas() {
    return dark.value ? "#0b0b0c" : "#fafafa";
  },
  get surface() {
    return dark.value ? "#121214" : "#ffffff";
  },
  get line() {
    return dark.value ? "#29292e" : "#dfdfe6";
  },
  get muted() {
    return dark.value ? "#a1a1aa" : "#62626d";
  },
  get hover() {
    return dark.value ? "#ffffff14" : "#1b1b2112";
  },
  get press() {
    return dark.value ? "#ffffff26" : "#1b1b2122";
  },
  get up() {
    return dark.value ? "#62d7ad" : "#107255";
  },
  get down() {
    return dark.value ? "#ff8b80" : "#bb3430";
  },
  get accent() {
    return dark.value ? "#909cf7" : "#4b38d8";
  },
  get viewsBar() {
    return K.accent + "72";
  },
  get text() {
    return dark.value ? "#ededed" : "#1b1b21";
  },
} as const;

// Notch always renders on a fixed black hardware cutout regardless of host appearance.
const NOTCH = {
  text: "#ffffff",
  muted: "#a1a1aa",
  up: "#62d7ad",
  down: "#ff8b80",
  accent: "#909cf7",
  surface: "#ffffff14",
  hover: "#ffffff1f",
  press: "#ffffff33",
} as const;

const divider = () => C("Box", { height: 1, shrink: 0, background: K.line, fillWidth: true });
const verticalDivider = () =>
  C("Box", { width: 1, shrink: 0, background: K.line, fillHeight: true });
const digits = { fontFeatures: "tnum", singleLine: true };
const ellipsis = { singleLine: true, minWidth: 0, shrink: 1 };
const PRODUCT = "Plausible";

function yDomainOf(...lists: readonly (readonly number[])[]): [number, number] {
  let max = 0;
  for (const list of lists) {
    for (const v of list) {
      if (Number.isFinite(v) && v > max) max = v;
    }
  }
  return [0, Math.max(1, max) * 1.08];
}

const GUT = 16;
const PANEL_W = 380;
const WIDE_PANEL_W = 760;
const isWideWindow = signal(false);

export interface MetricCell {
  label: string;
  value: string;
  cur: number;
  prev: number;
  worse?: boolean;
}

const TX = (text: string | number, props?: Record<string, unknown>) =>
  C("Text", props ?? {}, String(text));

interface IconElProps {
  name?: string;
  svg?: string;
  size?: number;
  color?: string;
  label?: string;
  tip?: string;
}

function IconEl(props: IconElProps) {
  const size = props.size || 14;
  return C("Icon", {
    ...(props.name ? { name: props.name } : { svg: props.svg }),
    fontSize: size,
    width: size,
    height: size,
    shrink: 0,
    ...(props.color ? { textColor: props.color } : {}),
    label: props.label,
    tooltip: props.tip,
  });
}

const skeleton = (w: number, hgt: number, extra?: Record<string, unknown>) =>
  C("Box", { width: w, height: hgt, radius: 4, background: K.hover, ...extra });

interface IconButtonProps {
  k: string;
  name: string;
  label: string;
  tip?: string;
  busy?: boolean;
  onClick: () => void;
}

function IconButton(props: IconButtonProps) {
  const icon =
    props.busy && !reducedMotion.value
      ? C("Icon", {
          name: props.name,
          fontSize: 15,
          width: 15,
          height: 15,
          shrink: 0,
          textColor: K.muted,
          label: props.label,
          keyframes: {
            duration: 900,
            repeat: -1,
            ease: "linear",
            frames: [
              { at: 0, rotate: 0 },
              { at: 1, rotate: 360 },
            ],
          },
        })
      : C(IconEl, { name: props.name, size: 15, color: K.muted });
  return C(
    "ButtonBase",
    {
      focusRingColor: K.accent,
      width: 30,
      height: 30,
      center: true,
      radius: 6,
      label: props.label,
      tooltip: props.tip || props.label,
      disabled: !!props.busy,
      dimDisabled: false,
      disabledStyle: { opacity: 0.6 },
      cursor: props.busy ? "progress" : "pointer",
      hover: props.busy ? undefined : { background: K.hover },
      pressed: props.busy ? undefined : { background: K.press },
      onClick: props.onClick,
      key: props.k,
    },
    icon,
  );
}

interface TextButtonProps {
  k: string;
  name: string;
  label: string;
  onClick: () => void;
}

function TextButton(props: TextButtonProps) {
  return C(
    "ButtonBase",
    {
      focusRingColor: K.accent,
      height: 30,
      padding: [0, 8],
      shrink: 1,
      minWidth: 0,
      gap: 3,
      radius: 6,
      fontSize: 12,
      fontWeight: 500,
      alignItems: "center",
      textColor: K.muted,
      cursor: "pointer",
      hover: { background: K.hover, textColor: K.text },
      pressed: { background: K.press, textColor: K.text },
      label: props.label,
      onClick: props.onClick,
      key: props.k,
    },
    C(IconEl, { name: props.name, size: 14 }),
    TX(props.label, ellipsis),
  );
}

function actionButton(
  key: string,
  label: string,
  icon: string,
  onClick: () => void,
  { secondary = false, disabled = false } = {},
) {
  return C(
    "ButtonBase",
    {
      key,
      label,
      onClick,
      disabled,
      height: 30,
      padding: [0, 10],
      gap: 5,
      radius: 6,
      fontSize: 12,
      fontWeight: 500,
      background: secondary ? K.surface : K.text,
      textColor: secondary ? K.text : K.canvas,
      border: [1, secondary ? K.line : K.text],
      focusRingColor: K.accent,
      cursor: disabled ? "default" : "pointer",
      dimDisabled: false,
      disabledStyle: { opacity: 0.45 },
      hover: disabled ? undefined : secondary ? { background: K.hover } : { opacity: 0.88 },
      pressed: disabled ? undefined : secondary ? { background: K.press } : { opacity: 0.72 },
    },
    C(IconEl, { name: icon, size: 14 }),
    TX(label, { noWrap: true }),
  );
}

function retryButton(key = "retry") {
  return actionButton(key, tr("Try again"), ICON.refresh, launchRefresh, {
    disabled: loading.value > 0,
  });
}

interface DeltaProps {
  cur: number;
  prev: number;
  size?: number;
  worse?: boolean;
}

function Delta(props: DeltaProps) {
  const [fraction, ok] = change(props.cur, props.prev);
  const base = {
    gap: 1,
    alignItems: "center",
    fontSize: props.size || 11,
    fontWeight: 500,
    fontFeatures: "tnum",
  };
  if (!ok && props.cur === 0) return C("Row", { ...base, textColor: K.muted }, TX("—"));
  if (!ok) return C("Row", { ...base, textColor: K.muted }, TX(tr("new"), { noWrap: true }));
  if (Math.abs(fraction) < 0.005) return C("Row", { ...base, textColor: K.muted }, TX("0%"));
  const good = fraction > 0 !== Boolean(props.worse);
  return C(
    "Row",
    {
      ...base,
      textColor: good ? K.up : K.down,
      label: fill(tr(fraction > 0 ? "up {p}" : "down {p}"), { p: percent(fraction) }),
    },
    C(IconEl, { name: fraction > 0 ? ICON.up : ICON.down, size: props.size ?? 10 }),
    TX(percent(fraction), { noWrap: true }),
  );
}

interface LiveProps {
  n: number | null;
}

function Live(props: LiveProps) {
  if (props.n === null || props.n === undefined) return null;
  const n = Math.trunc(props.n);
  return C(
    "Row",
    {
      gap: 5,
      alignItems: "center",
      fontSize: 11,
      tooltip: fill(
        tr(n === 1 ? "{n} visitor in the last 5 minutes" : "{n} visitors in the last 5 minutes"),
        { n },
      ),
    },
    C("Box", { width: 6, height: 6, radius: 3, background: n > 0 ? K.up : K.muted }),
    TX(fill(tr("{n} online"), { n: count(n) }), {
      fontFeatures: "tnum",
      noWrap: true,
      textColor: K.muted,
      fontWeight: n > 0 ? 500 : undefined,
    }),
  );
}

function RangeControl() {
  return C(
    "SegmentedBase",
    { key: "range", value: cfg.value.range, label: tr("Range"), onChange: setRange },
    C(
      "Part",
      { name: "track", gap: 2, alignItems: "center" },
      SPANS.map(({ label }, index) =>
        C(
          "Part",
          {
            name: "segment",
            index,
            key: label,
            label,
            center: true,
            width: 38,
            height: 26,
            radius: 6,
            cursor: "pointer",
            background: index === cfg.value.range ? K.hover : undefined,
            textColor: index === cfg.value.range ? K.text : K.muted,
            focusRingColor: K.accent,
            hover: { background: K.hover },
            pressed: { background: K.press },
          },
          TX(label, { ...digits, fontSize: 12, fontWeight: 500 }),
        ),
      ),
    ),
  );
}

function Header() {
  return C(
    "Column",
    { shrink: 0, gap: 0 },
    C(
      "Row",
      { padding: [10, 12, 10, 14], gap: 6, background: K.surface, alignItems: "center" },
      C(IconEl, { svg: BRAND, size: 17, color: K.accent }),
      TX(PRODUCT, { ...ellipsis, fontWeight: 500 }),
      C("Spacer"),
      C(RangeControl),
      C(IconButton, {
        k: "refresh",
        name: ICON.refresh,
        label: tr("Refresh"),
        busy: loading.value > 0,
        onClick: launchRefresh,
      }),
      C(IconButton, {
        k: "settings",
        name: ICON.settings,
        label: tr("Settings"),
        onClick: showSettings,
      }),
    ),
    divider(),
  );
}

function Headline(props: {
  primary: MetricCell;
  secondary: MetricCell;
  live: number | null;
  pending: boolean;
  available: boolean;
}) {
  const { primary, secondary, live, pending, available } = props;
  const value =
    primary.cur >= 1e4 && primary.cur < 1e5
      ? String(Math.round(primary.cur)).replace(/(\d+)(\d{3})$/, "$1,$2")
      : primary.value;
  return C(
    "Column",
    { gap: 4, shrink: 0 },
    C(
      "Row",
      { height: 17, alignItems: "center", gap: 6 },
      TX(primary.label, { fontSize: 12, textColor: K.muted }),
      C("Spacer"),
      C(Live, { n: live }),
    ),
    C(
      "Row",
      { height: 44, gap: 8, alignItems: "center" },
      pending
        ? skeleton(96, 29)
        : TX(available ? value : "—", {
            ...digits,
            minWidth: 0,
            shrink: 1,
            fontSize: value.length > 7 ? 27 : 37,
            letterSpacing: -1,
            fontWeight: 500,
            tooltip: available && value !== String(primary.cur) ? String(primary.cur) : undefined,
          }),
      available ? C(Delta, { cur: primary.cur, prev: primary.prev, size: 12 }) : null,
      C("Spacer"),
      C(
        "Column",
        { alignItems: "end", gap: 2, shrink: 0 },
        TX(secondary.label, { fontSize: 11, textColor: K.muted }),
        pending
          ? skeleton(42, 13)
          : TX(available ? secondary.value : "—", {
              ...digits,
              fontWeight: 500,
              tooltip:
                available && secondary.value !== String(secondary.cur)
                  ? String(secondary.cur)
                  : undefined,
            }),
      ),
    ),
  );
}

function plot() {
  return {
    height: 126,
    fillWidth: true,
    minWidth: 0,
    xKind: "time",
    hover: true,
    appear: !reducedMotion.value,
    focusRingColor: K.accent,
    axes: { x: true, y: false },
    grid: true,
    gridStyle: "dashed",
    xTicks: SPANS[cfg.value.range].hours ? 5 : 3,
    yTicks: 3,
    theme: { gridColor: K.line, appearDuration: reducedMotion.value ? 0 : 200 },
  };
}

interface ProblemProps {
  title: string;
  detail: string;
}

function Problem(props: ProblemProps) {
  return C(
    "Column",
    { grow: 1, center: true, gap: 8, padding: [24, 32] },
    C(IconEl, { name: ICON.alert, size: 22, color: K.down }),
    TX(props.title, { fontSize: 14, fontWeight: 600, textAlign: "center" }),
    TX(props.detail, { fontSize: 12, textColor: K.muted, textAlign: "center", lineHeight: 1.35 }),
    C(
      "Row",
      { gap: 8, margin: [6, 0, 0, 0] },
      retryButton(),
      canOpenSettings()
        ? actionButton("host-settings", tr("Open Settings"), ICON.settings, openHostSettings, {
            secondary: true,
          })
        : null,
    ),
  );
}

const perVisit = (st: StatsSummary): number => (st.visits ? st.pageviews / st.visits : 0);
const bounce = (st: StatsSummary): number => (st.bounce_rate || 0) / 100;

function metricCells(s: SiteState): MetricCell[] {
  return [
    {
      label: tr("Visitors"),
      value: count(s.cur.visitors),
      cur: s.cur.visitors,
      prev: s.prev.visitors,
    },
    {
      label: tr("Visits"),
      value: count(s.cur.visits),
      cur: s.cur.visits,
      prev: s.prev.visits,
    },
    {
      label: tr("Views"),
      value: count(s.cur.pageviews),
      cur: s.cur.pageviews,
      prev: s.prev.pageviews,
    },
    {
      label: tr("Views per visit"),
      value: perVisit(s.cur).toFixed(1),
      cur: perVisit(s.cur),
      prev: perVisit(s.prev),
    },
    {
      label: tr("Bounce rate"),
      value: percent(bounce(s.cur)),
      cur: bounce(s.cur),
      prev: bounce(s.prev),
      worse: true,
    },
    {
      label: tr("Visit duration"),
      value: duration(s.cur.visit_duration),
      cur: s.cur.visit_duration,
      prev: s.prev.visit_duration,
    },
  ];
}

const siteMetrics = computed(() => metricCells(site.value));

function metricsGrid(s: SiteState) {
  const cells = siteMetrics.value;
  return C(
    "Grid",
    { columns: 3, fillWidth: true, minWidth: 0, gapX: 12, gapY: 12 },
    cells.map((cell, index) =>
      C(
        "Column",
        { gap: 2, minHeight: index < 3 ? 58 : 51, minWidth: 0, fillWidth: true, key: cell.label },
        TX(cell.label, {
          fontSize: 11,
          textColor: K.muted,
          singleLine: true,
          minWidth: 0,
          shrink: 1,
        }),
        !s.loaded
          ? [skeleton(48, index < 3 ? 21 : 15, { margin: [2, 0] }), skeleton(28, 9)]
          : [
              TX(cell.value, {
                fontSize: index < 3 ? 21 : 15,
                fontWeight: index < 3 ? 600 : 500,
                fontFeatures: "tnum",
                singleLine: true,
                minWidth: 0,
                letterSpacing: -0.2,
              }),
              C(Delta, { cur: cell.cur, prev: cell.prev, worse: cell.worse }),
            ],
      ),
    ),
  );
}

const legend = (color: string, label: string) =>
  C(
    "Row",
    { gap: 5, alignItems: "center" },
    C("Box", { width: 8, height: 8, radius: 2, background: color }),
    TX(label, { noWrap: true }),
  );

function DetailChart(props: { s: SiteState }) {
  const s = props.s;
  const bks = buckets.value;
  if (bks.length === 0 || s.views.length !== bks.length || s.visitors.length !== bks.length) {
    return C("Box", { height: 148, radius: 6, background: K.hover });
  }
  return C(
    "Column",
    { gap: 6 },
    C(
      "Row",
      { height: 16, gap: 12, fontSize: 11, textColor: K.muted },
      legend(K.accent, tr("Visitors")),
      legend(K.viewsBar, tr("Views")),
      C("Spacer"),
    ),
    C("Chart", {
      type: "bar",
      ...plot(),
      barGap: 0.22,
      barRadius: 1.5,
      yDomain: yDomainOf(s.views, s.visitors),
      label: tr(
        SPANS[cfg.value.range].hours ? "Visitors and views by hour" : "Visitors and views by day",
      ),
      series: [
        {
          name: tr("Views"),
          color: K.viewsBar,
          points: bks.map((bucket, index) => ({ x: bucket.getTime(), y: s.views[index] })),
        },
        {
          name: tr("Visitors"),
          color: K.accent,
          points: bks.map((bucket, index) => ({ x: bucket.getTime(), y: s.visitors[index] })),
        },
      ],
    }),
  );
}

const tab = signal(0);
const expandedRow = signal<string | null>(null);

function changeTab(index: number) {
  expandedRow.value = null;
  tab.value = index;
}

function Breakdown({ s }: { s: SiteState }) {
  const groups = [
    { title: tr("Pages"), unit: tr("Views"), icon: ICON.page, rows: s.pages },
    { title: tr("Sources"), unit: tr("Visitors"), icon: ICON.source, rows: s.sources },
    { title: tr("Countries"), unit: tr("Visitors"), icon: ICON.globe, rows: s.countries },
  ];
  const group = groups[tab.value];
  const rows = group?.rows;
  const top = Math.max(rows?.[0]?.y ?? 0, 1);
  const titles = [...groups.map((g) => g.title), tr("Metrics")];
  return C(
    "Column",
    { gap: 6, padding: [10, 8, 8, 8], minWidth: 0, grow: 1, minHeight: 0 },
    C(
      "Row",
      { padding: [0, 8, 0, 4], height: 28, gap: 4, alignItems: "center", shrink: 0 },
      C(
        "TabsBase",
        { key: "breakdowns", value: tab.value, onChange: changeTab },
        C(
          "Part",
          { name: "list", gap: 2 },
          titles.map((title, index) =>
            C(
              "Part",
              {
                name: "tab",
                index,
                key: index,
                label: title,
                height: 26,
                padding: [0, 7],
                radius: 6,
                center: true,
                cursor: "pointer",
                focusRingColor: K.accent,
                hover: { background: K.hover },
                pressed: { background: K.press },
                textColor: tab.value === index ? K.text : K.muted,
                background: tab.value === index ? K.hover : undefined,
              },
              TX(title, { fontSize: 12, fontWeight: 500, noWrap: true }),
            ),
          ),
        ),
      ),
      C("Spacer"),
      group ? TX(group.unit + " ↓", { ...ellipsis, fontSize: 11, textColor: K.muted }) : null,
    ),
    C(
      "Scroll",
      { key: "results-" + tab.value, gap: 0, grow: 1, minHeight: 0, fillWidth: true },
      !group
        ? C(
            "Column",
            { padding: 8 },
            !s.loaded || s.statsAvailable ? metricsGrid(s) : TX("—", { textColor: K.muted }),
          )
        : !rows
          ? s.loaded
            ? C(
                "Column",
                { padding: [16, 10], gap: 8, alignItems: "center" },
                TX(s.err || tr("Couldn't load stats"), {
                  fontSize: 12,
                  textColor: K.muted,
                  textAlign: "center",
                }),
                retryButton("retry-breakdown"),
              )
            : [0, 1, 2, 3].map((index) =>
                C(
                  "Row",
                  { key: index, height: 38, padding: [0, 10], gap: 8, alignItems: "center" },
                  skeleton(14, 14),
                  skeleton(142 - index * 22, 10),
                  C("Spacer"),
                  skeleton(48, 10),
                ),
              )
          : !rows.length
            ? TX(tr("Nothing in this range"), { fontSize: 12, textColor: K.muted, padding: 10 })
            : rows.map((row, index) => {
                const title = row.x || tr("Unknown");
                const rowKey = `${tab.value}-${index}-${title}`;
                const expanded = expandedRow.value === rowKey;
                const color = expanded || index === 0 ? K.accent : K.muted;
                return C(
                  "ButtonBase",
                  {
                    key: rowKey,
                    label: title + " · " + String(row.y),
                    tooltip: title + " · " + String(row.y),
                    focusRingColor: K.accent,
                    radius: 6,
                    cursor: "pointer",
                    minHeight: 38,
                    shrink: 0,
                    background: expanded ? K.hover : undefined,
                    hover: { background: K.hover },
                    pressed: { background: K.press },
                    onClick: () => {
                      expandedRow.value = expanded ? null : rowKey;
                    },
                  },
                  C(
                    "Row",
                    {
                      gap: 8,
                      alignItems: "center",
                      fillWidth: true,
                      minHeight: 38,
                      padding: [7, 10],
                    },
                    C(IconEl, { name: group.icon, size: 14, color }),
                    TX(title, { ...ellipsis, grow: 1, singleLine: !expanded }),
                    C(
                      "Box",
                      { width: 58, height: 4, radius: 2, background: K.line, shrink: 0 },
                      C("Box", {
                        height: 4,
                        radius: 2,
                        widthPercent: Math.max(0, Math.min(100, (row.y / top) * 100)),
                        background: color,
                      }),
                    ),
                    TX(expanded ? String(row.y) : count(row.y), {
                      ...digits,
                      fontSize: 12,
                      fontWeight: 500,
                      textAlign: "end",
                      minWidth: 56,
                    }),
                  ),
                );
              }),
    ),
  );
}

function Footer() {
  const url = dashboardURL();
  const title = sessionSite();
  return C(
    "Column",
    { shrink: 0, gap: 0 },
    divider(),
    C(
      "Row",
      {
        height: 42,
        gap: 6,
        padding: [0, GUT, 0, 10],
        alignItems: "center",
        fontSize: 11,
        textColor: K.muted,
      },
      url
        ? C(
            "ButtonBase",
            {
              key: "open",
              focusRingColor: K.accent,
              label: tr("Open in Plausible"),
              tooltip: url,
              cursor: "pointer",
              radius: 6,
              minWidth: 0,
              shrink: 1,
              padding: [5, 6],
              hover: { background: K.hover },
              pressed: { background: K.press },
              onClick: () => openExternalURL(url),
            },
            C(
              "Row",
              { gap: 4, minWidth: 0, shrink: 1, alignItems: "center" },
              TX(title, ellipsis),
              C(IconEl, { name: ICON.external, size: 12 }),
            ),
          )
        : TX(title, ellipsis),
      C("Spacer"),
      TX(tr("Range"), { noWrap: true }),
      TX($metrix.platform === "darwin" ? "⌘ 1–4" : "Ctrl 1–4", {
        ...digits,
        background: K.hover,
        padding: [3, 6],
        radius: 4,
      }),
    ),
  );
}

function SitePage() {
  const s = site.value;
  if (s.loaded && s.err && !s.statsAvailable && !s.seriesAvailable) {
    return [C(Header), C(Problem, { title: tr("Couldn't load stats"), detail: s.err })];
  }
  const cells = siteMetrics.value;
  const summary = C(
    "Column",
    {
      padding: [14, GUT, 12, GUT],
      gap: 10,
      shrink: 0,
      ...(isWideWindow.value ? { width: 360 } : {}),
    },
    C(Headline, {
      primary: cells[0],
      secondary: cells[2],
      pending: !s.loaded,
      available: s.statsAvailable,
      live: s.live,
    }),
    !s.loaded || s.seriesAvailable
      ? C(DetailChart, { s })
      : C("Box", { height: 148, center: true, radius: 6, background: K.hover }, retryButton()),
  );
  return [
    C(Header),
    s.err
      ? C(
          "Row",
          { padding: [6, GUT], gap: 6, alignItems: "center", fontSize: 12, textColor: K.muted },
          C(IconEl, { name: ICON.alert, size: 14, color: K.down }),
          TX(s.err, { grow: 1, minWidth: 0, shrink: 1 }),
          retryButton("retry-banner"),
        )
      : null,
    C(
      isWideWindow.value ? "Row" : "Column",
      { grow: 1, minHeight: 0, fillWidth: true, gap: 0 },
      summary,
      isWideWindow.value ? verticalDivider() : divider(),
      C(Breakdown, { s }),
    ),
    C(Footer),
  ];
}

function Mark(props?: Record<string, unknown>) {
  return C(
    "Column",
    {
      width: 44,
      height: 44,
      radius: 11,
      background: K.hover,
      center: true,
      alignSelf: "center",
      ...props,
    },
    C(IconEl, { svg: BRAND, size: 28, color: K.accent }),
  );
}

const section = (title: string, children: ComponentChildren[]) =>
  C(
    "Column",
    { gap: 10, shrink: 0, key: title },
    TX(title, { fontSize: 11, fontWeight: 500, textColor: K.muted }),
    ...children,
  );

function settingSwitch(props: {
  key: string;
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  // The 0.4.7 panel treats SwitchBase as a leaf. Keep the thumb above the track and let clicks pass through.
  return C(
    "Box",
    { width: 34, height: 20, shrink: 0 },
    C("SwitchBase", {
      ...props,
      fill: true,
      radius: 10,
      cursor: "pointer",
      focusRingColor: K.accent,
      background: props.value ? K.accent : dark.value ? "#686872" : "#868690",
      hover: { opacity: 0.86 },
      pressed: { opacity: 0.7 },
    }),
    C("Box", {
      absolute: true,
      ignoreInput: true,
      top: 3,
      left: props.value ? 17 : 3,
      width: 14,
      height: 14,
      radius: 7,
      background: props.value && dark.value ? K.canvas : "#ffffff",
    }),
  );
}

function settingSegments<T extends string>(props: {
  key: string;
  label: string;
  items: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const value = props.items.findIndex((item) => item.value === props.value);
  return C(
    "SegmentedBase",
    {
      key: props.key,
      label: props.label,
      value,
      alignSelf: "center",
      onChange: (index: number) => props.onChange(props.items[index].value),
    },
    C(
      "Part",
      { name: "track", padding: 2, gap: 2, radius: 8, background: K.hover },
      props.items.map((item, index) =>
        C(
          "Part",
          {
            name: "segment",
            key: item.value,
            index,
            label: item.label,
            height: 26,
            padding: [0, 10],
            radius: 6,
            cursor: "pointer",
            focusRingColor: K.accent,
            focusRingOffset: 0,
            background: index === value ? K.surface : undefined,
            textColor: index === value ? K.text : K.muted,
            hover: index === value ? { opacity: 0.86 } : { background: K.hover },
            pressed: { background: K.press },
          },
          TX(item.label, { textAlign: "center", fontSize: 12, fontWeight: 500, noWrap: true }),
        ),
      ),
    ),
  );
}

function SettingsPage() {
  if (!configured())
    return C(
      "Scroll",
      {
        key: "setup",
        shrink: 1,
        minHeight: 0,
        fillWidth: true,
        maxWidth: PANEL_W,
        padding: [GUT, GUT],
        gap: 6,
      },
      C(Mark, { margin: [0, 0, 6, 0] }),
      TX(tr("Connect to Plausible"), { textAlign: "center", fontSize: 17, fontWeight: 650 }),
      TX(tr("Add the API base URL, site ID and a Stats API key in this dashboard's inputs."), {
        textAlign: "center",
        fontSize: 12,
        textColor: K.muted,
        lineHeight: 1.4,
      }),
      canOpenSettings()
        ? C(
            "Row",
            { alignSelf: "center", margin: [8, 0, 0, 0] },
            actionButton(
              "open-host-settings",
              tr("Open Settings"),
              ICON.settings,
              openHostSettings,
            ),
          )
        : null,
    );
  return [
    C(
      "Row",
      { padding: [12, 12, 4, 8] },
      C(TextButton, { k: "back", label: sessionSite(), name: ICON.back, onClick: back }),
    ),
    C(
      "Scroll",
      {
        key: "settings",
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        padding: [4, GUT, GUT, GUT],
      },
      C(
        "Column",
        { gap: 20, shrink: 0, fillWidth: true, minWidth: 0 },
        C("Column", { gap: 4 }, TX(tr("Settings"), { fontSize: 17, fontWeight: 650 })),
        canTrayContent.value
          ? section(tr("Menu Bar"), [
              settingSegments({
                key: "tray-style",
                items: [
                  { label: tr("Count only"), value: "count" },
                  { label: tr("Count + 24h sparkline"), value: "sparkline" },
                ],
                value: cfg.value.trayStyle,
                label: tr("Menu bar style"),
                onChange: (trayStyle) => patchCfg({ trayStyle }),
              }),
            ])
          : null,
        section(tr("Notifications"), [
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            TX(tr("Live visitor alerts"), { grow: 1, shrink: 1, minWidth: 0 }),
            settingSwitch({
              key: "notify-enabled",
              label: tr("Notify once when live visitors rise above the threshold"),
              value: cfg.value.notifyEnabled,
              onChange: (value: boolean) => patchCfg({ notifyEnabled: value }),
            }),
          ),
          !isLinux() && canNotchActivity.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Notch spike alert"), { grow: 1, shrink: 1, minWidth: 0 }),
                settingSwitch({
                  key: "notch-spike-enabled",
                  label: tr("Show a Notch activity pill when live visitors exceed the threshold"),
                  value: cfg.value.notchSpikeAlert,
                  onChange: (value: boolean) => patchCfg({ notchSpikeAlert: value }),
                }),
              )
            : null,
          !isLinux() &&
          canNotchActivity.value &&
          cfg.value.notchSpikeAlert &&
          canNotchSetState.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Auto-expand Notch on spike"), { grow: 1, shrink: 1, minWidth: 0 }),
                settingSwitch({
                  key: "notch-spike-expand",
                  label: tr("Auto-expand Notch on spike"),
                  value: cfg.value.notchSpikeExpand,
                  onChange: (value: boolean) => patchCfg({ notchSpikeExpand: value }),
                }),
              )
            : null,
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            TX(tr("Above"), { textColor: K.muted, shrink: 0 }),
            C("TextInputBase", {
              height: 30,
              padding: [0, 9],
              radius: 6,
              fontSize: 13,
              fontFeatures: "tnum",
              textColor: K.text,
              background: K.surface,
              placeholderColor: K.muted,
              caretColor: K.accent,
              selectionColor: K.accent + "44",
              border: [1, notifyError.value ? K.down : K.line],
              invalid: !!notifyError.value,
              errorMessage: notifyError.value ? "threshold-error" : undefined,
              focusRingColor: notifyError.value ? K.down : K.accent,
              focused: { borderColor: notifyError.value ? K.down : K.accent },
              hover: { background: K.canvas },
              key: "notify-threshold",
              label: tr("Visitor threshold"),
              placeholder: "100",
              value: notifyDraft.value,
              grow: 1,
              shrink: 1,
              minWidth: 0,
              onChange: (value: string) => {
                notifyDraft.value = value;
                notifyError.value = "";
              },
              onSubmit: saveThreshold,
            }),
            actionButton("notify-save", tr("Save"), "ri:check-line", () => saveThreshold(), {
              disabled: notifyDraft.value === String(cfg.value.notifyThreshold),
            }),
          ),
          notifyError.value
            ? TX(notifyError.value, { key: "threshold-error", fontSize: 12, textColor: K.down })
            : null,
        ]),
      ),
    ),
  ];
}

function App() {
  return page.value === "site" && configured() ? C(SitePage) : C(SettingsPage);
}

export function panelTree(width = PANEL_W): TreeNode {
  isWideWindow.value = width >= WIDE_PANEL_W;
  const children = renderRootChildren(h(App, null));
  if (children.length === 0) {
    children.push({ type: "Text", props: { padding: 16 }, children: [tr("Loading Plausible…")] });
  }
  return {
    type: "Themed",
    props: {
      theme: dark.value ? "vantablack" : "white",
      background: K.canvas,
      fontSize: 13,
      textColor: K.text,
      preferredWidth: configured() && isWideWindow.value ? WIDE_PANEL_W : PANEL_W,
      preferredHeight: configured() ? 540 : 248,
      fill: true,
      minWidth: 0,
      minHeight: 0,
      gap: 0,
      shortcuts: {
        "CmdOrCtrl+R": () => {
          if (configured()) launchRefresh();
        },
        "CmdOrCtrl+1": () => {
          if (configured()) setRange(0);
        },
        "CmdOrCtrl+2": () => {
          if (configured()) setRange(1);
        },
        "CmdOrCtrl+3": () => {
          if (configured()) setRange(2);
        },
        "CmdOrCtrl+4": () => {
          if (configured()) setRange(3);
        },
        Escape: () => {
          if (configured()) back();
        },
      },
    },
    children: [
      {
        type: "Column",
        props: { safeArea: true, center: true, fill: true, minWidth: 0, minHeight: 0 },
        children: configured()
          ? [
              {
                type: "Column",
                props: {
                  fillWidth: true,
                  grow: 1,
                  minWidth: 0,
                  minHeight: 0,
                  maxWidth: page.value !== "settings" && isWideWindow.value ? 960 : 560,
                  maxHeight: 720,
                },
                children,
              },
            ]
          : children,
      },
    ],
  };
}

export interface WidgetData {
  title: string;
  ready: boolean;
  message: string;
  metrics: MetricCell[];
  values: number[];
  chart: "bar";
  live: number | null;
  ranks: RankRow[] | null;
  rankTitle: string;
  rankUnit: string;
  label?: string;
}

type WidgetChild = TreeNode | string | null | undefined | false | WidgetChild[];

function widgetNode(
  type: string,
  props: Record<string, unknown> = {},
  ...children: WidgetChild[]
): TreeNode {
  const flat: Array<TreeNode | string> = [];
  const push = (items: WidgetChild[]): void => {
    for (const item of items) {
      if (Array.isArray(item)) push(item);
      else if (item !== null && item !== undefined && item !== false) flat.push(item);
    }
  };
  push(children);
  return { type, props, children: flat };
}

const widgetText = (text: string | number, props: Record<string, unknown> = {}): TreeNode =>
  widgetNode("Text", { fontSize: 12, ...props }, String(text));

function widgetDelta(metric: MetricCell): TreeNode {
  const [fraction, comparable] = change(metric.cur, metric.prev);
  if (!comparable) {
    return widgetText(metric.cur === 0 ? "—" : tr("new"), { fontSize: 11, color: "secondary" });
  }
  if (Math.abs(fraction) < 0.005) return widgetText("0%", { fontSize: 11, color: "secondary" });
  const good = fraction > 0 !== Boolean(metric.worse);
  return widgetText(`${fraction > 0 ? "↑" : "↓"}${percent(Math.abs(fraction))}`, {
    maxLines: 1,
    fontSize: 11,
    fontWeight: 500,
    color: good ? "success" : "error",
  });
}

const widgetLive = (n: number | null): TreeNode | null =>
  n !== null && Number.isFinite(n)
    ? widgetText(`● ${fill(tr("{n} online"), { n: count(n) })}`, {
        fontSize: 11,
        fontWeight: 500,
        color: n > 0 ? "success" : "secondary",
        maxLines: 1,
      })
    : null;

function widgetTrend(d: WidgetData, height?: number): TreeNode {
  if (d.values.length < 2) return widgetNode("Box", { height: height ?? 30 });
  return widgetNode("Chart", {
    type: d.chart,
    ...(height ? { height } : {}),
    yDomain: yDomainOf(d.values),
    label: fill(tr("Visitors · {range}"), { range: tr(SPANS[cfg.value.range].long) }),
    series: [{ color: Math.max(...d.values) > 0 ? K.accent : "secondary", points: d.values }],
  });
}

const widgetRanks = (title: string, unit: string, rows: RankRow[]): TreeNode =>
  widgetNode(
    "Column",
    { gap: 10 },
    widgetNode(
      "Row",
      { gap: 6 },
      widgetText(title, { fontSize: 11, fontWeight: 600, color: "secondary" }),
      widgetNode("Spacer"),
      widgetText(unit, { fontSize: 11, color: "secondary" }),
    ),
    rows
      .slice(0, 3)
      .map((row) =>
        widgetNode(
          "Row",
          { gap: 8 },
          widgetText(row.x || "/", { maxLines: 1 }),
          widgetNode("Spacer"),
          widgetText(count(row.y), { fontWeight: 500, maxLines: 1 }),
        ),
      ),
  );

// The widget shows the panel's period, metrics, trend and top list.
export function widgetData(): WidgetData {
  const s = site.value;
  return {
    title: sessionSite() || "Plausible",
    ready: configured() && s.statsAvailable,
    message: !configured()
      ? tr("Set up your account in settings.")
      : s.err || tr("Loading statistics…"),
    metrics: siteMetrics.value,
    values: s.visitors,
    chart: "bar",
    live: s.live,
    ranks: s.pages,
    rankTitle: tr("Top pages"),
    rankUnit: tr("Views"),
  };
}

export function widgetSummary(family: "small" | "medium" | "large", d: WidgetData): TreeNode {
  const windows = $metrix.platform === "windows";
  const square = windows ? family === "medium" : family === "small";
  const compact = windows && family === "small";
  const large = family === "large";
  const caption = { fontSize: 11, color: "secondary", maxLines: 1 };
  const heading = widgetNode(
    "Row",
    { gap: 5, alignItems: "center" },
    widgetNode("Icon", { svg: BRAND, size: 15, color: K.accent }),
    widgetText(square || compact || !d.ready ? d.title : PRODUCT, {
      fontSize: 12,
      fontWeight: 600,
      maxLines: 1,
    }),
    !square && !compact && d.ready && d.title !== PRODUCT ? widgetText(d.title, caption) : null,
    widgetNode("Spacer"),
    !d.ready
      ? null
      : square || compact
        ? widgetText(SPANS[cfg.value.range].label, caption)
        : widgetLive(d.live),
  );
  if (!d.ready)
    return widgetNode(
      "Column",
      { gap: 0 },
      heading,
      widgetNode("Spacer"),
      widgetText(d.message, { color: "secondary", textAlign: "center" }),
      widgetNode("Spacer"),
    );
  const [first, ...rest] = d.metrics;
  const label = d.label || first.label;
  const main = widgetNode(
    "Column",
    { gap: 1, ...(square ? {} : { width: compact ? 122 : 134 }) },
    widgetText(square || compact ? label : label + " · " + SPANS[cfg.value.range].label, caption),
    widgetText(first.value, {
      fontSize: first.value.length > 7 ? 21 : large ? 30 : 26,
      fontWeight: 600,
      maxLines: 1,
    }),
    compact ? widgetLive(d.live) : square ? null : widgetDelta(first),
  );
  if (square)
    return widgetNode("Column", { gap: 5 }, heading, main, widgetTrend(d), widgetLive(d.live));
  const summary = widgetNode(
    "Row",
    { gap: 12, alignItems: "center" },
    main,
    widgetTrend(d, compact ? 48 : large ? 58 : 52),
  );
  if (compact) return widgetNode("Column", { gap: 7 }, heading, summary);
  const metrics = widgetNode(
    "Grid",
    { columns: 3, gap: 8 },
    (large ? rest : rest.slice(0, 3)).map((m) =>
      widgetNode(
        "Column",
        { gap: 1 },
        widgetText(m.label, caption),
        widgetNode(
          "Row",
          { gap: 4, alignItems: "center" },
          widgetText(m.value, { fontSize: large ? 14 : 13, fontWeight: 500, maxLines: 1 }),
          large ? widgetDelta(m) : null,
        ),
      ),
    ),
  );
  return widgetNode(
    "Column",
    { gap: 8 },
    heading,
    summary,
    metrics,
    large && d.ranks && d.ranks.length > 1
      ? [widgetNode("Divider"), widgetRanks(d.rankTitle, d.rankUnit, d.ranks)]
      : null,
  );
}

const notchText = (text: string | number, props: Record<string, unknown> = {}): TreeNode =>
  widgetNode(
    "Text",
    { fontSize: 12, singleLine: true, textColor: NOTCH.text, ...props },
    String(text),
  );

const notchMark = (size: number): TreeNode =>
  widgetNode("Icon", {
    svg: BRAND,
    width: size,
    height: size,
    fontSize: size,
    textColor: NOTCH.text,
  });

function notchExpanded(d: WidgetData, live: number | null): TreeNode {
  if (!d.ready) {
    return widgetNode(
      "Column",
      { padding: [16, 12], fillWidth: true, alignItems: "center" },
      notchText(d.message, { textColor: NOTCH.muted, textAlign: "center", singleLine: false }),
    );
  }
  const spike =
    activeSpike.value && activeSpike.value.expiresAt > Date.now() ? activeSpike.value : null;
  const spikeDetail = spike?.topSource || spike?.topPage;
  return widgetNode(
    "Column",
    { gap: 12, padding: [10, 14], fillWidth: true },
    spike
      ? widgetNode(
          "ButtonBase",
          {
            label: tr("Traffic spike") + " · " + fill(tr("{n} online"), { n: count(spike.live) }),
            gap: 8,
            padding: [6, 10],
            radius: 6,
            focusRingColor: NOTCH.accent,
            hover: { background: NOTCH.hover },
            pressed: { background: NOTCH.press },
            background: NOTCH.surface,
            alignItems: "center",
            fillWidth: true,
            cursor: "pointer",
            onClick: () => {
              back();
              void $metrix.panel?.open().catch(() => {});
            },
          },
          notchText(tr("Traffic spike"), { fontSize: 11, fontWeight: 600, textColor: NOTCH.up }),
          notchText(fill(tr("{n} online"), { n: count(spike.live) }), {
            fontSize: 12,
            fontWeight: 600,
            grow: 1,
            minWidth: 0,
            textColor: NOTCH.text,
          }),
          spikeDetail ? notchText(spikeDetail, { fontSize: 11, textColor: NOTCH.muted }) : null,
        )
      : null,
    widgetNode(
      "Row",
      { gap: 8, alignItems: "center", fillWidth: true },
      notchText(d.title, {
        fontSize: 13,
        fontWeight: 600,
        grow: 1,
        minWidth: 0,
        textColor: NOTCH.text,
      }),
      live === null
        ? null
        : notchText(fill(tr("{n} online"), { n: count(live) }), {
            fontSize: 11,
            textColor: live > 0 ? NOTCH.up : NOTCH.muted,
          }),
      notchText(SPANS[cfg.value.range].label, { fontSize: 11, textColor: NOTCH.muted }),
    ),
    widgetNode(
      "Grid",
      { columns: 3, gapX: 12, gapY: 8, fillWidth: true },
      d.metrics.slice(0, 3).map((m) =>
        widgetNode(
          "Column",
          { gap: 1, minWidth: 0 },
          notchText(m.value, {
            fontSize: 17,
            fontWeight: 650,
            fontFeatures: "tnum",
            textColor: NOTCH.text,
          }),
          notchText(m.label, { fontSize: 11, textColor: NOTCH.muted }),
        ),
      ),
    ),
    d.values && d.values.length > 1
      ? widgetNode("Chart", {
          type: d.chart,
          height: 56,
          fillWidth: true,
          axes: false,
          grid: false,
          hover: false,
          appear: false,
          yDomain: yDomainOf(d.values),
          label: fill(tr("Visitors · {range}"), { range: tr(SPANS[cfg.value.range].long) }),
          series: [
            {
              name: d.metrics[0].label,
              color: NOTCH.accent,
              points: d.values.map((y, x) => ({ x, y: y || 0 })),
            },
          ],
        })
      : null,
  );
}

export function notchTree(d: WidgetData) {
  const live = d.live !== null && Number.isFinite(d.live) ? d.live : null;
  const spike =
    canNotchActivity.value && activeSpike.value && activeSpike.value.expiresAt > Date.now()
      ? activeSpike.value
      : null;
  return {
    compact: {
      leading: notchMark(16),
      trailing:
        live === null
          ? null
          : notchText(count(live), {
              fontWeight: 650,
              fontFeatures: "tnum",
              textColor: live > 0 ? NOTCH.up : NOTCH.text,
            }),
    },
    minimal: notchMark(15),
    expanded: $metrix.outputs?.()?.notch === "expanded" ? notchExpanded(d, live) : undefined,
    ...(spike ? { activity: { id: spike.id, expiresAt: spike.expiresAt } } : {}),
  };
}

function trayContentNode(live: number): TreeNode | undefined {
  if (!canTrayContent.value || cfg.value.trayStyle !== "sparkline") return undefined;
  const series = sparkline24h.value;
  const label = count(live);
  const showIcon = canTrayContentIcon.value;
  const showChart = series.length >= 2;
  const textW = Math.max(16, label.length * 8 + 4);
  const width = Math.min(240, Math.max(24, (showIcon ? 18 : 0) + textW + (showChart ? 42 : 0) + 6));
  const children: TreeNode[] = [];
  if (showIcon) {
    children.push({
      type: "Icon",
      props: { svg: BRAND, fontSize: 13, width: 13, height: 13 },
      children: [],
    });
  }
  children.push({
    type: "Text",
    props: { text: label, fontSize: 12, fontWeight: 600, fontFeatures: "tnum" },
    children: [],
  });
  if (showChart) {
    const clean = series.map((y) => (Number.isFinite(y) ? y : 0));
    children.push({
      type: "Chart",
      props: {
        type: "area",
        width: 38,
        height: 16,
        strokeWidth: 1.5,
        yDomain: yDomainOf(clean),
        label: fill(tr("Visitors · {range}"), { range: tr(SPANS[0].long) }),
        series: [{ name: "24h", points: clean.map((y, x) => ({ x, y })) }],
      },
      children: [],
    });
  }
  return {
    type: "Row",
    props: { width, height: 22, gap: 4, alignItems: "center" },
    children,
  };
}

export function trayTree() {
  const live = site.value.live;
  const on = configured() && live !== null;
  const content = on ? trayContentNode(live) : undefined;
  return {
    icon: `data:image/svg+xml,${encodeURIComponent(BRAND)}`,
    iconTemplate: true,
    title: on ? count(live) : "",
    ...(content ? { content } : {}),
    tooltip: on
      ? fill(tr(live === 1 ? "{n} visitor online" : "{n} visitors online"), { n: count(live) })
      : "Plausible",
    error: site.value.err,
    hideDefaultRefresh: true,
    menu: [
      {
        id: "open-panel",
        icon: "ri:window-line",
        label: tr("Open Plausible"),
        onClick: () => $metrix.togglePanel(),
      },
      { id: "refresh", icon: "ri:refresh-line", label: tr("Refresh"), onClick: launchRefresh },
    ],
  };
}
