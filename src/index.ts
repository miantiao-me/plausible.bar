import { initLocale } from "./i18n.ts";
import type { MetrixEnv, MetrixEventPayload } from "./metrix.d.ts";
import {
  back,
  configured,
  initEndpoints,
  launchLiveRefresh,
  launchRefresh,
  loading,
  refresh,
  stale,
} from "./state.ts";
import { notchTree, panelTree, trayTree, widgetData, widgetSummary } from "./views.ts";

let liveTimer: ReturnType<typeof setInterval> | null = null;

export async function scheduled(env: MetrixEnv): Promise<void> {
  initEndpoints(env);
  if (liveTimer === null) {
    liveTimer = setInterval(() => {
      launchLiveRefresh();
    }, 60e3);
  }
  if (!env.reason || env.reason === "initial") await refresh();
  else launchRefresh();
}

export function render(env: MetrixEnv) {
  initEndpoints(env);
  // Every size summarizes the same data; derive it once per render.
  const data = widgetData();
  return {
    tray: trayTree(),
    panel: panelTree(),
    notch: notchTree(data),
    widget: {
      small: widgetSummary("small", data),
      medium: widgetSummary("medium", data),
      large: widgetSummary("large", data),
    },
  };
}

export async function event(name: string, payload?: MetrixEventPayload): Promise<void> {
  if (
    name === "system" &&
    payload?.type === "notification.click" &&
    payload.tag === "live-visitors"
  ) {
    back();
    await $metrix.panel?.open().catch(() => {});
    return;
  }
  if (name !== "lifecycle") return;
  if (payload?.type === "start") {
    await initLocale();
    return;
  }
  if (payload?.type === "expand" && configured() && stale() && loading.value === 0) {
    launchRefresh();
  }
}

export default { scheduled, render, event };
