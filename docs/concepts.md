# Concepts

This page explains how a pick travels from a button click to Unsplash and
back, and which part of that path is your code.

## Terms

These names are used the same way on every page.

| Term | Meaning |
| --- | --- |
| Picker | The modal: search box, orientation filter, result grid, preview. The component is `UnsplashPicker`. |
| Proxy | The two endpoints in your app that forward requests to Unsplash: `GET /api/unsplash/search` and `POST /api/unsplash/track`. |
| Photo | One search result, typed `UnsplashPhoto`. It includes `downloadLocation`. |
| Pick | The value `pickUnsplashImage()` resolves with, typed `UnsplashPick`. It is a photo without `downloadLocation`. |
| Download tracking | The request to a photo's `download_location` that Unsplash requires when a user chooses a photo. |
| Attribution | The credit line "Photo by NAME on Unsplash", with both links carrying `utm_source` and `utm_medium=referral`. |

## Request flow

```mermaid
sequenceDiagram
  participant Page as Your page
  participant Picker as Picker (browser)
  participant Proxy as Your endpoints
  participant Unsplash as api.unsplash.com

  Page->>Picker: pickUnsplashImage()
  Picker->>Proxy: GET /api/unsplash/search?query=mountains
  Proxy->>Unsplash: GET /search/photos with Authorization: Client-ID key
  Unsplash-->>Proxy: raw photos and rate-limit headers
  Proxy-->>Picker: validated photos with utm links
  Note over Picker: The user confirms a photo
  Picker-)Proxy: POST /api/unsplash/track
  Picker-->>Page: promise resolves with the pick
  Proxy->>Unsplash: GET /photos/:id/download
```

The access key appears only on the arrows between your endpoints and
Unsplash. The promise resolves without waiting for the track request.

Image files are not in the diagram. The browser loads them straight from the
`urls` Unsplash returned, which Unsplash calls hotlinking and requires.

## What the package ships and what you write

| Piece | Shipped | You write |
| --- | --- | --- |
| Picker UI and `pickUnsplashImage()` | Yes | The call site |
| Browser client (`search`, `trackDownload`) | Yes | Nothing |
| Server helpers (validation, signing, mapping, error responses) | Yes | Nothing |
| The two endpoint files | No | About 25 lines each, shown in [Getting started](getting-started.md) |
| Environment variables | No | `UNSPLASH_ACCESS_KEY` and `UNSPLASH_APP_NAME` |
| Styles | Class names only | A Tailwind `@source` line, and CSS custom properties if you want other colors |
| Access control on the proxy | No | See [Protect the proxy](recipes/protect-the-proxy.md) |

## Import paths

| Import path | Runs in | Contents |
| --- | --- | --- |
| `@mateothegreat/svelte-unsplash-picker` | Browser | `pickUnsplashImage`, `UnsplashPicker`, `search`, `trackDownload`, types, constants |
| `@mateothegreat/svelte-unsplash-picker/unsplash/server` | Server | The helpers the endpoints use |
| `@mateothegreat/svelte-unsplash-picker/unsplash/json` | Both | `readJson`, `isRecord` |

The docs use these three paths. The export map also resolves deeper paths such
as `/open-picker.svelte` and `/unsplash/types`. The demo uses them under its
own alias, `@mateothegreat/unsplash-picker`.

The server helpers import nothing from SvelteKit. They take and return
standard `Request`, `Response`, `URL`, and `Headers` objects. Only SvelteKit
is tested.

## How the modal is mounted

`pickUnsplashImage()` opens the picker through
`@mateothegreat/svelte5-modal-manager`. The manager mounts the modal on
`document.body`, outside your component tree. Three consequences follow:

- You do not add a host component to your layout.
- The call needs `document`. During server rendering it rejects.
- CSS custom properties set on a wrapper element in your page do not reach the
  picker. Set them on `:root` or `body`. See [Theming](reference/theming.md).

## What the proxy checks

The helpers validate in both directions, so the endpoints stay short.

Incoming requests:

- `query` is trimmed and must be 1 to 100 characters.
- `page` and `per_page` must be whole numbers and are clamped to 1-1000 and
  1-30.
- `orientation`, `color`, and `content_filter` must be values from a fixed
  list.
- The track endpoint forwards only URLs of the form
  `https://api.unsplash.com/photos/<id>/download`. Anything else gets a `400`
  before any outbound request.

Responses from Unsplash:

- A photo is dropped when a required field is missing or when one of its URLs
  is not `http(s)` on `unsplash.com` or a subdomain. Kept URLs are upgraded to
  `https`.
- `color` falls back to `#e5e5e5` when it is not a hex color.
- Upstream error bodies are never forwarded. The proxy answers with its own
  `{ error: { code, message } }`.

## Request budget

Unsplash counts requests to `api.unsplash.com`. Its documentation gives 50
requests per hour for an application in demo mode and 1,000 per hour after
production approval. Image loads from `images.unsplash.com` are not counted.

| Action in the picker | Unsplash requests |
| --- | --- |
| Open with an empty `initialQuery` | 0 |
| Open with a non-empty `initialQuery` | 1 |
| Type a query and pause 300 ms | 1 |
| Press Enter in the search box | 1 |
| Change the orientation filter with a query present | 1 |
| Press "Load more photos" | 1 |
| Confirm a photo | 1 |
| Select a photo without confirming, or close the picker | 0 |

Typing is debounced by 300 ms and a new search aborts the previous one in the
browser. The abort does not refund a request that already reached Unsplash.

The demo search handler sets `cache-control: private, max-age=60` on success,
which lets a browser reuse an identical search for 60 seconds.

## See also

- [`pickUnsplashImage`](reference/pick-unsplash-image.md): the entry point
  most apps need.
- [HTTP endpoints](reference/http-endpoints.md): the exact request and
  response shapes in the diagram.
- [Server helpers](reference/server.md): each validation step as a function.
