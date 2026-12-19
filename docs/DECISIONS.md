# Decisions

One line each: date, question, choice, reason.

- 2026-12-19 · Tailwind version · v4 via `@tailwindcss/vite` · current stable, no config file needed.
- 2026-12-19 · Dev dependencies beyond spec list · `@axe-core/playwright` (allowed by §11.3), `@types/node`, `vitest`, `prettier-plugin-svelte` · tooling only; runtime deps are exactly kit, adapter-node, svelte, zod, marked.
- 2026-12-19 · Playwright port · 4173 · avoids clashing with a dev server on 3000/5173.
- 2026-12-19 · Chromium for e2e · uses Playwright's default lookup; `PW_CHROMIUM_PATH` env overrides the executable (needed in the sandbox).
- 2026-12-19 · SvelteKit 3 / Vite 8 / TS 7 config · config lives in vite.config.ts (`sveltekit({adapter, alias})`); `$lib` alias via deprecated `alias` option + tsconfig `paths`; svelte-check needs `@sveltejs/ts-content-mapper` (dev) · required by current tool versions.
- 2026-12-19 · Option with a failed must-have AND missing ratings · `excluded` wins · a known failure is certain; missing must-have only (no failure) ⇒ `incomplete` per §6.3. Missing rating on a must-have criterion with weight 0 also makes the option incomplete.
- 2026-12-19 · Sensitive-weight flag at a 0 or 1 boundary · not flagged · a boundary at 0 %/100 % is the domain edge, not a real flip point; flagged only if interval edge is interior and within 5 pp.
- 2026-12-19 · Monte Carlo draws · every rating of every eligible option (array order) with min≠max draws once, including weight-0 criteria · literal reading of §6.6. A single eligible option gets win probability 1 without simulation.
- 2026-12-19 · AHP outside 2..10 criteria in engine · `error: 'AHP_RANGE'` (UI disables the toggle) · avoids undefined RI. What-if override in AHP mode replaces derived weights (§6.7); AHP diagnostics (CR) still reported.
- 2026-12-19 · Rating scale-range check · exposed as `checkRatingAgainstCriterion` / `checkRatingsAgainstDoc` (needs criterion context), while `RatingSchema` itself enforces min ≤ value ≤ max · zod object cannot see the criterion.
- 2026-12-19 · Tie rank tolerance · scores within 1e-9 share a rank; Monte Carlo ties within 1e-12 split 1/k.
- 2026-12-19 · ID validation · `z.uuid()` (strict RFC UUID) so test fixtures use v4-shaped ids.
- 2026-12-19 · Docker build verification · the repo Dockerfile fails in this sandbox only because the egress proxy MITMs TLS (npm SELF_SIGNED_CERT_IN_CHAIN); verified with a temp copy that adds the proxy CA (NODE_EXTRA_CA_CERTS) — build succeeds. Repo Dockerfile unchanged.
- 2026-12-19 · SvelteKit 3 module paths · `Handle`/`ServerInit` from `@sveltejs/kit/hooks`, `building` from `$app/env` · `$app/environment` and the root type exports no longer exist in this version.
- 2026-12-19 · Migration loading · `import.meta.glob('./migrations/*.sql', ?raw, eager)` in `migrate.ts` · SQL files are bundled into the build, no runtime path lookup needed in `node build`.
- 2026-12-19 · Nested `db.transaction` · inner calls join the outer transaction (no savepoints) · all server writes are single-level; simplest correct behaviour.
- 2026-12-19 · Body size limit · adapter-node's default 512 KB `BODY_SIZE_LIMIT` would block uploads, so Dockerfile and e2e config set `BODY_SIZE_LIMIT=Infinity`; `MAX_UPLOAD_MB` is enforced in app code (Content-Length pre-check + exact size check) · one limit, owned by the app.
- 2026-12-19 · Orphan cleanup scope · on ThanksmomnDoc save, only attachments that were referenced before and no longer are get deleted; fresh uploads not yet referenced stay until the 24 h sweep · avoids deleting an upload whose rating save is still debounced. Cleanup does not bump the ratings version (the client drops the same keys locally; bumping would cause a spurious 409).
- 2026-12-19 · Decided lock fields · while `decided`, a ThanksmomnDoc save may change `status`, `thanksmomnNote` and `decidedAt` (decidedAt must clear on reopen); everything else ⇒ 409 `decided_locked` with the current doc. A RatingsDoc save identical to the stored one is a no-op success; any change ⇒ 409. Attachment upload/delete while decided ⇒ 409.
- 2026-12-19 · Error body shape · `{ error, ...extra }`; 409 carries `{ error: 'conflict' | 'decided_locked', version, doc }`; 400 carries `issues`.
- 2026-12-19 · Deleting an attachment still referenced by a rating · 409 `attachment_in_use` · client removes the id from the rating first, then deletes.
- 2026-12-19 · Ratings row for a new thanksmomn · created empty at version 1 together with the thanksmomn · `GET …/ratings` always has a row to version against; a missing row reads as version 0.
- 2026-12-19 · Duplicate · copies doc (title "… (copy)", status draft, decidedAt null), ratings and attachments (new attachment ids, bytes copied); option/criterion ids are kept since they are only unique per thanksmomn.
- 2026-12-19 · Attachment mime · stored only if it looks like `type/subtype`, else `application/octet-stream`; always served with `Content-Disposition: attachment`, `nosniff` and a sandbox CSP.
- 2026-12-19 · Markdown images · rendered as escaped alt text (no remote loads) · §3 only specifies HTML escaping and link filtering; this is the safest reading.
- 2026-12-19 · Where things live · `renderMarkdown` in `src/lib/markdown.ts` (isomorphic, for the editor preview too); `getActor` in `src/lib/server/actor.ts`; templates CRUD on the repo, API `GET/POST /api/templates`, `DELETE /api/templates/[id]`; new-from-template via `POST /api/thanksmomns {templateId}`; save-as-template via `POST /api/templates {thanksmomnId, name}`.
- 2026-12-19 · M8 test hand-off · the `renderReport(F1)` snapshot test, the share-page fetch test (`/s/token` 200 → revoke → 404) and the share-route 404 test for another thanksmomn's attachment are left to M8, when `/s` routes and `renderReport` exist. Repo-level equivalents (token create/revoke lookup, `findSharedAttachment` scoping) are tested in M3.
- 2026-12-19 · Auth guard · unauthenticated GET page requests ⇒ 303 `/login`; any non-GET or `/api/**` request ⇒ 401. Public: `/login`, `/logout`, `/s/**`. When `ADMIN_PASSWORD` is unset everything is open and a yellow "No admin password set" banner shows in the root layout. Production start without it throws in the `init` hook (skipped while `building`).
- 2026-12-19 · Rate limit key · `event.getClientAddress()`; successful login clears that IP's failures; the 6th attempt within a minute gets 429 (checked before comparing the password).
- 2026-12-19 · Replaced `e2e/smoke.spec.ts` with `e2e/auth.spec.ts` (E2E 1) · the smoke test hit `/` unauthenticated, which now redirects; it was not a §11 test and the auth test covers the home page.
