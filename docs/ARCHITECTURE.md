# Architecture

## Structure

```
src/lib/schema.ts         zod: decision doc, ratings doc, template payloads (types via z.infer)
src/lib/engine/           pure TS calculation engine (no SvelteKit/DB/browser imports)
  compute.ts weights.ts sensitivity.ts prng.ts aggregate.ts types.ts index.ts
src/lib/server/           server-only: db.ts (only node:sqlite user), migrate.ts + migrations/*.sql,
                          repo.ts (all queries + business rules), actor.ts (getActor), auth.ts,
                          context.ts (wires repo/db), http.ts (api() wrapper), report.ts
src/lib/client/           workspace.svelte.ts: client-held documents, debounced save, conflict handling
src/lib/components/       workspace tabs (Setup/Weights/Rate/Results/Decide), charts (hand-written SVG)
src/lib/report.ts         pure Markdown report; src/lib/markdown.ts is the single renderMarkdown()
src/lib/i18n/             t(key, params); en.ts is the source, other locales `satisfies Messages`
src/routes/(app)/         authenticated pages: list, /d/[id], /templates, report.md download
src/routes/s/[token]/     public read-only share page and its files
src/routes/api/           JSON endpoints (decisions, ratings, attachments, share, templates)
src/hooks.server.ts       session check, login rate limit
e2e/                      Playwright specs (incl. zz-a11y.spec.ts with axe)
```

## Data flow

1. `/d/[id]` `load` returns the decision document, ratings document and their versions.
2. The client keeps both in `$state`; the engine runs in the browser for all results.
3. Edits trigger a debounced `PUT /api/decisions/[id]` or `/ratings` with `{ version, doc }`.
4. `repo` validates with zod, applies business rules, writes only if `version` matches (else 409 with the current doc), then increments the version. Decided decisions are locked.
5. The server runs the engine only for the Markdown report and the share page.
6. Attachments are separate multipart endpoints; unreferenced files are swept.

## Extension steps (SPEC §10)

Constraints already in place: ratings are one row per `(decision_id, rater_id)` (v1: `'owner'`), decisions carry `owner_id`, doc and ratings have independent versions, all server code gets the user from `getActor(event)`, `RatingCell` takes `ratings[]`, and `aggregateCell` is the single aggregation point.

### Users table and real auth

1. Add migration `002_users.sql`: `users(id, email UNIQUE, name, password_hash, created_at)`; sessions either a `sessions` table or signed cookies as today but keyed by user id.
2. Replace the password check in `auth.ts`/`hooks.server.ts` with per-user login; store the user in `event.locals`.
3. Change `getActor` (`actor.ts`) to read that user and return `{ id: user.id, role }`. No other code may read the cookie.
4. Make `repo.create` use `actor.id` as `owner_id` (migrate existing `'owner'` rows to the first admin user) and filter `list()`/`get()` by ownership or membership. Keep share tokens public.
5. Add login/registration pages; keep the per-IP login rate limit.

### Invitations

1. Migration `003_members.sql`: `decision_members(decision_id, user_id, role, invited_by)` and `invitations(token_hash, decision_id, email, role, expires_at, accepted_at)`.
2. Endpoints: create/revoke invitation (owner only), accept (`/invite/[token]`, requires login), list/remove members.
3. In `repo`, add an `assertCanRead/Write(actor, decisionId)` helper used by every method; the decision document stays owner-writable, raters only write their own ratings.
4. UI: a "Members" section in the Decide tab. Add i18n keys.

### Per-rater blind rating and reveal

1. `getRatings(id)` → `getRatings(id, actor)` and `putRatings(id, actor, body)`: key the row by `actor.id` (instead of the constant `'owner'`); add `listRatings(id)` for all raters.
2. Add `ratings_revealed` (boolean or timestamp) to the decision document/columns. While false, the API returns a rater only their own ratings document; the owner/others are not exposed to it (enforce on the server, not only in the UI).
3. A "Reveal ratings" action (owner) sets the flag; after that `load` returns all raters' documents. Decided/locking rules apply per rater document.
4. The workspace store holds `ratings: Record<raterId, RatingsDoc>`, saves only the actor's own document (its own version), and the Rate tab edits only that one.

### Aggregation

1. Implement `aggregateCell(ratings[])` in `engine/aggregate.ts` (remove `NotImplemented`): value = mean of values; `min`/`max` = lowest min / highest max, and also return the spread (e.g. `sd` or the range of values).
2. The engine's `RatingInput` per cell becomes the list of raters' ratings; `compute.ts` already calls `aggregateCell` per cell. Add unit tests for 1, 2 and N raters and missing raters.
3. `RatingCell` already receives `ratings[]`: show the mean, plus the spread (e.g. "±", range or one dot per rater) and a "n of m raters" count.
4. Update the report to list per-rater values once revealed.
