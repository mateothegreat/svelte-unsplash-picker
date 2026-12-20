# Configuration

The proxy needs two values: your Unsplash access key and an application name.
`readConfig` reads and validates them. Nothing else in the library is
configured through the environment.

## When to use it

- Call `readConfig` first in both endpoints, before any other work.
- Pass it the environment object of your platform. In SvelteKit that is `env`
  from `$env/dynamic/private`.
- Do not prefix either variable with `PUBLIC_`. SvelteKit exposes `PUBLIC_`
  variables to the browser.
- Do not read the key anywhere else. The helpers take it as an argument from
  the `readConfig` result.

## Minimal example

```ts
import { readConfig } from "@mateothegreat/svelte-unsplash-picker/unsplash/server";

const config = readConfig({ UNSPLASH_ACCESS_KEY: " abc123 ", UNSPLASH_APP_NAME: "acme-blog" });

if ("error" in config) {
  console.log(config.error.message);
} else {
  console.log(config.data);
  // { accessKey: "abc123", appName: "acme-blog" }
}
```

Both values are trimmed.

## Variables

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `UNSPLASH_ACCESS_KEY` | String | None. Required. | The Access Key of your Unsplash application. Sent to Unsplash as `Authorization: Client-ID <key>`. Never sent to the browser. |
| `UNSPLASH_APP_NAME` | String | None. Required. | Used as `utm_source` on every attribution link. Lowercase letters, digits, `.`, `-`, and `_`. Must start with a letter or digit. Must not contain `unsplash`. |

`readConfig(env)` takes one optional argument:

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `env` | `Record<string, string \| undefined>` | `process.env`, or `{}` where `process` does not exist | The object the two variables are read from. Only this object is read. It is not merged with `process.env`. |

## Variations

### Where the values come from

| Source | Code | Result |
| --- | --- | --- |
| SvelteKit, read at runtime | `readConfig(env)` with `import { env } from "$env/dynamic/private"` | Reads the server's environment on each request. The demo does this. |
| SvelteKit, fixed at build time | `readConfig({ UNSPLASH_ACCESS_KEY, UNSPLASH_APP_NAME })` with both imported from `$env/static/private` | The values are inlined into the server bundle when you build. |
| Process environment | `readConfig()` | Reads `process.env`. Under Vite, `.env` files are not loaded into `process.env`. |
| Literal object | `readConfig({ UNSPLASH_ACCESS_KEY: key, UNSPLASH_APP_NAME: "acme-blog" })` | Reads the object. Use this in tests. |

```ts
import { UNSPLASH_ACCESS_KEY, UNSPLASH_APP_NAME } from "$env/static/private";
import { errorResponse, readConfig } from "@mateothegreat/svelte-unsplash-picker/unsplash/server";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async () => {
  const config = readConfig({ UNSPLASH_ACCESS_KEY, UNSPLASH_APP_NAME });
  if ("error" in config) return errorResponse(config.error);
  return new Response(config.data.appName);
  // Responds "acme-blog" when both variables were set at build time.
};
```

### Application names

| `UNSPLASH_APP_NAME` | Result |
| --- | --- |
| `acme-blog` | Accepted |
| `my_app-2` | Accepted |
| `acme.co` | Accepted |
| ` acme-blog ` | Accepted as `acme-blog` |
| Empty or unset | Rejected |
| `My App` | Rejected: uppercase and a space |
| `myunsplashapp` | Rejected: contains `unsplash` |
| `-app`, `.app` | Rejected: must start with a letter or digit |
| `acme/blog` | Rejected: `/` is not allowed |

### Errors

A failed `readConfig` returns `{ ok: false, error }` with code
`misconfigured`. `errorResponse` turns that into status `500`. The access key
is checked first.

| Situation | Message |
| --- | --- |
| Key missing, empty, or only spaces | "Photo search is not configured: UNSPLASH_ACCESS_KEY is not set on the server." |
| App name missing or invalid | "Photo search is not configured: UNSPLASH_APP_NAME must be a lowercase app name without "unsplash"." |

The message names the variable and never contains its value. The picker shows
the message and offers no "Try again" button.

## Gotchas

**The message reaches your visitors.** The picker displays the
`misconfigured` message as is. It reveals that a variable is unset, not what
any value is.

**A wrong key is not a configuration error.** `readConfig` checks that the
key is present, not that Unsplash accepts it. A wrong key produces
`unauthorized` with status `502` on the first search.

**The app name is not checked against Unsplash.** Any name that passes the
rules is used as `utm_source`. Unsplash's attribution guideline asks for your
application's name there.

## See also

- [Server helpers](server.md): where `readConfig` sits in the endpoint.
- [Getting started](../getting-started.md): creating the Unsplash
  application and the `.env` file.
- [Troubleshooting](../troubleshooting.md): the `misconfigured` messages by
  symptom.
