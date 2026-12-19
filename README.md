# thanksmom

Self-hosted, single-user decision tool: define options and criteria, weight them (direct or pairwise/AHP), rate with evidence, and see ranked results with score ranges, win probabilities and sensitivity. Record the decision, export a Markdown report, or share it read-only.

## Run locally

Requires Node 26.

```sh
npm ci
ADMIN_PASSWORD=secret npm run dev      # http://localhost:5173
```

Production build: `npm run build && ADMIN_PASSWORD=secret ORIGIN=http://localhost:3000 PORT=3000 node build`.

Checks: `npm run verify` (format, svelte-check, unit tests, build, Playwright E2E incl. accessibility). Playwright needs Chromium (`npx playwright install chromium`, or set `PW_CHROMIUM_PATH`).

## Docker

```sh
docker build -t thanksmom .
docker run -p 3000:3000 -e ADMIN_PASSWORD=… -e ORIGIN=http://localhost:3000 -v thanksmom-data:/app/data thanksmom
```

Then open http://localhost:3000. `ORIGIN` must match the URL you use in the browser (SvelteKit's CSRF check).

## Configuration

| Env var          | Default  | Meaning                                                                                    |
| ---------------- | -------- | ------------------------------------------------------------------------------------------ |
| `DATA_DIR`       | `./data` | Holds `thanksmom.sqlite` and `files/` (`/app/data` in the image)                           |
| `ADMIN_PASSWORD` | —        | Required in production (server refuses to start without it). Changing it logs out everyone |
| `ORIGIN`         | —        | Public URL of the app (adapter-node)                                                       |
| `MAX_UPLOAD_MB`  | `20`     | Per-file upload limit                                                                      |
| `PORT`           | `3000`   | Listen port (adapter-node)                                                                 |

Migrations run automatically on startup.

## Backup

Everything lives in `DATA_DIR`. Stop the container (or make sure nothing is saving), then copy the directory, e.g. `docker run --rm -v thanksmom-data:/d -v "$PWD":/b busybox tar czf /b/thanksmom-backup.tgz -C /d .`. Restore by extracting into an empty volume.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the code structure and [docs/SPEC.md](docs/SPEC.md) for the spec.
