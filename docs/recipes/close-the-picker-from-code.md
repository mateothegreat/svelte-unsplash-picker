# Close the picker from code

`pickUnsplashImage()` returns a promise and nothing else: no handle, no
`close` function, no abort signal. This recipe closes open pickers through
the modal manager and stops a second picker from opening.

## When to use it

- Use it to close the picker when the user navigates to another page. The
  picker is mounted on `document.body` and outlives the page that opened it.
- Use it to close the picker after a timeout or a sign-out.
- Use the guard when a keyboard shortcut or a fast double-click can call
  `pickUnsplashImage()` twice.
- Do not use it to cancel a search. Closing the picker aborts its in-flight
  request, but a request that already reached Unsplash is already counted.

## Minimal example

```ts
import { manager } from "@mateothegreat/svelte5-modal-manager";

export const closePickers = (): void => {
  for (const id of [...manager.instances.keys()]) {
    if (id.startsWith("unsplash-picker-")) manager.close(id);
  }
};
// Every open picker unmounts. Each pending pickUnsplashImage() promise resolves with null.
```

Add `@mateothegreat/svelte5-modal-manager` to your own dependencies, at a
version inside the picker's range (`^0.8.5`). Your import and the picker's
must resolve to one copy, because `manager` is a module-level singleton.

## What the code relies on

| Name | Type | Default | Description |
| --- | --- | --- | --- |
| `manager.instances` | `Map<string, ModalInstance>` | Empty | Every open modal, keyed by id. It is reactive: reading it in an `$effect` or `$derived` tracks opens and closes. |
| `manager.close(id)` | `(id: string) => void` | None | Unmounts the modal and removes it from `instances`. |
| Picker id | `string` | `unsplash-picker-<uuid>` | Set by `pickUnsplashImage()`. The prefix is an implementation detail of version 0.1.0, not a documented contract. |

## Variations

### Close on navigation

```svelte
<!-- src/routes/+layout.svelte -->
<script lang="ts">
  import { beforeNavigate } from "$app/navigation";
  import { manager } from "@mateothegreat/svelte5-modal-manager";
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();

  beforeNavigate(() => {
    for (const id of [...manager.instances.keys()]) {
      if (id.startsWith("unsplash-picker-")) manager.close(id);
    }
  });
</script>

{@render children()}
```

A client-side navigation closes any open picker first. The page that was
waiting on the promise receives `null`.

### Allow one picker at a time

```svelte
<script lang="ts">
  import { pickUnsplashImage, type UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

  let picking = $state(false);
  let cover = $state.raw<UnsplashPick | null>(null);

  const chooseCover = async () => {
    if (picking) return;
    picking = true;
    try {
      cover = (await pickUnsplashImage()) ?? cover;
    } finally {
      picking = false;
    }
  };
</script>

<button onclick={chooseCover} disabled={picking}>Choose a cover photo</button>
<p>{cover ? cover.alt : "No cover yet"}</p>
```

The button is disabled while a picker is open, and a second call returns
without opening anything. The `finally` resets the flag even when the call
rejects.

### Close after a timeout

```ts
import { manager } from "@mateothegreat/svelte5-modal-manager";
import { pickUnsplashImage, type UnsplashPick } from "@mateothegreat/svelte-unsplash-picker";

export const pickWithin = async (ms: number): Promise<UnsplashPick | null> => {
  const before = new Set(manager.instances.keys());
  const pending = pickUnsplashImage();
  const mine = [...manager.instances.keys()].filter((id) => !before.has(id));
  const timer = setTimeout(() => mine.forEach((id) => manager.close(id)), ms);
  try {
    return await pending;
  } finally {
    clearTimeout(timer);
  }
};
// pickWithin(60_000) resolves null if the user has not confirmed within a minute.
```

The picker registers itself in `manager.instances` before
`pickUnsplashImage()` returns, so the difference between the two key sets is
the id of the picker this call opened.

### Which close does what

| Situation | Code | Result |
| --- | --- | --- |
| Close every picker | `closePickers()` | All picker promises resolve `null`. Other modals stay. |
| Close every modal | `[...manager.instances.keys()].forEach((id) => manager.close(id))` | Pickers and your other modals close. |
| Close only the top modal | Press Escape, or call `instance.close()` on it | One promise resolves `null`. |
| No picker open | `closePickers()` | Nothing happens. No error. |
| Picker already confirmed | `closePickers()` | Nothing happens. The promise has already resolved with the pick. |

## Gotchas

**`closePickers()` closes nothing.** Your app has its own copy of the modal
manager, so your `manager.instances` is empty. Check that one version is
installed, for example with `npm ls @mateothegreat/svelte5-modal-manager`.

**The import fails under pnpm.** pnpm does not expose a dependency's
dependencies to your code. Add the manager to your own `package.json`.

**Focus jumps after a close on navigation.** When the picker unmounts it
returns focus to the element that had it before the picker opened, if that
element is still in the document.

## See also

- [`pickUnsplashImage`](../reference/pick-unsplash-image.md#result): how each
  kind of close resolves the promise.
- [UnsplashPicker](../reference/unsplash-picker.md): opening the component
  yourself, which gives you the id directly.
- [Concepts](../concepts.md#how-the-modal-is-mounted): why the picker is
  outside your component tree.
