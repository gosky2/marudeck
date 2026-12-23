# Third-party licenses / 의존 라이선스

## Runtime (shipped, `npm ci --omit=dev`)

| Package | Version | License | Use |
|---|---|---|---|
| [ws](https://github.com/websockets/ws) | 8.23.4 | MIT | WebSocket server for live page updates |

Node.js built-ins only otherwise (`node:sqlite`, `node:http`, `node:crypto`, …). Node.js is MIT-licensed with bundled third-party components under their own licenses.

The web page and the site in `site/` load two font families from Google Fonts, Bricolage Grotesque and IBM Plex (both SIL Open Font License 1.1). They load no third-party scripts.

## Development only (not shipped)

| Package | Version | License |
|---|---|---|
| eslint | 10.17.0 | MIT |
| @eslint/js | 10.0.1 | MIT |
| globals | 17.15.1 | MIT |

Their transitive dependencies are listed in `package-lock.json`; regenerate a full list with `npx license-checker --summary` when they change.

## CI only

| Tool | License |
|---|---|
| [gitleaks](https://github.com/gitleaks/gitleaks) (via `gitleaks/gitleaks-action`) | MIT |
| GitHub Actions `actions/checkout`, `actions/setup-node` | MIT |

## External programs the hub expects on each machine (not bundled)

Claude Code (Anthropic, under its own terms), `curl`, `sh`, optionally `python3` and Docker.
