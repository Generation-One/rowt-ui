# Rowt UI (Local)

The web dashboard for Local's link server, [rowt-server](https://github.com/Generation-One/rowt-server):
manage projects, short links, QR codes and the `.well-known` files that let the Local apps open
links. Plain TypeScript, bundled by esbuild.

- **What it is and who uses it:** [docs/overview.md](docs/overview.md)
- **Build, configuration, run and deploy:** [docs/technical.md](docs/technical.md)
- **The twenty files to read first:** [docs/key-files.md](docs/key-files.md)
- **What each call sends and what it leaves to the server:** [docs/data-paths.md](docs/data-paths.md)
- **Working on the code (people and agents):** [AGENTS.md](AGENTS.md) and
  [dev-skills/](dev-skills/)

Quick start (Node 26, see `.nvmrc`, and a rowt-server to talk to):

```sh
npm ci
cp .env.example .env     # set ROWT_API_ENDPOINT
npm run dev              # http://localhost:8080
```

The previous README, the API notes and the Docker guide are kept in
[docs/archive/](docs/archive/) (unchanged except the old README's licence line); parts of them are out of date.
