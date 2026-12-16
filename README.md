English | [简体中文](README.zh-CN.md)

# Plausible for Metrix.Bar

Monitor website traffic, live visitors, trends, and top pages from [Plausible Cloud](https://plausible.io) or your self-hosted Plausible instance directly in [Metrix.Bar](https://metrix.bar/).

|                                                                                                                       Panel                                                                                                                       |                                                                                                                       Widget (Large)                                                                                                                       |                        Notch                        |
| :-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/overview-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/overview-light.webp" /><img alt="Plausible panel" src="docs/overview-light.webp" /></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/widget-dark.webp" /><source media="(prefers-color-scheme: light)" srcset="docs/widget-light.webp" /><img alt="Plausible large desktop widget" src="docs/widget-light.webp" /></picture> | <img alt="Plausible notch" src="docs/notch.webp" /> |

## What You Can Do

- **Watch live visitors in your menu bar and notch**: Keep an eye on online visitors from the last 5 minutes beside the Plausible mark (with an optional 24-hour sparkline in the menu bar), or expand the notch on macOS/Windows (hidden on Linux) for headline metrics and a trend chart.
- **Inspect website analytics without switching tabs**: Switch across `24H`, `7D`, `30D`, and `90D` (`Cmd/Ctrl+1`–`4`), compare visitors, visits, views, views per visit, bounce rate, and visit duration against the previous period, and browse top pages, sources, and countries. Pop out to a wide window or fullscreen for a two-column layout.
- **Get silent alerts and Notch spike pills**: Enable live visitor alerts and optional Notch traffic-spike alerts (with optional auto-expand) from the toolbar settings button to receive a quiet notification once when live visitors rise above your threshold. Click the alert to jump straight to your site overview.
- **Pin desktop widgets**: Add small, medium, or large widgets on macOS, Windows, or Linux that reuse the panel's selected range, live count, trend chart, and top pages.

## Install & Connect

1. Requires **Metrix.Bar 0.4.7+**. Download [plausible.bar](dist/plausible.bar?raw=1) and import it into [Metrix.Bar](https://metrix.bar/).
2. Open the dashboard settings in Metrix.Bar and enter:
   - **API Base URL**: `https://plausible.io` for Plausible Cloud, or your self-hosted instance origin (for example `https://stats.example.com`).
   - **Site ID**: The domain registered in Plausible (for example `example.com`).
   - **API Key**: A Stats API key created in [plausible.io/settings](https://plausible.io/settings) → API keys (stored securely in your OS Keychain).

## Settings

| Setting          | Default                | What it controls                                            |
| ---------------- | ---------------------- | ----------------------------------------------------------- |
| **API Base URL** | `https://plausible.io` | Plausible Cloud or self-hosted Plausible instance origin    |
| **Site ID**      | _Required_             | Domain registered in Plausible (e.g. `example.com`)         |
| **API Key**      | _Required_             | Plausible Stats API key stored securely in your OS Keychain |

## Privacy & Permissions

- **API key stays local**: Your Stats API key is stored in your OS Keychain, sent only to your configured API Base URL, and redacted from server error messages.
- **Network access**: Connects only to your configured **API Base URL** and loads version-pinned runtime libraries from `https://esm.sh`.
- **Notifications**: Sends optional silent system notifications when live visitors exceed your configured threshold.
- **Local preferences & links**: Remembers your selected time range and alert threshold locally, and opens your Plausible dashboard in your default browser on click.

## License

[Apache-2.0](LICENSE).
