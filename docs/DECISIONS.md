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
