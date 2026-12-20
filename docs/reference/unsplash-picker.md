# UnsplashPicker

`UnsplashPicker` is the modal's content component: the search box, the
orientation filter, the result grid, and the preview. `pickUnsplashImage()`
mounts it for you. This page describes what it renders and how to mount it
yourself.

## When to use it directly

- Use `pickUnsplashImage()` unless you need a different modal configuration.
  It handles download tracking, closing, and the `null` result.
- Mount `UnsplashPicker` yourself to change close rules, the backdrop, or the
  dialog classes.
- Do not render it inline with `<UnsplashPicker />`. It requires the
  `instance` prop that `@mateothegreat/svelte5-modal-manager` injects.
- Do not use it for a custom result layout. Use [`search`](client.md).

## Minimal example

```ts
import { manager } from "@mateothegreat/svelte5-modal-manager";
import { UnsplashPicker, trackDownload, type PickerProps } from "@mateothegreat/svelte-unsplash-picker";

export const openPicker = (onchosen: (photoId: string) => void): void => {
  const id = `cover-picker-${crypto.randomUUID()}`;
  const onpick: PickerProps["onpick"] = (photo) => {
    void trackDownload(photo.downloadLocation);
    onchosen(photo.id);
    manager.close(id);
  };
  const props = { initialQuery: "", titleId: `${id}-title`, descriptionId: `${id}-description`, onpick };
  manager.open<PickerProps>({ id, component: UnsplashPicker, props });
};
```

This opens the picker with the manager's defaults: a backdrop that does not
close on click, no Escape binding, and the manager's own dialog classes, which
describe a padded box 28rem wide. That is too narrow for the grid, so most
callers pass `dialog.class` as in the variation below. The close button and a
confirm are the only ways out. Your `onpick` must call `trackDownload` and
close the modal, because nothing else does.

## Props

`PickerProps` is the payload you pass as `props`. The manager adds `instance`.

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `initialQuery` | `string` | Required | Text placed in the search box. Non-empty after trimming starts a search on mount. |
| `orientation` | `"landscape" \| "portrait" \| "squarish"` | `undefined` | Starting value of the orientation filter. `undefined` selects "Any orientation". |
| `titleId` | `string` | Required | `id` set on the "Choose a photo" heading. Point the dialog's `aria-labelledby` at it. |
| `descriptionId` | `string` | Required | `id` set on the "Search free photos from Unsplash." paragraph. Point `aria-describedby` at it. |
| `onpick` | `(photo: UnsplashPhoto) => void` | Required | Called when the user presses "Use this photo" or double-clicks a result. |
| `instance` | `ModalInstance<PickerProps>` | Injected | The picker calls `instance.close()` from its close button and reads `instance.top` for the Tab trap. |

The picker reads `initialQuery` and `orientation` once, at mount. Changing
them later has no effect.

## Fixed behavior

These values are constants in the component. No prop changes them.

| Behavior | Value |
| --- | --- |
| Typing debounce | 300 ms |
| Results per page | 30 |
| Search box `maxlength` | 100 |
| Placeholder tiles while the first page loads | 12 |
| Result thumbnail | `urls.small`, lazy-loaded |
| Preview image | `urls.regular` |
| Text | English, not configurable |

## What the user sees

| State | When | Rendered |
| --- | --- | --- |
| Idle | The query is empty or whitespace | "Type a few words to search for photos." |
| Loading the first page | A search is in flight | 12 pulsing placeholder tiles. The pulse stops under `prefers-reduced-motion`. |
| Results | The search returned photos | `1,234 photos for "mountains"`, the grid, and "Load more photos" while more pages exist. |
| No results | The search returned none | `No photos match "mountains". Try different words.` |
| First page failed | The proxy or network failed | The error message, plus a "Try again" button for retryable errors. |
| Loading more | "Load more photos" was pressed | The button reads "Loading…". Existing results stay. |
| Load more failed | A later page failed | Existing results stay. The message appears above the button, which reads "Try again". |
| Photo selected | A result was clicked | A preview with "Use this photo" and the credit line. Beside the grid from 768 px wide, below it otherwise. |

A new search clears the results and the selection. Pages are merged by photo
`id`, so a photo that Unsplash returns on two pages appears once.

A visually hidden `role="status"` element announces the same states to screen
readers, for example `Showing 30 of 1,234 photos for "mountains".`

### Error messages

The picker shows the proxy's `message` for every error code except
`rate_limited`.

| Error code | Text shown | "Try again" on the first page |
| --- | --- | --- |
| `misconfigured`, `unauthorized`, `forbidden` | The proxy's message | No |
| `rate_limited` | "Too many photo searches right now. Try again in WAIT." | Yes |
| Any other code | The proxy's or client's message | Yes |

WAIT comes from the error's `retryAfter`, in seconds:

| `retryAfter` | WAIT |
| --- | --- |
| Missing | "a little while" |
| `0` or `1` | "a moment" |
| `2` to `59` | "45 seconds" |
| `60` | "1 minute" |
| `61` or more | Rounded up to minutes: `120` gives "2 minutes" |

## Keyboard

Focus starts in the search box. When the picker closes, focus returns to the
element that had it before.

| Key | Where | Effect |
| --- | --- | --- |
| Enter | Search box | Searches now, skipping the debounce. |
| Arrow Down | Search box | Moves focus to the active result, when results exist. |
| Arrow Left, Arrow Right | Result | Moves one result. Stops at the first and last. |
| Arrow Down | Result | Moves one row down. Stops at the last result. |
| Arrow Up | Result | Moves one row up. From the top row, moves to the search box. |
| Home, End | Result | Moves to the first or last loaded result. |
| Enter, Space | Result | Selects the result and shows the preview. Does not confirm. |
| Tab, Shift+Tab | Anywhere | Cycles through the picker's controls and wraps at both ends. |
| Escape | Anywhere | Closes the picker, when opened by `pickUnsplashImage()`. |

The grid is one Tab stop. Arrow keys move inside it. The credit links under
each result are not Tab stops. The credit links in the preview are.

Pressing "Load more photos" from the keyboard moves focus to the first new
result.

## Variations

### Matching what pickUnsplashImage does

`pickUnsplashImage()` passes this modal configuration. Copy the parts you want
to keep.

| Config field | Value passed by `pickUnsplashImage()` | Manager default when omitted |
| --- | --- | --- |
| `id` | `unsplash-picker-<uuid>` | Required by `manager.close(id)` |
| `backdrop` | `true` | A backdrop |
| `blurrable` | `true`: a mousedown on the backdrop closes | No close on backdrop |
| `keybindings` | Escape closes when this modal is on top | None |
| `dialog.class` | `unsplash-picker-dialog` plus sizing classes | Classes for a padded box 28rem wide |
| `dialog.attributes` | `aria-labelledby`, `aria-describedby` | `role="dialog"`, `aria-modal="true"` only |

### A picker the user must answer

This variant keeps Escape and drops the backdrop close. The dialog fills the
screen.

```ts
import { EscapeKeyBinding, manager } from "@mateothegreat/svelte5-modal-manager";
import { UnsplashPicker, trackDownload, type PickerProps } from "@mateothegreat/svelte-unsplash-picker";

export const openFullScreenPicker = (onchosen: (photoId: string) => void): void => {
  const id = `cover-picker-${crypto.randomUUID()}`;
  manager.open<PickerProps>({
    id,
    component: UnsplashPicker,
    props: {
      initialQuery: "architecture",
      orientation: "landscape",
      titleId: `${id}-title`,
      descriptionId: `${id}-description`,
      onpick: (photo) => {
        void trackDownload(photo.downloadLocation);
        onchosen(photo.id);
        manager.close(id);
      }
    },
    blurrable: false,
    keybindings: [EscapeKeyBinding],
    dialog: {
      class: "unsplash-picker-dialog flex h-dvh w-screen overflow-hidden",
      attributes: { "aria-labelledby": `${id}-title`, "aria-describedby": `${id}-description` }
    }
  });
};
// Clicking the backdrop does nothing. Escape and the close button close the picker.
```

The dialog needs `flex` and a fixed height. The picker's root is a flex child
that scrolls its own result list.

## Gotchas

**Confirming does nothing visible.** Your `onpick` did not close the modal.
The component calls `onpick` and stops there. Call `manager.close(id)`.

**No `POST /api/unsplash/track` request appears after a confirm.** Your
`onpick` did not call `trackDownload(photo.downloadLocation)`. Unsplash
requires that request for every chosen photo, and the component does not send
it.

**`manager.open` throws `modal with id (or an element with the same id) "..."
already exists`.** An element with that `id` is already in the document. Use a
unique `id` per call, as the examples do with `crypto.randomUUID()`.

**The dialog has no accessible name.** You passed `titleId` but did not set
`dialog.attributes`. The heading gets the `id`. Nothing points at it until you
set `aria-labelledby`.

**`import { manager }` fails to resolve, or your `manager` has no picker in
it.** The modal manager is a dependency of this package, not of your app. Add
`@mateothegreat/svelte5-modal-manager` to your own dependencies at a version
inside the picker's range (`^0.8.5`), so both resolve to one copy.

## See also

- [`pickUnsplashImage`](pick-unsplash-image.md): the wrapper that supplies
  all of this configuration.
- [Theming](theming.md): colors, font, and control size.
- [Browser client](client.md): `trackDownload`, which your `onpick` must
  call.
