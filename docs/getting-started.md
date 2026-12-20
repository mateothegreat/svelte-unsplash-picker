# Getting started

This guide takes a SvelteKit app from nothing to a working picker. It assumes
Svelte 5.33 or later and Tailwind CSS v4 already run in the app.

Steps 2 to 6 were checked against the demo in this repository, which loads the
library from source through a Vite alias. Step 1 could not be run: the package
is not on the npm registry as of 2026-12-20.

## 1. Install the package

```sh
npm install @mateothegreat/svelte-unsplash-picker
```

The install brings in `bits-ui`, `@lucide/svelte`,
`@mateothegreat/svelte5-modal-manager`, `clsx`, and `tailwind-merge`.

## 2. Create an Unsplash application and set two variables

Register an application at
[unsplash.com/oauth/applications](https://unsplash.com/oauth/applications) and
copy its Access Key. Put both variables in `.env`:

```sh
UNSPLASH_ACCESS_KEY=your-access-key
UNSPLASH_APP_NAME=acme-blog
```

`UNSPLASH_APP_NAME` becomes `utm_source` on every attribution link. It must be
lowercase and must not contain `unsplash`. The full rules are in
[Configuration](reference/configuration.md).

## 3. Add the search endpoint

Create `src/routes/api/unsplash/search/+server.ts`. The path is fixed: the
browser client calls `/api/unsplash/search`.

```ts
import { env } from "$env/dynamic/private";
import { json } from "@sveltejs/kit";
import { readJson } from "@mateothegreat/svelte-unsplash-picker/unsplash/json";
import {
  buildSearchUrl,
  errorResponse,
  fetchUnsplash,
  mapSearchResponse,
  parseSearchParams,
  readConfig,
  readRateLimit
} from "@mateothegreat/svelte-unsplash-picker/unsplash/server";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ url, fetch }) => {
  const config = readConfig(env);
  if ("error" in config) return errorResponse(config.error);
  const params = parseSearchParams(url.searchParams);
  if ("error" in params) return errorResponse(params.error);

  const upstream = await fetchUnsplash(
    fetch,
    buildSearchUrl(params.data),
    config.data.accessKey
  );
  if ("error" in upstream) return errorResponse(upstream.error);

  const body = await readJson(upstream.data);
  const rateLimit = readRateLimit(upstream.data.headers);
  const result = mapSearchResponse(
    body,
    params.data.page,
    rateLimit,
    config.data.appName
  );
  if (!result)
    return errorResponse({
      code: "upstream_error",
      message: "Unsplash sent an unexpected response."
    });

  return json(result, { headers: { "cache-control": "private, max-age=60" } });
};
```

Each helper is described in [Server helpers](reference/server.md).

## 4. Add the track endpoint

Create `src/routes/api/unsplash/track/+server.ts`. Unsplash requires a request
to the photo's `download_location` when a user chooses a photo. This endpoint
sends it.

```ts
import { env } from "$env/dynamic/private";
import {
  discardBody,
  errorResponse,
  fetchUnsplash,
  parseTrackRequest,
  readConfig
} from "@mateothegreat/svelte-unsplash-picker/unsplash/server";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, fetch }) => {
  const config = readConfig(env);
  if ("error" in config) return errorResponse(config.error);
  const location = await parseTrackRequest(request);
  if ("error" in location) return errorResponse(location.error);

  const upstream = await fetchUnsplash(
    fetch,
    location.data,
    config.data.accessKey
  );
  if ("error" in upstream) return errorResponse(upstream.error);
  await discardBody(upstream.data);

  return new Response(null, {
    status: 204,
    headers: { "cache-control": "no-store" }
  });
};
```

## 5. Tell Tailwind to scan the package

Tailwind v4 skips `node_modules`. Add a `@source` line to the stylesheet that
imports Tailwind, for example `src/app.css`:

```css
@import "tailwindcss";
@source "../node_modules/@mateothegreat/svelte-unsplash-picker/dist";
```

The path is relative to the CSS file. Adjust it when `node_modules` is not
next to `src`, as in a monorepo.

Without this line the picker opens with no layout and no colors. In a scan of
a copy of the built package with Tailwind 4.3.5, the picker's classes appear
in the output only with the `@source` line present.

## 6. Open the picker

Put this in `src/routes/+page.svelte`:

```svelte
<script lang="ts">
  import {
    pickUnsplashImage,
    type UnsplashPick
  } from "@mateothegreat/svelte-unsplash-picker";

  let cover = $state.raw<UnsplashPick | null>(null);

  const chooseCover = async () => {
    const pick = await pickUnsplashImage({ initialQuery: "mountains" });
    if (pick) cover = pick;
  };
</script>

<button onclick={chooseCover}>Choose a cover photo</button>

{#if cover}
  <img
    src={cover.urls.regular}
    alt={cover.alt}
    width={cover.width}
    height={cover.height}
    style="max-width: 100%; height: auto" />
  <p>
    Photo by <a href={cover.author.profileUrl}>{cover.author.name}</a> on
    <a href={cover.unsplashUrl}>Unsplash</a>
  </p>
{/if}
```

## 7. Check the result

First check the endpoint without spending an Unsplash request. A search with
no `query` fails validation before any upstream call:

```sh
curl -i http://localhost:5173/api/unsplash/search
```

```text
HTTP/1.1 400 Bad Request
cache-control: no-store
content-type: application/json

{"error":{"code":"invalid_request","message":"query must be 1-100 characters."}}
```

If you get `500` with code `misconfigured` instead, a variable from step 2 is
missing or invalid. The message names the variable.

Then click the button. You should see:

1. A dialog titled "Choose a photo" with the search box focused.
2. Placeholder tiles, then a grid of results for "mountains".
3. After you click a photo, a preview with a "Use this photo" button.
4. After you confirm, the dialog closes and the page shows the image and its
   credit line.

Each search page and each confirmed photo costs one Unsplash request. A new
Unsplash application is limited to 50 requests per hour.

## Run the demo instead

The repository has a working SvelteKit app in `demo/`. It resolves the library
from `src/lib` under the alias `@mateothegreat/unsplash-picker`, so its import
paths differ from the package name.

```sh
git clone https://github.com/mateothegreat/svelte-unsplash-picker.git
cd svelte-unsplash-picker
pnpm install
printf 'UNSPLASH_ACCESS_KEY=your-access-key\nUNSPLASH_APP_NAME=acme-blog\n' > demo/.env
pnpm dev
```

The demo serves on `http://localhost:5175`. `demo/.env` is ignored by git.

`demo/` is a pnpm workspace package, so the one `pnpm install` at the root
installs both. `pnpm dev` at the root runs the demo's dev server. Checked in a
fresh copy with pnpm 12.3.4: `pnpm check` and `pnpm test` inside `demo/`
passed, and the dev server answered on both endpoints.

## Next steps

- [Show the photo with attribution](recipes/show-the-photo-with-attribution.md):
  Unsplash requires the credit wherever you show the photo.
- [Protect the proxy](recipes/protect-the-proxy.md): the endpoints are public
  until you add a check.
- [Theming](reference/theming.md): match the picker to your app's colors.
