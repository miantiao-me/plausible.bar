# Plausible Dashboard Design

Use the Linear Precision layout in a 380 DIP solid flyout. The 50 DIP toolbar pairs the product mark with four keyboard-accessible period segments and 30 DIP actions. A 16 DIP inset frames the primary count, comparison and live status. Plot the actual hourly or daily buckets against a time axis and dashed grid. Reserve the chart and headline slots during loading.

Use [Plausible’s two logo gradient stops](https://github.com/plausible/analytics/blob/master/priv/static/images/ee/favicon.svg) for the chart and product mark (light `#4b38d8`, dark `#909cf7`). Keep the canvas neutral, with a one-pixel divider and 6 DIP corners on interactive rows. Re-evaluate colors when the system appearance changes.

Show visitors and views above the two-series chart. Switch between the three ranking tabs and Metrics without new requests. The bars compare counts with the first row. The API returns no per-row history. Select a row for its full name and exact count. The footer opens the configured website.

Use the product accent for keyboard focus, input carets, selections and enabled switches. A 34 × 20 DIP switch moves its 14 DIP thumb between two fixed positions. Settings use 26 DIP segments and 30 DIP fields and actions. Keep native keyboard handling, accessible names and error associations. Hover, press and disabled states preserve control geometry.

Square widgets stack the headline, trend and live count. Wide widgets place the trend beside the headline. Windows uses the wide layout for small cards and the square layout for medium cards. Large cards add metric comparisons and up to three ranked rows. Keep the original time buckets across all families.

Plausible monitors website traffic from [Plausible Cloud](https://plausible.io) or a self-hosted Plausible CE instance via the Plausible Stats API v2.

## Capabilities

- **Menu bar / tray**: Displays live visitors (last 5 minutes) beside the monochrome Plausible mark, with optional rich `tray.content` combining the count and a 24-hour trend sparkline, plus quick actions to open the panel or refresh.
- **Panel**: Switch between `24H`, `7D`, `30D`, and `90D` ranges (`Cmd/Ctrl+1`–`4`, `Cmd/Ctrl+R` to refresh, `Escape` to return; toolbar settings icon opens dashboard settings while `Cmd/Ctrl+,` stays reserved for host dashboard inputs) with two-column wide window / fullscreen layouts; inspect visitors, visits, views, views per visit, bounce rate, and visit duration with period-over-period deltas; explore the visitors/views bar chart and top pages, sources, and countries.
- **Live visitor alerts & Notch spike activity**: Polls live visitors every 60 seconds and triggers a silent notification and/or Notch spike activity pill (with optional auto-expand via `notch.setState`, hidden on Linux) once when online visitors exceed a user-configured threshold (re-arming after visitors fall back to or below the threshold). Clicking the notification or spike banner opens the panel directly to the site overview.
- **Notch**: Uses fixed dark-surface high-contrast colors on macOS and Windows (omitted on Linux); compact mode shows the Plausible mark and live visitor count; minimal mode shows the mark; expanded mode displays headline metrics (`Visitors`, `Visits`, `Views`) and the visitors bar chart.
- **System widgets**: Small, medium, and large widgets (including Windows-adapted layouts) reuse the panel's selected period, live visitor indicator, metrics, trend, and top pages without extra service requests.
- **Localization**: Follows `app.locale` (with `navigator.languages` fallback) in English, Simplified Chinese, Traditional Chinese, Japanese, and Korean.
