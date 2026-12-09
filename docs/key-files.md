# Key files: read these first

About twenty files that explain how rowt-ui works, grouped by what they do, one line each on why
they matter. Paths are from the repo root. The app is about 7,800 lines of TypeScript in 22 files;
most of it is the two biggest screens (`link-form-component.ts`, `link-list-component.ts`). A few
files in other repos complete the picture (last section).

## Build and configuration

1. `build.js`: the whole build. Reads `.env`, bakes **every key in it** into the bundle with esbuild
   `--define`, runs esbuild, copies `index.html` and `public/`. No `ROWT_API_ENDPOINT`: it stops.
2. `src/config/app-config.ts`: where the server address comes from: only
   `process.env.ROWT_API_ENDPOINT` baked in at build time (the `window.ROWT_API_ENDPOINT` check
   after it is never reached in a browser), and the configuration error if it is missing.
   `validateApiEndpoint` in it has no caller.
3. `index.html`: the page shell (loading, login, dashboard and modal containers) and a small script
   that copies a `<meta name="rowt-api-endpoint">` tag into `window.ROWT_API_ENDPOINT`, which
   nothing then uses.
4. `Dockerfile`, `docker-entrypoint.sh`, `nginx.conf`: the image Radiate builds; the entrypoint
   installs nginx on the first start of each new container.

## Start-up and sign-in

5. `src/main.ts` and `src/app.ts`: start-up. `App.checkConfiguration` then `checkAuthStatus`, then
   login or dashboard, driven by the `AuthService` events.
6. `src/services/auth-service.ts`: signed-in state. `login`, `logout`, and `checkAuthStatus`, which
   restores a session on page load by asking the server who the token belongs to.
7. `src/services/rowt-sdk-service.ts`: the one wrapper around `rowt-console-sdk`: creates the
   client with the server address, and holds the `.well-known` calls the SDK does not have (it
   reaches into the SDK's `client` for them).
8. `node_modules/rowt-console-sdk/dist/RowtConsole.js` (outside the repo, 0.0.1): where the tokens
   live and how they are sent: `localStorage` keys `access_token` and `refresh_token`, a Bearer header
   on every call, and one automatic refresh on a 401 (which hangs if the refresh is refused: see
   data-paths section 1). Read it before changing sign-in.

## Server calls

9. `src/services/api-client.ts`: everything the screens call. Projects and links-by-project go
   through the SDK; **link create, edit and delete are plain `fetch` calls** to `/link` and
   `/link/:id` carrying the project's API key in the body, with no token.
10. `src/utils/data-transformers.ts`: turns server records into screen records (`shortCode` = the
    link id), and `generateShortUrl`: `<ROWT_API_ENDPOINT>/<code>`.
11. `src/types/api.ts` and `src/types/ui.ts`: the request and screen types.

## Screens

12. `src/components/dashboard-component.ts`: the four tabs (Overview, Projects, Links, Well-Known)
    and the signed-in user's name.
13. `src/components/project-manager.ts`: project list, create form (`handleCreateProject`) and edit
    form (`handleEditProject`, which sends `POST /projects/update`). Shows each project's API key in
    clear and creates a project with `userId` taken from the signed-in user held in memory.
14. `src/components/link-manager-component.ts`: switches between list, create and edit, and calls
    `ApiClient`. (`src/components/link-manager.ts` next to it is an older, unused screen.)
15. `src/components/link-form-component.ts`: the link form (1,300 lines): custom short code, URL
    template, metadata. Puts the selected project's `apiKey` in the create and edit request.
16. `src/components/link-list-component.ts`: the link table, copy, QR and delete.
17. `src/components/qr-code-modal-component.ts`: draws the QR code for `<server>/<code>` plus any
    extra query parameters you add.
18. `src/components/well-known-component.ts`: lists, creates, edits and deletes the `.well-known`
    files. This is the screen to use when an app's id, key or link path changes.
19. `src/components/base-component.ts`: the base class every screen extends (render, loading, error
    helpers). The one tsc error is a `showError` visibility clash with this class.

## Files in other repos that complete the picture

- `rowt-server`: `src/auth/auth.repository.adapter.ts` (what sign-in checks),
  `src/auth/tokens/jwt.strategy.ts` (what the token becomes), `src/links/link.controller.ts` and
  `src/projects/project.repository.adapter.ts` (`authorize`, the project-key check),
  `src/users/users.controller.ts` (`GET /users/currentUser`, used on page reload). All in
  [rowt-server's data-paths](https://github.com/Generation-One/rowt-server/blob/main/docs/data-paths.md).
- `G1.Radiate`: `src/G1.Radiate.Deployments.Pack1/Servers/DockerRowtUi.cs` (how the image is built and
  what `ROWT_API_ENDPOINT` it gets).
