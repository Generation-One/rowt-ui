# AGENTS.md: rowt-ui

## Read this first

- This file is for everyone who works on this repo: any agent, any tool, any developer. Keep it true
  for all of them.
- Keep local information out of it: nothing about one person's machine, paths, accounts or team
  setup.
- Do not assume a tool. Some agents reading this will not have the tools others have.

The web dashboard for Local's link server, [rowt-server](https://github.com/Generation-One/rowt-server):
staff sign in to manage projects, short links, QR codes and the `.well-known` files that let the
Local apps open links. Plain TypeScript bundled by esbuild, no framework. What it is:
[docs/overview.md](docs/overview.md). Build, configuration, run and deploy:
[docs/technical.md](docs/technical.md). Read both before changing code.

## Commands

```sh
npm ci
cp .env.example .env     # set ROWT_API_ENDPOINT to the rowt-server address
npm run build            # node build.js -> dist/; bakes .env into the bundle
npx tsc --noEmit         # type check; 1 old error today, don't add to them
npm run dev              # builds, then serves dist/ on http://localhost:8080 (no file watching)
```

Using it needs a running rowt-server: see "Run it on your own computer" in
[docs/technical.md](docs/technical.md). Local's shared local setup,
[local-platform](https://github.com/Generation-One/local-platform) (`./lp setup`, `./lp run <repo>`),
lists this repo but does not run it yet.

## Rules

- **`main` is what production runs.** Local's deployment tool builds the live dashboard straight
  from `main`. Work on a branch, open a pull request, and only merge what is ready to go live.
  Deploys need the project's say-so.
- **There are no tests and no CI.** Run the build and the type check, then check the change in the
  running dashboard against a local rowt-server, and say in the pull request what you did.
- **Everything in `.env` is baked into the public bundle.** Only the server address and `NODE_ENV`
  belong there; never a key, token or password.
- **No secrets in the repo.** It is public. Never commit a `.env` or credentials; configuration
  lives outside the repo (`~/.local-platform/<service>` where local-platform sets one up), and
  commits never include `ks/`, `dp-keys/` or local config. If you find one, say so without
  repeating it.
- **Access is the server's job.** Hiding a button is not protection: any rule about who may do what
  must be enforced in rowt-server, which must check that the caller may act on that item, not only
  that they are signed in.
- **Outside libraries** (esbuild, `rowt-console-sdk`, `qrcode`): check current docs via Context7
  rather than from memory. Local's own code is the source for Local's own APIs.
- Screens are classes extending `BaseComponent` (`src/components/base-component.ts`); server calls
  go through `src/services/api-client.ts`, not straight from components.

## Where things are

`src/app.ts` start-up and screen switching; `src/components/` screens; `src/services/` server
calls and sign-in; `src/config/app-config.ts` the server address; `build.js` the build. Old guides:
`docs/archive/` (some out of date).
