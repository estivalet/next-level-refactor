# API & IPC specification

Two contracts, both defined as Zod schemas in `packages/shared` and documented here:

1. **HTTP API** (`apps/api`), used by the launcher, the admin console and later the web player.
   An OpenAPI 3.1 document is generated from the schemas at `GET /v1/openapi.json`; this page is
   the human summary.
2. **IPC contract** between launcher renderer and main process.

Entity shapes are defined in [data-model.md](data-model.md).

---

## 1. HTTP API conventions

- Base path `/v1`. JSON only (`Content-Type: application/json`), UTF-8.
- **Auth:** launcher → `Authorization: Bearer <accessToken>` (JWT, 15 min; a revoked device's token is refused at once). Every route declares a role (`public`, `device`, `admin`); registering one without a role fails at start. Admin console →
  httpOnly `nl_session` cookie. Webhooks → provider signature.
- **IDs** are strings. **Timestamps** ISO-8601 UTC.
- **Pagination:** `?cursor=<opaque>&limit=<1..100>` → `{ items: [...], nextCursor: string | null }`.
- **Errors:** HTTP status + envelope:

```json
{ "error": { "code": "SUBSCRIPTION_REQUIRED", "message": "An active subscription is required.", "requestId": "01J…", "details": {} } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `VALIDATION_FAILED` | 400 | Body/query failed schema; `details.issues[]` |
| `UNAUTHENTICATED` | 401 | Missing/expired token |
| `FORBIDDEN` | 403 | Role not allowed |
| `SUBSCRIPTION_REQUIRED` | 403 | No active/grace subscription |
| `SUSPENDED` | 403 | User suspended |
| `DEVICE_LIMIT` | 409 | Plan device limit reached; `details.devices[]` |
| `NOT_FOUND` | 404 | |
| `CONFLICT` | 409 | Revision mismatch (sync, admin edits) |
| `UPDATE_REQUIRED` | 426 | The launcher is older than `app_settings.minLauncherVersion` (device routes only); `details.minLauncherVersion` (NFR-UPD-1, M10a) |
| `PAYLOAD_TOO_LARGE` | 413 | Body over the route's limit (M10b; was `VALIDATION_FAILED`) |
| `RATE_LIMITED` | 429 | `Retry-After` header set |
| `NOT_ALLOWED` | 403 | Sign-up mode doesn't admit this Google account (D22) |
| `INTERNAL` | 500 | Logged with `requestId` |

- **Launcher version:** the launcher sends `X-NextLevel-Version: <semver>` on every call (M10a).
  Device routes answer `426 UPDATE_REQUIRED` when it is below `minLauncherVersion`; the check runs
  before the Bearer token. No header, an unparsable one, or a null minimum is allowed. Public
  routes (health, launcher-config, exchange, refresh) are never refused for their version.

## 2. Endpoints

### Auth

| Method & path | Who | Body → Response |
|---|---|---|
| `GET /v1/auth/launcher-config` | launcher | → `{ authorizeUrl, clientId, scopes, banner }` (Google's authorize URL and the Desktop client id; with `AUTH_STUB=1` the stub's) |
| `POST /v1/auth/google/exchange` | launcher | `{ code, codeVerifier, redirectUri (http://127.0.0.1:<port>/callback), device: { name, platform, appVersion } }` → `{ accessToken, refreshToken, deviceId, user, entitlement, banner }`; a new account needs sign-up mode to admit it (`NOT_ALLOWED`); the plan's device limit reached → `409 DEVICE_LIMIT` with `details: { ticket, devices }` |
| `POST /v1/auth/complete` | launcher | `{ ticket, revokeDeviceId, device }` → same as exchange: revokes that device and finishes the sign-in (ticket valid 5 min, once) |
| `POST /v1/auth/refresh` | launcher | `{ refreshToken, deviceId }` → `{ accessToken, refreshToken }` (rotated; reuse revokes the device) |
| `POST /v1/auth/logout` | launcher | `{ refreshToken }` → `204`; revokes the device (frees its slot) |
| `GET /v1/auth/stub/authorize` | browser | Development only (`AUTH_STUB=1`): persona picker (`admin`, `subscriber`, `suspended`, `outsider`), or straight back to `redirect_uri` with `login_hint=<persona>` |
| `GET /v1/auth/google/start` | admin (browser) | → `302` to Google (or the stub) with PKCE; state + verifier in a signed, httpOnly, `SameSite=Lax`, 10-minute `nl_oauth` cookie |
| `GET /v1/auth/google/callback` | admin (browser) | state checked against the cookie (else `400`); active admins get `nl_session` (httpOnly, `SameSite=Strict`, hashed in `admin_sessions`, 8 h idle) + `nl_csrf` (readable) and `302` to `ADMIN_ORIGIN` or `/`; everyone else `302 /?error=notAdmin`, a cancel `/?error=cancelled` |
| `GET /v1/auth/session` | admin (browser) | → `{ user, csrf }` or `401` |
| `POST /v1/auth/session/logout` | admin | → `204`; session row deleted, cookies cleared |

### Me

| Method & path | Body → Response |
|---|---|
| `GET /v1/me` | → `{ user, entitlement }` |
| `GET /v1/me/entitlement` | → `{ entitlement, banner }` (launcher polls hourly and after checkout) |
| `GET /v1/me/devices` | → `Device[]`: the devices not revoked, oldest first; `current` marks the caller |
| `GET /v1/me/export` | → `AccountExport`: profile, devices (revoked too), subscriptions, audit entries about the account (no secrets, no other people) — security §5 |
| `DELETE /v1/me` | `{ confirmEmail }` → `204`; wrong email → `VALIDATION_FAILED` (`reason: 'email'`); an admin → `CONFLICT` (`admin`); Stripe down while cancelling → `503 BILLING_UNAVAILABLE`, nothing deleted |
| `DELETE /v1/me/devices/:id` | → `204`; another user's device → `NOT_FOUND`; the calling device → `CONFLICT` (`details.reason: 'current'`, sign out instead) |
| `POST /v1/me/billing/checkout` | `{ planSlug, interval: 'month'|'year' }` → `{ url }` (Stripe Checkout, or the stub's page with `BILLING_STUB=1`); `CONFLICT` `details.reason`: `billingOff`, `subscribed` (already has a Stripe subscription or comp grant giving access); an unknown, archived or price-less plan → `NOT_FOUND`; `SUSPENDED`; Stripe down → `503 BILLING_UNAVAILABLE` |
| `POST /v1/me/billing/portal` | → `{ url }` (Stripe Customer Portal); `CONFLICT` `billingOff` or `noCustomer` |
| `GET /v1/billing/return?result=success|cancelled|portal` | Public page after Checkout/Portal: "You can return to NextLevel" (en/pt-BR by `Accept-Language`) |
| `GET /v1/plans` | Public, no auth → `{ billingEnabled, plans: [{ slug, name, deviceLimit, scopes: [{ slug, name }], prices: { month, year } }] }`: non-archived plans with at least one price; a price is `{ amount (minor units), currency }` or null; never calls Stripe |

### Catalog (subscriber; filtered by entitlement scopes)

| Method & path | Body → Response |
|---|---|
Role `device`. Visible = published, in a scope of the caller's entitlement, license not expired (admins: every scope). Anything else is `NOT_FOUND`, never a hint it exists (C8). Entitlement `none` → `SUBSCRIPTION_REQUIRED`; `suspended` → `SUSPENDED`. Nothing is cached: plan and publish changes show on the next request.

| Method & path | Body → Response |
|---|---|
| `GET /v1/catalog/items?system=&genre=&q=&scope=&starter=&sort=&cursor=&limit=` | → `{ items: CatalogItemSummary[] (with `publishedAt`), nextCursor }` in title order, or newest published first with `sort=new` (one page, `nextCursor` null; M9f); `q` matches title or developer (any case); `genre` exact (any case); `starter=true` = the Starter set (D46); `limit` 1–100 (50) |
| `GET /v1/catalog/items/:id` | → `CatalogItem` (metadata, ready files with size + sha256, art URLs valid 1 h, license type, holder and terms, `version`) |
| `POST /v1/catalog/items/:id/downloads` | `{ deviceId }` (the caller's own device → else `FORBIDDEN`) → `{ files: [{ fileId, filename, size, sha256, url, expiresAt, linked? }] }`; a linked file (FR-CAT-9) gets its host's public link with `linked: true`; other URLs valid 10 min (with `FILE_STORE=s3` a presigned GET straight to the bucket, R2 or any S3-compatible store, naming the file in `response-content-disposition`; else `/v1/files/:token`; D57); one `downloads` row per file with `ip_hash`; 60 per hour per user |
| `POST /v1/catalog/status` | `{ items: [{ id, version }] }` (≤ 5,000) → `{ items: [{ id, state: 'current'|'update'|'gone', version, onLapse }] }`; `gone`: unpublished, license expired, outside the caller's scopes, or unknown (`onLapse` the item's, `keep` when unknown). Replaces the planned `GET /v1/catalog/changes` (a `since` list can't see one user's scope change) |
| `GET /v1/files/:token` | Role `public`: the signed token (HMAC, key derived from `JWT_SECRET`) names the file or art, user and device. `200`, or `206` for one `Range: bytes=a-b` / `a-` with `Content-Range`, `416` past the end; `Accept-Ranges: bytes`, `ETag` = sha256. Bad or expired token → `401 UNAUTHENTICATED`; revoked device or suspended user → `403 FORBIDDEN`; file no longer there → `410` (`NOT_FOUND` envelope) |

### Sync (M10b, FR-SET-5, D55)

Role `device` with an active entitlement (`SUBSCRIPTION_REQUIRED` / `SUSPENDED` otherwise).
`:kind` is `settings`, `menus`, `collections` or `userState`; anything else is `400`. The server
stamps `updatedAt`; a body with other keys is refused.

| Method & path | Body → Response |
|---|---|
| `GET /v1/sync/:kind` | → `{ revision, data, updatedAt }`; never written → `{ revision: 0, data: null, updatedAt: null }` |
| `PUT /v1/sync/:kind` | `{ baseRevision, data }` (≤ 5 MiB, else `413 PAYLOAD_TOO_LARGE`) → `{ revision: baseRevision + 1, updatedAt }`; a newer revision on the server → `409 CONFLICT` with `details: { revision, data, updatedAt }` (the server copy) |
| `DELETE /v1/sync` | → `204`; clears every document of the account (Settings → Sync → Delete synced data): `data` becomes null and `revision` keeps counting up, so a launcher that still holds an older revision gets `409` instead of writing over newer data. A PUT with `data` null or missing → `400` |

Account export (`GET /v1/me/export`) includes `syncDocuments`; deleting the account removes them.

### Admin (role `admin`; every mutation writes `audit_log`)

As built in M7c: cookie session + `X-CSRF-Token` equal to the `nl_csrf` cookie on every write
(`FORBIDDEN` otherwise); a demoted or suspended admin is refused on the next request
(`FORBIDDEN` / `SUSPENDED`). Users: `?q=` (email or name, any case), `?status=`, cursor pages,
newest first; detail has devices and the last 20 audit entries about the user or their devices;
PATCH refuses suspending without a reason (`VALIDATION_FAILED`), and an admin demoting or
suspending themselves or the last active admin (`CONFLICT`, `details.reason: 'self' | 'lastAdmin'`).
Audit actions: `user.role`, `user.suspend`, `user.unsuspend`, `device.revoke`, `settings.update`;
from M8 `plan.create`, `plan.update`, `scope.create`, `scope.update`, `grant.create`,
`grant.revoke`, `user.delete` (target types `plan`, `scope`, `subscription`). Plans: duplicate
slug → `CONFLICT` `slugTaken`; a price id is read from Stripe (`VALIDATION_FAILED` `reason`:
`interval`, `inactive`, `currency`; no billing provider → `CONFLICT` `billingOff`); archiving
`default` → `CONFLICT` `defaultPlan`. Grants: `{ planSlug, expiresAt (null = until revoked),
note (1–500) }`; a plan whose Stripe price is already on another plan → `CONFLICT` `priceTaken`;
grants are refused for a user with an active or past-due Stripe subscription (`CONFLICT`
`subscribed`) or an archived plan (`archived`); a new grant replaces an active one. Catalog
and stats came in M9 (M9b, M9d). With `ADMIN_DIST` the API serves the
built console at `/` (any non-`/v1` path falls back to `index.html`).

| Method & path | Purpose |
|---|---|
| `GET /v1/admin/users?q=&status=&plan=&access=` · `GET /v1/admin/users/:id` | List / detail (`access`: `active`/`grace`/`none`/`comp`; detail adds `subscriptions`, newest first) |
| `PATCH /v1/admin/users/:id` | `{ role?, status?, suspendedReason? }` |
| `POST /v1/admin/users/:id/grants` | `{ planSlug, expiresAt, note }` complimentary subscription → `AdminSubscription` |
| `DELETE /v1/admin/users/:id/grants/:subscriptionId` | Revoke a comp grant → `204` |
| `DELETE /v1/admin/users/:id` | `{ confirmEmail }` → `204`, audited `user.delete` (no email); same refusals as `DELETE /v1/me` |
| `DELETE /v1/admin/users/:id/devices/:deviceId` | Revoke device |
| `GET/POST /v1/admin/plans` · `PATCH /v1/admin/plans/:id` | Plans |
| `GET/POST /v1/admin/scopes` · `PATCH /v1/admin/scopes/:id` | Catalog scopes |
| `GET /v1/admin/catalog/items?q=&status=&system=&scope=&cursor=&limit=` | Newest first → `{ items: AdminCatalogItemSummary[], nextCursor }` (M9b); each summary has `licenseState` `none`/`unverified`/`notStarted`/`verified`/`expired` for the console's list (M9d; expired wins) |
| `POST /v1/admin/catalog/items` | `CreateItem { slug, title, systemId, scopeSlug }` → `AdminCatalogItem` (draft); taken slug → `CONFLICT slugTaken`; unknown system/scope → `VALIDATION_FAILED system`/`scope`; audited `item.create` |
| `GET/PATCH /v1/admin/catalog/items/:id` | `AdminCatalogItem` (with `files`, `media`, `license`, `publishBlockers`); PATCH takes any of title, description (≤ 4000), year, developer, publisher, genre, players, scopeSlug, onLapse, starter → audited `item.update` |
| `POST /v1/admin/catalog/items/:id/files` | `{ filename, role }` (safe name; `rom`/`disc` need a system extension → else `VALIDATION_FAILED filename`) → `{ fileId, uploadUrl }` (a pending file) |
| `PUT /v1/admin/catalog/uploads/:fileId` | Raw body (`Content-Length` required, ≤ 4 GiB → else `tooLarge`), streamed to storage → `{ size, sha256 }` |
| `POST /v1/admin/catalog/items/:id/files/:fileId/complete` | `{ sha256? }` (must match → else `VALIDATION_FAILED checksum`, file deleted) → ready; replaces a ready file of the same name; a published item's `version` +1 (D41); audited `item.file.add` |
| `POST /v1/admin/catalog/items/:id/links` | `{ filename, role, link }` (a Google Drive or archive.org share link → else `VALIDATION_FAILED` `linkHost`/`linkFile`) → the file, `status: pending`, `link: { host, url, state: 'checking' }`; checked in the background (FR-CAT-9, ADR-015): the API downloads it once for size and SHA-256 and keeps nothing; ready → replaces a ready file of the same name, version +1 on a published item, audited `item.file.add`; else `link.state: failed` with `link.error` (`linkStatus`, `linkNotFile`, `linkHost`, `linkNetwork`, `tooLarge`) |
| `POST /v1/admin/catalog/items/:id/files/:fileId/check` | — → the file with `link.state: checking` (Retry a failed link, Check again a ready one; `CONFLICT checking` while one runs; `NOT_FOUND` for an uploaded file); a ready link whose bytes changed gets the new size and SHA-256, version +1 on a published item, audited `item.file.recheck`; a failed re-check keeps the file as it was |
| `DELETE /v1/admin/catalog/items/:id/files/:fileId` | `204`; a published item's last `rom`/`disc` → `CONFLICT lastFile`; `version` +1 when published; audited `item.file.remove` |
| `PUT/DELETE /v1/admin/catalog/items/:id/media/:kind` | Art kind (game art kinds), raw png/jpeg/webp/gif/mp4/webm ≤ 50 MiB; audited `item.media.set`/`remove` |
| `PUT /v1/admin/catalog/items/:id/license` | `LicenseInput` → replaces the item's license, unverified; a published item is unpublished in the same transaction (audited `item.license` + `item.unpublish`) |
| `PUT /v1/admin/catalog/items/:id/license/evidence?filename=` | Raw pdf/png/jpeg/txt/eml ≤ 20 MiB; refused on a verified license (`CONFLICT verified`) |
| `GET /v1/admin/catalog/items/:id/license/evidence` | The evidence as an attachment (admin only) |
| `POST /v1/admin/catalog/items/:id/license/verify` | No evidence → `CONFLICT noEvidence`; records who/when; audited `item.license.verify` |
| `POST /v1/admin/catalog/items/:id/publish` · `…/unpublish` | Publish needs a verified, unexpired license, `onLapse` and ≥ 1 ready `rom`/`disc` file → else `CONFLICT { reason: 'blocked', blockers }` (C10, D44); audited `item.publish`/`item.unpublish`. A maintenance job (at start, every 10 min) unpublishes items whose license expired (audited with no actor), deletes download records older than 12 months and uploads pending for 24 h |
| `GET /v1/admin/audit?actor=&target=&cursor=` | Audit log |
| `GET/PATCH /v1/admin/settings` | Grace days, sign-up mode, allow-list, banner (since M7c; PATCH takes any subset); `minLauncherVersion` (semver or null, M10a; audited as `settings.update` like the rest) |
| `GET /v1/admin/stats` | `AdminStats` (M9d, FR-ADM-6, D49), computed on request: `subscribers { paying, comp }` (current subscriptions, admins and suspended users left out; Stripe active and past-due are paying), `mrr [{ currency, amount }]` (active Stripe subscriptions at their plan's stored price: monthly + yearly ÷ 12, rounded to minor units), `downloads7d`, `downloadsPerDay [{ date, count }]` (30 UTC days, zero-filled; one download = one request, however many files), `topItems` (≤ 10, 30 days), `recentSignups` (10 newest), `pastDue [{ userId, email, periodEnd }]` |

### Webhooks & health

| Method & path | Notes |
|---|---|
| `POST /v1/webhooks/stripe` | Raw body, `Stripe-Signature` verified (bad → `400 VALIDATION_FAILED`); idempotent via `stripe_events` (processed → `200` without work; a processing failure → `500`, Stripe retries); handles `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.payment_failed`, `invoice.paid` by re-reading the subscription from Stripe; other types → `200`, ignored |
| `GET /v1/health` | `{ status: 'ok', version, db: 'ok' }` — no auth |
| `GET /v1/files/:token` | Dev only (`LocalDiskStore`): HMAC-signed download, supports Range |

### Rate limits (defaults)

Auth endpoints 10/min/IP; download URL issue 60/hour/user; everything else 300/min (counted per address: the limit runs before authentication). `RATE_LIMITED` carries `Retry-After`.

### Logging

Requests are logged by method and route pattern (`/v1/files/:token`, never the token), or the path without its query string when no route matched (OAuth codes and states travel in the query; no client address). Tokens, codes, download URLs, addresses and emails never appear in a log line.

---

## 3. IPC contract (launcher)

Defined once in `packages/shared/src/ipc/contract.ts`:

```ts
export const ipcContract = {
  'settings.get':      { input: z.void(),                      output: SettingsSchema },
  'settings.save':     { input: z.object({ settings: SettingsSchema, baseRevision: z.number() }), output: SaveResultSchema },
  // …
} as const;
```

The preload exposes `window.nextlevel.invoke(channel, input)` typed from this object; the main
process router registers one handler per key and validates `input`. All calls return
`Result<T>` = `{ ok: true, value: T } | { ok: false, error: AppError }`.
Input that fails the schema returns `VALIDATION_FAILED` (with the Zod issues in `details`); a
handler that throws, or returns data that breaks the output schema, returns `INTERNAL` and is
logged in main. Codes and their message keys live in `packages/shared/src/errors.ts`.
Object inputs use `z.strictObject` so unknown keys fail validation; extra arguments and unknown
channels also return `VALIDATION_FAILED`.

| Area | Channels |
|---|---|
| Settings | `settings.get` (`ok` snapshot or `invalid` + latest backup id), `settings.save` (`baseRevision`; stale → `CONFLICT`), `settings.reset`, `settings.backups.list`, `settings.backups.restore`, `settings.export`, `settings.import`. No `settings.validate`: both processes validate with the shared schema |
| Systems | `systems.catalog` (definitions with `presetProfiles`, best first), `systems.list` (one `{ id, enabled, games, missing, review }` per catalog system; `review` since M6d: games needing review, hidden ones left out; `games` includes missing ones) |
| Library | Since M2c: `library.games.list` (`{ scope: { kind: 'system', systemId } \| { kind: 'collection', collectionId }, tab: all\|favorites\|recent\|completed\|hidden\|missing\|needsReview\|duplicates\|deleteLater, sort?, text?, offset, limit ≤ 1000 }` → `{ total, offset, games }`; since M10-1 `essentials?: true` narrows to games in an Essentials collection (D63) and `library.games.facets` adds `essentials` (that count); All leaves hidden games out; missing rows carry `expectedPath`), `library.games.get` (`{ gameId }` → details with `lockedFields`, `filters` (the game's own), `collectionIds`; since FR-LIB-18 `folderFilters` (read-only, from the game's folders; `updateMetadata` `filters` replaces only the own ones, and facets, lists, smart filters and export use both, each once); since FR-LIB-16 `filePath` (the full path of the game's file, or where a missing one was expected); since M6b also `scrape` (last scrape status or null) and `media` (indexed kind → file version)), `library.games.updateMetadata` (`{ gameId, changes }`; edited fields join `lockedFields`), `library.games.setFlags` (`{ gameIds, flags: { favorite?, hidden?, completed?, deleteLater?, userRating? } }`; FR-LIB-19: rows carry `relPath` and `deleteLater`, Duplicates is empty outside a system scope), `library.games.relink` (`{ missingGameId, replacementGameId }`: the missing row takes the other game's file, the other row is deleted), `library.games.remove` (`{ gameIds }` → `{ removed }`; FR-LIB-14: deletes only the missing games among them with everything that points at them, emits `library.changed` and `menus.changed` when one went; files on disk untouched), `library.games.removeAllMissing` (`{ scope }` → `{ removed }`; FR-LIB-14, US-C7: main reads the ids the scope's Missing tab lists (missing, not hidden) and removes them like `library.games.remove`; NOT_FOUND for a gone collection or smart filter; kiosk: desktop), `library.games.reveal` (`{ gameId }`; path resolved from the library, never from input), `library.search` (`{ text, limit? ≤ 200 }` → `{ games, more }`; FTS5 prefix match, hidden games excluded, < 2 characters → empty). FR-LIB-17: `library.homeTotals` (`{ groups: [{ systemIds, collectionIds, smartFilterIds }] ≤ 500 }` → one count per group: the distinct games its systems (missing ones included, collection-only ones not), collections (every member) and smart filters (their present games) reach; a gone collection or smart filter adds nothing; read-only, never kiosk-guarded). FR-LIB-20: `library.exportCleanupScript` (`{ scope, title }` → `{ status: 'saved', games, files } \| { status: 'cancelled' }`; main reads the scope's Delete later tab, finds each game's files in every non-managed storage location (playlist entries and disc-set siblings included), asks for a `.ps1` path and writes the script atomically; nothing on disk is deleted by the launcher). FR-LIB-11: `library.export` (`{ scope, view: { tab, sort?, filter?, genre?, essentials?, text? } \| null, format: csv\|json\|gamelistXml, fields, title }` → `{ status: 'saved', count } \| { status: 'cancelled' }`; `view: null` = every game of the scope, hidden ones too; `view.text` (D66) exports the list's search matches, like `library.games.list` `text`; main reads the games, then shows the Save dialog and writes the file atomically; NOT_FOUND for a gone collection or smart filter). FR-LIB-11, US-C15: `library.gamelistImport.pick` (`{ systemId }` → `{ status: 'cancelled' } \| { status: 'invalid', reason: notGamelist\|tooLarge } \| { status: 'ready', token, file, entries, counts: { merge, replace }, gamelistOnly, skipped (≤ 50: `{ path, reason: noPath\|outsideFolder\|repeated }`), skippedTotal }`, where `merge` and `replace` (the Details choice) are each `{ all, onlyListed }` (showing every game or only the listed ones), and each of those is `{ matched, changed, added, removed, hidden, shown, total }` (`hidden`/`shown`: games hidden because the file doesn't list them / shown again; `total`: the games the system will show); `gamelistOnly` is the system's setting, which the dialog uses as the default for only listed games; NOT_FOUND for an unknown system and BUSY while a scan or a NextLevelOS import runs, both before any dialog; main shows the Open dialog, refuses a file over 64 MB, parses it, scans the system (`addNew: false`; a scan that doesn't complete fails the pick with INTERNAL `scanIncomplete`) and plans each combination against that system's games; writes nothing; main keeps the picked path and its SHA-256, the renderer only gets the token) and `library.gamelistImport.apply` (`{ token, details: merge\|replace, onlyListed: boolean, gamelistOnly?: true }` → that combination's counts and `backup`; `gamelistOnly` (only with `onlyListed`, else VALIDATION_FAILED) saves the system's `gamelistOnly` setting before anything is written; CONFLICT `noPick` when the token isn't the last pick's (or was applied already), CONFLICT `fileChanged` when the file changed since the pick, BUSY while a scan, a NextLevelOS import or another apply runs; backs up `library.db` to `<data>\backups\library-<time>-gamelist.db` (the last 3 kept), then re-plans and writes in one transaction, every statement bound to the system, then scans the system (`addNew: false`; a failure is logged, the import stands); emits `library.changed` for that system and `menus.changed` when a game was removed; kiosk: desktop for both). Since M3: `library.games.launchOverride` (`{ gameId }` → `{ profileId, core, extraArgs }`, empty when unset) and `library.games.setLaunchOverride` (`{ gameId, override }`; an empty override removes it; emits `library.changed`). Later: `library.menu.get` |
| Collections | Since M2c: `collections.list`, `collections.create` (`{ name }`), `collections.update` (`{ id, name?, sort?: manual\|title\|year }`), `collections.delete`, `collections.addGames` / `collections.removeGames` (`{ id, gameIds }` → summary; added games go in alphabetical order, each before the first member whose title sorts after it, FR-LIB-8), `collections.reorder` (`{ id, gameId, swapWithGameId }` swaps two members, so Move up / Move down act on the rows shown even when hidden members sit between them). Names are unique ignoring case (`NAME_TAKEN`); unknown ids → `NOT_FOUND` |
| Front-end | Since M4a: `frontend.menu` (→ `{ title, items: MenuNode[] }`; until M5 menus this is the generated menu: manufacturer categories → enabled systems with present games → filter nodes when a system's games carry ≥ 2 filters, then Collections; node ids `m:<slug>`, `s:<systemId>`, `s:<systemId>:f:<filter>`, `c:<collectionId>`), `frontend.games` (`{ nodeId }` → every present game of that system, filter or collection as `ThemeGame` rows with `filters`, indexed `media` kinds and (since M6b) `mediaVersions` (kind → file version for the media URL); hidden games included and flagged; unknown or non-game node → `NOT_FOUND`), `frontend.artIndex` (`{ themeId, refresh? }` → `{ packFiles, assetsFiles, manifest, warnings }`: files under `<themesPath>/<themeId>` and the art folder, up to four levels, `_UNSORTED_DO_NOT_DELETE` skipped; the pack `theme.json` parsed leniently; `warnings` are `{ code, field? }` with code `folderUnreadable`, `manifestInvalidJson`, `manifestNotObject`, `manifestIdMismatch`, `manifestFallbackInvalid`, `manifestArtNotObject`, `manifestArtWrongType` or `manifestSettingsNotObject` (since M4d; Settings shows them through i18n); cached until `refresh` or a folder change) |
| Menus | `menus.list`, `menus.get`, `menus.save` (whole tree + base revision), `menus.create`, `menus.delete`, `menus.setActive` |
| Scan | `scan.start` (`{ systemIds? }`; while a scan runs it returns that scan's status), `scan.cancel`, `scan.status`; all return `{ running, progress, last }` (`last` = summary with per-system present/added/moved/restored/missing, `enabledSystemIds` and, since M10-1, `missingLocations?: { name, path }[]` — the user's storage locations not found, never the Catalog folder). Without a library they fail with `LIBRARY_UNAVAILABLE` |
| Launch | Since M3: `launch.game` (`{ gameId }` → `{ launchId }` once the emulator started; exit arrives as `launch.finished`; one game at a time → `ALREADY_RUNNING`), `launch.test` (`{ emulator, profile, gameId }`, saved or draft → `{ executable, args, cwd, commandLine, exitCode, stderrTail, durationMs, error? }` after the emulator exits; never counted as a play), `launch.preview` (`{ emulator, profile, gameId? }` → rendered argv without checks; no game → an example ROM path), `launch.log` (`{ offset, limit ≤ 200 }` → `{ total, offset, entries }`, newest first), `launch.running` (→ `{ gameId, launchId }` or null). A draft whose `profile.emulatorId` isn't `emulator.id`, or whose templates have issues, fails with `VALIDATION_FAILED`. Errors: `NO_PROFILE`, `EMULATOR_MISSING`, `ROM_MISSING`, `CORE_MISSING`, `LAUNCH_FAILED` (`details.reason`: `script`, `emptyArchive`, `cwdMissing` or the spawn error code such as `ENOENT`; `details.path`, `exitCode`, `stderrTail`), each with `details.fix = { section, id? }` for **Fix in Settings**; the details are `LaunchErrorDetailsSchema` in `packages/shared` |
| Emulators | Since M3: `emulators.presets` (the shipped presets), `emulators.detect` (`{ folder }` → `{ presetId, executable }[]`, preset program names up to three folders deep, ignoring case; copies in a folder named like the program first) |
| Scraper | Since M6a: `scraper.credentials.status` (→ which of devId/devPassword/user/password are stored, and whether the OS store is available; never values), `scraper.credentials.set` (omitted = unchanged, null = removed), `scraper.test` (→ `{ user, requestsToday, maxRequestsPerDay }`). Since M6b: `scraper.systems` (`{ refresh? }` → ScreenScraper `{ id, name }[]`, cached 30 days; an empty answer is not cached), `scraper.search` (`{ gameId, title?, refresh? }` → `{ method: hash\|title, candidates: { providerGameId, name, year, region, similarity, thumb }[] }`; no `title` and a present file = ROM hash first; `thumb` is `nextlevel://scrape-thumb/<id>` for the first 8 candidates, never a ScreenScraper URL), `scraper.preview` (`{ gameId, providerGameId }` → per art kind `{ local, available }`, per field `{ current, scraped, locked }`), `scraper.apply` (`{ gameId, providerGameId, kinds, fields }` → `{ written, failed: { kind, code: notAvailable\|download\|write }[], game }`; ticked locked fields are written and stay locked, D19; a scan or import running, or another apply on the game → `BUSY`), `scraper.setSystemId` (`{ systemId, screenscraperId }` → saves `systems[id].screenscraperId`). Errors: `NO_SCRAPER_SYSTEM`, `NO_CREDENTIALS`, `SCRAPER_CREDENTIALS`, `SCRAPER_QUOTA`, `SCRAPER_UNAVAILABLE`, `SCRAPER_NETWORK`. Since M6c: `scraper.batch.start` (`{ scope: { systemIds } \| { gameIds ≤ 50,000 }, rules: { onlyMissing, kinds, fields (no title), regions } }` → `BatchStatus`; a job running or paused, or a scan or import running → `BUSY`), `scraper.batch.pause` (after the current game), `scraper.batch.resume`, `scraper.batch.cancel` (running: after the current game; paused: at once), `scraper.batch.status`; `BatchStatus` = `{ jobId, state: idle\|running\|paused\|finished, pausedReason: quota\|network\|credentials\|user\|media\|error\|null, resumeAt, total, done, applied, review, notFound, failed, current: { gameId, title }\|null, systemIds: string[]\|null }` (`systemIds`: the systems of a system-scope job, which **Show Needs review** opens; null for a selection). Since FR-SCR-8: `BatchStatus` adds optional `startedAt` and `resumedAt` (set when the job was picked up from the last session); `scraper.batch.details` (→ `{ status, scope, rules, startedAt, listed }` or null when idle; `listed` = games in the job's item list) and `scraper.batch.items` (`{ outcome?, cursor?: { handledAt, gameId }, limit ≤ 200 = 100 }` → `{ items: { gameId, title, systemId, outcome: applied\|review\|notFound\|failed\|skipped, provider, error, handledAt }[], next }`, newest first, keyset-paged) |
| Catalog | `catalog.list`, `catalog.get`, `catalog.install`, `catalog.uninstall`, `downloads.list`, `downloads.pause`, `downloads.resume`, `downloads.cancel` |
| Auth | Since M7b (`packages/shared/src/ipc/authContract.ts`): `auth.state` (→ `AuthState`: `disabled` \| `checking` \| `signedOut { reason, banner }` \| `signingIn` \| `deviceLimit { devices }` \| `signedIn { user, entitlement, offline, banner, remembered }`; reasons `cancelled`, `timeout`, `notAllowed`, `revoked`, `offlineExpired`, `unreachable`, `error`, `deleted` (M8), `updateRequired` (M10a: the API answered 426; the session is kept)), `auth.signIn` (opens the system browser; resolves when the sign-in ends), `auth.cancelSignIn`, `auth.signOut` (tokens removed, device freed on the API; library untouched), `auth.refreshEntitlement`, `auth.resolveDeviceLimit` (`{ revokeDeviceId }`), `auth.devices.list`, `auth.devices.revoke` (`{ deviceId }` → devices). Device calls offline fail with `API_UNREACHABLE`. M8 adds `auth.openCheckout`, `auth.openPortal`. Main talks to the API; the renderer never does |
| Updates | Since M10a (`packages/shared/src/ipc/updateContract.ts`, NFR-UPD-1, D53): `update.state` (→ `UpdateState`: `unsupported { reason: dev\|zip, availableVersion, releaseUrl }` \| `idle { lastCheck }` \| `checking` \| `downloading { version, percent }` \| `ready { version }` \| `error { code: network\|signature\|other }`), `update.check` (checks now, also with automatic checks off), `update.restart` (quit and install a downloaded update), `update.openRelease` (opens the release a zip copy found, else the releases page; main never opens a URL from the renderer); event `update.changed`. `app.openPath` key `licenses` opens the bundled third-party licenses file |
| Kiosk | Since M10b (`packages/shared/src/ipc/kioskContract.ts`, FR-SET-6, D54): `kiosk.state` (→ `{ enabled, locked, hide, retryAfterMs }`), `kiosk.unlock` (`{ pin }` → `{ ok: true }` \| `{ ok: false, retryAfterMs }`; 5 wrong → 60 s), `kiosk.lock`, `kiosk.configure` (`{ enabled, pin?, hide }`, unlocked only; turning it on needs a PIN); event `kiosk.changed`. While locked, the channels of each hidden part answer `KIOSK_LOCKED` in main (`main/kiosk/kioskGuards.ts`: what Settings and the Menu Editor change or open, incl. credentials, API keys, test launches, Explorer and the file dialogs → `settings`; library edits, collections, smart filters, scraping, exports and the museum gallery (`systems.personal.save`/`addImages`/`cleanup`, whose image picker is a native dialog) → `desktop`; `app.quit` and `update.restart` → `quit`; catalog install/uninstall/cancel → `catalog`; sign-out, device revoke, account export/delete → `account`). The front-end's channels are never guarded. Opening the desktop and switching themes have no channel: the renderer hides them and closes hidden apps' windows when kiosk locks. The window's own close (X, Alt+F4) is refused like `app.quit` |
| Import | Since M5d: `import.inspect` (`{ folder }` → `{ emulatorsFolder }`: `<parent of NextLevelOS's first storage location>\emulators` when it exists, else null; D14), `import.dryRun` (`{ folder, emulatorsFolder, essentialsOnly? }`; `essentialsOnly` (M10-1, D63) imports only collections named "… Essentials" and reports the others `notEssentials` → `ImportReport`: `source`, `token`, `counts`, per-system `{ systemId, entries, withFile, missing, newFiles }`, `mapped` / `unmapped` / `willReplace` items `{ area, key, reason, detail?, count? }`; writes nothing), `import.apply` (`{ folder, emulatorsFolder, reportToken, essentialsOnly? }` → `{ games: { matched, inserted, missing }, collections, menus, settingsBackupId, durationMs }`; folder changed since the dry run → `CONFLICT` with `details.reason: 'folderChanged'`, a scan or import running → `BUSY`, both before any write). Schemas in `packages/shared/src/import/` |
| System | `app.paths`, `app.openPath` (takes a folder key `data`/`backups`/`logs`, never a path), `app.pickFolder` (`{ title?, startIn? }` → path or null; native dialog in main; since FR-LIB-15 `startIn` (≤ 20 folders): the dialog opens in the first that exists), `app.pickFile` (`{ kind: 'executable', title? }` → path or null; `.exe` filter), `app.version`, `app.quit`, `app.reportError` (`{ where: theme\|window\|shell, id, message, stack? }`: a crash an error boundary caught, written to the log; NFR-REL-2, never kiosk-guarded) (kiosk: `kiosk.*`, below) |

**Events (main → renderer):** `settings.changed`, `scan.progress`, `scan.finished`,
`launch.started`, `launch.finished`, `downloads.progress`, `downloads.finished`,
`auth.changed` (since M7b: `AuthState`, after every change), `library.changed` (`{ systems, gameIds? }`; `gameIds` names the games a metadata, flag or relink change touched). Since M2b
`scan.progress`, `scan.finished`, `settings.changed` and `library.changed` exist: schemas in
`packages/shared/src/ipc/events.ts`, sent on `event:<name>` channels after main validates the
payload, received with `window.nextlevel.on(event, listener)` (returns an unsubscribe function;
unknown events are ignored). Since M5d `import.progress` (`{ stage: settings|scan|games|collections|menus, done, total }`; the dry run reports `scan` while it walks). Since M6c `scraper.batch.progress` (`BatchStatus`, after every change of the batch job). Since M3 `launch.started` (`{ launchId, gameId }`) and `launch.finished` (`{ launchId, gameId, exitCode, durationMs, counted, error? }`; `counted` is false and `error` set when the exit code wasn't 0 within 10 s).

**Media (since M4a):** `nextlevel://media/<gameId>/<kind>` serves the file the media index
(`game_media`) holds for that game and kind; since M6b an optional `?v=<version>` (the file's
mtime in ms) makes a replaced file a new URL, and `nextlevel://scrape-thumb/<providerGameId>`
serves the box thumbnail of a candidate from the last searches (main downloads it; unknown ids
404); `nextlevel://art/assets/<rel>` and
`nextlevel://art/pack/<themeId>/<rel>` serve files under the art folder or that theme's pack
(`<rel>` segments are URL-encoded; `..`, `\`, `:` and empty segments are refused). The resolved
real path must stay inside its root, so links and junctions can't escape. Ranged requests get
206/416 with `Accept-Ranges: bytes`; anything else that doesn't resolve is 404, non-GET is 405. The
protocol never accepts raw file paths (`packages/shared/src/frontend/urls.ts` builds and parses
the URLs).

**Remote images (FR-MUS-4, D67, [ADR-016](adr/ADR-016-remote-image-cache.md)):**
`nextlevel://remote-image/<base64url(https URL)>` serves a Systems museum model photo that main
fetched and cached (`remoteImageUrl(url)` builds it; the decoded URL must be `https://` and at most
2048 characters, else the URL is refused or 404). Main fetches only public hosts (loopback, private,
link-local, CGNAT and `.local` names are refused), follows up to 5 redirects by hand and re-checks
each hop, sends no cookies, times out after 15 s and accepts only png/jpeg/gif/webp up to 5 MiB. Files
are kept in `<data>\cache\remote-images` (200 MiB in all, oldest evicted); a failed URL is not retried
for 24 h. The renderer CSP is unchanged.

**System museum (FR-MUS-1..5):** `systems.info.list` (→ `SystemInfoSummary[]`, one per catalog and
custom system), `systems.info.get` (`{ systemId }` → `{ entry, edited }`: the saved entry if any, else
the shipped seed, else one built from the system definition; NOT_FOUND for an unknown system), `systems.info.save` (`{ systemId, entry }` → the saved entry;
replaces the shipped one), `systems.info.reset` (`{ systemId }` → the shipped entry; deletes the local
edit) and `systems.info.forTheme` (`{ systemId }` → `ThemeSystemInfo | null`: the merged entry with
`topGames` resolved to owned games; null for an unknown system). Schemas:
`packages/shared/src/systems/info.ts`, `ipc/systemInfoContract.ts`. Save and reset emit
`systems.infoChanged` (`{ systemId }`), which themes use to refresh their cached entry. Every served
entry and list row carries a `kind` (FR-MUS-10): the saved entry's `kind`, else the system's shipped
kind (also for an entry saved before `kind` existed); reset returns the shipped kind. Save stores
`kind` only when it differs from the shipped kind. `systems.info.forTheme` also carries `kind`; themes
ignore it.

**Museum notes and gallery (FR-MUS-6..9):** `systems.info.list` summaries also carry `hasNotes` (the owner wrote notes) and `changedAt` (ISO time the entry or the personal record last changed, else null; the Home page orders by it). `systems.personal.get` (`{ systemId }` -> `SystemPersonal`, empty when none or without a library; INTERNAL when the stored row no longer validates, which the screen shows as notes and gallery unavailable), `systems.personal.save` (`{ systemId, personal }` -> saved record; deletes stored images it no longer lists and emits `systems.infoChanged`; VALIDATION_FAILED when `personal.systemId` differs, LIBRARY_UNAVAILABLE without a library, INTERNAL without writing when the stored row no longer validates), `systems.personal.addImages` (`{ systemId }` -> `{ added, rejected }`: main opens the picker and copies the chosen files in; a rejected image is `{ name, reason: 'type' | 'size' | 'unreadable' | 'copy' }`, `copy` when the file was read but copying it into the museum folder failed; LIBRARY_UNAVAILABLE without a library, before any picker opens) and `systems.personal.cleanup` (`{ systemId }` -> void: deletes stored images the saved record does not list). Images are only ever pruned against a stored record that was read and validated: without a library cleanup does nothing, and when the stored row no longer validates cleanup deletes no file and save refuses to overwrite it, so the images it lists are never orphaned. All four reject an unknown system. `nextlevel://museum-image/<systemId>/<uuid>.<ext>` serves one gallery image from `<dataDir>/museum/` (`museumImageUrl` builds it); both segments are validated, anything else is 404. Schemas: `packages/shared/src/systems/personal.ts`, `ipc/systemInfoContract.ts`.
