# svelte-unsplash-picker

`@mateothegreat/svelte-unsplash-picker` is a Svelte 5 modal that searches
Unsplash and returns the photo the user confirms. You call
`pickUnsplashImage()`, the modal opens, and the promise resolves with the
photo or with `null`.

The browser never calls the Unsplash API. It calls two endpoints in your app,
and those endpoints sign the request with your access key. The package ships
the helpers for writing those endpoints. It does not register the endpoints
for you.

These docs describe version 0.1.0.

## Requirements

| Requirement | Why |
| --- | --- |
| Svelte 5.33 or later | `package.json` declares `svelte ^5.0.0`, but the `bits-ui` dependency requires `^5.33.0`. |
| Tailwind CSS v4 in your app | The picker has no stylesheet. Every style is a Tailwind v4 utility class that your build must generate. Tested with 4.3.5. |
| A bundler such as Vite | The compiled files use extensionless relative imports. Node cannot load them directly. |
| A server that runs two endpoints | `GET /api/unsplash/search` and `POST /api/unsplash/track`. Only SvelteKit (2.70.4) is tested. |
| An Unsplash application | Its Access Key signs the requests. |

## Install

```sh
npm install @mateothegreat/svelte-unsplash-picker
```

As of 2026-12-20 this name is not on the npm registry (`npm view` answers
404). Until it is published, run the demo from a clone of the repository. See
[Getting started](getting-started.md#run-the-demo-instead).

## 30-second example

This page works once the two endpoints and the Tailwind source line from
[Getting started](getting-started.md) are in place.

```svelte
<script lang="ts">
  import { pickUnsplashImage, type UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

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

Clicking the button opens the picker with results for "mountains". Confirming
a photo closes the picker and renders the image with its credit line. Pressing
Escape closes the picker and leaves `cover` unchanged.

## What it does not do

- It does not create the two endpoints. You write them from the helpers.
- It does not let you change the endpoint paths. The browser client calls
  `/api/unsplash/search` and `/api/unsplash/track`.
- It has no translation or label options. The picker text is English.
- It has no built-in dark mode. You set nine CSS custom properties.
- It does not protect the endpoints. Anyone who can reach your site can spend
  your Unsplash quota until you add a check.

## Documentation

Start here:

- [Getting started](getting-started.md): install, add the endpoints, open the
  picker.
- [Concepts](concepts.md): the request flow, the terms, and what the library
  checks for you.

Reference:

- [`pickUnsplashImage`](reference/pick-unsplash-image.md): options, result,
  and how each way of closing resolves.
- [`UnsplashPicker`](reference/unsplash-picker.md): the modal component, its
  states, and its keyboard behavior.
- [Theming](reference/theming.md): the nine CSS custom properties.
- [Browser client](reference/client.md): `search` and `trackDownload`.
- [Server helpers](reference/server.md): the functions the endpoints are
  built from.
- [HTTP endpoints](reference/http-endpoints.md): parameters, responses, and
  error codes.
- [Configuration](reference/configuration.md): the two environment variables.
- [Types and constants](reference/types.md): `UnsplashPick`, `ApiError`, and
  the rest.

Recipes:

- [Show the photo with attribution](recipes/show-the-photo-with-attribution.md)
- [Protect the proxy](recipes/protect-the-proxy.md)
- [Restrict search filters](recipes/restrict-search-filters.md)
- [Close the picker from code](recipes/close-the-picker-from-code.md)

When something fails:

- [Troubleshooting](troubleshooting.md): indexed by the message or symptom
  you see.
