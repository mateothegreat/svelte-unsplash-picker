# Types and constants

The package root exports the TypeScript types for picks, photos, search
requests, and errors, plus four constant arrays that list the accepted values.

## When to use them

- Import `UnsplashPick` to type the state that holds a chosen photo.
- Import `ApiError` or `ApiErrorCode` to branch on a failed `search`.
- Use the constant arrays to build a filter control, so its options match
  what the proxy accepts.
- Do not construct `UnsplashPhoto` values by hand for `trackDownload`. Use
  the ones `search` returns.

## Minimal example

```ts
import { ORIENTATIONS, type Orientation, type UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

export const isOrientation = (value: string): value is Orientation =>
  (ORIENTATIONS as readonly string[]).includes(value);

export const creditLine = (pick: UnsplashPick): string => `Photo by ${pick.author.name} on Unsplash`;

console.log(isOrientation("portrait")); // true
console.log(isOrientation("diagonal")); // false
```

## Constants

| Name | Value | Derived type |
| --- | --- | --- |
| `ORIENTATIONS` | `["landscape", "portrait", "squarish"]` | `Orientation` |
| `COLORS` | `["black_and_white", "black", "white", "yellow", "orange", "red", "purple", "magenta", "green", "teal", "blue"]` | `Color` |
| `CONTENT_FILTERS` | `["low", "high"]` | `ContentFilter` |
| `API_ERROR_CODES` | `["invalid_request", "misconfigured", "unauthorized", "forbidden", "not_found", "rate_limited", "timeout", "upstream_error", "network"]` | `ApiErrorCode` |

Each array is `as const`. Each derived type is the union of its members.

## UnsplashPick

The value `pickUnsplashImage()` resolves with.

| Field | Type | Description |
| --- | --- | --- |
| `id` | `string` | Unsplash photo id. |
| `urls` | `UnsplashUrls` | Five image URLs. See below. |
| `width` | `number` | Original width in pixels. Always positive. |
| `height` | `number` | Original height in pixels. Always positive. |
| `color` | `string` | Hex color Unsplash associates with the photo. `#e5e5e5` when Unsplash sent none. |
| `blurHash` | `string \| null` | BlurHash string. The picker does not use it. |
| `alt` | `string` | Unsplash's alt text, else its description, else `Photo by <name>`. Never empty. |
| `pageUrl` | `string` | The photo's page on unsplash.com, with utm parameters. |
| `author.name` | `string` | Photographer's display name. Falls back to the username. |
| `author.username` | `string` | Photographer's Unsplash username. |
| `author.profileUrl` | `string` | Photographer's profile, with utm parameters. |
| `unsplashUrl` | `string` | `https://unsplash.com/` with utm parameters. |

`pageUrl`, `author.profileUrl`, and `unsplashUrl` already carry
`utm_source=<UNSPLASH_APP_NAME>&utm_medium=referral`. Do not add it again.

The value is plain data. `JSON.stringify` and `structuredClone` work on it.

## UnsplashUrls

| Field | What Unsplash returns |
| --- | --- |
| `raw` | The base image URL with the `ixid` parameter. Add your own size parameters to it. |
| `full` | JPEG at the photo's maximum dimensions. Unsplash advises against it for display, because it loads slowly. |
| `regular` | JPEG, 1080 pixels wide. |
| `small` | JPEG, 400 pixels wide. |
| `thumb` | JPEG, 200 pixels wide. |

Every URL is `https` on `unsplash.com` or a subdomain. The query string is
what Unsplash sent. Keep the `ixid` parameter when you change a URL.

## UnsplashPhoto

`UnsplashPick & { downloadLocation: string }`. A search result.
`downloadLocation` is the URL you pass to `trackDownload`.

## Search types

```ts
type SearchParams = {
  query: string;
  page?: number;
  perPage?: number;
  orientation?: Orientation;
  color?: Color;
  contentFilter?: ContentFilter;
};

type SearchResponse = {
  total: number;
  totalPages: number;
  page: number;
  rateLimit: RateLimit;
  results: UnsplashPhoto[];
};

type RateLimit = { remaining: number | null; limit: number | null };
```

## Result and error types

```ts
type ApiError = { code: ApiErrorCode; message: string; retryAfter?: number };

type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
```

`retryAfter` is in seconds. `message` is written for end users: the picker
displays it.

```ts
import { search, type ApiErrorCode } from "@mateothegreat/svelte-unsplash-picker";

const RETRYABLE: ApiErrorCode[] = ["rate_limited", "timeout", "upstream_error", "network"];

export const canRetry = async (query: string): Promise<boolean> => {
  const result = await search({ query });
  return "error" in result && RETRYABLE.includes(result.error.code);
};
// canRetry("") resolves false: the code is "invalid_request".
```

Adding `"throttled"` to `RETRYABLE` is a compile error, because it is not a
member of `ApiErrorCode`.

## Picker types

| Type | Shape | Used by |
| --- | --- | --- |
| `PickOptions` | `{ initialQuery?: string; orientation?: Orientation }` | [`pickUnsplashImage`](pick-unsplash-image.md) |
| `PickerProps` | `{ initialQuery: string; orientation?: Orientation; titleId: string; descriptionId: string; onpick: (photo: UnsplashPhoto) => void }` | [`UnsplashPicker`](unsplash-picker.md) |

Two more types are exported from
`@mateothegreat/svelte-unsplash-picker/unsplash/server`: `UnsplashConfig` and
`ValidSearchParams`. See [Server helpers](server.md).

## See also

- [`pickUnsplashImage`](pick-unsplash-image.md): returns `UnsplashPick`.
- [Browser client](client.md): takes `SearchParams`, returns
  `ApiResult<SearchResponse>`.
- [HTTP endpoints](http-endpoints.md): the same shapes as JSON.
