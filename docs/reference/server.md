# Server helpers

The server helpers are the functions your two endpoints are built from. They
read configuration, validate input, sign the Unsplash request, map the
response, and build error responses.

## When to use them

- Use them to write the two endpoints shown in
  [Getting started](../getting-started.md). That is their purpose.
- Use single helpers, such as `mapPhoto` or `withUtm`, when you call other
  Unsplash endpoints and want the same validation and attribution links.
- Do not import them in browser code. `readConfig` reads the access key, and
  a browser bundle has no reason to contain that code path.
- Do not load them in plain Node without a bundler. The compiled files use
  extensionless imports, and `node` fails with `ERR_MODULE_NOT_FOUND`.

## Minimal example

```ts
import { parseSearchParams, buildSearchUrl } from "@mateothegreat/svelte-unsplash-picker/unsplash/server";

const params = parseSearchParams(new URLSearchParams("query=%20red%20cars%20&per_page=50"));

if ("error" in params) {
  console.log(params.error.message);
} else {
  console.log(buildSearchUrl(params.data).href);
  // https://api.unsplash.com/search/photos?query=red+cars&page=1&per_page=30
}
```

The query is trimmed, `page` defaults to 1, and `per_page` is clamped to 30.

## Import paths

```ts
import { readConfig, fetchUnsplash } from "@mateothegreat/svelte-unsplash-picker/unsplash/server";
import { readJson, isRecord } from "@mateothegreat/svelte-unsplash-picker/unsplash/json";
```

The package root does not export these.

## Order of calls in the search endpoint

| Step | Call | Runs when | On failure | Unsplash request made |
| --- | --- | --- | --- | --- |
| 1 | `readConfig(env)` | Every request | `500 misconfigured` | No |
| 2 | `parseSearchParams(url.searchParams)` | Configuration is valid | `400 invalid_request` | No |
| 3 | `fetchUnsplash(fetch, buildSearchUrl(params), accessKey)` | Parameters are valid | `429`, `502`, `504`, or `404` from `toUpstreamError` | Yes |
| 4 | `readJson` then `mapSearchResponse` | Unsplash answered 2xx | `502 upstream_error` when the body is not a search result | Yes |
| 5 | `json(result)` | The body mapped | None | Yes |

The track endpoint runs the same steps 1 and 3, with `parseTrackRequest` as
step 2 and `discardBody` in place of steps 4 and 5.

The order is visible from outside. With the access key unset, a request that
is also invalid gets the configuration error, because step 1 returns first:

```sh
curl "http://localhost:5175/api/unsplash/search?query=cats&page=two"
```

```json
{"error":{"code":"misconfigured","message":"Photo search is not configured: UNSPLASH_ACCESS_KEY is not set on the server."}}
```

With the key set, the same request reaches step 2:

```json
{"error":{"code":"invalid_request","message":"page must be a whole number."}}
```

## Configuration and signing

| Name | Signature | Returns | Behavior |
| --- | --- | --- | --- |
| `readConfig` | `(env?: Record<string, string \| undefined>)` | `ApiResult<UnsplashConfig>` | Reads and validates `UNSPLASH_ACCESS_KEY` and `UNSPLASH_APP_NAME` from `env`. Defaults to `process.env`. See [Configuration](configuration.md). |
| `fetchUnsplash` | `(fetcher: typeof fetch, url: URL, accessKey: string)` | `Promise<ApiResult<Response>>` | Sends `Authorization: Client-ID <key>` and `Accept-Version: v1`, with an 8 second timeout. Never rejects. |
| `toUpstreamError` | `(response: Response)` | `ApiError` | Maps a non-2xx Unsplash response to a code and a fixed message. Does not read the body. |
| `discardBody` | `(response: Response)` | `Promise<void>` | Cancels an unread body so the connection can be reused. |
| `errorResponse` | `(error: ApiError)` | `Response` | JSON `{ error }` with the status for its code, `cache-control: no-store`, and `retry-after` when `retryAfter` is set. |

`UnsplashConfig` is `{ accessKey: string; appName: string }`.

### fetchUnsplash outcomes

| Unsplash answers | Result |
| --- | --- |
| 2xx | `{ ok: true, data: response }`. You read or discard the body. |
| `401` | `unauthorized`: "Unsplash rejected this site's access key." |
| `403` with `X-Ratelimit-Remaining: 0` | `rate_limited`: "Photo search has reached its hourly Unsplash limit." |
| `403` otherwise | `forbidden`: "This site's Unsplash access key lacks permission." |
| `404` | `not_found`: "Unsplash could not find that photo." |
| `429` | `rate_limited`, with `retryAfter` from a `Retry-After` header in seconds or as an HTTP date |
| Any other status | `upstream_error`: "Unsplash is having trouble right now." |
| No answer in 8 seconds | `timeout`: "Unsplash took too long to respond." |
| The request throws | `upstream_error`. The cause is not included. |

The `403` rule is a guess recorded in the source as unverified. Unsplash's
documentation does not describe the response to an exhausted quota, and does
not mention `429` or `Retry-After`.

## Request parsing

| Name | Signature | Returns | Behavior |
| --- | --- | --- | --- |
| `parseSearchParams` | `(input: URLSearchParams)` | `ApiResult<ValidSearchParams>` | Validates `query`, `page`, `per_page`, `orientation`, `color`, `content_filter`. Rules are in [HTTP endpoints](http-endpoints.md#get-apiunsplashsearch). |
| `buildSearchUrl` | `(params: ValidSearchParams)` | `URL` | `https://api.unsplash.com/search/photos` with snake_case parameters. Omits unset filters. |
| `parseTrackRequest` | `(request: Request)` | `Promise<ApiResult<URL>>` | Requires a content type that starts with `application/json` and a body `{ downloadLocation }` that passes `parseDownloadLocation`. |
| `parseDownloadLocation` | `(value: unknown)` | `URL \| null` | Accepts only `https://api.unsplash.com/photos/<id>/download`, query string kept, fragment removed. Returns `null` for anything else. |

`ValidSearchParams` is `SearchParams` with `page` and `perPage` required.

### parseDownloadLocation

This function is the guard that stops the track endpoint from being used to
make your server request arbitrary URLs.

| Input | Result |
| --- | --- |
| `https://api.unsplash.com/photos/Ab-c_1/download?ixid=abc#frag` | URL with the query kept and `#frag` removed |
| `http://api.unsplash.com/photos/abc/download` | `null`: not https |
| `https://api.unsplash.com:8443/photos/abc/download` | `null`: port |
| `https://user:pass@api.unsplash.com/photos/abc/download` | `null`: credentials |
| `https://api.unsplash.com.evil.test/photos/abc/download` | `null`: host |
| `https://unsplash.com/photos/abc/download` | `null`: host |
| `https://api.unsplash.com/photos/abc/download/` | `null`: path |
| `https://api.unsplash.com/photos/abc/../../me` | `null`: path |
| A string longer than 2,048 characters | `null` |
| `42`, `null`, `undefined` | `null` |

## Response mapping

| Name | Signature | Returns | Behavior |
| --- | --- | --- | --- |
| `mapSearchResponse` | `(body: unknown, page: number, rateLimit: RateLimit, appName: string)` | `SearchResponse \| null` | Maps an Unsplash search body. Drops photos that fail `mapPhoto`. Caps `totalPages` at 1000. Returns `null` when `results`, `total`, or `total_pages` is missing or malformed. |
| `mapPhoto` | `(value: unknown, appName: string)` | `UnsplashPhoto \| null` | Narrows one raw Unsplash photo. Returns `null` when a required field is missing or untrusted. |
| `readRateLimit` | `(headers: Headers)` | `RateLimit` | Reads `X-Ratelimit-Remaining` and `X-Ratelimit-Limit`. A missing or non-numeric header gives `null`. |
| `withUtm` | `(href: string, appName: string)` | `string` | Appends `utm_source=<appName>&utm_medium=referral`, joined with `&` when the URL already has a query. |
| `buildAttribution` | `(photographer: { name; username; profileUrl }, appName: string)` | `{ author, unsplashUrl }` | Builds the credit data with utm links. `unsplashUrl` is `https://unsplash.com/` with utm parameters. |

### mapPhoto rules

| Raw field | Rule | When it fails |
| --- | --- | --- |
| `id`, `user.username` | Non-empty string | Photo dropped |
| `user.name` | Non-empty string | Falls back to `user.username` |
| `urls.raw`, `full`, `regular`, `small`, `thumb` | `http(s)` on `unsplash.com` or a subdomain, no credentials. Upgraded to `https`. | Photo dropped |
| `links.html`, `user.links.html` | Same URL rule. utm parameters added. | Photo dropped |
| `links.download_location` | Passes `parseDownloadLocation` | Photo dropped |
| `width`, `height` | Positive integer | Photo dropped |
| `color` | Hex color, 3 or 6 digits | Becomes `#e5e5e5` |
| `blur_hash` | Non-empty string | Becomes `null` |
| `alt_description` | Non-empty string | Falls back to `description`, then to `Photo by <name>` |

```ts
import { mapPhoto, withUtm } from "@mateothegreat/svelte-unsplash-picker/unsplash/server";

console.log(withUtm("https://unsplash.com/@jane", "acme-blog"));
// https://unsplash.com/@jane?utm_source=acme-blog&utm_medium=referral

console.log(withUtm("https://unsplash.com/photos/a?ixid=abc", "acme-blog"));
// https://unsplash.com/photos/a?ixid=abc&utm_source=acme-blog&utm_medium=referral

console.log(mapPhoto({ id: "broken" }, "acme-blog"));
// null
```

## JSON helpers

From `@mateothegreat/svelte-unsplash-picker/unsplash/json`:

| Name | Signature | Returns | Behavior |
| --- | --- | --- | --- |
| `readJson` | `(body: Body)` | `Promise<unknown>` | Parses a `Request` or `Response` body as JSON. Returns `null` when the body is empty or malformed. Never rejects. |
| `isRecord` | `(value: unknown)` | `value is Record<string, unknown>` | `true` for any non-null object, arrays included. |

## Gotchas

**`URL.parse is not a function`.** The helpers call the static `URL.parse()`.
Node added it in 22.1.0. Run the endpoints on a runtime that has it.

**`misconfigured` in production although `.env` is correct.** You called
`readConfig()` with no argument, which reads `process.env`. Your platform may
not populate it. Pass the platform's environment object, for example `env`
from `$env/dynamic/private` in SvelteKit.

**A permission error reaches the browser as status `502`.** `errorResponse`
maps `unauthorized` and `forbidden` to `502`, because they describe your
server's relationship with Unsplash, not the visitor's with your site. The
`code` in the body is the value to branch on.

**Results include fewer photos than Unsplash returned.** `mapSearchResponse`
drops photos that fail a rule above, without logging. `total` is Unsplash's
count and is not adjusted.

## See also

- [HTTP endpoints](http-endpoints.md): the request and response contract
  these helpers implement.
- [Configuration](configuration.md): what `readConfig` accepts.
- [Restrict search filters](../recipes/restrict-search-filters.md): changing
  parameters between steps 2 and 3.
