# Restrict search filters

The picker sends `query`, `page`, `per_page`, and sometimes `orientation`.
It never sends `color` or `content_filter`, and it has no option for them.
This recipe sets or overrides filters in your search endpoint, where the
visitor cannot change them.

## When to use it

- Use it to force Unsplash's stricter content filter for every search.
- Use it to pin a color or an orientation for a product that needs one.
- Use it to lower the page size and spend less bandwidth per search.
- Do not use it to hide the orientation filter in the picker. The control
  stays visible. A pinned orientation makes it ineffective, not absent.

## Minimal example

Spread the validated parameters and override a field before building the
Unsplash URL.

```ts
import { buildSearchUrl, parseSearchParams } from "@mateothegreat/svelte-unsplash-picker/unsplash/server";

const params = parseSearchParams(new URLSearchParams("query=beach&content_filter=low"));

if (!("error" in params)) {
  const safe = { ...params.data, contentFilter: "high" as const };
  console.log(buildSearchUrl(safe).href);
  // https://api.unsplash.com/search/photos?query=beach&page=1&per_page=10&content_filter=high
}
```

The request asked for `low`. The URL sent to Unsplash says `high`. In the
search endpoint from
[Getting started](../getting-started.md#3-add-the-search-endpoint), the same
override goes between `parseSearchParams` and `fetchUnsplash`.

## Fields you can override

`params.data` is a `ValidSearchParams`. `buildSearchUrl` sends exactly these
fields to Unsplash.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `query` | `string` | From the request | Search terms, already trimmed. |
| `page` | `number` | `1` | Already clamped to 1-1000. |
| `perPage` | `number` | `10`. The picker sends `30`. | Already clamped to 1-30. |
| `orientation` | `Orientation \| undefined` | From the request | Omitted from the Unsplash URL when `undefined`. |
| `color` | `Color \| undefined` | From the request | Omitted when `undefined`. |
| `contentFilter` | `ContentFilter \| undefined` | From the request | Omitted when `undefined`. Unsplash then applies `low`. |

## Variations

### The full endpoint with a forced content filter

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

  const safe = { ...params.data, contentFilter: "high" as const };
  const upstream = await fetchUnsplash(fetch, buildSearchUrl(safe), config.data.accessKey);
  if ("error" in upstream) return errorResponse(upstream.error);

  const body = await readJson(upstream.data);
  const rateLimit = readRateLimit(upstream.data.headers);
  const result = mapSearchResponse(body, safe.page, rateLimit, config.data.appName);
  if (!result) return errorResponse({ code: "upstream_error", message: "Unsplash sent an unexpected response." });

  return json(result, { headers: { "cache-control": "private, max-age=60" } });
};
// GET /api/unsplash/search?query=beach&content_filter=low still asks Unsplash for content_filter=high.
```

### Other overrides

| Goal | Override | Result |
| --- | --- | --- |
| Stricter content filter | `{ ...params.data, contentFilter: "high" as const }` | Unsplash receives `content_filter=high` on every search. |
| Default, but let the request choose | `{ ...params.data, contentFilter: params.data.contentFilter ?? ("high" as const) }` | `high` unless the request sent `content_filter=low`. The picker never sends it, so picker searches get `high`. |
| Black and white only | `{ ...params.data, color: "black_and_white" as const }` | Unsplash receives `color=black_and_white`. |
| Landscape only | `{ ...params.data, orientation: "landscape" as const }` | Unsplash receives `orientation=landscape`, whatever the picker's filter says. |
| Smaller pages | `{ ...params.data, perPage: Math.min(params.data.perPage, 12) }` | 12 photos per search and per "Load more photos". `totalPages` reflects the smaller page size. |

### Pinning orientation and the picker's filter

A pinned orientation and the picker's own filter can disagree. Pass the same
value to the picker so the tile shape matches the results.

```ts
import { pickUnsplashImage } from "@mateothegreat/svelte-unsplash-picker";

export const chooseBanner = () => pickUnsplashImage({ orientation: "landscape" });
// The filter starts on "Landscape" and tiles render at 3:2.
// If the user switches the filter to "Portrait", results stay landscape
// because the endpoint overrides it, and tiles render at 2:3.
```

## Gotchas

**Search results ignore the picker's orientation filter.** The endpoint pins
`orientation`. The picker cannot know that. Its filter still changes the tile
shape and still triggers a new request.

**Identical searches keep the old filter for a minute.** The success response
is cached by the browser for 60 seconds (`cache-control: private,
max-age=60`). After you change an override, a repeated search in the same
browser can show the earlier result until the cache entry expires.

**TypeScript rejects `contentFilter: "high"`.** Inside an object spread the
literal widens to `string`. Write `"high" as const`, or annotate the object as
`ValidSearchParams`.

## See also

- [Server helpers](../reference/server.md): `parseSearchParams` and
  `buildSearchUrl`.
- [HTTP endpoints](../reference/http-endpoints.md#get-apiunsplashsearch):
  the accepted values for each filter.
- [Protect the proxy](protect-the-proxy.md): the other change most search
  endpoints need.
