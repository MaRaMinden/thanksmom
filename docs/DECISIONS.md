# Decisions

One line each: date, question, choice, reason.

- 2026-12-19 · Tailwind version · v4 via `@tailwindcss/vite` · current stable, no config file needed.
- 2026-12-19 · Dev dependencies beyond spec list · `@axe-core/playwright` (allowed by §11.3), `@types/node`, `vitest`, `prettier-plugin-svelte` · tooling only; runtime deps are exactly kit, adapter-node, svelte, zod, marked.
- 2026-12-19 · Playwright port · 4173 · avoids clashing with a dev server on 3000/5173.
- 2026-12-19 · Chromium for e2e · uses Playwright's default lookup; `PW_CHROMIUM_PATH` env overrides the executable (needed in the sandbox).
- 2026-12-19 · SvelteKit 3 / Vite 8 / TS 7 config · config lives in vite.config.ts (`sveltekit({adapter, alias})`); `$lib` alias via deprecated `alias` option + tsconfig `paths`; svelte-check needs `@sveltejs/ts-content-mapper` (dev) · required by current tool versions.
