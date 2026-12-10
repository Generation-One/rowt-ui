# Data paths: sign-in, projects and keys, links, `.well-known` files

The dashboard's main paths followed through the code on `main` at `8921b42`, 9 December 2026. Each
step names the function that does it. **Ran** means the step was run against a local build of
rowt-server `2def0fc` (PostgreSQL in Docker, throwaway settings): for this repo the dashboard's own
service layer (`AuthService`, `ApiClient`, bundled with esbuild and run in Node with a stand-in for
`localStorage`), not a browser. **Read** means only read in the code. **Not run:** anything in a real
browser, and anything against Local's live servers. This repo is public; weaknesses are kept in the
Local arc's findings list. What the server checks for each call is in
[rowt-server's data-paths](https://github.com/Generation-One/rowt-server/blob/main/docs/data-paths.md).

The dashboard holds **no rules of its own**: it makes the calls and shows what comes back. Hiding or
disabling a control here is not access control; who may do what is decided by rowt-server.

## 1. Sign-in

| Step | Function | Behaviour |
|---|---|---|
| Server address | `ConfigLoader.getApiEndpoint` (`src/config/app-config.ts:63`) | `process.env.ROWT_API_ENDPOINT` as baked by `build.js`. The code that then looks at `window.ROWT_API_ENDPOINT` is never reached in a browser: without the baked value `process` is undefined, the line throws, and the configuration error screen shows (**ran**). The address comes only from the build |
| Sign in | `AuthService.login` (`src/services/auth-service.ts:13`) then `RowtSDKService.login` then SDK `login` | `POST /auth/login` with the email and password. The SDK saves `tokens.access_token` and `tokens.refresh_token` in `localStorage` (`RowtConsole.js`: `storeTokens`). The user the server returns (`id`, `email`, `role`) is held in `AuthService.currentUser` in memory. A refused sign-in is a **400** from rowt-server (not 401): `RowtSDKService.login` turns any failure into `RowtSDKError('Login failed')`, so the screen shows "Login failed" and nothing is stored (kept by a test in `login-component.test.ts`); its "Invalid email or password." branch looks for "401" or "Unauthorized" and is not reached |
| Every call | the SDK's axios request interceptor (`RowtConsole.js:18`) | Adds `Authorization: Bearer <access_token>` from `localStorage` to every SDK call. **The `fetch` calls in `api-client.ts` do not send it** (section 3) |
| Token expiry | the SDK's response interceptor (`RowtConsole.js:26` to `:56`) | On a 401, one `POST /auth/refresh` with the stored refresh token, then the call is retried. **If the server refuses the refresh (401) nothing recovers:** the refresh request goes through the same interceptor, which queues it behind itself (it has no `_retry` mark and `isRefreshing` is already true), so `refreshToken()` never settles, `clearTokens` never runs, the original call neither resolves nor rejects, and every later 401 in that page waits the same way. **Ran** against a stub that answered 401 to everything: still pending after 6 s, both tokens kept, `isRefreshing` true. A page reload is the only way out |
| Page reload | `AuthService.checkAuthStatus` (line 49), calling SDK `getCurrentUser` = `GET /users/currentUser` | Restores the session if a token is stored and the call answers (5-second limit), then sets `currentUser` **from that answer**. With an expired session and a refused refresh the call never answers: the reload waits the full 5 seconds, then `logout` posts the stored tokens to `/auth/logout` and clears them (**ran**: `checkAuthStatus` returned false after 5 s). **Ran:** the server's answer to this route is not always the signed-in user's own row, so after a reload the dashboard can hold a different user from the one that signed in (the name shown changed from the admin to another row) |
| Sign out | `AuthService.logout` (line 33) | `POST /auth/logout` with both tokens, then clears them from `localStorage` whatever the answer |

The dashboard asks for no role and shows none. There is one kind of signed-in user, whoever knows the
server's admin password.

## 2. Projects and their API keys

| Step | Function | Behaviour |
|---|---|---|
| List | `ApiClient.getUserProjects` (`src/services/api-client.ts`) then SDK `getUserProjects` = `POST /projects/getUserProjects` | The server lists projects owned by the token's user; each comes with its `apiKey` in clear |
| Show the key | `ProjectManager.createProjectCard` (`src/components/project-manager.ts:66`; the key box is built at line 133) | A read-only box and a copy button |
| Create | `ProjectManager.handleCreateProject` (line 408) then `ApiClient.createProject` then SDK `createProject` = `POST /projects/create` | The body's `userId` is `currentUser.id` from section 1 (line 421). **Ran:** a project made right after sign-in belongs to the admin and is listed; one made after a page reload belongs to whichever user `/users/currentUser` returned, and is **not** listed for the admin afterwards (`getUserProjects` filters by the token's user). The links of such a project still work |
| Edit | `ProjectManager` edit form (`src/components/project-manager.ts:524`) then `ApiClient.editProject` (`src/services/api-client.ts:136`) then SDK `updateProject` = `POST /projects/update` | Sends `{ id, ...changed fields }` only; the form never sends the `apiKey` or the owner. What the server does with the body is in rowt-server's data-paths |
| Replace the key | not in the dashboard | The SDK and `RowtSDKService.regenerateApiKey` exist; no screen calls them |

## 3. Links

| Step | Function | Behaviour |
|---|---|---|
| List | `ApiClient.getLinksByProject` then SDK `getLinksByProjectId` = `POST /link/byProjectId` | Needs a token. Counting, sorting and paging are done in the browser (`ApiClient.getLinks`) |
| Create | `LinkFormComponent` submit (`src/components/link-form-component.ts:1262` to `:1275`) then `ApiClient.createLink` (`src/services/api-client.ts:171`) | Puts the selected project's `apiKey` in the body, then a plain `fetch` `POST <server>/link` with **no `Authorization` header**. The server answers with the short URL as plain text (status 201 even on error, so `response.ok` is true). `ApiClient.createLink` wraps that text in an object, and `LinkManagerComponent.handleCreateLink` (`src/components/link-manager-component.ts:140`) puts the object into the message, so the success banner reads "Short URL: [object Object]". A refused create (wrong key) shows the same banner and no link appears in the list (**ran:** with a wrong key `createLink` resolved with the id `"Unauthorized"`; the banner text and the list are **read**) |
| Edit | `LinkFormComponent` (line 1292) then `ApiClient.updateLink` (line 382) | `fetch` `PUT <server>/link/<id>` with the project's `apiKey` in the body, no header |
| Delete | `LinkManagerComponent.handleDeleteLink` (`src/components/link-manager-component.ts:186`) then `ApiClient.deleteLink` (line 411) | `fetch` `DELETE <server>/link/<id>` with `{ apiKey, projectId }` after a confirm dialog. Bulk delete (line 228) calls it in a loop |
| Short URL, copy, QR | `generateShortUrl` (`src/utils/data-transformers.ts:64`), `QRCodeModalComponent.getEffectiveUrl` (`src/components/qr-code-modal-component.ts:278`) | `<ROWT_API_ENDPOINT>/<code>` plus extra parameters you add in the modal. **The address printed in a QR code is the build's `ROWT_API_ENDPOINT`:** a dashboard built against a different server address makes codes that point there |
| URL check | `ApiClient.validateUrl` | Accepts anything; there is no check that a link's target is sensible |

The three `fetch` calls rely on the project's API key alone. That is how the server is written (its
link routes are public and check the key); the dashboard does not add a second check.

## 4. `.well-known` files

| Step | Function | Behaviour |
|---|---|---|
| List, create, edit, delete | `WellKnownComponent` (`src/components/well-known-component.ts`) then `ApiClient.*WellKnownFile` then `RowtSDKService` (`src/services/rowt-sdk-service.ts:209` to `:245`, which calls `sdk.client.post` directly: `/well-known/getAll`, `create`, `update`, `delete`) | Needs a token. The server validates the filename, size, content type and a list of script patterns, and filters by the token's user |
| Where phones read them | `GET /.well-known/<filename>` on rowt-server | Public, only files with `enabled` set. The server reads the table on every request, so a saved change is served at once; `Cache-Control: max-age=3600` only lets browsers and proxies keep a copy |
| What must be in them | not checked by the dashboard | The editor offers JSON and has `apple-app-site-association` and `assetlinks.json` as example filenames. A wrong paths list or fingerprint saves without complaint and stops the apps opening: see the link contract skill in rowt-server |

## 5. What is not there

- Any rule about who may do what: the dashboard has no roles, no per-project permissions and no
  checks beyond "a token is stored".
- Token handling beyond `localStorage`: no cookie, no memory-only token, no logout of other sessions.
- A way to change the server address after the build, or to tell which server a build points at (the
  configuration error screen offers to save one, but nothing reads it back).
- Tests beyond the login screen, the config, the data transformers and the event emitter (`npm test`,
  14 tests): nothing covers the other screens or the calls to the server. The proofs above were run
  with a throwaway script, not kept in the repo.
