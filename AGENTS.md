# AGENTS.md: rowt-ui

## Read this first

- This file is for everyone who works on this repo: any agent, any tool, any developer. Keep it true
  for all of them.
- Keep local information out of it: nothing about one person's machine, paths, accounts or team
  setup.
- Do not assume a tool. Some agents reading this will not have the tools others have.

The web dashboard for Local's link server, [rowt-server](https://github.com/Generation-One/rowt-server):
staff sign in to manage projects, short links, QR codes and the `.well-known` files that let the
Local apps open links. Plain TypeScript bundled by esbuild, no framework. Read these before changing
code:

| File | What it holds |
|---|---|
| [docs/overview.md](docs/overview.md) | what it is, who uses it, how it fits |
| [docs/technical.md](docs/technical.md) | build, configuration, run and deploy |
| [docs/data-paths.md](docs/data-paths.md) | sign-in, projects and keys, links, `.well-known` files: what each step sends and what it leaves to the server |
| [docs/key-files.md](docs/key-files.md) | the twenty files to read first |
| [dev-skills/](dev-skills/) | how we build, run and prove changes here, and the server contract |

Read data-paths before changing a call to the server.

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
- **Live servers:** build and run against a local rowt-server. A build whose `.env` points at the
  live address sends real sign-ins and edits there: make no calls to it.
- **Licence:** to be decided. Add no `LICENSE` file or header.
- Screens are classes extending `BaseComponent` (`src/components/base-component.ts`); server calls
  go through `src/services/api-client.ts`, not straight from components.

## Where things are

`src/app.ts` start-up and screen switching; `src/components/` screens; `src/services/` server
calls and sign-in; `src/config/app-config.ts` the server address; `build.js` the build. Old guides:
`docs/archive/` (some out of date).

## Skills for working here

Read the one that matches the task, in [dev-skills/](dev-skills/):

- `rowt-ui-run-and-check`: the build-time server address, running it, proving a change with no tests.
- `rowt-ui-server-contract`: what the dashboard sends (token or project key), what it leaves to the
  server, and the traps in sign-in on reload, short URLs and the `.well-known` editor.
