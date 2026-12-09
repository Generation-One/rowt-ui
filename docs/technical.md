# Rowt UI: technical guide

The commands below were run on 8 December 2026 against `main` at `66f0d4e`, on Linux (Ubuntu, Node
22.23, Docker 28) and on Ubuntu under WSL2 (Node 20.20). The "Install, build and check" table below is from the Node 26 upgrade of 9
December. On 9 December the type check and build were
re-run on `8921b42` (same results) and the dashboard's service layer was run in Node against a local
rowt-server ([data-paths.md](data-paths.md)). The refused-refresh and missing-address behaviours
below were re-run on the same commit. What was not run is marked **not run**.

**Read next:** [key-files.md](key-files.md) (about twenty files, grouped by job),
[data-paths.md](data-paths.md) (sign-in, projects and keys, links, `.well-known` files, with the
function behind each step), and the skills in [../dev-skills/](../dev-skills/).

## How it fits

The dashboard talks to one server, rowt-server, and nothing else. **Called by:** staff in a browser;
nothing else calls it, and nothing in it is called from outside (it serves static files).
**It calls:** rowt-server's `/auth/*`, `/projects/*`, `/link/*`, `/users/currentUser` and
`/well-known/*` routes, through `rowt-console-sdk` (axios, with the token from `localStorage`) and
three plain `fetch` calls for link create, edit and delete (with the project's API key in the body and
no token). **Stores:** only the two tokens, in the browser's `localStorage`; no cookies, no server-side
state of its own. **Does not call:** Radiate, Platform Core, Zitadel, the hubs or the apps. The links
it manages are read by the Local apps and built by the hubs: see
[rowt-server's data-paths](https://github.com/Generation-One/rowt-server/blob/main/docs/data-paths.md).

## Stack

Plain TypeScript and DOM code, no UI framework. Bundled by esbuild into one ES module
(`dist/main.js`, about 340 KB). Server calls go through `rowt-console-sdk` 0.0.1 (from npm, a small
client for the Rowt API) plus some direct `fetch` calls. QR codes with `qrcode`. TypeScript 7 (type
check only: esbuild strips the types), Vitest 5 with jsdom for the tests; no linter.

## Layout

| Path | What is there |
|---|---|
| `index.html` | The page shell: loading, login, dashboard and modal containers; loads `public/dashboard.css` and `main.js` |
| `src/main.ts`, `src/app.ts` | Start-up: checks the configuration, restores the session, switches between login and dashboard |
| `src/config/app-config.ts` | Where the server address comes from (see Configuration); `ConfigLoader.validateApiEndpoint` in it has no caller |
| `src/services/rowt-sdk-service.ts` | Wraps `rowt-console-sdk`: sign-in, projects, links, `.well-known` files |
| `src/services/api-client.ts` | The calls the screens use; link create, edit and delete go straight to `/link` with the project's API key |
| `src/services/auth-service.ts` | Signed-in state; tokens are kept in the browser's `localStorage` by the SDK |
| `src/components/` | Screens: login, dashboard (tabs Overview, Projects, Links, Well-Known), project manager, link list and form, QR code modal, well-known editor, configuration error. `link-manager.ts` (369 lines) is an older screen that nothing imports; the live one is `link-manager-component.ts` |
| `src/types/`, `src/utils/` | Types; DOM helpers, data formatting, short-URL building |
| `public/` | `dashboard.css`, favicon (copied into `dist/public`) |
| `build.js` | The build (see below) |
| `dev-server.js` | Builds, then serves `dist/` on port 8080 (fixed in the file: `PORT` is ignored, so a second copy on the same machine fails) |
| `Dockerfile`, `docker-entrypoint.sh`, `nginx.conf`, `docker-compose*.yml`, `Makefile`, `docker-build.sh`, `validate-docker.js` | The container build and helpers |
| `build.sh`, `serve-local.js`, `test-custom-shortcode.html`, `assets/` | Old helpers, not used by the build (see Old files) |
| `docs/archive/` | The previous README, API notes and Docker guide, kept as they were (the old README with only its licence line changed); some are out of date |

## Configuration

One setting: **`ROWT_API_ENDPOINT`**, the rowt-server base address (for example
`http://localhost:3000`). It is read **at build time**: `build.js` reads `.env` in the repo root and
bakes every key in it into the bundle (`process.env.<KEY>` through esbuild `--define`). Changing the
server means rebuilding. `NODE_ENV=development` adds console logging.

**The address can only come from the build.** `ConfigLoader.getApiEndpoint`
(`src/config/app-config.ts:63`) reads `process.env.ROWT_API_ENDPOINT` first, and its later check of
`window.ROWT_API_ENDPOINT` (which `index.html` also fills from a `<meta name="rowt-api-endpoint">`
tag) is never reached in a browser: in a bundle built without the define, `process` does not exist,
so that line throws `ReferenceError: process is not defined` and the page shows a configuration
error. **Ran:** the function built without the define and run with no `process`: that error; built
with the define: the baked address. The configuration error screen offers to save an address in
`localStorage`, but nothing reads it back, so it does not help.

`.env` is git-ignored; `.env.example` is the template. Every key in `.env` ends up readable in the
public bundle, so never put anything secret there.

Short links shown in the dashboard (and their QR codes) are built as
`<ROWT_API_ENDPOINT>/<code>`, so the address must be the public one the links should carry.

## Install, build and check

Needs Node 26 (`.nvmrc`; the image uses it too) and npm. No private packages.

```sh
npm ci
cp .env.example .env          # then set ROWT_API_ENDPOINT
npm run build                 # node build.js -> dist/ (index.html, main.js, public/)
npm run typecheck             # tsc --noEmit
npm test                      # Vitest
```

| Command | Result on 9 Dec 2026 (Node 26.15.0) |
|---|---|
| `npm ci` | passes (59 packages, a few seconds; npm reports known vulnerabilities) |
| `npm run build` | passes (under a second); fails with a clear message if `.env` has no `ROWT_API_ENDPOINT` |
| `npm run typecheck` | passes (TypeScript 7.0.2). The one error `main` had (`WellKnownComponent`'s `showError`, `showSuccess` and `setLoading` were private where `BaseComponent` has them protected) is fixed. The build still does not type-check |
| `npm test` | **passes: 4 files, 14 tests** (about 1 s) |

The tests are small: the login screen (fields, empty and bad input, success, a refused sign-in), the
server-address config, the data transformers and the event emitter. They do not call a server.
CI (`.github/workflows/ci.yml`, GitHub-hosted) runs install, type check, tests and the build on
every pull request and on `main`. Say in a pull request how you checked a change to a screen (in
the running dashboard, against a local rowt-server).

## Run it on your own computer

1. Run [rowt-server](https://github.com/Generation-One/rowt-server) locally (its
   `docs/technical.md`, "Run it on your own computer"); say it listens on `http://localhost:3000`.
2. In this repo:
   ```sh
   npm ci
   printf 'ROWT_API_ENDPOINT=http://localhost:3000\nNODE_ENV=development\n' > .env
   npm run dev                   # builds, then serves dist/ on http://localhost:8080
   ```
3. Open `http://localhost:8080` and sign in with the server's admin email and password.

Checked on 8 Dec 2026: `npm run dev` built and served the page, `main.js` and the stylesheet on
port 8080 (status 200), and the bundle carried the configured address. **Not run:** signing in and
using the screens in a browser. `dev-server.js` does not watch files: stop it and run it again after
a change (`npm run dev:watch` also exists but runs a watcher and a server together in one shell).

The server must allow the dashboard's origin; rowt-server allows any origin.

Local's shared local setup ([local-platform](https://github.com/Generation-One/local-platform),
`./lp`) lists this repo but cannot run it yet (its UI runner expects a Vite app).

## Build the image, and deploy

```sh
docker build --build-arg ROWT_API_ENDPOINT=https://<rowt-server address> -t rowt-ui .
docker run -d -p 3000:80 rowt-ui
```

Checked: builds and serves the dashboard on port 80, with `/health` answering `healthy`. The build
fails on purpose without `ROWT_API_ENDPOINT`. With `BUILD_MODE=production` (the default) the image
builds `dist/`, and each new container installs nginx on its first start (from the internet; the
image does not contain it) and serves `dist/` with `nginx.conf`. `BUILD_MODE=development` runs
`npm run dev` on 8080 instead.

**How Local deploys it:** Radiate, Local's deployment tool (`G1.Radiate`, service definition
`Servers/DockerRowtUi.cs` in the `Pack1` deployments), clones this repo's `main` branch, builds the
`Dockerfile` with `NODE_ENV=production` and `ROWT_API_ENDPOINT` set from Radiate's setting `Api` for
the service (the server's public address), and runs it behind Traefik on port 80. Radiate puts the
two variables in both the container's environment and the build (`EnvBuilder`), and the image bakes
them into the bundle. **Merging to `main` is what the next deploy picks up.** The container
restarts automatically if it exits (`unless-stopped`, set by Radiate for every container it starts).
A change of the server's public address needs a rebuild of this image, not only a setting.

The compose files and the `Makefile` are the original author's own Docker set-up, not how Local
deploys. `docker-compose.prod.yml` expects an external network `traefik-network`, and the
`Makefile` uses the old `docker-compose` command; **not run**.

## Old files

Not used by the build or the deploy: `build.sh` (an older `tsc` build), `serve-local.js` (serves
`dist/` and points it at `https://localhost/rowt`), `test-custom-shortcode.html` (a manual test
page), `assets/` (a second copy of the favicon), `rowt-ui.code-workspace` (an editor file). Also
dead: `src/components/link-manager.ts` (an older screen; nothing imports it) and
`ConfigLoader.validateApiEndpoint` (nothing calls it): do not edit them expecting the dashboard to
change. The
`build:legacy`, `build:bundle`, `copy-assets` and `watch` scripts build without the `.env` step, so
their bundle has no server address.

## Things to know

- The repo is **public** on GitHub.
- The access token and refresh token live in `localStorage` (`access_token`, `refresh_token`),
  which any script on the page can read.
- There is no `LICENSE` file; licence to be decided.
