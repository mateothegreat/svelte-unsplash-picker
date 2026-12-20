import { Key, manager } from "@mateothegreat/svelte5-modal-manager";

import UnsplashPicker, { type PickerProps } from "./unsplash-picker.svelte";
import { trackDownload } from "./unsplash/client";
import type { Orientation, UnsplashPhoto, UnsplashPick } from "./unsplash/types";

export type PickOptions = { initialQuery?: string; orientation?: Orientation };

const toPick = (photo: UnsplashPhoto): UnsplashPick => ({
  id: photo.id,
  urls: { ...photo.urls },
  width: photo.width,
  height: photo.height,
  color: photo.color,
  blurHash: photo.blurHash,
  alt: photo.alt,
  pageUrl: photo.pageUrl,
  author: { ...photo.author },
  unsplashUrl: photo.unsplashUrl
});

/**
 * Opens the Unsplash picker. Resolves once: with the confirmed photo, or with `null` when the picker closes any other
 * way (Escape, the close button, a backdrop click, or `manager.close`). Browser only, so call it from an event
 * handler or `onMount`.
 */
export const pickUnsplashImage = (options: PickOptions = {}): Promise<UnsplashPick | null> => {
  return new Promise((resolve) => {
    const id = `unsplash-picker-${crypto.randomUUID()}`;
    let settled = false;

    const settle = (pick: UnsplashPick | null): void => {
      if (settled) return;
      settled = true;
      resolve(pick);
      queueMicrotask(() => stopWatching());
    };

    const choose = (photo: UnsplashPhoto): void => {
      if (settled) return;
      void trackDownload(photo.downloadLocation);
      settle(toPick(photo));
      manager.instances.get(id)?.close();
    };

    manager.open<PickerProps>({
      id,
      component: UnsplashPicker,
      props: {
        initialQuery: options.initialQuery ?? "",
        orientation: options.orientation,
        titleId: `${id}-title`,
        descriptionId: `${id}-description`,
        onpick: choose
      },
      backdrop: true,
      blurrable: true,
      dialog: {
        class:
          "unsplash-picker-dialog flex h-dvh w-screen overflow-hidden rounded-none bg-[var(--unsplash-picker-bg,#ffffff)] text-[color:var(--unsplash-picker-text-color,#111827)] shadow-[0_24px_48px_rgb(0_0_0/0.25)] sm:h-[min(100dvh-2rem,48rem)] sm:w-[min(100vw-2rem,72rem)] sm:rounded-xl",
        attributes: { "aria-labelledby": `${id}-title`, "aria-describedby": `${id}-description` }
      },
      keybindings: [
        {
          key: Key.Escape,
          fn: (instance) => {
            if (instance.top) instance.close();
          }
        }
      ]
    });

    const stopWatching = $effect.root(() => {
      $effect(() => {
        if (!manager.instances.get(id)) settle(null);
      });
    });
  });
};
