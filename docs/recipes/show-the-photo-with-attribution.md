# Show the photo with attribution

This recipe renders a pick the way Unsplash's API guidelines require: the
image loaded from Unsplash's URL, with a credit line that links to the
photographer and to Unsplash.

## When to use it

- Use it wherever a picked photo is displayed, including after a reload from
  your database.
- Store the whole `UnsplashPick`, not only an image URL. The credit needs
  `author` and `unsplashUrl`.
- Do not download the image and serve your own copy. Unsplash requires the
  returned URLs to be used directly.
- Do not strip the query string from a URL. The `ixid` parameter must stay.

## Minimal example

```svelte
<script lang="ts">
  import type { UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

  let { pick }: { pick: UnsplashPick } = $props();
</script>

<img src={pick.urls.regular} alt={pick.alt} style="max-width: 100%" />
<p>
  Photo by <a href={pick.author.profileUrl}>{pick.author.name}</a> on
  <a href={pick.unsplashUrl}>Unsplash</a>
</p>
```

The image renders up to 1080 pixels wide and shrinks to fit a narrower
container. Below it, the photographer's name and "Unsplash" are links that
already carry `utm_source=<UNSPLASH_APP_NAME>&utm_medium=referral`.

## Fields to use

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `urls.regular` | `string` | Always set | The usual choice for display, 1080 pixels wide. |
| `urls.small`, `urls.thumb` | `string` | Always set | 400 and 200 pixels wide. For lists and previews. |
| `urls.raw` | `string` | Always set | Base URL for a custom size. |
| `alt` | `string` | Never empty | Alt text. |
| `width`, `height` | `number` | Always positive | Original dimensions. Set them on `<img>` so the browser reserves space. |
| `color` | `string` | `#e5e5e5` | A background to show until the image loads. |
| `author.name`, `author.profileUrl` | `string` | Always set | The first link of the credit. |
| `unsplashUrl` | `string` | Always set | The second link of the credit. |

## Variations

### A placeholder while the image loads

```svelte
<script lang="ts">
  import type { UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

  let { pick }: { pick: UnsplashPick } = $props();
</script>

<img
  src={pick.urls.regular}
  alt={pick.alt}
  width={pick.width}
  height={pick.height}
  loading="lazy"
  style:background-color={pick.color}
  style:max-width="100%"
  style:height="auto" />
```

The box has the photo's aspect ratio and its dominant color before the image
arrives, so the page does not shift.

`width` and `height` are the original dimensions, often several thousand
pixels. Without `max-width` and `height: auto`, the image renders at that
size.

### A custom size

Add parameters to `urls.raw`. Unsplash documents `w`, `h`, `dpr`, and a few
others, and requires `ixid` to stay.

```ts
import type { UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

export const sized = (pick: UnsplashPick, width: number, dpr = 1): string => {
  const url = new URL(pick.urls.raw);
  url.searchParams.set("w", String(width));
  url.searchParams.set("dpr", String(dpr));
  return url.href;
};
// sized(pick, 1500, 2) returns the raw URL with its ixid kept and w=1500&dpr=2 added.
```

| Need | Use | Result |
| --- | --- | --- |
| A hero image | `pick.urls.regular` | 1080 pixels wide. |
| A card | `pick.urls.small` | 400 pixels wide. |
| A list row | `pick.urls.thumb` | 200 pixels wide. |
| A width Unsplash does not preset | `sized(pick, 1500)` | Your width, same `ixid`. |
| The original file | `pick.urls.full` | Maximum dimensions. Unsplash advises against it for display. |

### Saving and restoring a pick

A pick is plain data. Serialize it, store it, and render it later with the
same component.

```ts
import type { UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

const KEY = "article-cover";

export const saveCover = (pick: UnsplashPick): void => {
  localStorage.setItem(KEY, JSON.stringify(pick));
};

export const loadCover = (): UnsplashPick | null => {
  const saved = localStorage.getItem(KEY);
  return saved ? (JSON.parse(saved) as UnsplashPick) : null;
};
// loadCover() after saveCover(pick) returns an equal object, links included.
```

Restoring a pick costs no Unsplash request. The credit links keep the
`utm_source` they were created with.

### Linking the image to its Unsplash page

```svelte
<script lang="ts">
  import type { UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

  let { pick }: { pick: UnsplashPick } = $props();
</script>

<a href={pick.pageUrl} target="_blank" rel="external noopener">
  <img src={pick.urls.small} alt={pick.alt} width="400" />
</a>
```

Clicking the image opens the photo's page on unsplash.com in a new tab.
`pageUrl` carries the utm parameters too. This link is in addition to the
credit line, not a replacement for it.

## Gotchas

**Images are blocked by your Content Security Policy.** The browser loads
images from Unsplash's hosts. Allow `https://images.unsplash.com` in
`img-src`. The proxy accepts image URLs on any `unsplash.com` subdomain, so
another host may appear. The API requests go to your own origin and need no
`connect-src` entry.

**The credit shows a username instead of a name.** Unsplash sent no display
name for that photographer. `author.name` falls back to `author.username`.

**A saved pick has the wrong `utm_source` after you rename the app.** The
links were built when the search ran. Changing `UNSPLASH_APP_NAME` affects new
searches only.

## See also

- [Types and constants](../reference/types.md#unsplashpick): every field of
  a pick.
- [`pickUnsplashImage`](../reference/pick-unsplash-image.md): where the pick
  comes from.
- [Concepts](../concepts.md): why images load from Unsplash and not through
  the proxy.
