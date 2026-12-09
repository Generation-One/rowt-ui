---
name: rowt-ui-server-contract
description:
  "What rowt-ui sends to rowt-server and relies on it to check: the token and the project API key, the
  three direct link calls, the dashboard's view of 'who am I' on reload, QR and short URLs, and the
  .well-known editor. Triggers: change a link form, add a dashboard call, project API key, apiKey in
  body, localStorage tokens, users/currentUser, short URL wrong, QR code points at wrong server,
  well-known editor, SDK client.post."
---

# What the dashboard sends, and what it leaves to the server

rowt-ui has no rules of its own: it makes calls and shows answers. Every access decision is
rowt-server's ([its data-paths](https://github.com/Generation-One/rowt-server/blob/main/docs/data-paths.md)).
This skill is the dashboard's side of that contract. Our own page is [docs/data-paths.md](../../docs/data-paths.md).

## Two ways of calling, and the line between them

- **Through `rowt-console-sdk`** (sign-in, projects, links by project, user, `.well-known` through
  `client.post`): a Bearer token from `localStorage` (`access_token`, `refresh_token`), one automatic
  refresh on a 401 (but see the first trap). The SDK is 0.0.1, from npm, and its source is
  `node_modules/rowt-console-sdk/dist`: read it there, not from memory.
- **Plain `fetch` in `api-client.ts`** (link create, edit, delete): the project's `apiKey` in the body,
  **no token**, because the server's three link routes are public and check the key. A new call that
  works on links must pick one of these deliberately; do not send a token to the link routes or a key
  to the others.
- Components never call the server directly; they go through `ApiClient` (`src/services/api-client.ts`).
  New SDK methods are wrapped in `RowtSDKService` first.

## Traps

- **A refused refresh hangs the page.** When the server answers the SDK's `POST /auth/refresh` with
  401, that answer goes through the same response interceptor (`RowtConsole.js:26` to `:56`) and is
  queued behind itself: the refresh never settles, the tokens are not cleared, the original call
  never resolves or rejects, and later 401s hang too. A page reload (5-second limit, then sign-out)
  is the only way out. Do not rely on "the SDK clears the tokens when the refresh fails": it does
  not (**ran**, against a stub that refused everything). A change that needs a clean sign-out on an
  expired session has to handle it in the dashboard, not expect it from the SDK.
- **"Who am I" after a page reload is unreliable.** `AuthService.checkAuthStatus` sets the signed-in
  user from `GET /users/currentUser`, and the server's answer is a user row that may not be the
  signed-in one. The id used to create a project (`handleCreateProject`) comes
  from it. After a reload, a project you create may belong to another row and then not appear in your
  list, though its links work. Until the server route is fixed, treat the id the sign-in answer gave
  as the right one, and test project creation after a reload, not only after a fresh sign-in.
- **The API key is in the page.** `getUserProjects` returns each project's key and the form puts it in
  the link request; a change that logs or displays more of it changes who can see it. Do not log
  request bodies (`api-client.ts` already prints a lot to the console).
- **`createLink` treats the server's answer as the short code.** The server returns the short URL as
  plain text, and returns an error also as plain text with status 201, so `response.ok` is true for
  both. A change here must read the text for a failure, not only the status. Today the success
  banner (`LinkManagerComponent.handleCreateLink`) prints the returned object, "Short URL: [object
  Object]", and a refused create shows the same banner and no link.
- **Short URLs and QR codes are `<ROWT_API_ENDPOINT>/<code>`** (`generateShortUrl`,
  `QRCodeModalComponent.getEffectiveUrl`). Local's live links are `https://r-api.the-local.one/<code>`;
  a build with another address prints codes that point there. Check the address before printing a QR
  code from a dashboard.
- **`.well-known` files: the editor does not know what a right one looks like.** A wrong paths list,
  app id or fingerprint saves without complaint and the apps stop opening. The rules for what must
  go in them are in rowt-server's link-contract skill. The public route reads the table on every
  request, so a saved change is served at once; its `max-age=3600` only lets browsers and proxies
  keep an older copy for an hour.
- Counting, sorting and paging of links are done in the browser after fetching everything for a
  project; a project with thousands of links is slow, not wrong.

## Checklist

- The call goes through `ApiClient`/`RowtSDKService`, with a token or a project key, not both.
- Nothing new rests on the dashboard for access; the server's controller for the route was read.
- No secrets or request bodies in new logging.
- Project creation tried after a reload.
