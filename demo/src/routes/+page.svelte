<script lang="ts">
  import Icon from "@iconify/svelte";
  import { pickUnsplashImage } from "@mateothegreat/unsplash-picker/open-picker.svelte";
  import type { Orientation, UnsplashPick } from "@mateothegreat/unsplash-picker/unsplash/types";
  import { onMount } from "svelte";

  type Theme = "light" | "dark" | "neutral" | "indigo" | "pink";
  type OrientationChoice = Orientation | "any";
  type PickStatus = "idle" | "open" | "resolved" | "cancelled";

  const THEME_STORAGE_KEY = "unsplash-picker-demo-theme";
  const INSTALL_COMMAND = "npm install @mateothegreat/svelte-unsplash-picker";

  const THEMES: { id: Theme; label: string; swatch: string }[] = [
    { id: "light", label: "Light", swatch: "#ffffff" },
    { id: "dark", label: "Dark", swatch: "#0f131b" },
    { id: "neutral", label: "Neutral", swatch: "#e7e4dc" },
    { id: "indigo", label: "Indigo", swatch: "#6366f1" },
    { id: "pink", label: "Light Pink", swatch: "#f9a8d4" }
  ];

  const PRESET_QUERIES = ["mountains", "architecture", "cyberpunk", "minimal", "ocean"];

  const ORIENTATIONS: { id: OrientationChoice; label: string }[] = [
    { id: "any", label: "Any" },
    { id: "landscape", label: "Landscape" },
    { id: "portrait", label: "Portrait" },
    { id: "squarish", label: "Square" }
  ];

  const THEME_TOKENS: Record<Theme, { name: string; value: string; isColor?: boolean }[]> = {
    light: [
      { name: "--unsplash-picker-bg", value: "#ffffff", isColor: true },
      { name: "--unsplash-picker-control-border", value: "#cbd5e1", isColor: true },
      { name: "--unsplash-picker-ring-color", value: "#1d4ed8", isColor: true },
      { name: "--unsplash-picker-title-color", value: "#0f172a", isColor: true },
      { name: "--unsplash-picker-text-color", value: "#1e293b", isColor: true },
      { name: "--unsplash-picker-close-color", value: "#475569", isColor: true },
      { name: "--unsplash-picker-control-height", value: "2.75rem" },
      { name: "--unsplash-picker-control-font-size", value: "0.9375rem" }
    ],
    dark: [
      { name: "--unsplash-picker-bg", value: "#0f131b", isColor: true },
      { name: "--unsplash-picker-control-border", value: "#334155", isColor: true },
      { name: "--unsplash-picker-ring-color", value: "#3b82f6", isColor: true },
      { name: "--unsplash-picker-title-color", value: "#f8fafc", isColor: true },
      { name: "--unsplash-picker-text-color", value: "#e2e8f0", isColor: true },
      { name: "--unsplash-picker-close-color", value: "#94a3b8", isColor: true },
      { name: "--unsplash-picker-control-height", value: "2.75rem" },
      { name: "--unsplash-picker-control-font-size", value: "0.9375rem" }
    ],
    neutral: [
      { name: "--unsplash-picker-bg", value: "#f7f6f2", isColor: true },
      { name: "--unsplash-picker-control-border", value: "#c7c1b5", isColor: true },
      { name: "--unsplash-picker-ring-color", value: "#57534e", isColor: true },
      { name: "--unsplash-picker-title-color", value: "#1c1917", isColor: true },
      { name: "--unsplash-picker-text-color", value: "#44403c", isColor: true },
      { name: "--unsplash-picker-close-color", value: "#57534e", isColor: true },
      { name: "--unsplash-picker-control-height", value: "2.75rem" },
      { name: "--unsplash-picker-control-font-size", value: "0.9375rem" }
    ],
    indigo: [
      { name: "--unsplash-picker-bg", value: "#151238", isColor: true },
      { name: "--unsplash-picker-control-border", value: "#4338ca", isColor: true },
      { name: "--unsplash-picker-ring-color", value: "#818cf8", isColor: true },
      { name: "--unsplash-picker-title-color", value: "#eef2ff", isColor: true },
      { name: "--unsplash-picker-text-color", value: "#e0e7ff", isColor: true },
      { name: "--unsplash-picker-close-color", value: "#a5b4fc", isColor: true },
      { name: "--unsplash-picker-control-height", value: "2.75rem" },
      { name: "--unsplash-picker-control-font-size", value: "0.9375rem" }
    ],
    pink: [
      { name: "--unsplash-picker-bg", value: "#fff7fb", isColor: true },
      { name: "--unsplash-picker-control-border", value: "#f9a8d4", isColor: true },
      { name: "--unsplash-picker-ring-color", value: "#ec4899", isColor: true },
      { name: "--unsplash-picker-title-color", value: "#500724", isColor: true },
      { name: "--unsplash-picker-text-color", value: "#831843", isColor: true },
      { name: "--unsplash-picker-close-color", value: "#9d174d", isColor: true },
      { name: "--unsplash-picker-control-height", value: "2.75rem" },
      { name: "--unsplash-picker-control-font-size", value: "0.9375rem" }
    ]
  };

  const isTheme = (value: string | null | undefined): value is Theme =>
    value === "light" || value === "dark" || value === "neutral" || value === "indigo" || value === "pink";

  let theme = $state<Theme>("light");
  let initialQuery = $state("mountains");
  let orientation = $state<OrientationChoice>("any");
  let cover = $state.raw<UnsplashPick | null>(null);
  let pickStatus = $state<PickStatus>("idle");
  let copiedTarget = $state<"install" | "snippet" | "json" | "url" | null>(null);

  const invocationSnippet = $derived.by(() => {
    const args: string[] = [];
    if (initialQuery.trim()) args.push(`initialQuery: ${JSON.stringify(initialQuery.trim())}`);
    if (orientation !== "any") args.push(`orientation: ${JSON.stringify(orientation)}`);
    const options = args.length > 0 ? `{ ${args.join(", ")} }` : "";
    return `const pick = await pickUnsplashImage(${options});`;
  });

  const payloadPreview = $derived(
    cover
      ? JSON.stringify(cover, null, 2)
      : JSON.stringify(
          {
            id: "string",
            urls: { raw: "...", full: "...", regular: "...", small: "...", thumb: "..." },
            width: 4000,
            height: 2667,
            color: "#1e293b",
            alt: "string",
            author: { name: "string", username: "string", profileUrl: "https://unsplash.com/..." },
            unsplashUrl: "https://unsplash.com/?utm_source=...&utm_medium=referral"
          },
          null,
          2
        )
  );

  const activeTokens = $derived(THEME_TOKENS[theme]);

  const selectTheme = (next: Theme): void => {
    theme = next;
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota or private-mode errors.
    }
  };

  const copyText = async (text: string, target: "install" | "snippet" | "json" | "url"): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      copiedTarget = target;
      setTimeout(() => {
        if (copiedTarget === target) copiedTarget = null;
      }, 1600);
    } catch {
      // Clipboard API unavailable.
    }
  };

  const chooseCover = async (): Promise<void> => {
    pickStatus = "open";
    const pick = await pickUnsplashImage({
      initialQuery: initialQuery.trim() || undefined,
      orientation: orientation === "any" ? undefined : orientation
    });
    console.log(pick);
    if (pick) {
      cover = pick;
      pickStatus = "resolved";
    } else {
      pickStatus = "cancelled";
    }
  };

  const handleShortcut = (event: KeyboardEvent): void => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (pickStatus !== "open") void chooseCover();
    }
  };

  onMount(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (isTheme(saved)) {
        theme = saved;
        document.documentElement.dataset.theme = saved;
        return;
      }
    } catch {
      // Ignore storage access errors.
    }
    const attr = document.documentElement.dataset.theme;
    if (isTheme(attr)) theme = attr;
  });
</script>

<svelte:window onkeydown={handleShortcut} />

<svelte:head>
  <title>@mateothegreat/svelte-unsplash-picker Demo</title>
</svelte:head>

<div
  class="relative min-h-dvh overflow-x-hidden font-sans bg-[radial-gradient(60rem_32rem_at_50%_-6rem,var(--demo-glow),transparent_70%),linear-gradient(to_right,var(--demo-grid)_1px,transparent_1px),linear-gradient(to_bottom,var(--demo-grid)_1px,transparent_1px)] bg-size-[100%_100%,32px_32px,32px_32px]">
  <header class="sticky top-0 z-20 border-b border-(--demo-border) bg-(--demo-bg)/85 backdrop-blur-md">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
      <div class="flex items-center gap-3">
        <div class="flex flex-col">
          <span class="font-mono text-xs font-semibold tracking-tight sm:text-sm">
            @mateothegreat/svelte-unsplash-picker
          </span>
          <span class="flex items-center gap-1.5 font-mono text-[11px] text-(--demo-muted)">
            <span class="inline-block size-1.5 rounded-full bg-emerald-500"></span>
            SVELTE 5 · RUNES · SERVER PROXY
          </span>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Theme"
        class="inline-flex items-center gap-1 rounded-lg border border-(--demo-border) bg-(--demo-surface) p-1 shadow-xs">
        {#each THEMES as option (option.id)}
          <button
            type="button"
            role="radio"
            aria-checked={theme === option.id}
            class="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 font-mono text-xs font-medium transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent) {theme ===
            option.id
              ? 'bg-(--demo-accent) text-(--demo-accent-fg) shadow-xs'
              : 'text-(--demo-muted) hover:text-(--demo-text)'}"
            onclick={() => selectTheme(option.id)}>
            <span
              class="inline-block size-2.5 rounded-full border border-black/20"
              style:background-color={option.swatch}></span>
            {option.label}
          </button>
        {/each}
      </div>
    </div>
  </header>

  <main class="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:py-10">
    <section class="grid gap-4 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
      <div class="grid gap-3">
        <div
          class="inline-flex w-fit items-center gap-2 rounded-full border border-(--demo-border) bg-(--demo-surface) px-3 py-1 font-mono text-[11px] tracking-wider uppercase text-(--demo-muted) shadow-xs">
          <span class="font-semibold text-(--demo-text)">REPO & DOCS</span>
          <span class="opacity-40">/</span>
          <span class="flex items-center gap-1.5">
            <Icon icon="akar-icons:github-fill" class="size-3.5" />
            <a
              class="text-(--demo-link) transition-colors hover:text-(--demo-link-hover) hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
              href="https://github.com/mateothegreat/svelte-unsplash-picker"
              target="_blank"
              rel="external noopener">
              mateothegreat/svelte-unsplash-picker
            </a>
          </span>
        </div>
        <h1 class="text-3xl font-bold tracking-tight sm:text-5xl">Promise-driven Unsplash picker.</h1>
        <p class="max-w-2xl text-sm leading-relaxed text-(--demo-muted) sm:text-base">
          One <code
            class="rounded border border-(--demo-border) bg-(--demo-surface) px-1.5 py-0.5 font-mono text-xs text-(--demo-text)">
            await pickUnsplashImage()
          </code> call. Server-signed API proxy keeps keys off the client, enforces Unsplash attribution + download tracking,
          and themes live via CSS variables.
        </p>
      </div>

      <div class="overflow-hidden rounded-xl border border-(--demo-border) bg-(--demo-surface) shadow-xs">
        <div
          class="flex items-center justify-between border-b border-(--demo-border) bg-(--demo-surface-2) px-3 py-1.5">
          <div class="flex items-center gap-2">
            <span class="inline-flex gap-1">
              <span class="size-2 rounded-full bg-rose-500/70"></span>
              <span class="size-2 rounded-full bg-amber-500/70"></span>
              <span class="size-2 rounded-full bg-emerald-500/70"></span>
            </span>
            <span class="font-mono text-[11px] text-(--demo-muted)">terminal</span>
          </div>
          <button
            type="button"
            class="cursor-pointer rounded border border-(--demo-border) bg-(--demo-surface) px-2 py-0.5 font-mono text-[11px] text-(--demo-text) transition-colors hover:bg-(--demo-border) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
            onclick={() => copyText(INSTALL_COMMAND, "install")}>
            {copiedTarget === "install" ? "Copied" : "Copy"}
          </button>
        </div>
        <div class="flex items-center gap-2 overflow-x-auto px-3.5 py-2.5 font-mono text-xs">
          <span class="select-none text-(--demo-accent)">$</span>
          <code class="whitespace-nowrap text-(--demo-text)">{INSTALL_COMMAND}</code>
        </div>
      </div>
    </section>

    <section class="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
      <div class="grid gap-6">
        <div class="grid gap-4 rounded-2xl border border-(--demo-border) bg-(--demo-surface) p-4 shadow-xs sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-mono text-xs font-semibold tracking-wider uppercase text-(--demo-muted)">
              Launch Parameters
            </span>
            <span class="font-mono text-[11px] text-(--demo-muted)"> passed to pickUnsplashImage(options) </span>
          </div>

          <div class="grid items-start gap-3 sm:grid-cols-2">
            <div class="grid content-start gap-1.5">
              <span class="font-mono text-[11px] text-(--demo-muted)">initialQuery</span>
              <div class="flex flex-wrap items-start gap-1.5">
                {#each PRESET_QUERIES as preset (preset)}
                  <button
                    type="button"
                    class="cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent) {initialQuery ===
                    preset
                      ? 'border-(--demo-accent) bg-(--demo-accent) text-(--demo-accent-fg)'
                      : 'border-(--demo-border) bg-(--demo-surface-2) text-(--demo-text) hover:border-(--demo-muted)'}"
                    onclick={() => (initialQuery = preset)}>
                    {preset}
                  </button>
                {/each}
              </div>
            </div>

            <div class="grid content-start gap-1.5">
              <span class="font-mono text-[11px] text-(--demo-muted)">orientation</span>
              <div class="flex flex-wrap items-start gap-1.5">
                {#each ORIENTATIONS as opt (opt.id)}
                  <button
                    type="button"
                    class="cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent) {orientation ===
                    opt.id
                      ? 'border-(--demo-accent) bg-(--demo-accent) text-(--demo-accent-fg)'
                      : 'border-(--demo-border) bg-(--demo-surface-2) text-(--demo-text) hover:border-(--demo-muted)'}"
                    onclick={() => (orientation = opt.id)}>
                    {opt.label}
                  </button>
                {/each}
              </div>
            </div>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            class="inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-0 bg-(--demo-accent) px-5 font-semibold text-(--demo-accent-fg) shadow-sm transition-colors hover:bg-(--demo-accent-hover) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
            onclick={chooseCover}>
            <span>{cover ? "Change cover photo" : "Launch Unsplash Picker"}</span>
            <kbd class="rounded border border-white/25 bg-black/15 px-1.5 py-0.5 font-mono text-[11px] font-medium">
              ⌘K
            </kbd>
          </button>
          {#if cover}
            <button
              type="button"
              class="min-h-11 cursor-pointer rounded-xl border border-(--demo-border) bg-(--demo-surface) px-4 text-sm font-medium text-(--demo-text) transition-colors hover:bg-(--demo-surface-2) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
              onclick={() => {
                cover = null;
                pickStatus = "idle";
              }}>
              Reset
            </button>
          {/if}
        </div>

        <div class="overflow-hidden rounded-2xl border border-(--demo-border) bg-(--demo-surface) shadow-sm">
          <div
            class="flex flex-wrap items-center justify-between gap-2 border-b border-(--demo-border) bg-(--demo-surface-2) px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="inline-flex gap-1.5">
                <span class="size-2.5 rounded-full bg-rose-500/70"></span>
                <span class="size-2.5 rounded-full bg-amber-500/70"></span>
                <span class="size-2.5 rounded-full bg-emerald-500/70"></span>
              </span>
              <span class="ml-1 font-mono text-xs text-(--demo-muted)">preview://cover-slot</span>
            </div>

            <div class="flex items-center gap-2 font-mono text-[11px] text-(--demo-muted)">
              {#if cover}
                <span>{cover.width} × {cover.height}</span>
                <span
                  class="inline-flex items-center gap-1 rounded border border-(--demo-border) bg-(--demo-surface) px-1.5 py-0.5 text-(--demo-text)">
                  <span class="size-2 rounded-full" style:background-color={cover.color}></span>
                  {cover.color}
                </span>
                <button
                  type="button"
                  class="cursor-pointer rounded border border-(--demo-border) bg-(--demo-surface) px-2 py-0.5 text-(--demo-text) hover:bg-(--demo-border) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
                  onclick={() => cover && copyText(cover.urls.regular, "url")}>
                  {copiedTarget === "url" ? "Copied" : "Copy URL"}
                </button>
              {:else}
                <span>waiting for selection</span>
              {/if}
            </div>
          </div>

          {#if cover}
            <figure class="m-0">
              <div class="relative overflow-hidden bg-(--demo-surface-2)">
                <img
                  class="block max-h-112 w-full object-cover"
                  src={cover.urls.regular}
                  alt={cover.alt}
                  width={cover.width}
                  height={cover.height}
                  style:background-color={cover.color} />
              </div>
              <figcaption
                class="flex flex-wrap items-center justify-between gap-2 border-t border-(--demo-border) px-4 py-3 text-xs text-(--demo-muted)">
                <span>
                  Photo by
                  <a
                    class="font-medium text-(--demo-link) underline transition-colors hover:text-(--demo-link-hover) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
                    href={cover.author.profileUrl}
                    target="_blank"
                    rel="external noopener">
                    {cover.author.name}
                  </a>
                  on
                  <a
                    class="font-medium text-(--demo-link) underline transition-colors hover:text-(--demo-link-hover) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
                    href={cover.unsplashUrl}
                    target="_blank"
                    rel="external noopener">
                    Unsplash
                  </a>
                </span>
                <span class="font-mono text-[11px]">id: {cover.id}</span>
              </figcaption>
            </figure>
          {:else}
            <div class="relative grid min-h-80 place-items-center p-8 text-center">
              <span
                class="pointer-events-none absolute top-4 left-4 size-4 border-t-2 border-l-2 border-(--demo-border)"
              ></span>
              <span
                class="pointer-events-none absolute top-4 right-4 size-4 border-t-2 border-r-2 border-(--demo-border)"
              ></span>
              <span
                class="pointer-events-none absolute bottom-4 left-4 size-4 border-b-2 border-l-2 border-(--demo-border)"
              ></span>
              <span
                class="pointer-events-none absolute right-4 bottom-4 size-4 border-r-2 border-b-2 border-(--demo-border)"
              ></span>

              <div class="grid max-w-sm justify-items-center gap-3">
                <div
                  class="grid size-12 place-items-center rounded-xl border border-(--demo-border) bg-(--demo-surface-2) font-mono text-sm font-semibold text-(--demo-muted)">
                  01
                </div>
                <p class="m-0 text-base font-semibold">No cover photo selected</p>
                <p class="m-0 text-xs leading-relaxed text-(--demo-muted)">
                  Open the picker to search Unsplash through the SvelteKit proxy. Confirming triggers download tracking
                  and resolves the typed <code class="font-mono">UnsplashPick</code> payload.
                </p>
                <button
                  type="button"
                  class="mt-1 min-h-10 cursor-pointer rounded-lg border border-(--demo-border) bg-(--demo-surface-2) px-4 font-mono text-xs font-semibold text-(--demo-text) transition-colors hover:border-(--demo-accent) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
                  onclick={chooseCover}>
                  Run pickUnsplashImage()
                </button>
              </div>
            </div>
          {/if}
        </div>
      </div>

      <aside class="grid gap-6">
        <div class="overflow-hidden rounded-2xl border border-(--demo-border) bg-(--demo-surface) shadow-xs">
          <div
            class="flex items-center justify-between border-b border-(--demo-border) bg-(--demo-surface-2) px-4 py-2.5">
            <span class="font-mono text-xs font-semibold">Invocation</span>
            <button
              type="button"
              class="cursor-pointer rounded border border-(--demo-border) bg-(--demo-surface) px-2 py-0.5 font-mono text-[11px] text-(--demo-text) hover:bg-(--demo-border) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
              onclick={() => copyText(invocationSnippet, "snippet")}>
              {copiedTarget === "snippet" ? "Copied" : "Copy"}
            </button>
          </div>
          <pre class="m-0 overflow-x-auto p-4 font-mono text-xs leading-relaxed text-(--demo-text)"><code
              >{invocationSnippet}</code></pre>
        </div>

        <div class="overflow-hidden rounded-2xl border border-(--demo-border) bg-(--demo-surface) shadow-xs">
          <div
            class="flex items-center justify-between border-b border-(--demo-border) bg-(--demo-surface-2) px-4 py-2.5">
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs font-semibold">Resolved Payload</span>
              <span
                class="rounded-full border border-(--demo-border) bg-(--demo-surface) px-2 py-0.5 font-mono text-[10px] uppercase {pickStatus ===
                'resolved'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-(--demo-muted)'}">
                {pickStatus}
              </span>
            </div>
            <button
              type="button"
              class="cursor-pointer rounded border border-(--demo-border) bg-(--demo-surface) px-2 py-0.5 font-mono text-[11px] text-(--demo-text) hover:bg-(--demo-border) focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--demo-accent)"
              onclick={() => copyText(payloadPreview, "json")}>
              {copiedTarget === "json" ? "Copied" : "Copy JSON"}
            </button>
          </div>
          <pre class="m-0 max-h-64 overflow-auto p-4 font-mono text-[11px] leading-relaxed text-(--demo-muted)"><code
              >{payloadPreview}</code></pre>
        </div>

        <div class="overflow-hidden rounded-2xl border border-(--demo-border) bg-(--demo-surface) shadow-xs">
          <div
            class="flex items-center justify-between border-b border-(--demo-border) bg-(--demo-surface-2) px-4 py-2.5">
            <span class="font-mono text-xs font-semibold">CSS Variables</span>
            <span class="font-mono text-[11px] text-(--demo-muted)">
              data-theme="{theme}" · persisted
            </span>
          </div>
          <ul class="m-0 grid list-none divide-y divide-(--demo-border) p-0 font-mono text-[11px]">
            {#each activeTokens as token (token.name)}
              <li class="flex items-center justify-between gap-3 px-4 py-2">
                <span class="truncate text-(--demo-muted)">{token.name}</span>
                <span class="inline-flex shrink-0 items-center gap-1.5 text-(--demo-text)">
                  {#if token.isColor}
                    <span
                      class="inline-block size-2.5 rounded-sm border border-black/20"
                      style:background-color={token.value}></span>
                  {/if}
                  {token.value}
                </span>
              </li>
            {/each}
          </ul>
        </div>
      </aside>
    </section>

    <section class="grid gap-4 border-t border-(--demo-border) pt-6 sm:grid-cols-3">
      <div class="rounded-xl border border-(--demo-border) bg-(--demo-surface) p-4">
        <p class="m-0 font-mono text-xs font-semibold">01 · Key Isolation</p>
        <p class="mt-1.5 mb-0 text-xs leading-relaxed text-(--demo-muted)">
          Unsplash access key stays inside SvelteKit server endpoints. Client only hits local proxy routes.
        </p>
      </div>
      <div class="rounded-xl border border-(--demo-border) bg-(--demo-surface) p-4">
        <p class="m-0 font-mono text-xs font-semibold">02 · Compliance Built-In</p>
        <p class="mt-1.5 mb-0 text-xs leading-relaxed text-(--demo-muted)">
          Hotlinked Unsplash URLs, UTM-tagged photographer credits, and fire-and-forget download tracking.
        </p>
      </div>
      <div class="rounded-xl border border-(--demo-border) bg-(--demo-surface) p-4">
        <p class="m-0 font-mono text-xs font-semibold">03 · Keyboard & Focus</p>
        <p class="mt-1.5 mb-0 text-xs leading-relaxed text-(--demo-muted)">
          Roving grid arrow navigation, trapped Tab loop, Escape dismiss, and automatic focus restoration.
        </p>
      </div>
    </section>
  </main>
</div>
