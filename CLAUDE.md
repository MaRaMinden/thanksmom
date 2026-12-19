# CLAUDE.md — thanksmom

Full spec: docs/SPEC.md.

## 0. How to work on this spec (instructions for the implementing agent)

1. **Do not ask the owner questions.** If something is unclear, take the simplest option consistent with this spec, record it in `docs/DECISIONS.md` (one line: date, question, choice, reason), and continue.
2. Work through the milestones in §12 **in order**. Commit after each milestone, with a message `M<n>: <title>`.
3. A milestone is done only when `npm run verify` (§11.4) passes. Never mark work done with failing or skipped tests. Never weaken or delete a test from §11 to make it pass.
4. The calculation engine (§6) is pure TypeScript with **no** imports from SvelteKit, the DB or the browser. It is the most important part: build and test it first.
5. Keep dependencies minimal. Before adding any runtime dependency not listed in §3, write a justification in `docs/DECISIONS.md`.
6. Copy §0 and §11.4 into a `CLAUDE.md` at the repo root, so future sessions follow the same rules.

### 11.4 The single verification command

`package.json` must define:

```
"verify": "npm run format:check && npm run check && npm run test:unit && npm run build && npm run test:e2e"
```

- `check` = `svelte-check --fail-on-warnings`
- `format:check` = `prettier --check .`
- i18n completeness is enforced by the type checker: `en.ts` is the source (`as const`), and every other locale file must be typed `satisfies Messages` with `Messages` derived from `en`. All UI text goes through `t(key, params?)`, which is a code-review convention, not a script.

Also: `docker build .` must succeed. Add a CI workflow `.github/workflows/ci.yml` running `npm ci && npx playwright install --with-deps chromium && npm run verify` and the docker build.
