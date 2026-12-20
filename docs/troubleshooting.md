# Troubleshooting

Find the message or symptom you see. Each entry gives the cause and the fix.

Messages in quotes are exact strings from the code. The picker shows them in
its result area. `trackDownload` prints them to the console after
`Unsplash download tracking failed:`.

## Messages shown in the picker

| Message                                                                                              | Cause                                                                                                       | Fix                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| "Photo search is not configured: UNSPLASH_ACCESS_KEY is not set on the server."                      | The key is missing, empty, or not in the object passed to `readConfig`.                                     | Set it in `.env` and pass `env` from `$env/dynamic/private`.                                                                                   |
| "Photo search is not configured: UNSPLASH_APP_NAME must be a lowercase app name without "unsplash"." | The name is missing or breaks a rule.                                                                       | Use lowercase letters, digits, `.`, `-`, `_`. See [Configuration](reference/configuration.md#application-names).                               |
| "Unsplash rejected this site's access key."                                                          | Unsplash answered `401`.                                                                                    | Copy the Access Key again, not the Secret Key.                                                                                                 |
| "This site's Unsplash access key lacks permission."                                                  | Unsplash answered `403` with requests remaining.                                                            | Check the application's status on Unsplash.                                                                                                    |
| "Too many photo searches right now. Try again in a little while."                                    | Code `rate_limited`: Unsplash's hourly limit, or a limiter of yours.                                        | Wait, or apply for production on Unsplash. Demo mode allows 50 requests per hour.                                                              |
| "Unsplash took too long to respond."                                                                 | No answer within 8 seconds.                                                                                 | Retry. The timeout is not configurable.                                                                                                        |
| "Unsplash is having trouble right now."                                                              | Unsplash answered another error status, or the request threw on your server.                                | Retry. Check your server's outbound network access.                                                                                            |
| "Unsplash sent an unexpected response."                                                              | Unsplash answered 2xx with a body that is not a search result.                                              | Retry. This message comes from the endpoint file, so check that yours matches [Getting started](getting-started.md#3-add-the-search-endpoint). |
| "Photo search failed with HTTP 404."                                                                 | Nothing is served at `/api/unsplash/search`.                                                                | Create the endpoint at that exact path. An app under a base path cannot satisfy this. See below.                                               |
| "Photo search failed with HTTP 403." or another status                                               | Something in front of the endpoint answered without the JSON error shape.                                   | Return `{ error: { code, message } }`. See [Protect the proxy](recipes/protect-the-proxy.md).                                                  |
| "Photo search is unavailable right now."                                                             | The endpoint answered `500` or above without the JSON error shape, for example after an uncaught exception. | Read your server log.                                                                                                                          |
| "Photo search sent an unexpected response."                                                          | The search path answered `200` with another body, for example an HTML fallback page.                        | Check what `curl` returns for the path.                                                                                                        |
| "Couldn't reach photo search. Check your connection."                                                | `fetch` failed in the browser: offline, blocked, or the server is down.                                     | Check the network panel.                                                                                                                       |
| "query must be 1-100 characters."                                                                    | `initialQuery` is longer than 100 characters.                                                               | Shorten it. The search box limits typed input to 100, but not the initial value.                                                               |

## Nothing is shown, or it looks wrong

**The picker is unstyled text on a dimmed page.** Tailwind did not generate
the picker's classes. Add
`@source "../node_modules/@mateothegreat/svelte-unsplash-picker/dist";` to the
stylesheet that imports Tailwind. See
[Getting started](getting-started.md#5-tell-tailwind-to-scan-the-package).

**Token values have no effect.** Either Tailwind is not scanning the package,
or the tokens are set on an element that does not contain the picker. Set
them on `:root`. See [Theming](reference/theming.md#where-to-set-tokens).

**The orientation dropdown has different colors from the dialog.** Tokens are
set on `.unsplash-picker-dialog`. The dropdown is rendered on `body`, outside
the dialog. Move the tokens to `:root`.

**The search box ignores `--unsplash-picker-bg` in dark mode.** Your Tailwind
theme defines shadcn-svelte colors, which activate `dark:` classes in the
vendored input.
See [Theming](reference/theming.md#gotchas).

**Images do not load.** A Content Security Policy blocks them. Allow
`https://images.unsplash.com` in `img-src`.

## The call misbehaves

**`ReferenceError: document is not defined`.** `pickUnsplashImage()` ran
during server rendering. Call it from an event handler or `onMount`.

**The promise never resolves.** The picker is still open, possibly under a
second picker opened by a repeated call. See
[Calling it twice](reference/pick-unsplash-image.md#calling-it-twice).

**Two pickers open.** The call ran twice. Guard it with a flag. See
[Close the picker from code](recipes/close-the-picker-from-code.md#allow-one-picker-at-a-time).

**The picker is still open on the next page.** It is mounted on
`document.body` and does not close on navigation. See
[Close the picker from code](recipes/close-the-picker-from-code.md#close-on-navigation).

**The console shows `Unsplash download tracking failed: ...`.** The track
endpoint failed after a confirm. The pick resolved anyway. The text after the
colon is one of the messages in the table above.

## Build and runtime errors

**`ERR_MODULE_NOT_FOUND` for `.../dist/unsplash/json`.** The package was
loaded by Node directly. Its compiled files use extensionless imports and
need a bundler. Import it from code that Vite processes.

**`URL.parse is not a function`.** The server runtime predates `URL.parse`.
Node has it from 22.1.0.

**Server rendering fails on an import from `bits-ui`, `runed`,
`svelte-toolbelt`, `@lucide/svelte`, or the modal manager.** UNVERIFIED for an
installed package. The demo, which loads the library from source, lists these
five in `ssr.noExternal` in `demo/vite.config.ts`. If you hit this, add the
same list to your Vite config.

**`npm install` reports 404 for the package.** It is not published as of
2026-12-20. See [Getting started](getting-started.md#run-the-demo-instead).

## Quota

**The limit is reached after a few minutes of testing.** Every search page
and every confirm is one request, and demo mode allows 50 per hour. Opening
the picker with an `initialQuery` costs one each time. Test with an empty
`initialQuery`, or against the validation errors, which cost nothing:

```sh
curl "http://localhost:5173/api/unsplash/search?query=cats&page=two"
```

```json
{
  "error": {
    "code": "invalid_request",
    "message": "page must be a whole number."
  }
}
```

**`rateLimit.remaining` is `null`.** Unsplash's answer had no
`X-Ratelimit-Remaining` header. The proxy reports `null` and does not guess.

## See also

- [HTTP endpoints](reference/http-endpoints.md#errors): every error code and
  status.
- [Configuration](reference/configuration.md): the rules for both variables.
- [Theming](reference/theming.md): where tokens apply and where they do not.
