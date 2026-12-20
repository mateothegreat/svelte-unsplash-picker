# HTTP endpoints

The browser client calls two endpoints in your app. This page is the contract
between them: what the client sends, and what the handlers from
[Getting started](../getting-started.md) answer.

## When this page applies

- Read it when you debug the picker from the network panel.
- Read it when you put a check in front of the proxy and need to return an
  error the picker understands.
- Read it when you write the handlers for a framework other than SvelteKit.
- The paths are fixed. The client calls `/api/unsplash/search` and
  `/api/unsplash/track` and has no option to change them.

## Minimal example

```sh
curl "http://localhost:5173/api/unsplash/search?query=cats&orientation=diagonal"
```

```json
{"error":{"code":"invalid_request","message":"orientation must be one of: landscape, portrait, squarish."}}
```

The request fails validation, so it costs no Unsplash request.

## GET /api/unsplash/search

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `query` | String | Required | Trimmed. Must be 1 to 100 characters after trimming. |
| `page` | Whole number | `1` | Clamped to 1-1000. Up to 9 digits. |
| `per_page` | Whole number | `10` | Clamped to 1-30. Up to 9 digits. |
| `orientation` | `landscape`, `portrait`, `squarish` | Not sent to Unsplash | Orientation filter. |
| `color` | `black_and_white`, `black`, `white`, `yellow`, `orange`, `red`, `purple`, `magenta`, `green`, `teal`, `blue` | Not sent to Unsplash | Color filter. |
| `content_filter` | `low`, `high` | Not sent to Unsplash | Content safety level. Unsplash's own default is `low`. |

Unknown parameters are ignored. Unsplash's `order_by`, `collections`, and
`lang` are not forwarded.

### Parameter variations

| Request | Result |
| --- | --- |
| `?query=%20mountains%20` | Searches "mountains". |
| No `query`, `?query=`, or only spaces | `400`: "query must be 1-100 characters." |
| `?query=` followed by 101 characters | `400`: same message. |
| `?query=cats&page=0` | Page 1. |
| `?query=cats&page=99999` | Page 1000. |
| `?query=cats&per_page=31` | 30 per page. |
| `?query=cats&page=` | Empty means missing: page 1. |
| `?query=cats&page=two`, `page=-1`, `page=1.5`, `per_page=1e3` | `400`: "page must be a whole number." or "per_page must be a whole number." |
| `?query=cats&orientation=diagonal` | `400`: "orientation must be one of: landscape, portrait, squarish." |
| `?query=cats&color=pink` | `400`: "color must be one of: black_and_white, black, ..." |
| `?query=cats&content_filter=none` | `400`: "content_filter must be one of: low, high." |

### Success response

Status `200`, `cache-control: private, max-age=60`.

```json
{
  "total": 10000,
  "totalPages": 334,
  "page": 1,
  "rateLimit": { "remaining": 49, "limit": 50 },
  "results": [
    {
      "id": "abc123",
      "urls": {
        "raw": "https://images.unsplash.com/photo-1?ixid=M3w",
        "full": "https://images.unsplash.com/photo-1?ixid=M3w&q=85&fm=jpg",
        "regular": "https://images.unsplash.com/photo-1?ixid=M3w&q=80&w=1080",
        "small": "https://images.unsplash.com/photo-1?ixid=M3w&q=80&w=400",
        "thumb": "https://images.unsplash.com/photo-1?ixid=M3w&q=80&w=200"
      },
      "width": 4000,
      "height": 3000,
      "color": "#60544d",
      "blurHash": "LoC%a7IoIVxZ_NM|M{s:%hRjWAo0",
      "alt": "snow-covered mountain under a blue sky",
      "pageUrl": "https://unsplash.com/photos/abc123?utm_source=acme-blog&utm_medium=referral",
      "author": {
        "name": "Jane Doe",
        "username": "jane",
        "profileUrl": "https://unsplash.com/@jane?utm_source=acme-blog&utm_medium=referral"
      },
      "unsplashUrl": "https://unsplash.com/?utm_source=acme-blog&utm_medium=referral",
      "downloadLocation": "https://api.unsplash.com/photos/abc123/download?ixid=M3w"
    }
  ]
}
```

| Field | Notes |
| --- | --- |
| `total` | Unsplash's count. Not reduced when photos are dropped. |
| `totalPages` | Unsplash's `total_pages`, capped at 1000. |
| `page` | The page you asked for, after clamping. |
| `rateLimit` | From Unsplash's `X-Ratelimit-Remaining` and `X-Ratelimit-Limit` headers. Either value is `null` when the header is missing. |
| `results` | Photos that passed validation. Can be shorter than `per_page`. |

## POST /api/unsplash/track

Send `content-type: application/json` and this body:

```json
{ "downloadLocation": "https://api.unsplash.com/photos/abc123/download?ixid=M3w" }
```

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `downloadLocation` | String | Required | A photo's `downloadLocation` from a search result. Must be `https://api.unsplash.com/photos/<id>/download`. The query string is forwarded. |

Success is status `204` with no body and `cache-control: no-store`. The
handler sends one signed `GET` to the URL and discards Unsplash's answer.

| Request | Result |
| --- | --- |
| Valid body | `204` |
| A URL on another host, another path, `http`, or with a port | `400`: "downloadLocation must be an https://api.unsplash.com/photos/:id/download URL." No outbound request. |
| Malformed JSON, or no `downloadLocation` | `400`: same message. |
| A content type that does not start with `application/json` | `400`: "Send the download location as JSON." |
| Unsplash answers `404` for the photo | `404` with code `not_found` |

## Errors

Every error has this body, with `cache-control: no-store`:

```json
{ "error": { "code": "rate_limited", "message": "Photo search has reached its hourly Unsplash limit.", "retryAfter": 60 } }
```

`retryAfter` is in seconds and is present only when known. The response then
also carries a `retry-after` header.

| Code | Status | Cause |
| --- | --- | --- |
| `invalid_request` | `400` | A parameter or the track body failed validation. |
| `misconfigured` | `500` | `UNSPLASH_ACCESS_KEY` or `UNSPLASH_APP_NAME` is missing or invalid. |
| `unauthorized` | `502` | Unsplash answered `401`. The access key is wrong. |
| `forbidden` | `502` | Unsplash answered `403`. |
| `not_found` | `404` | Unsplash answered `404`. |
| `rate_limited` | `429` | Unsplash answered `429`, or `403` with no requests remaining. |
| `timeout` | `504` | Unsplash did not answer within 8 seconds. |
| `upstream_error` | `502` | Any other Unsplash failure, or a body that is not a search result. |
| `network` | None | Produced by the browser client when `fetch` fails. The proxy never sends it. |

Unsplash's own error bodies are never forwarded.

### Returning your own errors

A check you add in front of the proxy can return the same shape. The picker
reads `code` and `message` from the body and ignores the status, apart from
treating any non-2xx as an error.

| You return | The picker shows |
| --- | --- |
| `{ "error": { "code": "forbidden", "message": "Sign in to search photos." } }` | Your message, no "Try again" button. |
| `{ "error": { "code": "rate_limited", "message": "...", "retryAfter": 60 } }` | "Too many photo searches right now. Try again in 1 minute." Your message is not shown. |
| A non-JSON body with status `401` | "Photo search failed with HTTP 401." with a "Try again" button. |
| A JSON body with an unknown `code` | Same as a non-JSON body. |

## Gotchas

**The picker shows "Photo search sent an unexpected response."** The search
path answered `200` with something other than the success shape. A fallback
page served for unknown routes does this.

**A `page` or `per_page` with 10 or more digits is rejected, not clamped.**
Clamping applies to numbers of up to 9 digits. Longer values get `400` with
"page must be a whole number."

**Anyone can call these endpoints.** They have no authentication. Every
request spends your Unsplash quota. See
[Protect the proxy](../recipes/protect-the-proxy.md).

## See also

- [Server helpers](server.md): the functions that implement each rule here.
- [Browser client](client.md): the caller of these endpoints.
- [Types and constants](types.md): TypeScript shapes for the bodies above.
