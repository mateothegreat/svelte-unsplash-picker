# Protect the proxy

The two endpoints accept requests from anyone who can reach your site, and
each accepted request spends your Unsplash quota. This recipe puts a check in
front of them and returns errors the picker can display.

## When to use it

- Use it before production. A demo-mode Unsplash application has 50 requests
  per hour in total, across all visitors.
- Use the session check when only signed-in users pick photos.
- Use the rate limit when the picker is open to anonymous visitors.
- Do not rely on the picker's debounce as protection. It limits one honest
  browser, not a script calling the endpoint.

## Minimal example

```ts
// src/hooks.server.ts
import { json, type Handle } from "@sveltejs/kit";

export const handle: Handle = async ({ event, resolve }) => {
  const isPhotoProxy = event.url.pathname.startsWith("/api/unsplash/");
  if (isPhotoProxy && !event.cookies.get("session")) {
    const error = { code: "forbidden", message: "Sign in to search photos." };
    return json({ error }, { status: 403, headers: { "cache-control": "no-store" } });
  }
  return resolve(event);
};
```

A visitor without a `session` cookie who opens the picker sees "Sign in to
search photos." and no "Try again" button. No Unsplash request is made.
Replace the cookie test with your real session lookup. A cookie's presence
proves nothing.

## The error body

The picker reads the body, not the status. Return this shape:

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `error.code` | `ApiErrorCode` | Required | Decides how the picker reacts. See the table below. |
| `error.message` | `string` | Required | Shown to the user, except for `rate_limited`. |
| `error.retryAfter` | `number` | Omitted | Seconds. Used only with `rate_limited`, to word the wait. |

| `code` you return | The picker shows | "Try again" button |
| --- | --- | --- |
| `forbidden`, `unauthorized`, `misconfigured` | Your `message` | No |
| `rate_limited` | "Too many photo searches right now. Try again in WAIT." | Yes |
| Any other valid code | Your `message` | Yes |
| An unknown code, or a non-JSON body | A generic message built from the status | Yes |

## Variations

### Type the error body

`ApiError` catches a misspelled code at compile time.

```ts
import { json } from "@sveltejs/kit";
import type { ApiError } from "@mateothegreat/svelte-unsplash-picker";

export const deny = (message: string): Response => {
  const error: ApiError = { code: "forbidden", message };
  return json({ error }, { status: 403, headers: { "cache-control": "no-store" } });
};
// deny("Sign in to search photos.") is a 403 the picker shows without a retry button.
// Writing code: "forbiden" fails to compile.
```

### Limit requests per client

```ts
// src/hooks.server.ts
import { json, type Handle } from "@sveltejs/kit";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;
const hits = new Map<string, { count: number; resetAt: number }>();

export const handle: Handle = async ({ event, resolve }) => {
  if (!event.url.pathname.startsWith("/api/unsplash/")) return resolve(event);

  const now = Date.now();
  const client = event.getClientAddress();
  const previous = hits.get(client);
  const entry = previous && previous.resetAt > now ? previous : { count: 0, resetAt: now + WINDOW_MS };
  entry.count += 1;
  hits.set(client, entry);
  if (entry.count <= MAX_REQUESTS) return resolve(event);

  const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
  const error = { code: "rate_limited", message: "Too many photo searches.", retryAfter };
  return json({ error }, { status: 429, headers: { "cache-control": "no-store" } });
};
```

The 21st request from one address inside a minute gets `429`. The picker
shows "Too many photo searches right now. Try again in 45 seconds." with the
real remaining time, and a "Try again" button.

This limiter has costs. The map lives in one process, so each server instance
counts separately and a serverless platform may never reach the limit. Entries
are never removed. Clients behind one address share a budget. Use a shared
store for anything beyond a single long-running server.

### Which check returns what

| Situation | Status | Body | Picker |
| --- | --- | --- | --- |
| Not signed in | `403` | `code: "forbidden"` | Your message, no retry. |
| Too many requests | `429` | `code: "rate_limited"`, `retryAfter: 60` | "...Try again in 1 minute." |
| Too many requests, wait unknown | `429` | `code: "rate_limited"` | "...Try again in a little while." |
| Plain `new Response("Forbidden", { status: 403 })` | `403` | Not JSON | "Photo search failed with HTTP 403." with a retry button. |

When one `handle` runs both checks, the first one that fails answers. Put the
session check first, so anonymous requests do not add entries to the limiter.

## Gotchas

**The user sees "Photo search failed with HTTP 403."** Your check returned a
response without the `{ error: { code, message } }` body. Return JSON in that
shape.

**Your `rate_limited` message never appears.** The picker replaces it with
its own sentence and uses only `retryAfter`.

**A confirmed pick succeeds although the track request was denied.** The
check also covers `POST /api/unsplash/track`. A denied track request is
logged with `console.warn` in the browser and the pick resolves anyway. Keep
the session valid for as long as the picker can be open.

## See also

- [HTTP endpoints](../reference/http-endpoints.md#errors): every error code
  and its status.
- [UnsplashPicker](../reference/unsplash-picker.md#error-messages): how each
  code is displayed.
- [Concepts](../concepts.md#request-budget): what each picker action costs.
