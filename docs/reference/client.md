# Browser client

`search` and `trackDownload` are the two functions the picker uses to call
your proxy. They are exported so you can build your own photo UI on the same
endpoints.

## When to use it

- Use `search` to render results in your own layout, for example an inline
  grid instead of a modal.
- Call `trackDownload` every time a user chooses a photo from results you
  rendered yourself. Unsplash requires it.
- Do not call `trackDownload` after `pickUnsplashImage()`. The picker has
  already sent it.
- Do not use these on the server. They request root-relative URLs and accept
  no custom `fetch`.

## Minimal example

```ts
import { search } from "@mateothegreat/svelte-unsplash-picker";

export const firstPhotoUrl = async (query: string): Promise<string | null> => {
  const result = await search({ query, perPage: 1 });
  if ("error" in result) {
    console.warn(result.error.code, result.error.message);
    return null;
  }
  return result.data.results[0]?.urls.small ?? null;
};
// firstPhotoUrl("mountains") resolves with an https://images.unsplash.com/... URL,
// or null when the search fails or finds nothing.
```

`search` resolves with an `ApiResult`. The examples narrow it with
`"error" in result`, as the library's own code does. The `ok` flag carries the
same information.

## search

```ts
search(params: SearchParams, options?: { signal?: AbortSignal }): Promise<ApiResult<SearchResponse>>
```

It sends `GET /api/unsplash/search` with the parameters as a query string.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `params.query` | `string` | Required | Search terms. Sent as `query`. The proxy trims it and requires 1-100 characters. |
| `params.page` | `number` | Not sent. The proxy uses `1`. | Page number. The proxy clamps it to 1-1000. |
| `params.perPage` | `number` | Not sent. The proxy uses `10`. | Results per page. Sent as `per_page`. The proxy clamps it to 1-30. |
| `params.orientation` | `"landscape" \| "portrait" \| "squarish"` | Not sent | Orientation filter. |
| `params.color` | One of `COLORS` | Not sent | Color filter, for example `"black_and_white"` or `"teal"`. |
| `params.contentFilter` | `"low" \| "high"` | Not sent | Sent as `content_filter`. Unsplash's default is `low`. |
| `options.signal` | `AbortSignal` | None | Aborts the request. An abort is the only case where `search` rejects. |

The shapes of `SearchResponse`, `ApiError`, and the value lists are in
[Types and constants](types.md).

### Outcomes

| Situation | Result |
| --- | --- |
| The proxy answers `200` with the expected shape | `{ ok: true, data }` |
| The proxy answers an error with a JSON `{ error }` body | `{ ok: false, error }` with the proxy's `code`, `message`, and `retryAfter` |
| The proxy answers `429` without a usable JSON error | `code: "rate_limited"`, message "Too many photo searches. Try again shortly." |
| The proxy answers `500` or above without a usable JSON error | `code: "upstream_error"`, message "Photo search is unavailable right now." |
| Any other error status without a usable JSON error | `code: "invalid_request"`, message "Photo search failed with HTTP 404." with the real status |
| `fetch` itself fails | `code: "network"`, message "Couldn't reach photo search. Check your connection." |
| The proxy answers `200` with another shape | `code: "upstream_error"`, message "Photo search sent an unexpected response." |
| `signal` aborts, before or after the response arrives | The promise rejects with the signal's reason, an `AbortError` by default |

### Filters

```ts
import { search } from "@mateothegreat/svelte-unsplash-picker";

export const searchTealPortraits = () =>
  search({ query: "ocean", page: 2, perPage: 12, orientation: "portrait", color: "teal", contentFilter: "high" });
// Requests /api/unsplash/search?query=ocean&page=2&per_page=12&orientation=portrait&color=teal&content_filter=high
```

| Situation | Code | Result |
| --- | --- | --- |
| Query only | `search({ query: "ocean" })` | Requests `?query=ocean`. The proxy returns page 1 with 10 results. |
| Over the page size limit | `search({ query: "ocean", perPage: 50 })` | Sends `per_page=50`. The proxy clamps it to 30. |
| Page zero | `search({ query: "ocean", page: 0 })` | Sends `page=0`. The proxy clamps it to 1 and returns `page: 1`. |
| Empty query | `search({ query: "" })` | `{ ok: false }` with `invalid_request` and "query must be 1-100 characters." No Unsplash request. |
| Fractional page | `search({ query: "ocean", page: 1.5 })` | `invalid_request` with "page must be a whole number." |

### Dropping stale responses

Pass a signal and abort it when a newer search starts. Catch the rejection
that the abort causes.

```ts
import { search, type UnsplashPhoto } from "@mateothegreat/svelte-unsplash-picker";

let controller: AbortController | null = null;

export const latestResults = async (query: string): Promise<UnsplashPhoto[] | null> => {
  controller?.abort();
  const current = new AbortController();
  controller = current;
  try {
    const result = await search({ query }, { signal: current.signal });
    return "error" in result ? [] : result.data.results;
  } catch (cause) {
    if (current.signal.aborted) return null;
    throw cause;
  }
};
// Two quick calls: the first resolves null, the second resolves with photos.
```

## trackDownload

```ts
trackDownload(downloadLocation: string): Promise<void>
```

It sends `POST /api/unsplash/track` with the JSON body
`{ "downloadLocation": "..." }` and `keepalive: true`, so the request
survives a page navigation that follows the pick.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `downloadLocation` | `string` | Required | The `downloadLocation` of an `UnsplashPhoto` from `search`. |

The promise always resolves. Failures are logged and swallowed.

| Situation | Result |
| --- | --- |
| The proxy answers `204` | Resolves. Nothing is logged. |
| `fetch` fails | Resolves. Logs `Unsplash download tracking failed: network error.` |
| The proxy answers an error | Resolves. Logs `Unsplash download tracking failed: <message>` with the proxy's message. |

```svelte
<script lang="ts">
  import { search, trackDownload, type UnsplashPhoto } from "@mateothegreat/svelte-unsplash-picker";

  let { onchoose }: { onchoose: (photo: UnsplashPhoto) => void } = $props();
  let photos = $state.raw<UnsplashPhoto[]>([]);

  const load = async () => {
    const result = await search({ query: "coffee", perPage: 6 });
    photos = "error" in result ? [] : result.data.results;
  };

  const choose = (photo: UnsplashPhoto) => {
    void trackDownload(photo.downloadLocation);
    onchoose(photo);
  };
</script>

<button onclick={load}>Show coffee photos</button>
{#each photos as photo (photo.id)}
  <button onclick={() => choose(photo)}>
    <img src={photo.urls.thumb} alt={photo.alt} />
  </button>
  <p>
    Photo by <a href={photo.author.profileUrl}>{photo.author.name}</a> on
    <a href={photo.unsplashUrl}>Unsplash</a>
  </p>
{/each}
```

The button loads six thumbnails, each with its credit. Clicking one sends the
track request and hands the photo to the parent.

## Gotchas

**Every search fails with "Photo search failed with HTTP 404."** The
endpoints are not at `/api/unsplash/search` and `/api/unsplash/track`. The
paths are constants in the client and are not exported. An app served under a
base path (`kit.paths.base`) hits this, because the client does not prepend
the base.

**`search` returns `network` on the server.** A root-relative URL has no
origin in Node, so `fetch` throws and the client reports a network failure.
Call `search` in the browser.

**An unhandled `AbortError` appears in the console.** You passed a `signal`,
aborted it, and did not catch the rejection. Wrap the call as in
[Dropping stale responses](#dropping-stale-responses).

**`results` has fewer items than `perPage`.** The proxy drops photos that
fail validation. `total` still counts them.

## See also

- [HTTP endpoints](http-endpoints.md): what the proxy returns for each
  request.
- [Types and constants](types.md): `SearchParams`, `SearchResponse`,
  `ApiError`.
- [`pickUnsplashImage`](pick-unsplash-image.md): the ready-made UI on top of
  these functions.
