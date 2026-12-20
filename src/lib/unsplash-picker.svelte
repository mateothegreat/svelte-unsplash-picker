<script lang="ts" module>
  import type { ApiError, Orientation, UnsplashPhoto } from "./unsplash/types";

  export type PickerProps = {
    initialQuery: string;
    orientation?: Orientation;
    titleId: string;
    descriptionId: string;
    onpick: (photo: UnsplashPhoto) => void;
  };
</script>

<script lang="ts">
  import type { ModalProps } from "@mateothegreat/svelte5-modal-manager";
  import { onMount, tick, untrack } from "svelte";

  import { Input } from "./components/ui/input";
  import * as Select from "./components/ui/select";
  import { search } from "./unsplash/client";

  type Status = "idle" | "loading" | "ready" | "failed";
  type OrientationOption = Orientation | "any";

  const DEBOUNCE_MS = 300;
  const PER_PAGE = 30;
  const SKELETONS = Array.from({ length: 12 }, (_, index) => index);
  const FINAL_ERRORS: ApiError["code"][] = ["misconfigured", "unauthorized", "forbidden"];
  const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]";
  const ORIENTATIONS: { value: OrientationOption; label: string }[] = [
    { value: "any", label: "Any orientation" },
    { value: "landscape", label: "Landscape" },
    { value: "portrait", label: "Portrait" },
    { value: "squarish", label: "Square" }
  ];
  const TILE_RATIO_CLASSES: Record<OrientationOption, string> = {
    any: "aspect-square",
    squarish: "aspect-square",
    landscape: "aspect-[3/2]",
    portrait: "aspect-[2/3]"
  };

  let { instance, ...props }: ModalProps<PickerProps> = $props();

  const uid = $props.id();

  let query = $state(untrack(() => props.initialQuery));
  let orientation = $state<OrientationOption>(untrack(() => props.orientation ?? "any"));
  let results = $state.raw<UnsplashPhoto[]>([]);
  let total = $state(0);
  let totalPages = $state(0);
  let page = $state(0);
  let status = $state<Status>("idle");
  let error = $state.raw<ApiError | null>(null);
  let selected = $state.raw<UnsplashPhoto | null>(null);
  let activeIndex = $state(0);
  let searchedQuery = $state("");

  let root = $state<HTMLElement>();
  let input = $state<HTMLInputElement | null>(null);
  let grid = $state<HTMLUListElement>();
  let moreButton = $state<HTMLButtonElement>();

  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const tileRatioClass = $derived(TILE_RATIO_CLASSES[orientation]);

  const formatWait = (seconds: number): string => {
    if (seconds <= 1) return "a moment";
    if (seconds < 60) return `${seconds} seconds`;
    const minutes = Math.ceil(seconds / 60);
    return minutes === 1 ? "1 minute" : `${minutes} minutes`;
  };

  const describeError = (problem: ApiError): string => {
    if (problem.code !== "rate_limited") return problem.message;
    const wait = problem.retryAfter === undefined ? "a little while" : formatWait(problem.retryAfter);
    return `Too many photo searches right now. Try again in ${wait}.`;
  };

  const announcement = $derived.by(() => {
    if (status === "loading") return page === 0 ? "Searching photos…" : "Loading more photos…";
    if (status === "failed" && error) return describeError(error);
    if (status !== "ready") return "";
    if (total === 0) return `No photos found for "${searchedQuery}".`;
    return `Showing ${results.length} of ${total.toLocaleString()} photos for "${searchedQuery}".`;
  });

  const dedupe = (current: UnsplashPhoto[], incoming: UnsplashPhoto[]): UnsplashPhoto[] => {
    const seen = new Set(current.map((photo) => photo.id));
    const fresh = incoming.filter((photo) => {
      if (seen.has(photo.id)) return false;
      seen.add(photo.id);
      return true;
    });
    return [...current, ...fresh];
  };

  const clearResults = (): void => {
    results = [];
    selected = null;
    activeIndex = 0;
    page = 0;
    totalPages = 0;
    total = 0;
    error = null;
  };

  const load = async (text: string, nextPage: number): Promise<void> => {
    controller?.abort();
    const current = new AbortController();
    controller = current;
    if (nextPage === 1) clearResults();
    status = "loading";
    error = null;

    try {
      const result = await search(
        {
          query: text,
          page: nextPage,
          perPage: PER_PAGE,
          orientation: orientation === "any" ? undefined : orientation
        },
        { signal: current.signal }
      );
      if ("error" in result) {
        error = result.error;
        status = "failed";
        return;
      }
      results = dedupe(nextPage === 1 ? [] : results, result.data.results);
      page = result.data.page;
      totalPages = result.data.totalPages;
      total = result.data.total;
      searchedQuery = text;
      status = "ready";
    } catch (cause) {
      if (!current.signal.aborted) throw cause;
    } finally {
      if (controller === current) controller = null;
    }
  };

  const reset = (): void => {
    controller?.abort();
    clearResults();
    searchedQuery = "";
    status = "idle";
  };

  const runNow = (): void => {
    clearTimeout(timer);
    const text = query.trim();
    if (text) void load(text, 1);
    else reset();
  };

  const schedule = (): void => {
    clearTimeout(timer);
    controller?.abort();
    if (query.trim()) timer = setTimeout(runNow, DEBOUNCE_MS);
    else reset();
  };

  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    runNow();
  };

  const retry = (): void => {
    input?.focus();
    runNow();
  };

  const focusTile = (index: number): void => {
    activeIndex = index;
    grid?.querySelector<HTMLButtonElement>(`[data-index="${index}"]`)?.focus();
  };

  const loadMore = async (): Promise<void> => {
    if (status === "loading") return;
    const firstNew = results.length;
    const keyboardFlow = document.activeElement === moreButton;
    await load(searchedQuery, page + 1);
    if (!keyboardFlow || results.length <= firstNew) return;
    await tick();
    focusTile(firstNew);
  };

  const columns = (): number => {
    if (!grid) return 1;
    return Math.max(1, getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length);
  };

  const targetIndex = (key: string, index: number): number | null => {
    const last = results.length - 1;
    if (key === "ArrowRight") return Math.min(index + 1, last);
    if (key === "ArrowLeft") return Math.max(index - 1, 0);
    if (key === "ArrowDown") return Math.min(index + columns(), last);
    if (key === "ArrowUp") return index - columns();
    if (key === "Home") return 0;
    if (key === "End") return last;
    return null;
  };

  const onTileKeydown = (event: KeyboardEvent, index: number): void => {
    const target = targetIndex(event.key, index);
    if (target === null) return;
    event.preventDefault();
    if (target < 0) input?.focus();
    else focusTile(target);
  };

  const onInputKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "ArrowDown" || results.length === 0) return;
    event.preventDefault();
    focusTile(Math.min(activeIndex, results.length - 1));
  };

  const highlight = (photo: UnsplashPhoto, index: number): void => {
    selected = photo;
    activeIndex = index;
  };

  const confirmSelection = (): void => {
    if (selected) props.onpick(selected);
  };

  const trapTab = (event: KeyboardEvent): void => {
    if (event.key !== "Tab" || !instance.top || !root) return;
    const focusable = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.tabIndex >= 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    const inside = root.contains(document.activeElement);
    if (event.shiftKey && (!inside || document.activeElement === first)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
      event.preventDefault();
      first.focus();
    }
  };

  onMount(() => {
    const previous = document.activeElement;
    input?.focus();
    if (query.trim()) runNow();

    return () => {
      clearTimeout(timer);
      controller?.abort();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  });
</script>

<svelte:document onkeydown={trapTab} />

{#snippet credit(photo: UnsplashPhoto, focusable: boolean)}
  Photo by
  <a
    class="text-inherit underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--unsplash-picker-ring-color,#1d4ed8)"
    href={photo.author.profileUrl}
    target="_blank"
    rel="external noopener"
    tabindex={focusable ? undefined : -1}>
    {photo.author.name}
  </a>
  on
  <a
    class="text-inherit underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--unsplash-picker-ring-color,#1d4ed8)"
    href={photo.unsplashUrl}
    target="_blank"
    rel="external noopener"
    tabindex={focusable ? undefined : -1}>
    Unsplash
  </a>
{/snippet}

<div
  class="flex min-w-0 flex-1 flex-col bg-(--unsplash-picker-bg,#ffffff) [font-family:var(--unsplash-picker-font-family,system-ui,sans-serif)] text-[0.9375rem] leading-normal text-(--unsplash-picker-text-color,#111827)"
  bind:this={root}>
  <header
    class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-3 border-b border-(--unsplash-picker-control-border,#e5e7eb) px-5 py-4">
    <div>
      <h2 id={props.titleId} class="m-0 text-lg font-semibold text-(--unsplash-picker-title-color,#111827)">
        Choose a photo
      </h2>
      <p id={props.descriptionId} class="m-0 text-sm opacity-75">Search free photos from Unsplash.</p>
    </div>
    <button
      type="button"
      class="grid size-11 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-(--unsplash-picker-close-color,currentColor) hover:bg-current/10 focus-visible:ring-3 focus-visible:ring-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:outline-none"
      aria-label="Close"
      onclick={() => instance.close()}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20">
        <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
      </svg>
    </button>
    <form class="col-span-full flex gap-2" role="search" onsubmit={submit}>
      <label class="sr-only" for="{uid}-query">Search photos</label>
      <Input
        id="{uid}-query"
        class="h-(--unsplash-picker-control-height,2.75rem) min-w-0 flex-1 rounded-lg border-(--unsplash-picker-control-border,#d1d5db) bg-(--unsplash-picker-bg,#ffffff) px-3 text-(length:--unsplash-picker-control-font-size,0.9375rem) text-(--unsplash-picker-text-color,#111827) focus:border-(--unsplash-picker-ring-color,#1d4ed8) focus:ring-3 focus:ring-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:border-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:ring-3 focus-visible:ring-(--unsplash-picker-ring-color,#1d4ed8) md:text-(length:--unsplash-picker-control-font-size,0.9375rem)"
        type="search"
        placeholder="Search photos"
        maxlength={100}
        autocomplete="off"
        enterkeyhint="search"
        bind:ref={input}
        bind:value={query}
        oninput={schedule}
        onkeydown={onInputKeydown} />
      <label class="sr-only" for="{uid}-orientation">Orientation</label>
      <Select.Root type="single" items={ORIENTATIONS} bind:value={orientation} onValueChange={runNow}>
        <Select.Trigger
          id="{uid}-orientation"
          aria-label="Orientation"
          class="h-(--unsplash-picker-control-height,2.75rem) min-w-40 rounded-lg border-(--unsplash-picker-control-border,#d1d5db) bg-(--unsplash-picker-bg,#ffffff) px-3 text-(length:--unsplash-picker-control-font-size,0.9375rem) text-(--unsplash-picker-text-color,#111827) focus:border-(--unsplash-picker-ring-color,#1d4ed8) focus:ring-3 focus:ring-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:border-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:ring-3 focus-visible:ring-(--unsplash-picker-ring-color,#1d4ed8) data-[size=default]:h-(--unsplash-picker-control-height,2.75rem) data-[state=open]:border-(--unsplash-picker-ring-color,#1d4ed8) data-[state=open]:ring-3 data-[state=open]:ring-(--unsplash-picker-ring-color,#1d4ed8)">
          <Select.Value placeholder="Any orientation" />
        </Select.Trigger>
        <Select.Content
          class="z-10000 border border-(--unsplash-picker-control-border,#d1d5db) bg-(--unsplash-picker-bg,#ffffff) [font-family:var(--unsplash-picker-font-family,system-ui,sans-serif)] text-(--unsplash-picker-text-color,#111827) ring-0">
          <Select.Group>
            {#each ORIENTATIONS as item (item.value)}
              <Select.Item
                value={item.value}
                label={item.label}
                class="text-(length:--unsplash-picker-control-font-size,0.9375rem) data-highlighted:bg-current/10">
                {item.label}
              </Select.Item>
            {/each}
          </Select.Group>
        </Select.Content>
      </Select.Root>
    </form>
  </header>

  <p class="sr-only" role="status">{announcement}</p>

  <div class="flex min-h-0 flex-1 flex-col md:flex-row">
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-5">
      {#if status === "idle"}
        <p class="mx-auto my-12 grid max-w-md justify-items-center gap-3 text-center opacity-80">
          Type a few words to search for photos.
        </p>
      {:else if status === "failed" && page === 0 && error}
        <div class="mx-auto my-12 grid max-w-md justify-items-center gap-3 text-center opacity-80">
          <p class="m-0">{describeError(error)}</p>
          {#if !FINAL_ERRORS.includes(error.code)}
            <button
              type="button"
              class="min-h-11 cursor-pointer rounded-lg border border-(--unsplash-picker-control-border,#d1d5db) bg-(--unsplash-picker-bg,#ffffff) px-4 text-(length:--unsplash-picker-control-font-size,0.9375rem) font-semibold text-(--unsplash-picker-text-color,#111827) hover:border-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:ring-3 focus-visible:ring-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:outline-none"
              onclick={retry}>
              Try again
            </button>
          {/if}
        </div>
      {:else if page === 0}
        <ul
          class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-3 gap-y-4 p-0"
          aria-hidden="true">
          {#each SKELETONS as skeleton (skeleton)}
            <li>
              <div class="animate-pulse rounded-lg bg-current/10 motion-reduce:animate-none {tileRatioClass}"></div>
              <div class="mt-2.5 h-3 w-[70%] animate-pulse rounded bg-current/10 motion-reduce:animate-none"></div>
            </li>
          {/each}
        </ul>
      {:else if results.length === 0}
        <p class="mx-auto my-12 grid max-w-md justify-items-center gap-3 text-center opacity-80">
          No photos match "{searchedQuery}". Try different words.
        </p>
      {:else}
        <p class="m-0 mb-3 text-sm opacity-75">{total.toLocaleString()} photos for "{searchedQuery}"</p>
        <ul
          class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-3 gap-y-4 p-0"
          aria-label="Search results"
          bind:this={grid}>
          {#each results as photo, index (photo.id)}
            <li>
              <button
                type="button"
                class="block w-full cursor-pointer overflow-hidden rounded-lg border-0 p-0 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--unsplash-picker-ring-color,#1d4ed8) aria-pressed:shadow-[0_0_0_3px_var(--unsplash-picker-bg,#ffffff),0_0_0_6px_var(--unsplash-picker-ring-color,#1d4ed8)] {tileRatioClass}"
                data-index={index}
                tabindex={index === activeIndex ? 0 : -1}
                aria-pressed={selected?.id === photo.id}
                style:background-color={photo.color}
                onclick={() => highlight(photo, index)}
                ondblclick={() => props.onpick(photo)}
                onkeydown={(event) => onTileKeydown(event, index)}
                onfocus={() => (activeIndex = index)}>
                <img
                  class="block size-full object-cover"
                  src={photo.urls.small}
                  alt={photo.alt}
                  width={photo.width}
                  height={photo.height}
                  loading="lazy"
                  decoding="async" />
              </button>
              <p class="mt-1.5 text-[0.8125rem] wrap-break-word opacity-75">{@render credit(photo, false)}</p>
            </li>
          {/each}
        </ul>
        {#if page < totalPages}
          <div class="mt-6 grid justify-items-center gap-2 text-center opacity-80">
            {#if status === "failed" && error}
              <p class="m-0">{describeError(error)}</p>
            {/if}
            <button
              type="button"
              class="min-h-11 cursor-pointer rounded-lg border border-(--unsplash-picker-control-border,#d1d5db) bg-(--unsplash-picker-bg,#ffffff) px-4 text-(length:--unsplash-picker-control-font-size,0.9375rem) font-semibold text-(--unsplash-picker-text-color,#111827) hover:border-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:ring-3 focus-visible:ring-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:outline-none aria-disabled:cursor-progress aria-disabled:opacity-70"
              aria-disabled={status === "loading"}
              bind:this={moreButton}
              onclick={loadMore}>
              {#if status === "loading"}
                Loading…
              {:else if status === "failed"}
                Try again
              {:else}
                Load more photos
              {/if}
            </button>
          </div>
        {/if}
      {/if}
    </div>

    {#if selected}
      <aside
        class="flex max-h-[45%] flex-col gap-3 border-t border-(--unsplash-picker-control-border,#e5e7eb) px-5 pt-3 pb-4 md:max-h-none md:w-88 md:overflow-y-auto md:border-t-0 md:border-l md:p-5"
        aria-label="Selected photo">
        <img
          class="h-auto min-h-0 w-full flex-auto rounded-lg object-contain md:flex-initial"
          src={selected.urls.regular}
          alt={selected.alt}
          width={selected.width}
          height={selected.height}
          style:background-color={selected.color} />
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            class="min-h-11 cursor-pointer rounded-lg border-0 bg-(--unsplash-picker-ring-color,#1d4ed8) px-4 text-(length:--unsplash-picker-control-font-size,0.9375rem) font-semibold text-white hover:opacity-90 focus-visible:ring-3 focus-visible:ring-(--unsplash-picker-ring-color,#1d4ed8) focus-visible:ring-offset-2 focus-visible:ring-offset-(--unsplash-picker-bg,#ffffff) focus-visible:outline-none"
            onclick={confirmSelection}>
            Use this photo
          </button>
          <p class="m-0 text-[0.8125rem] wrap-break-word opacity-75">{@render credit(selected, true)}</p>
        </div>
      </aside>
    {/if}
  </div>
</div>
