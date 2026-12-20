import { manager } from "@mateothegreat/svelte5-modal-manager";
import { flushSync } from "svelte";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";

import { pickUnsplashImage } from "./open-picker.svelte";
import { photo, searchResponse } from "./unsplash/test-fixtures";

type SearchHandler = (url: URL, init?: RequestInit) => Promise<Response>;

let fetcher: Mock<typeof fetch>;

const installFetch = (handler: SearchHandler): void => {
  fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/unsplash/track") return new Response(null, { status: 204 });
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fetcher);
};

const respondWith =
  (...pages: ReturnType<typeof searchResponse>[]): SearchHandler =>
  async (url) =>
    Response.json(pages[Number(url.searchParams.get("page")) - 1]);

const hang: SearchHandler = (_, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
  });

const calls = (path: string) => fetcher.mock.calls.filter(([input]) => String(input).startsWith(path));
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const input = () => document.querySelector<HTMLInputElement>('input[type="search"]');
const tiles = () => [...document.querySelectorAll<HTMLButtonElement>('[aria-label="Search results"] button')];

const required = <T>(value: T | null | undefined, name: string): T => {
  if (value === null || value === undefined) throw new Error(`${name} not found`);
  return value;
};

const tile = (index: number) => required(tiles()[index], `tile ${index}`);
const call = (path: string, index: number) => required(calls(path)[index], `${path} call ${index}`);
const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => element.textContent?.trim() === name || element.getAttribute("aria-label") === name
  );

const press = (key: string, target: EventTarget = document, shiftKey = false): void => {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true }));
  flushSync();
};

const type = (value: string): void => {
  const field = input();
  if (!field) throw new Error("search input not rendered");
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  flushSync();
};

/**
 * Returns the pick promise wrapped, so awaiting this helper doesn't wait for the picker to close.
 */
const openWithResults = async (handler: SearchHandler = respondWith(searchResponse([photo("a"), photo("b")]))) => {
  installFetch(handler);
  const pending = pickUnsplashImage({ initialQuery: "mountains" });
  await vi.waitFor(() => expect(tiles().length).toBeGreaterThan(0));
  return { pending };
};

afterEach(() => {
  for (const instance of [...manager.instances.values()]) instance.close();
  flushSync();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("pickUnsplashImage", () => {
  it("resolves the confirmed photo once, tracks it once, closes, and restores focus", async () => {
    const trigger = document.body.appendChild(document.createElement("button"));
    trigger.focus();

    const { pending } = await openWithResults();

    expect(document.activeElement).toBe(input());
    expect(call("/api/unsplash/search", 0)[0]).toBe("/api/unsplash/search?query=mountains&page=1&per_page=30");
    const labelledBy = dialog()?.getAttribute("aria-labelledby") ?? "";
    expect(document.getElementById(labelledBy)?.textContent).toBe("Choose a photo");

    tile(1).click();
    flushSync();
    expect(tile(1).getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('[aria-label="Selected photo"] img')?.getAttribute("src")).toBe(
      photo("b").urls.regular
    );

    button("Use this photo")?.click();
    button("Use this photo")?.click();

    const { downloadLocation, ...expected } = photo("b");
    const pick = await pending;
    expect(pick).toEqual(expected);
    expect(pick).not.toHaveProperty("downloadLocation");
    flushSync();
    expect(dialog()).toBeNull();
    expect(manager.instances.size).toBe(0);
    expect(calls("/api/unsplash/track")).toHaveLength(1);
    expect(call("/api/unsplash/track", 0)[1]?.body).toBe(JSON.stringify({ downloadLocation }));
    expect(document.activeElement).toBe(trigger);
  });

  it("confirms on double-click", async () => {
    const { pending } = await openWithResults();

    tile(0).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));

    expect(await pending).toMatchObject({ id: "a" });
    expect(calls("/api/unsplash/track")).toHaveLength(1);
  });

  it.each([
    ["Escape", () => press("Escape")],
    ["the close button", () => button("Close")?.click()],
    [
      "a backdrop mousedown",
      () => dialog()?.parentElement?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))
    ],
    ["manager.close", () => [...manager.instances.keys()].forEach((id) => manager.close(id))]
  ])("resolves null when closed with %s", async (_, close) => {
    const { pending } = await openWithResults();

    close();

    expect(await pending).toBeNull();
    flushSync();
    expect(dialog()).toBeNull();
    expect(calls("/api/unsplash/track")).toHaveLength(0);
  });

  it("supports arrow-key navigation between the search input and the grid", async () => {
    await openWithResults();

    press("ArrowDown", input() ?? document);
    expect(document.activeElement).toBe(tile(0));

    press("ArrowRight", tile(0));
    expect(document.activeElement).toBe(tile(1));
    expect(tiles().map((tile) => tile.tabIndex)).toEqual([-1, 0]);

    press("Home", tile(1));
    expect(document.activeElement).toBe(tile(0));

    press("ArrowUp", tile(0));
    expect(document.activeElement).toBe(input());
  });

  it("traps Tab focus inside the picker", async () => {
    await openWithResults();
    const close = button("Close");
    close?.focus();

    press("Tab", document, true);
    expect(document.activeElement).toBe(tile(0));

    press("Tab");
    expect(document.activeElement).toBe(close);
  });

  it("loads more pages, dedupes by id, and moves focus to the first new photo", async () => {
    await openWithResults(
      respondWith(searchResponse([photo("a"), photo("b")], 1, 2), searchResponse([photo("b"), photo("c")], 2, 2))
    );
    const more = button("Load more photos");
    more?.focus();
    more?.click();

    await vi.waitFor(() => expect(tiles()).toHaveLength(3));
    expect(tiles().map((tile) => tile.querySelector("img")?.alt)).toEqual(["Photo a", "Photo b", "Photo c"]);
    expect(call("/api/unsplash/search", 1)[0]).toContain("page=2");
    expect(button("Load more photos")).toBeUndefined();
    await vi.waitFor(() => expect(document.activeElement).toBe(tile(2)));
  });

  it("debounces typing and aborts stale searches", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    installFetch(hang);
    void pickUnsplashImage({ initialQuery: "a" });
    flushSync();
    const first = call("/api/unsplash/search", 0)[1]?.signal;

    type("ab");
    expect(first?.aborted).toBe(true);
    type("abc");
    vi.advanceTimersByTime(299);
    expect(calls("/api/unsplash/search")).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(calls("/api/unsplash/search")).toHaveLength(2);
    expect(call("/api/unsplash/search", 1)[0]).toContain("query=abc");
  });

  it("ignores empty queries", async () => {
    installFetch(hang);
    void pickUnsplashImage();
    flushSync();

    type("   ");
    await new Promise((resolve) => setTimeout(resolve, 350));

    expect(calls("/api/unsplash/search")).toHaveLength(0);
    expect(document.body.textContent).toContain("Type a few words to search for photos.");
  });

  it("shows a friendly rate-limit message with a retry", async () => {
    installFetch(async () =>
      Response.json({ error: { code: "rate_limited", message: "Limit.", retryAfter: 120 } }, { status: 429 })
    );
    void pickUnsplashImage({ initialQuery: "cats" });

    await vi.waitFor(() =>
      expect(document.body.textContent).toContain("Too many photo searches right now. Try again in 2 minutes.")
    );
    expect(button("Try again")).toBeDefined();
  });

  it("retries after a network error", async () => {
    let attempts = 0;
    installFetch(async () => {
      attempts += 1;
      if (attempts === 1) throw new TypeError("Failed to fetch");
      return Response.json(searchResponse([photo("a")]));
    });
    void pickUnsplashImage({ initialQuery: "cats" });

    await vi.waitFor(() => expect(button("Try again")).toBeDefined());
    button("Try again")?.click();

    await vi.waitFor(() => expect(tiles()).toHaveLength(1));
  });

  it("shows the misconfiguration message without a retry", async () => {
    installFetch(async () =>
      Response.json({ error: { code: "misconfigured", message: "Photo search is not configured." } }, { status: 500 })
    );
    void pickUnsplashImage({ initialQuery: "cats" });

    await vi.waitFor(() => expect(document.body.textContent).toContain("Photo search is not configured."));
    expect(button("Try again")).toBeUndefined();
  });

  it("refuses to run outside the browser", async () => {
    vi.resetModules();
    vi.doMock("$app/environment", () => ({ browser: false }));
    const { pickUnsplashImage: serverPick } = await import("./open-picker.svelte");

    await expect(serverPick()).rejects.toThrow("only be called in the browser");
    vi.doUnmock("$app/environment");
  });
});
