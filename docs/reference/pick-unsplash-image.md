# pickUnsplashImage

`pickUnsplashImage(options?)` opens the picker and returns a promise. The
promise resolves once: with an `UnsplashPick` when the user confirms a photo,
or with `null` when the picker closes any other way.

## When to use it

- Use it when you need one photo from the user and can await a promise: a
  cover image field, an avatar, an "insert image" button in an editor.
- Call it from an event handler or from `onMount`. It needs `document`.
- Do not use it to build your own result list. Use
  [`search`](client.md) instead.
- Do not use it when you need different close rules, a different backdrop, or
  different dialog classes. Open [`UnsplashPicker`](unsplash-picker.md)
  through the modal manager yourself.

## Minimal example

```svelte
<script lang="ts">
  import { pickUnsplashImage } from "@mateothegreat/svelte-unsplash-picker";

  let photoId = $state("none");

  const choose = async () => {
    const pick = await pickUnsplashImage();
    photoId = pick ? pick.id : "cancelled";
  };
</script>

<button onclick={choose}>Choose a photo</button>
<p>Picked: {photoId}</p>
```

The paragraph shows the Unsplash photo id after a confirm, and `cancelled`
after Escape, the close button, or a click on the backdrop.

## Options

`PickOptions` has two fields. Both are optional.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `initialQuery` | `string` | `""` | Text placed in the search box. A value that is non-empty after trimming starts a search when the picker mounts, with no debounce. |
| `orientation` | `"landscape" \| "portrait" \| "squarish"` | `undefined` | Starting value of the orientation filter. `undefined` selects "Any orientation". The user can change the filter in the picker. |

The picker sends no `color` or `content_filter`. To apply those, set them in
your search endpoint. See
[Restrict search filters](../recipes/restrict-search-filters.md).

## Result

The return type is `Promise<UnsplashPick | null>`. The fields of
`UnsplashPick` are listed in [Types and constants](types.md#unsplashpick).

| How the picker closes | Resolves with | Track request sent |
| --- | --- | --- |
| "Use this photo" button | `UnsplashPick` | One |
| Double-click on a result | `UnsplashPick` | One |
| Escape | `null` | None |
| Close button | `null` | None |
| Mousedown on the backdrop | `null` | None |
| `manager.close(id)` from your code | `null` | None |

On a confirm, three things happen in this order: the track request starts and
is not awaited, the promise resolves, and the modal unmounts. When your
`await` continues, the picker is gone and focus is back on the element that
had it before the picker opened.

The pick has no `downloadLocation` field. The picker has already used it.

## Variations

### Starting query

| Situation | Code | Result |
| --- | --- | --- |
| No options | `pickUnsplashImage()` | Empty search box, the text "Type a few words to search for photos.", no request. |
| Query given | `pickUnsplashImage({ initialQuery: "mountains" })` | Requests `/api/unsplash/search?query=mountains&page=1&per_page=30` on mount. |
| Empty or whitespace | `pickUnsplashImage({ initialQuery: "   " })` | Same as no options. The box contains the spaces. |
| Longer than 100 characters | `pickUnsplashImage({ initialQuery: "a".repeat(101) })` | The picker sends it unchanged. The proxy answers `400` and the picker shows "query must be 1-100 characters." with a "Try again" button. |

### Starting orientation

`orientation` sets the filter's first value and the shape of the result
tiles. It does not lock the filter.

```ts
import { pickUnsplashImage } from "@mateothegreat/svelte-unsplash-picker";

export const chooseBanner = () =>
  pickUnsplashImage({ initialQuery: "skyline", orientation: "landscape" });
// Requests /api/unsplash/search?query=skyline&page=1&per_page=30&orientation=landscape
// Result tiles render at 3:2.
```

| `orientation` | Filter shows | `orientation` sent to the proxy | Tile shape |
| --- | --- | --- | --- |
| `undefined` | Any orientation | Not sent | 1:1 |
| `"landscape"` | Landscape | `landscape` | 3:2 |
| `"portrait"` | Portrait | `portrait` | 2:3 |
| `"squarish"` | Square | `squarish` | 1:1 |

TypeScript rejects any other string. If an untyped caller passes one anyway,
the picker sends it and the proxy answers `400` with "orientation must be one
of: landscape, portrait, squarish."

### Handling both outcomes

```ts
import { pickUnsplashImage, type UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

export const chooseAvatar = async (current: UnsplashPick | null): Promise<UnsplashPick | null> => {
  const pick = await pickUnsplashImage({ initialQuery: "portrait", orientation: "squarish" });
  return pick ?? current;
};
// Confirm: returns the new pick.
// Cancel: returns `current`, so a cancel never clears the saved avatar.
```

### Calling it twice

Each call opens its own modal. A second call while the first is open stacks a
second picker on top. Escape and Tab act on the top picker only. The first
promise stays pending until its own picker closes.

```svelte
<script lang="ts">
  import { pickUnsplashImage } from "@mateothegreat/svelte-unsplash-picker";

  let open = $state(false);
  let lastId = $state("");

  const choose = async () => {
    if (open) return;
    open = true;
    const pick = await pickUnsplashImage();
    open = false;
    if (pick) lastId = pick.id;
  };
</script>

<svelte:window onkeydown={(event) => event.key === "p" && choose()} />
<p>Press P to pick. Last: {lastId}</p>
```

Pressing P repeatedly opens one picker, because the flag blocks the second
call.

## Gotchas

**The promise rejects with `ReferenceError: document is not defined`.**
The call ran during server rendering, for example at the top level of a
component script or in a `load` function. Move it into an event handler or
`onMount`. There is no friendlier error: the function has no browser check of
its own.

**The promise never resolves.** The picker is still open. A failed search
does not settle the promise. The user sees the error inside the picker and
the promise waits until the picker closes.

**A confirmed pick resolves even though tracking failed.** The track request
is fire-and-forget. A failure logs
`Unsplash download tracking failed: <message>` with `console.warn` and nothing
else happens. Your code cannot observe it.

**The picker stays open across client-side navigation.** It is mounted on
`document.body`, not in the page component, so unmounting the page does not
close it. See [Close the picker from code](../recipes/close-the-picker-from-code.md).

## See also

- [`UnsplashPicker`](unsplash-picker.md): what the user sees and which keys
  do what.
- [Types and constants](types.md): every field of `UnsplashPick`.
- [Show the photo with attribution](../recipes/show-the-photo-with-attribution.md):
  what to do with the pick.
