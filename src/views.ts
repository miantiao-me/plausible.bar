import { computed } from "@preact/signals";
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
  isWideWindow,
  launchRefresh,
  loading,
  notifyDraft,
  notifyError,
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

const K = {
  muted: "textMuted",
  faint: "textMuted",
  hover: "surfaceHover",
  press: "surfacePressed",
  up: "success",
  down: "danger",
  viewsBar: "accentSubtle",
  accent: "accent",
  text: "text",
} as const;

const GUT = 16;
const PANEL_W = 360;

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
  const icon = props.busy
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
    "Column",
    {
      width: 28,
      height: 28,
      center: true,
      radius: 7,
      label: props.label,
      tooltip: props.tip || props.label,
      cursor: "pointer",
      hover: { background: K.hover },
      pressed: { background: K.press },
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
    "Row",
    {
      padding: [4, 8],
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
    TX(props.label, { noWrap: true }),
  );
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
  if (!ok && props.cur === 0) return C("Row", { ...base, textColor: K.faint }, TX("—"));
  if (!ok) return C("Row", { ...base, textColor: K.faint }, TX(tr("new"), { noWrap: true }));
  if (Math.abs(fraction) < 0.005) return C("Row", { ...base, textColor: K.muted }, TX("0%"));
  const good = fraction > 0 !== Boolean(props.worse);
  return C(
    "Row",
    {
      ...base,
      textColor: good ? K.up : K.down,
      label: fill(tr(fraction > 0 ? "up {p}" : "down {p}"), { p: percent(fraction) }),
    },
    C(IconEl, { name: fraction > 0 ? ICON.up : ICON.down, size: 10 }),
    TX(percent(fraction), { noWrap: true }),
  );
}

interface LiveProps {
  n: number | null;
}

function Live(props: LiveProps) {
  if (props.n === null || props.n === undefined) return null;
  const n = props.n | 0;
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
    C("Box", { width: 6, height: 6, radius: 3, background: n > 0 ? K.up : K.faint }),
    TX(fill(tr("{n} online"), { n: count(n) }), {
      fontFeatures: "tnum",
      noWrap: true,
      textColor: n > 0 ? K.up : K.muted,
      fontWeight: n > 0 ? 500 : undefined,
    }),
  );
}

function rangeChanged(value: string): void {
  setRange(SPANS.findIndex((span) => span.label === value));
}

function Header() {
  const url = dashboardURL();
  return C(
    "Column",
    { gap: 0 },
    C(
      "Row",
      { padding: [12, 12, 8, GUT], gap: 4 },
      C("Segmented", {
        key: "range",
        options: SPANS.map((span) => span.label),
        value: SPANS[cfg.value.range].label,
        label: tr("Range"),
        onChange: rangeChanged,
      }),
      C("Spacer"),
      C(IconButton, {
        k: "refresh",
        name: ICON.refresh,
        label: tr("Refresh"),
        busy: loading.value > 0,
        onClick: launchRefresh,
      }),
      url
        ? C(IconButton, {
            k: "open",
            name: ICON.external,
            label: tr("Open in Plausible"),
            tip: url,
            onClick: () => $metrix.openURL(url),
          })
        : null,
      C(IconButton, {
        k: "settings",
        name: ICON.settings,
        label: tr("Settings"),
        onClick: showSettings,
      }),
    ),
    C("Divider"),
  );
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
      C("Button", { key: "retry", onClick: launchRefresh }, tr("Try again")),
      canOpenSettings.value
        ? C("Button", { key: "host-settings", onClick: openHostSettings }, tr("Open Settings"))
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
    { columns: 3, fillWidth: true, minWidth: 0, gapX: 12, gapY: 18 },
    cells.map((cell) =>
      C(
        "Column",
        { gap: 3, minWidth: 0, fillWidth: true, key: cell.label },
        TX(cell.label, {
          fontSize: 11,
          textColor: K.muted,
          singleLine: true,
          minWidth: 0,
          shrink: 1,
        }),
        !s.loaded
          ? [skeleton(48, 16, { margin: [2, 0] }), skeleton(28, 9)]
          : [
              TX(cell.value, {
                fontSize: 17,
                fontWeight: 600,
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

// detailChart: views behind in a translucent accent, visitors in front.
function DetailChart(props: { s: SiteState }) {
  const s = props.s;
  const bks = buckets.value;
  if (bks.length === 0 || s.views.length !== bks.length || s.visitors.length !== bks.length) {
    return C("Box", { height: 172, radius: 8, background: K.hover });
  }
  return C(
    "Column",
    { gap: 8 },
    C(
      "Row",
      { gap: 12, fontSize: 11, textColor: K.muted },
      legend(K.accent, tr("Visitors")),
      legend(K.viewsBar, tr("Views")),
      C("Spacer"),
    ),
    C("Chart", {
      type: "bar",
      xKind: "time",
      height: 150,
      fillWidth: true,
      minWidth: 0,
      hover: true,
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

interface BreakdownProps {
  k: string;
  title: string;
  unit: string;
  icon: string;
  rows: RankRow[] | null;
}

// Breakdown lists the top values of one kind, each over a bar as long as its share of the first.
function Breakdown(props: BreakdownProps) {
  const rows = props.rows;
  return C(
    "Column",
    { gap: 4, key: props.k },
    C(
      "Row",
      {
        gap: 6,
        alignItems: "center",
        fontSize: 12,
        fontWeight: 500,
        textColor: K.faint,
        padding: [0, 0, 2, 0],
      },
      C(IconEl, { name: props.icon, size: 13 }),
      TX(props.title, { grow: 1 }),
      TX(props.unit),
    ),
    rows === null
      ? [0, 1, 2].map((i) =>
          C("Row", { key: i, height: 26, alignItems: "center" }, skeleton(160 - i * 36, 10)),
        )
      : rows.length === 0
        ? TX("—", { fontSize: 12, textColor: K.faint, padding: [4, 8] })
        : rows.map((row, i) => {
            const topY = Math.max(Number(rows[0].y) || 0, 1);
            const share = Math.max(0, Math.min(100, ((Number(row.y) || 0) / topY) * 100));
            return C(
              "Box",
              { key: i, height: 26 },
              C("Box", {
                absolute: true,
                top: 0,
                bottom: 0,
                left: 0,
                widthPercent: share,
                radius: 5,
                background: K.accent,
                opacity: 0.1,
              }),
              C(
                "Row",
                { fill: true, padding: [0, 8], gap: 8, alignItems: "center", fontSize: 12 },
                TX(String(row.x || tr("Unknown")), {
                  singleLine: true,
                  minWidth: 0,
                  grow: 1,
                  shrink: 1,
                  tooltip: String(row.x),
                }),
                TX(count(row.y), { fontFeatures: "tnum", textColor: K.muted, noWrap: true }),
              ),
            );
          }),
  );
}

function SitePage() {
  const s = site.value;
  if (s.loaded && s.err && !s.statsAvailable && !s.seriesAvailable) {
    return [C(Header), C(Problem, { title: tr("Couldn't load stats"), detail: s.err })];
  }
  return [
    C(Header),
    C(
      "Scroll",
      {
        key: "detail",
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        padding: [14, GUT, GUT, GUT],
        gap: 18,
      },
      C(
        "Row",
        { gap: 8, alignItems: "center" },
        TX(sessionSite(), {
          fontSize: 17,
          fontWeight: 650,
          singleLine: true,
          minWidth: 0,
          shrink: 1,
        }),
        C("Spacer"),
        C(Live, { n: s.live }),
      ),
      s.err
        ? C(
            "Row",
            { gap: 6, alignItems: "center", fontSize: 12, textColor: K.muted },
            C(IconEl, { name: ICON.alert, size: 14, color: K.down }),
            TX(s.err, { grow: 1, shrink: 1, minWidth: 0 }),
          )
        : null,
      ...(isWideWindow.value
        ? [
            C(
              "Row",
              { gap: 20, alignItems: "start", fillWidth: true },
              C(
                "Column",
                { grow: 1, minWidth: 0, gap: 18 },
                !s.loaded || s.statsAvailable ? metricsGrid(s) : null,
                !s.loaded || s.seriesAvailable ? C(DetailChart, { s }) : null,
              ),
              C(
                "Column",
                { width: 280, shrink: 0, gap: 18 },
                C(Breakdown, {
                  k: "pages",
                  title: tr("Pages"),
                  unit: tr("Views"),
                  icon: ICON.page,
                  rows: s.pages,
                }),
                C(Breakdown, {
                  k: "sources",
                  title: tr("Sources"),
                  unit: tr("Visitors"),
                  icon: ICON.source,
                  rows: s.sources,
                }),
                C(Breakdown, {
                  k: "countries",
                  title: tr("Countries"),
                  unit: tr("Visitors"),
                  icon: ICON.globe,
                  rows: s.countries,
                }),
              ),
            ),
          ]
        : [
            !s.loaded || s.statsAvailable ? metricsGrid(s) : null,
            !s.loaded || s.seriesAvailable ? C(DetailChart, { s }) : null,
            C(Breakdown, {
              k: "pages",
              title: tr("Pages"),
              unit: tr("Views"),
              icon: ICON.page,
              rows: s.pages,
            }),
            C(Breakdown, {
              k: "sources",
              title: tr("Sources"),
              unit: tr("Visitors"),
              icon: ICON.source,
              rows: s.sources,
            }),
            C(Breakdown, {
              k: "countries",
              title: tr("Countries"),
              unit: tr("Visitors"),
              icon: ICON.globe,
              rows: s.countries,
            }),
          ]),
    ),
  ];
}

function Mark(props?: Record<string, unknown>) {
  return C(
    "Column",
    {
      width: 44,
      height: 44,
      radius: 11,
      background: K.accent,
      center: true,
      alignSelf: "start",
      ...props,
    },
    C(IconEl, { svg: BRAND, size: 26, color: "accentText" }),
  );
}

const section = (title: string, children: ComponentChildren[]) =>
  C(
    "Column",
    { gap: 10, shrink: 0, key: title },
    TX(title, { fontSize: 11, fontWeight: 500, textColor: K.faint }),
    ...children,
  );

function SettingsPage() {
  const connected = configured();
  return [
    connected
      ? C(
          "Row",
          { padding: [12, 12, 4, 8] },
          C(TextButton, { k: "back", label: sessionSite(), name: ICON.back, onClick: back }),
        )
      : null,
    C(
      "Scroll",
      {
        key: "settings",
        grow: 1,
        minHeight: 0,
        fillWidth: true,
        padding: [connected ? 4 : 28, GUT, GUT, GUT],
      },
      C(
        "Column",
        { gap: 20, shrink: 0, fillWidth: true, minWidth: 0 },
        C(
          "Column",
          { gap: 4 },
          connected
            ? TX(tr("Settings"), { fontSize: 17, fontWeight: 650 })
            : [
                C(Mark, { margin: [0, 0, 12, 0] }),
                TX(tr("Connect to Plausible"), { fontSize: 17, fontWeight: 650 }),
                TX(
                  tr(
                    "Add the API base URL, site ID and a Stats API key in this dashboard's inputs.",
                  ),
                  { fontSize: 12, textColor: K.muted, lineHeight: 1.4 },
                ),
                canOpenSettings.value
                  ? C(
                      "Row",
                      { margin: [8, 0, 0, 0] },
                      C(
                        "Button",
                        {
                          key: "open-host-settings",
                          variant: "primary",
                          onClick: openHostSettings,
                        },
                        TX(tr("Open Settings")),
                      ),
                    )
                  : null,
              ],
        ),
        canTrayContent.value
          ? section(tr("Menu Bar"), [
              C("Segmented", {
                key: "tray-style",
                items: [
                  { label: tr("Count only"), value: "count" },
                  { label: tr("Count + 24h sparkline"), value: "sparkline" },
                ],
                value: cfg.value.trayStyle,
                label: tr("Menu bar style"),
                alignSelf: "start",
                onChange: (v: string) =>
                  patchCfg({ trayStyle: v === "count" ? "count" : "sparkline" }),
              }),
            ])
          : null,
        section(tr("Notifications"), [
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            TX(tr("Live visitor alerts"), { grow: 1, shrink: 1, minWidth: 0 }),
            C("Switch", {
              key: "notify-enabled",
              label: tr("Notify once when live visitors rise above the threshold"),
              tooltip: tr("Notify once when live visitors rise above the threshold"),
              shrink: 0,
              value: cfg.value.notifyEnabled,
              onChange: (value: boolean) => patchCfg({ notifyEnabled: value }),
            }),
          ),
          canNotchActivity.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Notch spike alert"), { grow: 1, shrink: 1, minWidth: 0 }),
                C("Switch", {
                  key: "notch-spike-enabled",
                  label: tr("Show a Notch activity pill when live visitors exceed the threshold"),
                  shrink: 0,
                  value: cfg.value.notchSpikeAlert,
                  onChange: (value: boolean) => patchCfg({ notchSpikeAlert: value }),
                }),
              )
            : null,
          canNotchActivity.value && cfg.value.notchSpikeAlert && canNotchSetState.value
            ? C(
                "Row",
                { gap: 8, alignItems: "center" },
                TX(tr("Auto-expand Notch on spike"), { grow: 1, shrink: 1, minWidth: 0 }),
                C("Switch", {
                  key: "notch-spike-expand",
                  label: tr("Auto-expand Notch on spike"),
                  shrink: 0,
                  value: cfg.value.notchSpikeExpand,
                  onChange: (value: boolean) => patchCfg({ notchSpikeExpand: value }),
                }),
              )
            : null,
          C(
            "Row",
            { gap: 8, alignItems: "center" },
            TX(tr("Above"), { textColor: K.muted, shrink: 0 }),
            C("TextInput", {
              key: "notify-threshold",
              label: tr("Visitor threshold"),
              placeholder: "100",
              value: notifyDraft.value,
              grow: 1,
              shrink: 1,
              minWidth: 0,
              onChange: (value: string) => {
                notifyDraft.value = String(value);
                notifyError.value = "";
              },
              onSubmit: (value: string) => saveThreshold(value),
            }),
            C(
              "Button",
              { key: "notify-save", shrink: 0, onClick: () => saveThreshold() },
              tr("Save"),
            ),
          ),
          notifyError.value ? TX(notifyError.value, { fontSize: 12, textColor: K.down }) : null,
        ]),
      ),
    ),
  ];
}

function App() {
  return page.value === "site" && configured() ? C(SitePage) : C(SettingsPage);
}

export function panelTree(): TreeNode {
  const children = renderRootChildren(h(App, null));
  if (children.length === 0) {
    children.push({ type: "Text", props: { padding: 16 }, children: [tr("Loading Plausible…")] });
  }
  return {
    type: "Column",
    props: {
      fontSize: 13,
      textColor: K.text,
      preferredWidth: isWideWindow.value ? 760 : PANEL_W,
      fill: true,
      minWidth: 0,
      minHeight: 0,
      safeArea: true,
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
        "CmdOrCtrl+,": () => {
          if (configured()) showSettings();
        },
        Escape: () => {
          if (configured()) back();
        },
      },
    },
    children,
  };
}

export interface WidgetData {
  title: string;
  ready: boolean;
  message: string;
  metrics: MetricCell[];
  values: number[];
  chart: "bar" | "line";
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
  return widgetText(`${fraction > 0 ? "↑ " : "↓ "}${percent(Math.abs(fraction))}`, {
    fontSize: 11,
    fontWeight: 500,
    color: good ? "success" : "error",
  });
}

const widgetPrimary = (metric: MetricCell, label: string, size: number): TreeNode =>
  widgetNode(
    "Column",
    { gap: 2 },
    widgetText(metric.value, { fontSize: size, fontWeight: 700, maxLines: 1 }),
    widgetNode(
      "Row",
      { gap: 6, alignItems: "center" },
      widgetText(label, { fontSize: 11, color: "secondary", maxLines: 1 }),
      widgetDelta(metric),
    ),
  );

const widgetMetric = (metric: MetricCell): TreeNode =>
  widgetNode(
    "Column",
    { gap: 2 },
    widgetText(metric.label, { fontSize: 11, color: "secondary", maxLines: 1 }),
    widgetNode(
      "Row",
      { gap: 5, alignItems: "center" },
      widgetText(metric.value, { fontSize: 15, fontWeight: 600, maxLines: 1 }),
      widgetDelta(metric),
    ),
  );

const widgetLive = (n: number | null): TreeNode | null =>
  n !== null && Number.isFinite(n)
    ? widgetText(`● ${fill(tr("{n} online"), { n: count(n) })}`, {
        fontSize: 11,
        fontWeight: 500,
        color: n > 0 ? "success" : "secondary",
        maxLines: 1,
      })
    : null;

// Long ranges merge neighbouring buckets: a small chart cannot show more.
// Without a height the trend takes the space the card leaves over.
function widgetTrend(values: number[], type: "bar" | "line", height?: number): TreeNode | null {
  if (!values || values.length < 2) return null;
  const step = Math.ceil(values.length / 60);
  const points: number[] = [];
  for (let i = 0; i < values.length; i += step) {
    points.push(values.slice(i, i + step).reduce((a, b) => a + (b || 0), 0));
  }
  return widgetNode("Chart", {
    type,
    ...(height ? { height } : {}),
    series: [{ color: Math.max(...points) > 0 ? "accent" : "secondary", points }],
  });
}

const widgetRanks = (title: string, unit: string, rows: RankRow[]): TreeNode =>
  widgetNode(
    "Column",
    { gap: 7 },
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
          widgetText(count(row.y), { fontWeight: 600 }),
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
      ? tr("Open Plausible to configure your account.")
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
  const heading = widgetNode(
    "Row",
    { gap: 6, alignItems: "center" },
    widgetNode("Icon", { svg: BRAND, size: 14 }),
    widgetText(d.title, { fontSize: 13, fontWeight: 600, maxLines: 1 }),
    widgetNode("Spacer"),
    widgetText(SPANS[cfg.value.range].label, { fontSize: 11, fontWeight: 600, color: "secondary" }),
  );
  if (!d.ready) {
    return widgetNode(
      "Column",
      { gap: 0 },
      heading,
      widgetNode("Spacer"),
      widgetText(d.message, { color: "secondary", textAlign: "center" }),
      widgetNode("Spacer"),
    );
  }
  const [first, ...rest] = d.metrics;
  const label = d.label || first.label;
  const live = widgetLive(d.live);
  const metrics = (list: MetricCell[], cell: (m: MetricCell) => TreeNode) =>
    widgetNode(
      "Grid",
      { columns: windows ? Math.max(1, Math.min(3, list.length)) : 3, gap: 12 },
      list.map(cell),
    );
  if (windows && family === "small") {
    return widgetNode(
      "Column",
      { gap: 8 },
      heading,
      widgetNode(
        "Row",
        { gap: 12, alignItems: "center" },
        widgetNode("Column", { gap: 3, width: 112 }, widgetPrimary(first, label, 28), live),
        widgetTrend(d.values, d.chart),
      ),
    );
  }
  if (family === "small") {
    return widgetNode(
      "Column",
      { gap: 8 },
      heading,
      widgetNode("Column", { gap: 3 }, widgetPrimary(first, label, 30), live),
      widgetTrend(d.values, d.chart),
    );
  }
  if (family === "medium" && !windows) {
    return widgetNode(
      "Column",
      { gap: 10 },
      heading,
      widgetNode(
        "Row",
        { gap: 16, alignItems: "end" },
        widgetNode("Column", { gap: 3, width: 124 }, widgetPrimary(first, label, 30), live),
        widgetTrend(d.values, d.chart),
      ),
      metrics(rest.slice(0, 3), (m) =>
        widgetNode(
          "Column",
          { gap: 1 },
          widgetText(m.value, { fontSize: 13, fontWeight: 600, maxLines: 1 }),
          widgetText(m.label, { fontSize: 11, color: "secondary", maxLines: 1 }),
        ),
      ),
    );
  }
  return widgetNode(
    "Column",
    { gap: 12 },
    heading,
    widgetNode(
      "Row",
      { gap: 8, alignItems: "end" },
      widgetPrimary(first, label, 34),
      widgetNode("Spacer"),
      live,
    ),
    widgetTrend(d.values, d.chart),
    metrics(rest.slice(0, family === "medium" ? 3 : 6), widgetMetric),
    // A single row ranks nothing; the trend keeps its space instead.
    family === "large" && d.ranks && d.ranks.length > 1
      ? widgetNode(
          "Column",
          { gap: 10 },
          widgetNode("Divider"),
          widgetRanks(d.rankTitle, d.rankUnit, d.ranks),
        )
      : null,
  );
}

// The island shows live visitors; expanded, the widget's headline metrics and trend.
const notchText = (text: string | number, props: Record<string, unknown> = {}): TreeNode =>
  widgetNode("Text", { fontSize: 12, singleLine: true, ...props }, String(text));

const notchMark = (size: number): TreeNode =>
  widgetNode("Icon", { svg: BRAND, width: size, height: size, fontSize: size, textColor: "text" });

function notchExpanded(d: WidgetData, live: number | null): TreeNode {
  if (!d.ready) {
    return widgetNode(
      "Column",
      { padding: [16, 12], fillWidth: true, alignItems: "center" },
      notchText(d.message, { textColor: K.muted, textAlign: "center", singleLine: false }),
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
          "Row",
          {
            gap: 8,
            padding: [6, 10],
            radius: 8,
            background: K.hover,
            alignItems: "center",
            fillWidth: true,
            cursor: "pointer",
            onClick: () => {
              back();
              void $metrix.panel?.open().catch(() => {});
            },
          },
          notchText(tr("Traffic spike"), { fontSize: 11, fontWeight: 600, textColor: K.up }),
          notchText(fill(tr("{n} online"), { n: count(spike.live) }), {
            fontSize: 12,
            fontWeight: 600,
            grow: 1,
            minWidth: 0,
          }),
          spikeDetail ? notchText(spikeDetail, { fontSize: 11, textColor: K.muted }) : null,
        )
      : null,
    widgetNode(
      "Row",
      { gap: 8, alignItems: "center", fillWidth: true },
      notchText(d.title, { fontSize: 13, fontWeight: 600, grow: 1, minWidth: 0 }),
      live === null
        ? null
        : notchText(fill(tr("{n} online"), { n: count(live) }), {
            fontSize: 11,
            textColor: live > 0 ? K.up : K.muted,
          }),
      notchText(SPANS[cfg.value.range].label, { fontSize: 11, textColor: K.muted }),
    ),
    widgetNode(
      "Grid",
      { columns: 3, gapX: 12, gapY: 8, fillWidth: true },
      d.metrics
        .slice(0, 3)
        .map((m) =>
          widgetNode(
            "Column",
            { gap: 1, minWidth: 0 },
            notchText(m.value, { fontSize: 17, fontWeight: 650, fontFeatures: "tnum" }),
            notchText(m.label, { fontSize: 11, textColor: K.muted }),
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
          series: [
            {
              name: d.metrics[0].label,
              color: K.accent,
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
              textColor: live > 0 ? K.up : "text",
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
    props: { text: label, fontSize: 12, fontWeight: 600 },
    children: [],
  });
  if (showChart) {
    children.push({
      type: "Chart",
      props: {
        type: "area",
        width: 38,
        height: 16,
        strokeWidth: 1.5,
        series: [
          { name: "24h", points: series.map((y, x) => ({ x, y: Number.isFinite(y) ? y : 0 })) },
        ],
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
    menu: [
      { label: tr("Open Plausible"), onClick: () => $metrix.togglePanel() },
      { label: tr("Refresh"), onClick: launchRefresh },
    ],
  };
}
