---
name: rowt-ui-run-and-check
description:
  "Building, running and proving a change in rowt-ui (the dashboard for Local's link server): the
  build-time server address, what npm run dev does and does not do, why the build does not
  type-check (run npm run typecheck as well), how to prove a change (tests, CI and your own check),
  and the Docker image. Triggers: run
  rowt-ui, ROWT_API_ENDPOINT, build.js, typecheck, dev server, prove a dashboard change,
  .env baked into bundle, make test."
---

# Build, run and check rowt-ui

The goal is a screen change you have seen work against a real server. Commands are in
[AGENTS.md](../../AGENTS.md) and [docs/technical.md](../../docs/technical.md); this holds what they do
not make obvious.

## Build

- **`npm run build` is `node build.js`, and it is the only build that reads `.env`.** It bakes every
  key in `.env` into the bundle as `process.env.<KEY>` and stops without `ROWT_API_ENDPOINT`.
  `build:bundle`, `build:legacy`, `watch` and `build.sh` skip that step: their output has no server
  address, and the page shows the configuration error.
- **The server address is resolved in order:** build-time `process.env.ROWT_API_ENDPOINT` (baked in by
  `build.js`), then `window.ROWT_API_ENDPOINT`, `<meta name="rowt-api-endpoint">`, and
  `localStorage.getItem('rowt_api_endpoint')` (without throwing if `process` is undefined in the
  browser). Never put anything but the address and `NODE_ENV` in `.env`.
- **The build does not type-check** (esbuild strips types), so run `npm run typecheck` as well; it
  passes on `main` and must stay passing.
- `npm ci` is plain: no private packages, no token.

## Run

- `npm run dev` builds once and serves `dist/` on 8080 (`PORT = 8080` is fixed in `dev-server.js`,
  and a `PORT` variable is ignored, so a second run on the same machine collides); it does not
  watch. Stop it and run it again after a change. It needs a running rowt-server for anything beyond
  the login page: start a local one (rowt-server's docs, "Run it on your own computer") and set
  `ROWT_API_ENDPOINT=http://localhost:3000`. rowt-server allows any origin, so no proxy is needed.
- **Make no calls to Local's live link server** from a local build, including to look. A build whose
  `.env` points at the live address would send real sign-ins and edits there.
- Sign in with the admin email and password you gave the local server. Log in once per session: the
  server limits sign-ins to 5 a minute.

## Prove a change (small tests, CI, and your own check)

- `npm test` (Vitest, jsdom, 14 tests) covers the login screen, the config, the data transformers and
  the event emitter; CI runs it on every pull request. Add a test next to the file you change when
  it is a pure function or a screen you can mount in jsdom.

- A screen change: run it against a local server and use the screen. If you cannot open a browser,
  say so in the pull request rather than saying it works. What was proved so far without a browser: the
  service layer (`AuthService`, `ApiClient`) bundled with esbuild and run in Node with a stand-in
  `localStorage`; it covers sign-in, project and link calls, not the screens.
- Link create, edit and delete go straight to the server with the project's key and no token:
  prove them against the server with a project you made, and check the resulting link at
  `/<code>` on the server.
- A change to what the dashboard sends must be read against the server's controller for that route
  (`rowt-server/src/**/*.controller.ts`): the dashboard decides nothing about access.
- The Docker image: `docker build --build-arg ROWT_API_ENDPOINT=http://localhost:3000 -t rowt-ui .`
  then run it on port 3000; `/health` answers `healthy`. Each new container installs nginx from the
  internet on its first start.

## Checklist

- `.env` holds only the server address (local) and `NODE_ENV`; not committed.
- Build, `npm run typecheck` and `npm test` pass.
- Tried against a local rowt-server; the pull request says what was and was not tried in a browser.
