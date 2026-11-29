# Plausible Dashboard Design

Plausible monitors website traffic from [Plausible Cloud](https://plausible.io) or a self-hosted Plausible CE instance via the Plausible Stats API v2.

## Capabilities

- **Menu bar / tray**: Displays live visitors (last 5 minutes) beside the monochrome Plausible mark, with quick actions to open the panel or refresh.
- **Panel**: Switch between `24H`, `7D`, `30D`, and `90D` ranges (`Cmd/Ctrl+1`–`4`, `Cmd/Ctrl+R` to refresh, `Cmd/Ctrl+,` for settings, `Escape` to return); inspect visitors, visits, views, views per visit, bounce rate, and visit duration with period-over-period deltas; explore the visitors/views bar chart and top pages, sources, and countries.
- **Live visitor alerts**: Polls live visitors every 60 seconds and sends a silent system notification once when online visitors exceed a user-configured threshold (re-arming after visitors fall back to or below the threshold). Clicking the notification opens the panel directly to the site overview.
- **Dynamic Island / Notch**: Compact mode shows the Plausible mark and live visitor count; minimal mode shows the mark; expanded mode displays headline metrics (`Visitors`, `Visits`, `Views`) and the visitors bar chart.
- **System widgets**: Small, medium, and large widgets (including Windows-adapted layouts) reuse the panel's selected period, live visitor indicator, metrics, trend, and top pages without extra service requests.
- **Localization**: Follows `app.locale` (with `navigator.languages` fallback) in English, Simplified Chinese, Traditional Chinese, Japanese, and Korean.
