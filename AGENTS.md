# AGENTS.md

## Dependency upgrades

- Backend: `cargo-edit` is installed. Run `cargo upgrade --incompatible` in `adventskalender-backend` to raise the requirements in `Cargo.toml` to the latest versions, then `cargo update` for the lockfile.
- Frontend: keep `typescript` on 6.x. TypeScript 7 (the native Go port) lacks the JavaScript compiler API that typescript-eslint needs, so `npm run lint` breaks on it.

## Tests and commits

- The pre-commit hook runs the frontend lint, format check, `npm audit` and tests for every commit, backend-only commits included. A fresh checkout or worktree needs `npm ci` in `adventskalender-frontend` before its first commit.
- The format check runs Prettier over the whole `adventskalender-frontend` folder, untracked files included, so an unformatted scratch file there fails every commit. Keep scratch files outside it or format them.
- Backend tests start PostgreSQL through Testcontainers, so Docker must be running. Run them with `cargo test --no-fail-fast`. Several checkouts testing at once can cause `PortNotExposed` or pool connection errors; rerun the failing test target.
- Picks are only valid for December 1–24 of the current year. Build test dates with the current-year helpers in `adventskalender-backend/tests/common/mod.rs`, never with fixed years.

## Frontend design

- Colors come from the tokens in `adventskalender-frontend/src/index.css`: `:root` holds the light theme, `.dark` the dark theme, and `@theme inline` exposes them as Tailwind classes (`bg-card`, `text-gold-ink`, `border-border-subtle`, …). Components use these classes, never hex values or Tailwind palette colors, so both themes stay in sync.
- Fonts are bundled through the `@fontsource-variable` packages, since the CSP allows only `font-src 'self'`. `font-display` (Bricolage Grotesque) is for headings and numbers, `font-sans` (Instrument Sans) for everything else.

## Loomwork

- The board is project `XMAS`. Loomwork MCP tools take the project key as `project`, not `project_id`.
- In omp Eval, `tool.mcp__loomwork_*` returns a dict whose `text` field holds the JSON response.
