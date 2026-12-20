# Documentation audit

Written 2026-12-20 against commit `3054d71`. This file is a report for
maintainers. No user-facing page links to it.

The repository changed while the docs were being written: four commits landed
after `d28f638`. Findings were re-checked against `3054d71`. One finding was
fixed by those commits and is marked "Resolved" below.

## Inputs and assumptions

The request arrived with its input placeholders unfilled. These were assumed:

| Input    | Assumed value                                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project  | `@mateothegreat/svelte-unsplash-picker` 0.1.0, a Svelte 5 Unsplash photo picker with server-proxy helpers                                                 |
| Sources  | `src/lib`, its tests, `demo/`, `package.json`, `.github/workflows/publish.yaml`, and the previous `docs/readme.md` from `git show d28f638:docs/readme.md` |
| Audience | Frontend developers who know Svelte 5 and SvelteKit but not this library                                                                                  |
| Scope    | Whole project                                                                                                                                             |
| Output   | Markdown in `docs/`, lowercase file names, `reference/` and `recipes/` subfolders                                                                         |

Trust order used: code and types, then tests, then the demo, then the previous
readme, then the demo's marketing copy.

## What was checked, and how

| Check                                                                                                                                                                                                                                                                            | Result                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Every `ts` and `svelte` block with an import (36 blocks) compiled with `svelte-check` in a fresh copy of the repo, package name swapped for the demo alias                                                                                                                       | 0 errors                                                                                                                        |
| Four "this fails to compile" claims, with `@ts-expect-error`                                                                                                                                                                                                                     | All four hold                                                                                                                   |
| 19 behavior claims as temporary Vitest tests (orientation URL and tile shape, stacking, Escape on top only, close by id prefix, timeout close, guard error bodies, rate-limit wording for 7 `retryAfter` values, load-more failure, track failure, both `manager.open` examples) | 19 passed                                                                                                                       |
| Printed output of the `server.md`, `configuration.md`, `types.md`, and recipe samples                                                                                                                                                                                            | Matches the comments in the docs                                                                                                |
| `curl` against the running demo for validation errors, and against a fresh copy with no key                                                                                                                                                                                      | Bodies and statuses match the docs                                                                                              |
| Tailwind 4.3.5 compile of the library's classes, with and without shadcn-svelte theme colors, and a scan of a copied `dist` with and without `@source`                                                                                                                           | Matches `theming.md` and step 5 of `getting-started.md`                                                                         |
| "Run the demo" steps in a fresh copy of `3054d71` with pnpm 12.3.4                                                                                                                                                                                                               | `pnpm install` and `pnpm dev` at the root serve the demo on port 5175. `pnpm check` and `pnpm test` in `demo/` pass (22 tests). |
| Unsplash facts (50 and 1,000 requests per hour, `Accept-Version`, image sizes, `ixid`, search parameters)                                                                                                                                                                        | Read from `https://unsplash.com/documentation` on 2026-12-20                                                                    |
| Banned words, exclamation marks, emoji, relative links, anchors, block length, README length                                                                                                                                                                                     | Clean                                                                                                                           |

Temporary test and config files were created in copies under `/tmp`, and in
the repository for one run, then deleted. No source file was changed.

## Doc/code discrepancies

The "existing doc" is the previous `docs/readme.md` (present at `d28f638`,
deleted in `eca2560`) unless another source is named.

| #   | Existing doc says                                                                                             | Code does                                                                                                                                                                                                                      | Location                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 1   | The library lives in `demo/src/lib/unsplash/*`.                                                               | It lives in `src/lib/`. The demo has no `src/lib`.                                                                                                                                                                             | Path table at the top of the old readme                                   |
| 2   | Import from `$lib/unsplash/open-picker.svelte` and `$lib/unsplash/types`.                                     | The package is `@mateothegreat/svelte-unsplash-picker`. The demo imports `@mateothegreat/unsplash-picker/...`.                                                                                                                 | Old readme "Usage"; `demo/src/routes/+page.svelte:3-4`                    |
| 3   | The demo imports the library "through `kit.alias`".                                                           | The alias is passed to `sveltekit()` in `demo/vite.config.ts:14-17`. `demo/svelte.config.js` is ignored ("svelte.config.js is ignored when options are passed via your Vite config").                                          | Old readme intro                                                          |
| 4   | "The picker supplies `dialog.class` and its own scoped CSS, so it does not need Tailwind."                    | `unsplash-picker.svelte` has no `<style>` block. All styling is Tailwind v4 classes. The demo needs `@source "../../src/lib"` in `demo/src/app.css:2`.                                                                         | Old readme "Notes"                                                        |
| 5   | "The key is read only in `server.ts` through `$env/dynamic/private`."                                         | `server.ts` imports no env module. `readConfig(env)` takes the object as an argument and defaults to `process.env` (`src/lib/unsplash/server.ts:146-147`). The demo endpoints import `$env/dynamic/private`.                   | Old readme "Compliance checklist"                                         |
| 6   | "If the app sets `kit.paths.base`, update `SEARCH_ENDPOINT` and `TRACK_ENDPOINT` in `client.ts`."             | Both are unexported module constants (`src/lib/unsplash/client.ts:11-12`). A package consumer cannot change them.                                                                                                              | Old readme "Notes"                                                        |
| 7   | `pickUnsplashImage()` "rejects when called during server rendering."                                          | True only by accident: `manager.open` touches `document` and the promise rejects with `ReferenceError: document is not defined`. There is no guard.                                                                            | `src/lib/open-picker.svelte.ts:27-46`                                     |
| 8   | "Run the tests with `npm test`. They cover ... the picker's open, confirm, and cancel paths."                 | `npm test` at the root fails 15 of 105 tests. See "Broken or ambiguous items" 1 and 2.                                                                                                                                         | Old readme "Notes"                                                        |
| 9   | Production rate limit: "1,000 per hour in the API docs, 5,000 per hour in the feature brief."                 | Unsplash's documentation says 1,000. The new docs use 1,000.                                                                                                                                                                   | Old readme "Unverified"                                                   |
| 10  | Install with `pnpm install` in `demo/`.                                                                       | Resolved. At `d28f638` this left `demo/node_modules` without `svelte-kit` in a fresh copy (pnpm 12.3.4). `3054d71` added `packages: [demo]` to `pnpm-workspace.yaml`, and the install now works from the root or from `demo/`. | Old readme "Setup" step 3                                                 |
| 11  | Demo page: `npm install @mateothegreat/svelte-unsplash-picker`.                                               | `npm view` returns 404. The package is unpublished.                                                                                                                                                                            | `demo/src/routes/+page.svelte:12`                                         |
| 12  | Demo page placeholder payload lists `id`, `urls`, `width`, `height`, `color`, `alt`, `author`, `unsplashUrl`. | `UnsplashPick` also has `blurHash` and `pageUrl`.                                                                                                                                                                              | `demo/src/routes/+page.svelte:102-118`; `src/lib/unsplash/types.ts:62-73` |
| 13  | `package.json` peer dependency: `svelte ^5.0.0`.                                                              | `bits-ui ^2.24.2` requires `svelte ^5.33.0`, and the picker uses `$props.id()`.                                                                                                                                                | `package.json:58-60`                                                      |

## Broken or ambiguous items in the sources

1. **Root test config resolves Svelte's server build.** `vitest.config.ts`
   sets no `resolve.conditions`. 14 tests in `src/lib/open-picker.test.ts`
   fail with "`mount(...)` is not available on the server". With
   `resolve: { conditions: ["browser"] }` added in a temporary config, those
   14 pass.
2. **One test describes code that does not exist.** "refuses to run outside
   the browser" (`src/lib/open-picker.test.ts:253-260`) mocks
   `$app/environment` and expects a rejection containing "only be called in
   the browser". `open-picker.svelte.ts` imports no such module. The test
   fails under both configs.
3. **Four names for one project.** Package
   `@mateothegreat/svelte-unsplash-picker`, demo alias
   `@mateothegreat/unsplash-picker`, local directory `svelte-unsplash`,
   repository `svelte-unsplash-picker`. The docs use the package name and
   mention the demo alias once.
4. **`demo/svelte.config.js` is dead and wrong.** It is ignored, and its
   alias maps `@mateothegreat/svelte5-modal-manager` to `../src/lib/index.ts`,
   which is the picker, not the modal manager.
5. **Resolved: `demo/` was not installable with pnpm from a fresh copy.**
   At `d28f638`, `pnpm-workspace.yaml` had no `packages` entry, so the root
   install skipped `demo/`. `3054d71` added `packages: [demo]`. The root
   `dev` script still runs `npm run dev` inside `demo/`, which works after a
   pnpm install.
6. **The release workflow references a missing file.**
   `.github/workflows/publish.yaml:43` passes `config: cliff.toml`. No
   `cliff.toml` is in the repository. The bot identity on lines 56-57 is
   `svelte5-modal-manager[bot]`, copied from another project.
7. **The published package cannot be loaded by Node directly.** `dist` files
   import `./json`, `./types`, and `./open-picker.svelte` without extensions.
   `node` fails with `ERR_MODULE_NOT_FOUND`. It works through Vite.
8. **`dist` ships tests and fixtures.** `svelte-package` copies
   `*.test.js` and `unsplash/test-fixtures.js` into `dist`. `files` also
   publishes `src`.
9. **Tailwind v4 is required but undeclared.** It is not a peer dependency,
   and nothing in the package says the consumer must add an `@source` line.
10. **Vendored shadcn-svelte classes reference undefined theme colors.**
    `border-input`, `text-muted-foreground`, `bg-popover`, `dark:bg-input/30`
    and others in `src/lib/components/ui/` generate CSS only when the host
    theme defines those colors. With them defined, `dark:bg-input/30`
    overrides `--unsplash-picker-bg` on the search box and filter in dark
    mode.
11. **`--unsplash-picker-control-border` has two fallbacks.** `#d1d5db` on
    controls and `#e5e7eb` on the header and preview dividers
    (`src/lib/unsplash-picker.svelte:286, 306, 434`).
12. **"Use this photo" has fixed white text** on a background taken from
    `--unsplash-picker-ring-color`. A light ring color gives low contrast
    (`src/lib/unsplash-picker.svelte:446`).
13. **`unauthorized` and `forbidden` map to HTTP 502**, and `network` maps to
    502 although the server never produces it
    (`src/lib/unsplash/server.ts:32-42`).
14. **`initialQuery` is not truncated.** The input has `maxlength={100}`, but
    a longer initial value is sent and rejected by the proxy with `400`.
15. **`src/index.ts` is outside the build.** `svelte-package` builds
    `src/lib`. `src/index.ts` re-exports `./lib` and is published only as
    source.
16. **The `release` script builds twice.** `npm run build && npm run package`
    runs `svelte-package` two times. The second run removes the
    `dist/package.json` that the first one copied.
17. **No root README.** npm and GitHub will show no readme for the package.
    `docs/readme.md` is the closest file.
18. **No changelog exists.** The workflow expects to create
    `docs/changelog.md`. There is no tag and no published version, so the new
    doc set has no changelog or migration page.

## UNVERIFIED items

| Item                                                                                          | Where it appears                                                            | What would confirm it                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install @mateothegreat/svelte-unsplash-picker`                                           | `readme.md`, `getting-started.md` step 1                                    | Publish the package, then run the guide in a new SvelteKit app.                                                                                                                                               |
| The exact `@source` path and SSR behavior for an installed package                            | `getting-started.md` step 5, `troubleshooting.md`                           | Same. The Tailwind scan was run on a copy of `dist`, not an installed package. Whether a consumer needs the demo's `ssr.noExternal` list is unknown. The troubleshooting entry is marked UNVERIFIED in place. |
| Unsplash answers `403` when the hourly quota is exhausted, and may send `Retry-After`         | `reference/server.md`, `reference/http-endpoints.md`                        | Exhaust a demo key and record the response. The source comment at `server.ts:321` already flags it. Unsplash's documentation mentions neither `429` nor `Retry-After`.                                        |
| Minimum versions: Svelte 5.33, Node 22.1.0 for `URL.parse`                                    | `readme.md`, `reference/server.md`                                          | Run the tests on those versions. Only Svelte 5.62.0 and Node 26.8.1 were run. The Svelte floor comes from `bits-ui`'s peer range.                                                                             |
| Minimum Tailwind minor version                                                                | `readme.md` says "v4", tested 4.3.5                                         | Build against 4.0 and 4.1. The classes use v4 syntax such as `bg-(--token,#fff)` and `wrap-break-word`.                                                                                                       |
| Visual results: layout at 640 px and 768 px, tile shapes, colors                              | `reference/unsplash-picker.md`, `reference/theming.md`                      | Open the picker in a browser at both widths. These were read from class names and the compiled CSS, not from a rendered page.                                                                                 |
| An invalid token value makes the background transparent                                       | `reference/theming.md`                                                      | Set `--unsplash-picker-bg: banana` in a browser. The claim follows from how CSS treats `var()` with an invalid value.                                                                                         |
| The picker stays open across SvelteKit client-side navigation, and `beforeNavigate` closes it | `reference/pick-unsplash-image.md`, `recipes/close-the-picker-from-code.md` | Navigate with a picker open in the demo. The claim follows from `mount(Modal, { target: document.body })`. The close-by-prefix code itself was tested.                                                        |
| Escape while the orientation dropdown is open                                                 | Not documented                                                              | Try it in a browser. The dropdown and the modal both listen for the key.                                                                                                                                      |
| Non-SvelteKit servers                                                                         | `concepts.md` says "Only SvelteKit is tested"                               | Write the two handlers for another framework.                                                                                                                                                                 |
| CSP host list                                                                                 | `recipes/show-the-photo-with-attribution.md`                                | Inspect real search results for image hosts other than `images.unsplash.com`. The validator accepts any `unsplash.com` subdomain.                                                                             |

## Undocumented surface

Found in code, absent from the previous readme, now documented:

| Surface                                                                        | Source                                                                                                                                             | Now in                                                             |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `UnsplashPicker` component and `PickerProps`                                   | `src/lib/index.ts:2`                                                                                                                               | `reference/unsplash-picker.md`                                     |
| `search`, `trackDownload` as package exports, with `signal` and all outcomes   | `src/lib/index.ts:3`                                                                                                                               | `reference/client.md`                                              |
| `ORIENTATIONS`, `COLORS`, `CONTENT_FILTERS`, `API_ERROR_CODES` and their types | `src/lib/unsplash/types.ts`                                                                                                                        | `reference/types.md`                                               |
| 16 server exports, including `UnsplashConfig` and `ValidSearchParams`          | `src/lib/unsplash/server.ts`                                                                                                                       | `reference/server.md`                                              |
| `readJson`, `isRecord`                                                         | `src/lib/unsplash/json.ts`                                                                                                                         | `reference/server.md`                                              |
| Nine `--unsplash-picker-*` custom properties                                   | `src/lib/unsplash-picker.svelte`, `src/lib/open-picker.svelte.ts:60`                                                                               | `reference/theming.md`                                             |
| `readConfig`'s `env` argument and `process.env` default                        | `src/lib/unsplash/server.ts:146`                                                                                                                   | `reference/configuration.md`                                       |
| Rate-limit wording rules, final error codes, keyboard map, tile aspect ratios  | `src/lib/unsplash-picker.svelte:27, 35-40, 68-79, 196-205` (`FINAL_ERRORS`, `TILE_RATIO_CLASSES`, `formatWait` and `describeError`, `targetIndex`) | `reference/unsplash-picker.md`                                     |
| Picker id format `unsplash-picker-<uuid>`                                      | `src/lib/open-picker.svelte.ts:29`                                                                                                                 | `recipes/close-the-picker-from-code.md`, flagged as not a contract |

Found in code and left undocumented on purpose. Each is reachable through the
`"./*"` export in `package.json`:

| Surface                                                                  | Reason                                                                                   |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `unsplash/test-fixtures` (`rawPhoto`, `photo`, `searchResponse`, `IXID`) | Test data. The demo's endpoint tests import it. Decide whether consumers may rely on it. |
| `components/ui/input`, `components/ui/select`, `components/ui/separator` | Vendored shadcn-svelte components. The picker imports `input` and `select` only.         |
| `utils` (`cn`, `WithElementRef`, `WithoutChild`, and related types)      | Internal helpers for the vendored components.                                            |
| `*.test` modules in `dist`                                               | Build leftovers.                                                                         |

## Deviations from the brief

- No "Since" column. Every item is 0.1.0 and nothing has been released, so
  the column would repeat one value.
- No changelog or migration page. See item 18 above.
- `reference/http-endpoints.md` names its sections after the two endpoints
  and opens with "When this page applies". `reference/configuration.md` calls
  its reference table "Variables". Both keep the template's order.
