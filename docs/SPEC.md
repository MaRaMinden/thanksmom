# SPEC — "Thanksmom" (working title): Structured, evidence-based thanksmomn app

Version 1.2 · 2026-12-19 (simplified stack: document storage, no ORM, Node 26 + node:sqlite) · Owner: Matteo
Audience: Claude Code, implementing **autonomously**. Read this whole file before writing code.

---

## 0. How to work on this spec (instructions for the implementing agent)

1. **Do not ask the owner questions.** If something is unclear, take the simplest option consistent with this spec, record it in `docs/DECISIONS.md` (one line: date, question, choice, reason), and continue.
2. Work through the milestones in §12 **in order**. Commit after each milestone, with a message `M<n>: <title>`.
3. A milestone is done only when `npm run verify` (§11.4) passes. Never mark work done with failing or skipped tests. Never weaken or delete a test from §11 to make it pass.
4. The calculation engine (§6) is pure TypeScript with **no** imports from SvelteKit, the DB or the browser. It is the most important part: build and test it first.
5. Keep dependencies minimal. Before adding any runtime dependency not listed in §3, write a justification in `docs/DECISIONS.md`.
6. Copy §0 and §11.4 into a `CLAUDE.md` at the repo root, so future sessions follow the same rules.

---

## 1. Purpose

A web app where one person makes a **structured, evidenced thanksmomn**:

- define **options** (alternatives) and **criteria**,
- **weight** the criteria, either by direct weights or by pairwise comparison (AHP),
- **rate** each option on each criterion, with a likely value, a min–max uncertainty range and evidence (text, links, files, confidence),
- get a **ranking**, with must-have knock-outs, score ranges, a win probability and a sensitivity analysis,
- **record** the final choice with a written justification, and **share** a read-only report.

v1 has a single user. The data model and code structure must make **multi-rater collaboration** cheap to add later (§10).

## 2. Scope

### In scope (v1)

- Thanksmomns: create, list, rename, duplicate, delete, set status (draft or decided).
- Criteria: CRUD, reorder, type (scale or raw value), reference range, must-have threshold.
- Weighting modes per thanksmomn: `direct` and `ahp`. Both weight sets are stored, and one is active.
- Options: CRUD, reorder, description, links.
- Ratings: value, min, max, confidence label, justification (Markdown), links, file attachments.
- Results: weighted score, must-have exclusion, score ranges, Monte Carlo win probability, completeness.
- Sensitivity: non-persistent what-if weight sliders, plus a stability interval per criterion.
- Templates: built-in ones, "save as template" and "new thanksmomn from template".
- Recording a thanksmomn: chosen option, thanksmomn note, lock or reopen.
- Export: Markdown report download. A read-only share link renders the same report.
- Protection: one admin password, set by environment variable.
- UI in English, fully i18n-ready.
- Docker image, with persistent data in one volume.

### Out of scope (v1). Do not build.

User accounts, multiple raters, invitations, comments, real-time collaboration, PDF export, JSON import/export, snapshots or version history, outcome review, TOPSIS or other methods, pairwise comparison of options, mobile apps, emails or notifications.

## 3. Technology (fixed)

| Concern        | Choice                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language       | TypeScript, `strict: true`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Framework      | SvelteKit (latest stable, Svelte 5 runes), `@sveltejs/adapter-node`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| DB             | SQLite via Node's built-in **`node:sqlite`** (`DatabaseSync`), **plain SQL, no ORM**. Only `src/lib/server/db.ts` may import `node:sqlite`. It exposes a minimal interface (`exec`, `get`, `all`, `run`, `transaction(fn)`), so swapping in `better-sqlite3` later means changing that one file. `node:sqlite` is "release candidate" in Node 26: if any API needed here is missing or broken, switch db.ts to `better-sqlite3` and log the switch in `docs/DECISIONS.md`. Migrations are numbered `.sql` files in `src/lib/server/migrations/`, applied by a ~30-line runner that tracks `PRAGMA user_version` |
| Schema / types | `zod`: **one** schema module (`src/lib/schema.ts`) defines the thanksmomn document, the ratings document and template payloads. TS types are derived with `z.infer`. Every write is validated with it, both server- and client-side                                                                                                                                                                                                                                                                                                                                                                             |
| Styling        | Tailwind CSS                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Charts         | Hand-written SVG Svelte components (no chart library)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Markdown       | `marked` only. A custom renderer escapes **all** raw HTML (block and inline) and renders links only for `http:`/`https:` URLs (anything else is plain text). No HTML sanitiser dependency                                                                                                                                                                                                                                                                                                                                                                                                                       |
| IDs            | `crypto.randomUUID()`. Share tokens: 32 bytes from `crypto.randomBytes`, base64url                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Tests          | Vitest (unit and integration), Playwright (e2e, Chromium only), `@axe-core/playwright`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Lint/format    | Prettier + `svelte-check`. tsconfig: `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`. No ESLint                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Runtime        | Node 26 LTS (`"engines": { "node": ">=26" }`, `.nvmrc` = `26`). Docker multi-stage image `node:26-slim`. No native modules, so the image needs no build toolchain                                                                                                                                                                                                                                                                                                                                                                                                                                               |

Runtime dependencies are exactly: `@sveltejs/kit` (+ adapter-node), `svelte`, `zod`, `marked`. Anything else needs a justification in `docs/DECISIONS.md`.

### Data flow (client-held documents)

- A workspace page loads the thanksmomn document, the ratings document and their versions in one `load`.
- The client keeps both documents in Svelte `$state`. **All results (§6) are computed in the browser** with the engine. The server runs the engine only to render the share page and the Markdown report.
- Edits update local state immediately. A debounced save (500 ms after the last change, and on `visibilitychange`/`pagehide`) sends the whole changed document to `PUT /api/thanksmomns/[id]` or `PUT /api/thanksmomns/[id]/ratings`, with `{ version, doc }`.
- The server validates with zod, checks business rules (§5 rules), and writes only if the stored `version` matches, then increments it. On a mismatch it returns **409 with the current document**; the client shows "This thanksmomn was changed elsewhere — reload" and reloads.
- File uploads are separate multipart endpoints (§5).
- A save indicator shows: "Saving…", "Saved", or "Not saved — retrying" (retry with backoff 1 s, 2 s, 5 s, then stay red with a "Retry" button).
- Progressive enhancement (working without JavaScript) is **not** required.

## 4. Configuration

| Env var          | Default  | Meaning                                                                                                                                                                  |
| ---------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATA_DIR`       | `./data` | Holds `thanksmom.sqlite` and `files/`                                                                                                                                    |
| `ADMIN_PASSWORD` | —        | Required when `NODE_ENV=production`; the server refuses to start without it. In dev or test, if unset, editing is open and a yellow banner says "No admin password set". |
| `ORIGIN`         | —        | Standard adapter-node setting                                                                                                                                            |
| `MAX_UPLOAD_MB`  | `20`     | Per-file upload limit                                                                                                                                                    |

Migrations run automatically on startup.

## 5. Data model

### 5.1 SQLite tables (the only tables)

```sql
thanksmomns  (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT 'owner',
            share_token TEXT UNIQUE NULL, version INTEGER NOT NULL DEFAULT 1,
            doc TEXT NOT NULL,                -- JSON, ThanksmomnDoc
            created_at TEXT, updated_at TEXT)
ratings    (thanksmomn_id TEXT REFERENCES thanksmomns(id) ON DELETE CASCADE,
            rater_id TEXT NOT NULL,           -- v1 always 'owner'
            version INTEGER NOT NULL DEFAULT 1,
            doc TEXT NOT NULL,                -- JSON, RatingsDoc
            updated_at TEXT,
            PRIMARY KEY (thanksmomn_id, rater_id))
templates  (id TEXT PRIMARY KEY, name TEXT, description TEXT,
            payload TEXT NOT NULL,            -- JSON, TemplatePayload
            created_at TEXT)                  -- user-saved templates only
attachments(id TEXT PRIMARY KEY, thanksmomn_id TEXT REFERENCES thanksmomns(id) ON DELETE CASCADE,
            filename TEXT, mime TEXT, size_bytes INTEGER, created_at TEXT)
```

`PRAGMA foreign_keys = ON` and `journal_mode = WAL`. Users are not a table in v1. The actor is always `'owner'` (§10).
Attachment metadata lives in its own table, not in the JSON, so the bytes on disk and their metadata are created and deleted together, in one place.

### 5.2 Documents (zod, `src/lib/schema.ts`)

Arrays are ordered, and their order is the display order (there are no `position` fields). All ids are UUIDs.

```ts
ThanksmomnDoc = {
  schemaVersion: 1,
  title: string (1..200), description: string (md, ≤20k),
  status: 'draft' | 'decided',
  weightingMode: 'direct' | 'ahp',
  mcSeed: int (≥0, <2^32), default 42,
  chosenOptionId: uuid | null, thanksmomnNote: string (md) , decidedAt: ISO string | null,
  criteria: Criterion[] (≤30),
  options:  Option[]    (≤50),
  ahpJudgments: { a: uuid, b: uuid, value: number }[]
    // value ∈ {1/9,1/8,…,1/2,1,2,…,9}: how much more important a is than b.
    // Each unordered pair at most once, stored with a < b (string compare); invert the value when normalising.
}
Criterion = { id, name (1..100), description (md),
  kind: 'scale' | 'raw', unit: string | null,
  worst: number, best: number,            // worst ≠ best; best < worst ⇒ lower is better
  step: number | null,                    // kind='scale' only, > 0
  directWeight: number (0..100), default 50,
  mustHaveThreshold: number | null }      // criterion units; null = not a must-have
Option = { id, name (1..100), description (md), links: Link[] }
Link = { url: http(s) URL, title: string | null }

RatingsDoc = { schemaVersion: 1,
  ratings: Record<`${optionId}:${criterionId}`, Rating> }
Rating = { value: number, min: number, max: number,
  confidence: 'low' | 'medium' | 'high' | null,
  justification: string (md, ≤20k),
  links: Link[], attachmentIds: uuid[] }

TemplatePayload = { weightingMode, criteria: Omit<Criterion,'id'>[],
  ahpJudgments: { aIndex: int, bIndex: int, value: number }[] }
```

Built-in templates are a TypeScript constant (`src/lib/templates.ts`, §7), not database rows. `/templates` merges the constant list with the database list, and only user templates can be deleted.

### 5.3 Rules (enforced by zod refinements and server checks, same code on client)

- Rating: `min ≤ value ≤ max`. For `kind='scale'`, all three lie within `[min(worst,best), max(worst,best)]`. For `kind='raw'`, values may lie outside the reference range (clamped in §6.1).
- A new rating starts with `min = max = value`. The user edits min and max explicitly.
- Referential integrity inside documents: `chosenOptionId` and AHP ids must exist in the doc. On save of a ThanksmomnDoc, the server **drops orphaned ratings** (keys whose option or criterion no longer exists) from every RatingsDoc of that thanksmomn in the same transaction, and deletes attachments no longer referenced by any rating (DB row and file).
- A RatingsDoc whose key refers to an unknown option or criterion, or whose `attachmentIds` refer to another thanksmomn's attachments, is rejected with 400.
- Files: `POST /api/thanksmomns/[id]/attachments` (multipart, enforces `MAX_UPLOAD_MB`) stores the bytes at `DATA_DIR/files/<attachment id>`, never under the user's filename, and returns the id. The client then adds the id to the rating. Attachments not referenced by any rating 24 h after upload are deleted on startup (sweep).
- Deleting a thanksmomn deletes its attachment files on disk.
- `status='decided'` ⇒ the server rejects (409) any ThanksmomnDoc or RatingsDoc save that changes anything other than `status` (reopening) and `thanksmomnNote`. The UI is read-only.
- Unknown `schemaVersion` ⇒ 400. Future document migrations are pure functions `migrateDoc(vN) → vN+1`, applied on load.

## 6. Calculation engine (`src/lib/engine/`, pure TS)

Input: a plain `ThanksmomnModel` object (criteria, options, weights, ratings, seed). Output: a `Result` object. All results are rounded only at display time.

### 6.1 Normalisation

For criterion c and value v: `norm(v) = clamp((v − worst) / (best − worst), 0, 1)`.
This handles both directions: if `best < worst`, lower values score higher.

### 6.2 Weights

- **Direct:** `w_i = direct_weight_i / Σ direct_weight`. If the sum is 0, the result is in state `error: 'NO_WEIGHTS'`.
- **AHP:** build an n×n matrix A with `A[i][i]=1`, `A[i][j]=judgment`, `A[j][i]=1/judgment`. Missing judgments default to 1, and the UI shows "k of n(n−1)/2 comparisons made".
  `g_i = (Π_j A[i][j])^(1/n)`, `w_i = g_i / Σ g`.
  Consistency: `λmax = mean_i((A·w)_i / w_i)`, `CI = (λmax − n)/(n − 1)`, `CR = CI / RI[n]` with
  `RI = {1:0, 2:0, 3:0.58, 4:0.90, 5:1.12, 6:1.24, 7:1.32, 8:1.41, 9:1.45, 10:1.49}`. For n ≤ 2, CR = 0.
  If CR > 0.10, show a non-blocking warning, and name the judgment pair with the largest `|A[i][j]·w_j/w_i − 1|` as "most inconsistent".
  AHP mode is available only for 2 ≤ n ≤ 10 criteria. Outside that range, the mode toggle is disabled with an explanation.

### 6.3 Must-haves

An option **fails** criterion c if c has a threshold and `norm(rating.value) < norm(threshold)`, i.e. its likely value is worse than the threshold. Failing any must-have ⇒ the option is `excluded`, with reasons (`criterion name, value, threshold`).
An option is **at risk** if it passes on `value`, but `norm(min)` or `norm(max)`, whichever is worse, fails.
A missing rating on a must-have criterion ⇒ the option is `incomplete` (not excluded).

### 6.4 Completeness

An option is `complete` if it has a rating for every criterion with `w_i > 0`. Incomplete options are listed separately with a partial score and a list of what's missing. They are **never** ranked, never counted as winner and never in the Monte Carlo. Missing ratings are **never** treated as 0.

### 6.5 Scores

For each eligible option (complete and not excluded):

- `score = 100 · Σ w_i · norm(value_i)`
- `scoreMin = 100 · Σ w_i · min(norm(min_i), norm(max_i))`, and `scoreMax` likewise with max.
  Rank by `score` descending. Ties share a rank and are ordered by option order (array index).

### 6.6 Win probability (Monte Carlo)

- PRNG: **mulberry32** seeded with `ThanksmomnDoc.mcSeed`. Implement it in the engine, no dependency.
- N = 10 000 iterations. In each, for every rating, draw from a triangular distribution (a=min, c=value, b=max) using inverse CDF with one uniform draw. If min = max, use the value and **consume no draw**. The draw order is fixed: options in array order, then criteria in array order.
- Compute every eligible option's score. The highest wins. Ties split 1/k.
- `winProbability[option] = wins / N`. Identical input and seed ⇒ identical output (tested).
- Show the seed in the UI with a "re-run with new seed" button, which stores a new random seed.

### 6.7 Sensitivity

- **What-if mode:** sliders for each criterion weight (in direct mode the raw weight; in AHP mode it overrides the derived normalised weight). Results recompute live **client-side** using the same engine. "Reset" restores the stored weights, and nothing persists unless the user clicks "Apply as direct weights". That switches the thanksmomn to direct mode, writes the values and asks for confirmation first.
- **Stability interval per criterion i:** vary `w_i = t ∈ [0,1]`, and scale all other weights proportionally: `w_j' = w_j · (1−t)/(1−w_i)`. If `w_i = 1`, the others share `1−t` equally. Every option's score is linear in t. Compute exactly, by line intersections, the maximal interval `[t_lo, t_hi]` containing the current `w_i` in which the **current top option** remains (possibly tied) top among eligible options. Display: "Winner stays the same while <criterion> weight is between 13.0 % and 100 %". Criteria whose interval is narrower than ±5 percentage points around the current weight are flagged "thanksmomn is sensitive to this weight".
- Excluded and incomplete options are not part of sensitivity.

### 6.8 Future-proof aggregation hook

The engine receives ratings as `RatingInput[]` that may contain several raters per cell. A function `aggregateCell(ratings: RatingInput[]): {value,min,max} | null` is the single place where several raters are combined. v1 implementation: exactly one rating, or null. Unit-test that more than one rating throws `NotImplemented`.

## 7. UI / screens

Layout: a left sidebar lists thanksmomns (title, status badge). Main area is the selected thanksmomn. Must work at viewport widths ≥ 375 px (mobile is usable, not optimised). Everything is keyboard-accessible, and form fields have labels.

1. **Home / thanksmomn list** (`/`): list with title, status, updated date, option and criteria counts. Buttons: "New thanksmomn" (blank or from template), duplicate, delete (with a confirm dialog).
2. **Thanksmomn workspace** (`/d/[id]`) with tabs. The active tab is kept in the URL (`?tab=`). All tabs work on the client-held documents (§3 Data flow):
   - **Setup:** title, description, options list (add, edit, reorder, delete, links), criteria list (add, edit, reorder, delete). The criterion editor has fields for kind, unit, worst, best (with a direction hint, "lower is better" or "higher is better"), step, and a must-have toggle with threshold.
   - **Weights:** a mode toggle (Direct / Pairwise). Direct mode shows sliders 0–100 plus numeric inputs, the resulting normalised % per criterion and a bar chart. Pairwise mode shows a list of all pairs, each with a 17-step slider (A 9× … equal … B 9×) labelled in words ("A is moderately more important"). Below it: the resulting weights, CR, an inconsistency warning, and the most inconsistent pair.
   - **Rate:** a matrix grid with options as rows and criteria as columns. Each cell shows the value (with min–max in small text), a confidence dot, and paperclip or link icons. Clicking a cell opens a side panel with value, min and max (validated live), confidence, justification (Markdown editor with preview), links (add/remove) and file attachments (upload, download, delete). Missing cells are visibly empty and are counted in a header ("7 of 9 ratings").
   - **Results:**
     (a) Ranking table: rank, option, score, score range, win probability.
     (b) SVG chart: a horizontal bar per option showing score, with a range whisker.
     (c) A stacked-bar breakdown of each option's score contribution per criterion.
     (d) Excluded options with reasons, at-risk flags and incomplete options with what's missing.
     (e) Sensitivity: the stability intervals table with sensitive criteria flagged, and a "What-if" panel (§6.7).
     (f) Notices, e.g. winner not unique, CR > 0.10, win probability of the top option < 60 % ("ranking is uncertain").
   - **Decide:** select the chosen option (default: the top-ranked one). If a non-top option is chosen, show a note "differs from top-ranked option" (allowed). Thanksmomn note in Markdown. Button "Mark as decided" (locks), or "Reopen" when decided. Share section: "Create share link" / "Revoke link" (`POST` / `DELETE /api/thanksmomns/[id]/share`; revoking sets the token to null, creating generates a new one), plus copy-to-clipboard.
3. **Templates** (`/templates`): list built-in and own templates; delete own ones. In a thanksmomn: "Save as template" (criteria + weights + AHP judgments, no options or ratings).
4. **Shared report** (`/s/[token]`): public, read-only, no sidebar. Renders the report (§8) as HTML with the results chart. Attachments are downloadable via `/s/[token]/files/[attachmentId]`, and only attachments of that thanksmomn. An unknown or revoked token returns 404.
5. **Login** (`/login`): one password field. A successful login sets an httpOnly, SameSite=Lax, Secure (in production) cookie valid for 30 days. The cookie value is `<expiry>.<HMAC-SHA256(key, expiry)>`, where `key = SHA-256("thanksmom-session:" + ADMIN_PASSWORD)`. No session table and no extra secret are needed, and changing the password invalidates all sessions. Logout button in the sidebar.

Autosave: as described in §3 Data flow. There is no global save button. Text inputs update state on input, and the debounce covers typing.

### Built-in templates (TypeScript constant in `src/lib/templates.ts`)

1. **Choose a software tool:** Cost per month (raw €, worst 200, best 0, weight 60), Fit for requirements (scale 1–5, w 90), Ease of use (scale 1–5, w 60), Integration with existing tools (scale 1–5, w 50), Vendor reliability (scale 1–5, w 40), Data privacy / GDPR (scale 1–5, w 70, must-have ≥ 3).
2. **Choose a job offer:** Salary (raw €/year, worst 40000, best 90000, w 70), Commute (raw minutes, worst 90, best 0, w 40), Learning opportunities (1–5, w 60), Team & culture (1–5, w 70), Job security (1–5, w 40), Flexibility / remote (1–5, w 50).
3. **Choose an apartment:** Rent (raw €/month, worst 1500, best 500, w 80, must-have ≤ 1200), Size (raw m², worst 30, best 90, w 50), Location (1–5, w 70), Condition (1–5, w 40), Commute (raw minutes, worst 60, best 0, w 50).

## 8. Markdown report

The report is generated by a pure function `renderReport(model, result, {baseUrl, includeFiles}) → string`. The same string drives the download (`/d/[id]/report.md`, filename `<slugified-title>-<YYYY-MM-DD>.md`) and the share page (converted with `marked`). Structure:

```
# <Thanksmomn title>
<status line: "Decided on 2026-12-19: **<chosen option>**" | "Draft — not yet decided">
## Thanksmomn note            (if any)
## Description              (if any)
## Result
| Rank | Option | Score | Range | Win chance |
...  (scores 1 decimal, win chance whole %)
### Excluded / incomplete   (if any, with reasons)
### Uncertainty & sensitivity  (notices from §7 Results (f), sensitive criteria with intervals)
## Criteria & weights
| Criterion | Type | Range (worst → best) | Must-have | Weight % |
(AHP: plus a line "Weights from pairwise comparison, CR = 0.04")
## Ratings & evidence
### <Option name>
| Criterion | Value | Min–Max | Confidence |
then for each rating with evidence: **<Criterion>:** justification text, links as Markdown links, attachments as links (share URL) when includeFiles
---
Generated by Thanksmom on <ISO date>
```

## 9. Security

- Every route except `/login`, `/s/**` and static assets requires a valid session when `ADMIN_PASSWORD` is set (implemented in `hooks.server.ts`). Unauthenticated page requests redirect to `/login`; actions and endpoints return 401.
- Password comparison uses `crypto.timingSafeEqual` on SHA-256 hashes. Failed logins are limited to 5 per minute per IP (in-memory).
- All Markdown goes through the single `renderMarkdown()` function (§3: raw HTML escaped, only http(s) links). Links get `rel="noopener noreferrer nofollow"` and `target="_blank"`. Only `http(s)` URLs are accepted for links.
- Uploads: enforce `MAX_UPLOAD_MB`. Serve with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- The share page shows only that thanksmomn. It never exposes internal IDs of other thanksmomns and never links to `/d/...`.
- CSRF: rely on SvelteKit's built-in origin check, and keep it enabled.

## 10. Built for collaboration later (constraints, not features)

- Ratings are stored **one document per rater** (`ratings` table, key `(thanksmomn_id, rater_id)`). v1 always uses `'owner'`. Adding raters means adding rows, so concurrent raters never overwrite each other. Every thanksmomn carries `owner_id`.
- The thanksmomn document (criteria, options, weights) and the ratings documents are saved independently, each with its own optimistic `version`.
- All server code obtains the acting user via one function `getActor(event): Actor` (`{ id: 'owner', role: 'admin' }` in v1). No other code reads the session directly.
- Aggregation is isolated in `aggregateCell` (§6.8).
- UI components for a rating cell take a `ratings[]` prop, even if it has length 1.
- Document in `docs/ARCHITECTURE.md` the exact steps to add: a users table and real auth, invitations, per-rater blind rating and reveal, and aggregation (mean, plus spread display).

## 11. Verification (how the agent proves it's done)

### 11.1 Engine golden fixtures (`src/lib/engine/__tests__/fixtures.ts`), required

**Fixture F1 (direct weights).** Criteria (position order):

- Price: raw €, worst 1000, best 0, direct weight 50, must-have threshold 800
- Quality: scale 1–5, step 1, weight 30
- Support: scale 0–10, step 1, weight 20

Options and ratings (value [min–max]):

|     | Price | Quality | Support |
| --- | ----- | ------- | ------- |
| A   | 600   | 4 [3–5] | 5       |
| B   | 400   | 3       | 8 [6–9] |
| C   | 900   | 5       | 10      |

Expected (tolerance 1e-6 unless stated):

- weights = [0.5, 0.3, 0.2]
- C excluded (Price 900 worse than threshold 800)
- score A = 52.5, B = 61.0. Rank: B, A
- range A = [45.0, 60.0], B = [57.0, 63.0]
- win probability with seed 42, N=10 000: B ∈ [0.985, 1.0], A = 1 − B. Analytically, P(B) ≈ 0.995.
- stability intervals (winner B): Price [0.130435, 1.0] (tol 1e-4); Quality [0, 0.477612] (tol 1e-4); Support [0, 1]
- Quality is not flagged sensitive (0.30 is more than 5 pp from 0.4776). Price is not flagged.

**F1-incomplete:** F1 with B's Support rating deleted ⇒ B is incomplete (missing Support), A is the sole ranked option with win probability 1.0, and B's score is not 0 anywhere.

**F1-at-risk:** F1 with A's Price changed to 700 [700–850] ⇒ A passes the must-have but is flagged at risk.

**F2 (AHP, consistent):** 3 criteria with judgments P/Q = 2, P/S = 4, Q/S = 2 ⇒ weights [0.571429, 0.285714, 0.142857], CR = 0 (tol 1e-6).
**F3 (AHP, inconsistent):** P/Q = 3, P/S = 1/2, Q/S = 4 ⇒ weights [0.376668, 0.362166, 0.261167] (tol 1e-5), CR ≈ 1.0614 (tol 1e-3) ⇒ warning.
**F4 (AHP, 4 criteria):** A12=3, A13=5, A14=7, A23=3, A24=5, A34=3 ⇒ weights [0.563813, 0.263378, 0.117786, 0.055022] (tol 1e-5), CR ≈ 0.0433 (tol 1e-3), so no warning.
**F5 direction:** a criterion with worst 0, best 10 and one with worst 10, best 0 give mirrored norms. Values outside the reference range are clamped.
**F6 determinism:** running the Monte Carlo twice with the same seed gives deep-equal output. Different seeds are allowed to differ.
**F7 errors:** all direct weights 0 ⇒ `NO_WEIGHTS`. No options or no criteria ⇒ an empty result without throwing.

Also write property-based tests (plain loops with random seeds, no extra dependency) checking: weights sum to 1 ± 1e-9; `scoreMin ≤ score ≤ scoreMax`; win probabilities of eligible options sum to 1 ± 1e-9; scores lie in [0, 100].

### 11.2 Integration tests (Vitest, temp SQLite)

- Migrations run on an empty DB, and running them twice is a no-op (`user_version` correct).
- `db.transaction(fn)` rolls back completely when `fn` throws (tested against a real file DB, not only `:memory:`).
- No file outside `src/lib/server/db.ts` imports `node:sqlite` (a test that greps `src/`).
- Saving a document with a stale `version` returns 409 with the current document; with the right version it saves and increments the version.
- Deleting a criterion from the ThanksmomnDoc removes the orphaned ratings and the attachments only they referenced (DB row and file).
- A RatingsDoc referring to an attachment of another thanksmomn is rejected with 400.
- Markdown XSS: `renderMarkdown` on `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `[x](javascript:alert(1))` and `[x](data:text/html,…)` produces no executable HTML (no `<script`, no `on…=` attribute, no `javascript:`/`data:` href). Normal Markdown (headings, lists, emphasis, http links) renders correctly.
- Rating validation (zod schema) rejects `min > value`, and rejects a scale value outside the range.
- A decided thanksmomn rejects mutations with 409, and reopen works.
- Deleting a thanksmomn deletes its attachment files from disk.
- `renderReport(F1)` matches a committed snapshot file `__snapshots__/report-f1.md`. Review the snapshot by eye once against §8 before committing.
- Share token: create, fetch `/s/token` gives 200, revoke, then the old token gives 404. Attachment of a different thanksmomn via the share route gives 404.

### 11.3 E2E (Playwright, against `npm run build && node build`, with `ADMIN_PASSWORD=test`, fresh `DATA_DIR`)

1. **Auth:** visiting `/` redirects to `/login`. A wrong password shows an error. The right password shows the thanksmomn list.
2. **Full flow:** create a thanksmomn → add F1's criteria, options and ratings through the UI → the Results tab shows B first with "61.0", C under Excluded with reason "Price", A's range "45.0–60.0".
3. **Evidence:** on rating A × Quality, add a justification, a link and upload a small PDF fixture. Wait for "Saved", reload, and all three persist. Download returns the same bytes.
   3b. **Conflict:** open the same thanksmomn in two tabs, edit the title in tab 1 and wait for "Saved", then edit in tab 2. Tab 2 shows the "changed elsewhere" notice, and after reload shows tab 1's title.
4. **AHP:** switch to Pairwise, set F3's judgments, see the CR warning. Switch back to Direct, and the direct weights are unchanged.
5. **What-if:** set the Quality raw weight slider to 90 (normalised 56.25 %), and the ranking shows A first (A ≈ 60.9, B ≈ 56.9). Click Reset, and B is first. Reload, and the stored weights are unchanged.
6. **Decide and share:** choose B, write a note, mark decided. Editing controls are disabled. Create a share link, then open it in a new **unauthenticated** browser context: the report shows the title, "Decided", B and the note. Revoke, and the link gives 404.
7. **Templates:** create a thanksmomn from "Choose an apartment" and it has 5 criteria with Rent as must-have. Save a thanksmomn as a template, and it appears in `/templates`.
8. **Markdown download:** the file name pattern matches, and the content contains `| 1 | B |`.
9. **Accessibility smoke:** `@axe-core/playwright` (dev dependency allowed) on the list, workspace Results tab and share page shows no `serious` or `critical` violations.

### 11.4 The single verification command

`package.json` must define:

```
"verify": "npm run format:check && npm run check && npm run test:unit && npm run build && npm run test:e2e"
```

- `check` = `svelte-check --fail-on-warnings`
- `format:check` = `prettier --check .`
- i18n completeness is enforced by the type checker: `en.ts` is the source (`as const`), and every other locale file must be typed `satisfies Messages` with `Messages` derived from `en`. All UI text goes through `t(key, params?)`, which is a code-review convention, not a script.

Also: `docker build .` must succeed. Add a CI workflow `.github/workflows/ci.yml` running `npm ci && npx playwright install --with-deps chromium && npm run verify` and the docker build.

## 12. Milestones (in order)

- **M1 Scaffold:** SvelteKit, Tailwind, Prettier, strict tsconfig, Vitest, Playwright, Dockerfile, CI, `CLAUDE.md`, `docs/DECISIONS.md`, i18n helper `t()` with `src/lib/i18n/en.ts`.
- **M2 Schema + engine:** `src/lib/schema.ts` (§5.2), everything in §6, plus all tests in §11.1. The engine consumes the zod-inferred types.
- **M3 Persistence:** SQL migrations + runner, the document load/save endpoints with version check and orphan cleanup, attachment endpoints + sweep, `renderMarkdown`, `getActor`, integration tests.
- **M4 Auth:** login, hooks, rate limit, E2E 1.
- **M5 Client state + Setup + Weights tabs:** document store with debounced save, save indicator and conflict handling, then the tabs including the AHP UI. E2E 3b, 4.
- **M6 Rate tab + evidence:** links, uploads. E2E 3.
- **M7 Results + sensitivity + what-if:** SVG charts. E2E 2, 5.
- **M8 Decide, report, share, templates:** E2E 6, 7, 8.
- **M9 Polish:** accessibility (E2E 9), empty states, `README.md` (run locally, Docker run with a volume, env vars, backup = copy `DATA_DIR`), `docs/ARCHITECTURE.md`.

## 13. Definition of done

`npm run verify` and `docker build .` pass on a clean checkout. The README quick-start works verbatim:
`docker run -p 3000:3000 -e ADMIN_PASSWORD=… -e ORIGIN=http://localhost:3000 -v thanksmom-data:/app/data thanksmom`.
`docs/DECISIONS.md` lists every assumption made.

## 14. Glossary

- **Option:** an alternative being chosen between.
- **Criterion:** a dimension an option is judged on.
- **Reference range (worst → best):** fixes what counts as 0 % and 100 % on a criterion.
- **Must-have:** a threshold that excludes options whose likely value is worse than it.
- **Eligible option:** complete and not excluded.
- **CR:** AHP consistency ratio. Values above 0.10 suggest contradictory comparisons.
- **Stability interval:** the weight range of one criterion in which the current winner stays the winner.
