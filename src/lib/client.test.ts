import { afterEach, describe, expect, it, vi } from "vitest";

import { search, trackDownload } from "./unsplash/client";
import { photo, searchResponse } from "./unsplash/test-fixtures";

const stubFetch = (implementation: typeof fetch) => {
  const fetcher = vi.fn<typeof fetch>(implementation);
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};

/**
 * A fetch that never settles on its own and rejects like the platform once its signal aborts.
 */
const pendingFetch: typeof fetch = (_, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("search", () => {
  it("calls the proxy with snake_case params and the caller's signal", async () => {
    const data = searchResponse([photo("a")]);
    const fetcher = stubFetch(async () => Response.json(data));
    const controller = new AbortController();

    const result = await search(
      { query: "red cars", page: 2, perPage: 30, orientation: "portrait", contentFilter: "high" },
      { signal: controller.signal }
    );

    expect(result).toEqual({ ok: true, data });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/unsplash/search?query=red+cars&page=2&per_page=30&orientation=portrait&content_filter=high",
      expect.objectContaining({ signal: controller.signal })
    );
  });

  it("rejects with an AbortError when aborted mid-request", async () => {
    stubFetch(pendingFetch);
    const controller = new AbortController();

    const pending = search({ query: "cats" }, { signal: controller.signal });
    controller.abort();

    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });

  it("rejects when aborted while the body is read", async () => {
    const controller = new AbortController();
    stubFetch(async () => {
      controller.abort();
      return Response.json(searchResponse([]));
    });

    await expect(search({ query: "cats" }, { signal: controller.signal })).rejects.toMatchObject({
      name: "AbortError"
    });
  });

  it("returns the proxy's typed error", async () => {
    stubFetch(async () =>
      Response.json({ error: { code: "rate_limited", message: "Slow down.", retryAfter: 60 } }, { status: 429 })
    );

    expect(await search({ query: "cats" })).toEqual({
      ok: false,
      error: { code: "rate_limited", message: "Slow down.", retryAfter: 60 }
    });
  });

  it.each([
    [429, "rate_limited"],
    [502, "upstream_error"],
    [404, "invalid_request"]
  ])("falls back on HTTP %i without a JSON error to %s", async (status, code) => {
    stubFetch(async () => new Response("<html></html>", { status }));

    expect(await search({ query: "cats" })).toMatchObject({ ok: false, error: { code } });
  });

  it("reports a network failure", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });

    expect(await search({ query: "cats" })).toMatchObject({ ok: false, error: { code: "network" } });
  });

  it("rejects a malformed success body", async () => {
    stubFetch(async () => Response.json({ results: "nope" }));

    expect(await search({ query: "cats" })).toMatchObject({ ok: false, error: { code: "upstream_error" } });
  });
});

describe("trackDownload", () => {
  const location = photo("a").downloadLocation;

  it("posts the download location with keepalive", async () => {
    const fetcher = stubFetch(async () => new Response(null, { status: 204 }));

    await trackDownload(location);

    expect(fetcher).toHaveBeenCalledWith(
      "/api/unsplash/track",
      expect.objectContaining({ method: "POST", keepalive: true, body: JSON.stringify({ downloadLocation: location }) })
    );
  });

  it("logs instead of rejecting when the network fails", async () => {
    stubFetch(async () => {
      throw new TypeError("Failed to fetch");
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(trackDownload(location)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
  });

  it("logs the proxy's error message", async () => {
    stubFetch(async () =>
      Response.json({ error: { code: "misconfigured", message: "Not configured." } }, { status: 500 })
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await trackDownload(location);

    expect(warn).toHaveBeenCalledWith("Unsplash download tracking failed: Not configured.");
  });
});
