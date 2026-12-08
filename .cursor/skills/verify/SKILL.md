---
name: verify
description: Run scripts/verify.sh before reporting any change in emprende-online as done, and read its PASS/FAIL summary. Use when changing the CMS, the storefront, or the repo scripts. Design checks against Figma still go through the Figma MCP, not this script.
---

# Verify

Run this before you report any change in this repo as done. It is the same path every time: Node from the root `.nvmrc`, install, a fresh CMS database, seed, storefront tests, build, preview, and mobile screenshots.

From the repository root:

```bash
nvm use
./scripts/verify.sh
```

The active `node -v` must match the root `.nvmrc` (today `22.23.4`). The script does not switch versions for you.

## What the script does

1. Refuses to continue if `node -v` is not the root `.nvmrc`.
2. Runs `npm ci` in `apps/cms` and `apps/storefront` only when `node_modules` is missing or `package-lock.json` changed.
3. Builds the CMS if the admin bundle is missing or the CMS sources changed. A build that exits 1 and writes nothing is retried once after cleaning `dist`, `build`, and `.strapi`.
4. Creates `apps/cms/public/uploads` if it is missing (Strapi's `start` exits when that folder was deleted) and starts `npm run start` against a new SQLite file, `apps/cms/.tmp/verify-data.db`. The developer's `.tmp/data.db` is left alone. Cloudinary is left empty for this process so uploads stay on disk.
5. Waits until `/_health` and `/admin/init` answer, then runs `npm run seed`.
6. Runs the storefront tests and `npm run build` with `STRAPI_URL` pointed at that CMS.
7. Starts `astro preview` and, unless `--skip-screens`, writes 390×844 PNGs of `/`, the open filter panel, and `/productos/body-de-algodon` into `verify-output/`.
8. On the way out, including after a failure or a signal, kills every process it started. The screenshot step also kills Chrome's process group so headless Chrome does not stay behind.

`verify-output/` is gitignored. Logs are `verify-output/logs/`.

## How to read the output

Each step is one line, printed as it finishes and again under a `--------` banner:

```text
PASS  node                  v22.23.4 coincide con .nvmrc
FAIL  cms-build             npm run build salió 1 y no escribió nada; ver verify-output/logs/cms-build.log
```

The status is `PASS`, `FAIL`, or `SKIP`. The last line is the run:

```text
Result: PASS in 8m 12s
```

Exit 0 means every required step passed. Any other exit code means the run failed. Quote the banner and the `Result` line when you report the run. On `FAIL`, the detail names the log; the script also prints the last 40 lines of that log above the banner.

`SKIP` is a step the flags turned off, not a success of that work.

## Flags

- `--skip-screens` — do not launch Chrome. Tests, the storefront build, and the preview still run.
- `--only cms` — stop after the CMS is seeded.
- `--only storefront` — do not start a CMS. Tests, build, preview, and screenshots run against `STRAPI_URL`, or `http://127.0.0.1:1337` if it is unset. If that API does not answer, the run fails before the build and still cleans up.

## Design work

This script does not compare the UI to a design. When the change is visual, compare it to the Figma file with the Figma MCP (`get_design_context`, `get_screenshot`) as well as running this script.
