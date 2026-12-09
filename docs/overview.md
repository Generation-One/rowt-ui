# Rowt UI: overview

**What it is.** The web dashboard for Local's link server,
[rowt-server](https://github.com/Generation-One/rowt-server). A single page in the browser, written
in plain TypeScript (no framework), built into a few static files.

**Who uses it.** Local staff who manage links. After signing in with the server's admin account,
they can:

- **Projects:** one per app or site. A project holds the store ids (App Store, Play Store package),
  the app's URL schemes, the fallback web address, and the API key that link-making code uses.
- **Links:** create, edit and delete short links, including custom codes (such as `m` or `nav-r`)
  and templates with `{{name}}` placeholders that are filled from the link's address. Each link
  shows its visit count and a QR code that can be downloaded.
- **Well-Known:** edit the `/.well-known/` files the server publishes
  (`apple-app-site-association`, `assetlinks.json`). These tell iPhones and Android phones which
  Local apps may open which link paths, so they must change whenever an app's id, signing key or
  link paths change.
- **Overview:** totals for projects, links and visits.

Customers and couriers never see it: they only follow the links it manages.

**How it fits into Local.** It talks only to rowt-server, over its HTTP API, with the admin's
sign-in token. The links it manages are the ones behind merchant QR codes, customer invitations and
courier invitations; what they do is described in
[rowt-server's overview](https://github.com/Generation-One/rowt-server/blob/main/docs/overview.md).

**What it relies on the server for.** Everything about who may do what. The dashboard has no roles of
its own; it signs in with the server's admin account, keeps the two tokens in the browser's
`localStorage`, and makes link create, edit and delete calls with the project's API key and no token.
Step by step, with the function behind each: [data-paths.md](data-paths.md).

**Where it runs.** Deployed by Local's deployment tool (Radiate) next to rowt-server, behind
Traefik, built from this repo's `main` branch with the server's address baked in at build time.

**State.** Live and in use. A small set of automated tests (14, Vitest) covers the login screen, the
server-address config and two helper modules; CI runs them with the type check and the build.

**The whole system.** How the link server and its dashboard fit with the rest of Local is in the
`Generation-One/local-platform` repository: the [system overview](https://github.com/Generation-One/local-platform/blob/main/docs/system/overview.md), the [trust model](https://github.com/Generation-One/local-platform/blob/main/docs/system/trust.md),
the journey where a customer finds a merchant through its QR code or link
([journey 1](https://github.com/Generation-One/local-platform/blob/main/docs/system/journeys/01-customer-finds-food.md)) and the one on how Local's services and
screens are built and deployed ([journey 9](https://github.com/Generation-One/local-platform/blob/main/docs/system/journeys/09-build-release-deploy.md)).

**Where to go next.** [technical.md](technical.md) for build, run, configuration and deploy;
[key-files.md](key-files.md) for the twenty files to read first; [data-paths.md](data-paths.md) for
what each step sends and relies on; [../AGENTS.md](../AGENTS.md) for the rules when changing it;
[../dev-skills/](../dev-skills/) for what we have learned working in it.
