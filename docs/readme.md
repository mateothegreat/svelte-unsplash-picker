# Unsplash photo picker

A modal that searches Unsplash and resolves with the photo the user confirms.
It opens through `@mateothegreat/svelte5-modal-manager`, and all Unsplash
traffic goes through two SvelteKit endpoints, so the access key never reaches
the browser. It lives in the demo app in `demo/`, which imports the library
from `src/lib` through `kit.alias`.

| Path                                             | Role                                                     |
| ------------------------------------------------ | -------------------------------------------------------- |
| `demo/src/lib/unsplash/open-picker.svelte.ts`    | `pickUnsplashImage()`, the public entry point            |
| `demo/src/lib/unsplash/unsplash-picker.svelte`   | The modal component                                      |
| `demo/src/lib/unsplash/client.ts`                | Browser client for the proxy (`search`, `trackDownload`) |
| `demo/src/lib/unsplash/server.ts`                | Server-only helpers: signing, validation, mapping        |
| `demo/src/lib/unsplash/types.ts`                 | Shared types                                             |
| `demo/src/routes/api/unsplash/search/+server.ts` | `GET` search proxy                                       |
| `demo/src/routes/api/unsplash/track/+server.ts`  | `POST` download-trigger proxy                            |

## Setup

1. Register an application at
   [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications)
   and copy its **Access Key**.
2. Set the environment variables below on the server. For local development,
   put them in `demo/.env`, which git ignores.
3. Install and run the demo with `pnpm install` and `pnpm dev` in `demo/`, or
   `npm run dev` from the repository root. Run `pnpm check` and `pnpm test` in
   `demo/` to type-check and test it.
4. Deploy with a SvelteKit adapter that runs server code (the endpoints are not
   prerenderable). The demo uses `@sveltejs/adapter-auto`, which picks the
   adapter for supported hosts such as Vercel and Netlify. A local
   `pnpm build` prints a warning because it can't detect a host.

### Environment variables

| Name                  | Required | Description                                                                                                                                                                          |
| --------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `UNSPLASH_ACCESS_KEY` | yes      | The application's Access Key. Read at runtime through `$env/dynamic/private`. Never prefix it with `PUBLIC_`.                                                                        |
| `UNSPLASH_APP_NAME`   | yes      | Sent as `utm_source` on every attribution link. Lowercase letters, digits, `.`, `-` and `_`, starting with a letter or digit, and must not contain `unsplash`. Example: `acme-blog`. |

If either is missing or invalid, both endpoints answer `500` with
`{ "error": { "code": "misconfigured", ... } }` and the picker shows that
message without a retry button. The message names the variable, never its
value.

## Usage

Call `pickUnsplashImage()` from an event handler or `onMount`. It rejects when
called during server rendering.

```svelte
<script lang="ts">
  import { pickUnsplashImage } from "$lib/unsplash/open-picker.svelte";
  import type { UnsplashPick } from "$lib/unsplash/types";

  type Hero = {
    src: string;
    alt: string;
    credit: UnsplashPick["author"];
    unsplashUrl: string;
  };

  let hero = $state.raw<Hero | null>(null);

  const chooseHero = async () => {
    const pick = await pickUnsplashImage({ initialQuery: "mountains" });
    if (pick) {
      hero = {
        src: pick.urls.regular,
        alt: pick.alt,
        credit: pick.author,
        unsplashUrl: pick.unsplashUrl
      };
    }
  };
</script>

<button onclick={chooseHero}>Choose a hero image</button>

{#if hero}
  <img src={hero.src} alt={hero.alt} />
  <p>
    Photo by <a href={hero.credit.profileUrl}>{hero.credit.name}</a> on
    <a href={hero.unsplashUrl}>Unsplash</a>
  </p>
{/if}
```

The promise resolves exactly once:

- with an `UnsplashPick` when the user confirms a photo, by pressing **Use this
  photo** or double-clicking a result, or
- with `null` when the picker closes any other way: Escape, the close button, a
  click on the backdrop, or `manager.close()`.

Options:

| Option         | Type                                      | Default |
| -------------- | ----------------------------------------- | ------- |
| `initialQuery` | `string`                                  | `""`    |
| `orientation`  | `"landscape" \| "portrait" \| "squarish"` | any     |

`UnsplashPick` fields:

```ts
type UnsplashPick = {
  id: string;
  urls: {
    raw: string;
    full: string;
    regular: string;
    small: string;
    thumb: string;
  };
  width: number;
  height: number;
  color: string;
  blurHash: string | null;
  alt: string;
  pageUrl: string;
  author: { name: string; username: string; profileUrl: string };
  unsplashUrl: string;
};
```

`pageUrl`, `author.profileUrl`, and `unsplashUrl` already carry
`utm_source=<UNSPLASH_APP_NAME>&utm_medium=referral`. The `urls` are exactly
what Unsplash returned, including `ixid`. Resize them by adding imgix params
such as `&w=1200`, not by removing existing ones. Show the credit wherever
you show the photo. `demo/src/routes/+page.svelte` is a working example.

## HTTP endpoints

### `GET /api/unsplash/search`

| Param            | Rule                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `query`          | Required. Trimmed, 1-100 characters                                                                          |
| `page`           | Whole number, clamped to 1-1000. Default 1                                                                   |
| `per_page`       | Whole number, clamped to 1-30. Default 10                                                                    |
| `orientation`    | `landscape`, `portrait`, or `squarish`                                                                       |
| `color`          | `black_and_white`, `black`, `white`, `yellow`, `orange`, `red`, `purple`, `magenta`, `green`, `teal`, `blue` |
| `content_filter` | `low` or `high`                                                                                              |

Any other value is a `400` with code `invalid_request`. A success returns
`{ total, totalPages, page, rateLimit: { remaining, limit }, results }` with
`cache-control: private, max-age=60`.

### `POST /api/unsplash/track`

Body: `{ "downloadLocation": "<photo.downloadLocation>" }` as
`application/json`. The server only forwards URLs of the exact form
`https://api.unsplash.com/photos/<id>/download`, keeping their query string,
and rejects everything else with `400` before any outbound request. It answers
`204` on success.

### Errors

Every error body is `{ "error": { "code", "message", "retryAfter"? } }` with
`cache-control: no-store`. Upstream bodies are never forwarded.

| Code              | Status | Cause                                                     |
| ----------------- | ------ | --------------------------------------------------------- |
| `invalid_request` | 400    | Parameter validation or SSRF guard                        |
| `misconfigured`   | 500    | Missing or invalid environment variables                  |
| `unauthorized`    | 502    | Unsplash answered 401: the access key is wrong            |
| `forbidden`       | 502    | Unsplash answered 403                                     |
| `not_found`       | 404    | Unsplash answered 404                                     |
| `rate_limited`    | 429    | Unsplash answered 429, or 403 with no remaining requests  |
| `timeout`         | 504    | Unsplash did not answer within 8 seconds                  |
| `upstream_error`  | 502    | Any other upstream failure or an unexpected response body |

The browser client adds `network` when the proxy itself is unreachable.

## Compliance checklist

- [x] **Hotlinking.** Images load from the `urls.*` values Unsplash returned,
      with their query params, including `ixid`, intact.
- [x] **Download tracking.** Confirming a photo sends one request to its
      `download_location` through `POST /api/unsplash/track`. It is
      fire-and-forget: a failure is logged with `console.warn` and never blocks
      the pick.
- [x] **Attribution.** "Photo by NAME on Unsplash" appears under every result,
      in the preview, and in the resolved value. Both links carry
      `utm_source` and `utm_medium=referral`.
- [x] **No HTML injection.** Attribution is data rendered by Svelte. API
      strings are never passed to `{@html}`, and only `https` URLs on
      `unsplash.com` hosts reach an `href` or `src`.
- [x] **Key confidentiality.** The key is read only in `server.ts` through
      `$env/dynamic/private`. SvelteKit refuses to bundle that module for the
      browser, and the browser only calls `/api/unsplash/*`.
- [x] **No feed or download page.** Results load only when the user searches
      or presses **Load more photos**. There is no infinite scroll.
- [x] **Naming.** Name your app without "Unsplash" or its logo.
      `UNSPLASH_APP_NAME` is validated to exclude it.
- [x] **No user accounts.** End users never need their own Unsplash developer
      account.
- [x] **User-initiated requests.** Searches start from typing (debounced 300
      ms), Enter, a filter change, Retry, or Load more. Stale requests are
      aborted.

## Rate limits and production approval

- A new application runs in **demo mode: 50 requests per hour**. Every search
  page and every confirmed pick costs one request. Image loads from
  `images.unsplash.com` are free.
- Apply for production from your application's page once the integration
  follows the API guidelines. The API documentation states that production
  raises the limit to 1,000 requests per hour. The brief for this feature said
  5,000; check the limit shown on your application page.
- The search endpoint reports `rateLimit.remaining` and `rateLimit.limit` from
  Unsplash's `X-Ratelimit-*` headers, and the picker shows a friendly message
  with the wait time when the limit is hit.
- The proxy is public. Anyone who can reach your site can spend your quota, so
  put authentication or per-client rate limiting in front of `/api/unsplash/*`
  in production, for example in `hooks.server.ts` or at your CDN.

## Notes

- The client calls root-relative URLs. If the app sets `kit.paths.base`,
  update `SEARCH_ENDPOINT` and `TRACK_ENDPOINT` in `client.ts`.
- With a Content Security Policy, allow `img-src https://images.unsplash.com`.
- The picker supplies `dialog.class` (`unsplash-picker-dialog`) and its own
  scoped CSS, so it does not need Tailwind. Below 640 px it becomes a
  full-screen sheet.
- Keyboard: focus starts in the search box. Arrow Down moves into the results,
  arrow keys, Home, and End move between photos, Enter or Space selects, Tab
  stays inside the picker, and Escape closes it. Focus returns to the element
  that opened the picker.
- Run the tests with `npm test`. They cover mapping, utm links, attribution,
  parameter validation, the SSRF guard, client aborts, and the picker's open,
  confirm, and cancel paths.

## Unverified

- Unsplash documents no `429`. An exhausted quota is reported to return `403`
  with "Rate Limit Exceeded", so a `403` with `X-Ratelimit-Remaining: 0` is
  treated as rate limiting. `Retry-After` is honored when present but is not
  documented by Unsplash.
- The production limit: 1,000 per hour in the API docs, 5,000 per hour in the
  feature brief.
