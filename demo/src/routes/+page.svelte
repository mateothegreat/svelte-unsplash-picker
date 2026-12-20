<script lang="ts">
  import { pickUnsplashImage } from "@mateothegreat/unsplash-picker/open-picker.svelte";
  import type { UnsplashPick } from "@mateothegreat/unsplash-picker/unsplash/types";

  let cover = $state.raw<UnsplashPick | null>(null);

  const chooseCover = async (): Promise<void> => {
    const pick = await pickUnsplashImage({ initialQuery: "mountains" });
    console.log(pick);
    if (pick) cover = pick;
  };
</script>

<svelte:head>
  <title>Cover photo picker</title>
</svelte:head>

<main class="mx-auto my-8 grid max-w-3xl gap-4 px-4 font-sans">
  <h1 class="text-3xl font-bold">Cover photo</h1>

  {#if cover}
    <figure class="m-0">
      <img
        class="block h-auto w-full rounded-lg"
        src={cover.urls.regular}
        alt={cover.alt}
        width={cover.width}
        height={cover.height}
        style:background-color={cover.color} />
      <figcaption class="mt-2 text-sm text-gray-600">
        Photo by
        <a
          class="underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          href={cover.author.profileUrl}
          target="_blank"
          rel="external noopener">
          {cover.author.name}
        </a>
        on
        <a
          class="underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          href={cover.unsplashUrl}
          target="_blank"
          rel="external noopener">
          Unsplash
        </a>
      </figcaption>
    </figure>
  {/if}

  <button
    type="button"
    class="min-h-11 cursor-pointer justify-self-start rounded-lg border-0 bg-blue-700 px-4 font-semibold text-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
    onclick={chooseCover}>
    {cover ? "Change cover photo" : "Choose cover photo"}
  </button>
</main>
