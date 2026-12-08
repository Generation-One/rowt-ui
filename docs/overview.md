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

**Where it runs.** Deployed by Local's deployment tool (Radiate) next to rowt-server, behind
Traefik, built from this repo's `main` branch with the server's address baked in at build time.

**State.** Live and in use. There are no automated tests.

**Where to go next.** [technical.md](technical.md) for build, run, configuration and deploy;
[../AGENTS.md](../AGENTS.md) for the rules when changing it.
