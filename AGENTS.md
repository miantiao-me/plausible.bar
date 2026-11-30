# Plausible for Metrix.Bar

## Development

```sh
pnpm install
pnpm check
pnpm test
pnpm build
```

- Use the Node.js and pnpm versions declared in `package.json`. The build writes the importable bundle to `dist/plausible.bar`.
- Validate `dist/plausible.bar` with Metrix.Bar before publishing. Track `dist/plausible.bar` in this project's Git repository with its source.
- Keep third-party runtime packages (`preact`, `@preact/signals`, `undom`) external to the Worker bundle via version-pinned `https://esm.sh/` URLs.

## Conventions

- Use English for default documentation and UI text. Keep `README.zh-CN.md` and localized UI text current.
- Keep `README.md` and `README.zh-CN.md` focused on end users (what the dashboard can do, previews, installation and setup, settings, privacy and permissions, and license). Keep development commands and internal implementation details in `AGENTS.md` and [DESIGN.md](DESIGN.md).
- Set `homepage` in both `build/plausible.bar.xml` and `package.json` to `https://github.com/miantiao-me/plausible.bar`, and keep the GitHub repository Website URL set to `https://metrix.bar`.
- For README preview screenshots in `docs/`, prioritize supported visible UI surfaces (panel, notch, large widget, and other visible UI such as `tray.content`), ordered by rendered area (`width × height`) descending. Render 2x lossless WebP images from isolated mock fixtures in both English and Simplified Chinese, using `<picture>` light/dark sources for theme-aware surfaces and a single dark image for `notch`.
- Keep the dashboard ID (`plausible`), settings keys (`baseURL`, `siteId`, `apiKey`), and `localStorage` keys (`plausible.cfg`) compatible with existing installs. See [DESIGN.md](DESIGN.md) for expected behavior.
- License project code under Apache-2.0 and retain `THIRD_PARTY_NOTICES.txt`.
