# Plausible for Metrix.Bar

- Run `pnpm install`, `pnpm check`, `pnpm test`, and `pnpm build` here with the Node.js and pnpm versions declared by this project.
- Validate `dist/plausible.bar` with Metrix.Bar before publishing. Track `dist/plausible.bar` in this project's Git repository with its source.
- Use English for default documentation and UI text. Keep `README.zh-CN.md` and localized UI text current.
- Keep the dashboard ID (`plausible`), settings keys (`baseURL`, `siteId`, `apiKey`), and `localStorage` keys (`plausible.cfg`) compatible with existing installs. See [DESIGN.md](DESIGN.md) for expected behavior.
- Keep third-party runtime packages (`preact`, `@preact/signals`, `undom`) external to the Worker bundle via version-pinned `https://esm.sh/` URLs.
- License project code under Apache-2.0 and retain `THIRD_PARTY_NOTICES.txt`.
