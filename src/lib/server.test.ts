// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildAttribution,
  buildSearchUrl,
  errorResponse,
  fetchUnsplash,
  mapPhoto,
  mapSearchResponse,
  parseDownloadLocation,
  parseSearchParams,
  readConfig,
  toUpstreamError,
  withUtm
} from "./unsplash/server";
import { IXID, rawPhoto } from "./unsplash/test-fixtures";

const env: Record<string, string | undefined> = {};

const APP = "testapp";
const RATE_LIMIT = { remaining: 10, limit: 50 };

afterEach(() => {
  delete env.UNSPLASH_ACCESS_KEY;
  delete env.UNSPLASH_APP_NAME;
});

describe("withUtm", () => {
  it("adds utm params to a URL without a query", () => {
    expect(withUtm("https://unsplash.com/@jane", APP)).toBe(
      "https://unsplash.com/@jane?utm_source=testapp&utm_medium=referral"
    );
  });

  it("appends utm params with & when a query exists", () => {
    expect(withUtm("https://unsplash.com/photos/a?ixid=abc", APP)).toBe(
      "https://unsplash.com/photos/a?ixid=abc&utm_source=testapp&utm_medium=referral"
    );
  });
});

describe("buildAttribution", () => {
  it("links the photographer and Unsplash with utm params", () => {
    expect(buildAttribution({ name: "Jane", username: "jane", profileUrl: "https://unsplash.com/@jane" }, APP)).toEqual(
      {
        author: {
          name: "Jane",
          username: "jane",
          profileUrl: "https://unsplash.com/@jane?utm_source=testapp&utm_medium=referral"
        },
        unsplashUrl: "https://unsplash.com/?utm_source=testapp&utm_medium=referral"
      }
    );
  });
});

describe("mapPhoto", () => {
  it("maps an API photo, keeping image URLs untouched and adding utm params to links", () => {
    const raw = rawPhoto("abc");

    expect(mapPhoto(raw, APP)).toEqual({
      id: "abc",
      urls: (raw as { urls: unknown }).urls,
      width: 4000,
      height: 3000,
      color: "#60544d",
      blurHash: "LoC%a7IoIVxZ_NM|M{s:%hRjWAo0",
      alt: "snow-covered mountain under a blue sky",
      pageUrl: "https://unsplash.com/photos/abc?utm_source=testapp&utm_medium=referral",
      author: {
        name: "Jane Doe",
        username: "jane",
        profileUrl: "https://unsplash.com/@jane?utm_source=testapp&utm_medium=referral"
      },
      unsplashUrl: "https://unsplash.com/?utm_source=testapp&utm_medium=referral",
      downloadLocation: `https://api.unsplash.com/photos/abc/download?ixid=${IXID}`
    });
  });

  it("falls back for alt text, color, blur hash, and author name", () => {
    const raw = rawPhoto("abc", {
      alt_description: null,
      description: "  ",
      color: "red; background: url(x)",
      blur_hash: null,
      user: { username: "jane", name: null, links: { html: "https://unsplash.com/@jane" } }
    });

    expect(mapPhoto(raw, APP)).toMatchObject({
      alt: "Photo by jane",
      color: "#e5e5e5",
      blurHash: null,
      author: { name: "jane", username: "jane" }
    });
  });

  it.each([
    ["a missing id", { id: undefined }],
    ["a non-https image scheme", { urls: { ...(rawPhoto("abc").urls as object), small: "javascript:alert(1)" } }],
    ["an image on another host", { urls: { ...(rawPhoto("abc").urls as object), small: "https://evil.test/a.jpg" } }],
    ["a missing width", { width: 0 }],
    [
      "an untrusted download location",
      { links: { html: "https://unsplash.com/photos/abc", download_location: "https://evil.test/" } }
    ],
    ["a missing user", { user: null }]
  ])("drops a photo with %s", (_, overrides) => {
    expect(mapPhoto(rawPhoto("abc", overrides), APP)).toBeNull();
  });
});

describe("mapSearchResponse", () => {
  it("maps valid photos, drops malformed ones, and caps total pages", () => {
    const body = { total: 50_000, total_pages: 5_000, results: [rawPhoto("a"), { id: "broken" }, rawPhoto("b")] };

    const result = mapSearchResponse(body, 2, RATE_LIMIT, APP);

    expect(result).toMatchObject({ total: 50_000, totalPages: 1_000, page: 2, rateLimit: RATE_LIMIT });
    expect(result?.results.map((item) => item.id)).toEqual(["a", "b"]);
  });

  it.each([null, "nope", { total: 1, total_pages: 1 }, { total: -1, total_pages: 1, results: [] }])(
    "rejects a malformed body: %j",
    (body) => {
      expect(mapSearchResponse(body, 1, RATE_LIMIT, APP)).toBeNull();
    }
  );
});

describe("parseSearchParams", () => {
  const parse = (query: string) => parseSearchParams(new URLSearchParams(query));

  it("trims the query and applies defaults", () => {
    expect(parse("query=%20%20cats%20")).toEqual({
      ok: true,
      data: { query: "cats", page: 1, perPage: 10, orientation: undefined, color: undefined, contentFilter: undefined }
    });
  });

  it("passes whitelisted filters through", () => {
    expect(parse("query=cats&orientation=portrait&color=black_and_white&content_filter=high")).toMatchObject({
      ok: true,
      data: { orientation: "portrait", color: "black_and_white", contentFilter: "high" }
    });
  });

  it.each([
    ["page=0", { page: 1 }],
    ["page=99999", { page: 1_000 }],
    ["per_page=0", { perPage: 1 }],
    ["per_page=31", { perPage: 30 }],
    ["per_page=30", { perPage: 30 }]
  ])("clamps %s", (extra, expected) => {
    expect(parse(`query=cats&${extra}`)).toMatchObject({ ok: true, data: expected });
  });

  it.each([
    "",
    "query=",
    "query=%20%20%20",
    `query=${"a".repeat(101)}`,
    "query=cats&page=abc",
    "query=cats&page=-1",
    "query=cats&page=1.5",
    "query=cats&per_page=1e3",
    "query=cats&orientation=diagonal",
    "query=cats&color=pink",
    "query=cats&content_filter=none"
  ])("rejects %j as invalid_request", (query) => {
    expect(parse(query)).toMatchObject({ ok: false, error: { code: "invalid_request" } });
  });

  it("accepts a 100 character query", () => {
    expect(parse(`query=${"a".repeat(100)}`)).toMatchObject({ ok: true });
  });
});

describe("buildSearchUrl", () => {
  it("targets the Unsplash search endpoint with snake_case params", () => {
    const url = buildSearchUrl({ query: "red cars", page: 2, perPage: 30, orientation: "landscape" });

    expect(url.href).toBe(
      "https://api.unsplash.com/search/photos?query=red+cars&page=2&per_page=30&orientation=landscape"
    );
  });
});

describe("parseDownloadLocation (SSRF guard)", () => {
  it("accepts a photo download URL and keeps its query", () => {
    const url = parseDownloadLocation(`https://api.unsplash.com/photos/Ab-c_1/download?ixid=${IXID}#frag`);

    expect(url?.href).toBe(`https://api.unsplash.com/photos/Ab-c_1/download?ixid=${IXID}`);
  });

  it.each([
    "http://api.unsplash.com/photos/abc/download",
    "https://evil.test/photos/abc/download",
    "https://api.unsplash.com.evil.test/photos/abc/download",
    "https://api.unsplash.com@evil.test/photos/abc/download",
    "https://user:pass@api.unsplash.com/photos/abc/download",
    "https://api.unsplash.com:8443/photos/abc/download",
    "https://unsplash.com/photos/abc/download",
    "https://api.unsplash.com/photos/abc",
    "https://api.unsplash.com/photos/abc/download/",
    "https://api.unsplash.com/photos/abc/download/extra",
    "https://api.unsplash.com/photos/abc/../../me",
    "https://api.unsplash.com/photos/a%2Fb/download",
    "https://api.unsplash.com/users/abc/download",
    "file:///etc/passwd",
    "/photos/abc/download",
    `https://api.unsplash.com/photos/abc/download?pad=${"a".repeat(2_048)}`,
    42,
    null
  ])("rejects %j", (value) => {
    expect(parseDownloadLocation(value)).toBeNull();
  });
});

describe("readConfig", () => {
  it("reports a missing access key without leaking anything", () => {
    env.UNSPLASH_APP_NAME = APP;

    expect(readConfig(env)).toMatchObject({ ok: false, error: { code: "misconfigured" } });
  });

  it.each(["", "My App", "myunsplashapp", "-app", ".app", "acme/blog"])("rejects the app name %j", (name) => {
    env.UNSPLASH_ACCESS_KEY = "secret-key";
    env.UNSPLASH_APP_NAME = name;

    const result = readConfig(env);

    expect(result).toMatchObject({ ok: false, error: { code: "misconfigured" } });
    expect(JSON.stringify(result)).not.toContain("secret-key");
  });

  it.each(["my_app-2", "acme.co"])("returns the trimmed configuration for the app name %j", (name) => {
    env.UNSPLASH_ACCESS_KEY = " secret-key ";
    env.UNSPLASH_APP_NAME = ` ${name} `;

    expect(readConfig(env)).toEqual({ ok: true, data: { accessKey: "secret-key", appName: name } });
  });
});

describe("toUpstreamError", () => {
  const upstream = (status: number, headers: Record<string, string> = {}) =>
    toUpstreamError(new Response(null, { status, headers }));

  it.each([
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [400, "upstream_error"],
    [500, "upstream_error"],
    [503, "upstream_error"]
  ])("maps HTTP %i to %s", (status, code) => {
    expect(upstream(status).code).toBe(code);
  });

  it("maps 429 with Retry-After seconds", () => {
    expect(upstream(429, { "retry-after": "120" })).toMatchObject({ code: "rate_limited", retryAfter: 120 });
  });

  it("maps 429 with an HTTP-date Retry-After", () => {
    const date = new Date(Date.now() + 90_000).toUTCString();

    expect(upstream(429, { "retry-after": date }).retryAfter).toBeGreaterThanOrEqual(89);
  });

  it("treats a 403 with no remaining requests as rate limiting", () => {
    expect(upstream(403, { "x-ratelimit-remaining": "0" })).toMatchObject({ code: "rate_limited" });
  });
});

describe("fetchUnsplash", () => {
  const url = new URL("https://api.unsplash.com/search/photos?query=cats");

  it("signs the request and applies a timeout", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({}));

    const result = await fetchUnsplash(fetcher, url, "secret-key");

    expect(result.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledWith(url, {
      headers: { Authorization: "Client-ID secret-key", "Accept-Version": "v1" },
      signal: expect.any(AbortSignal)
    });
  });

  it("maps a timeout", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });

    expect(await fetchUnsplash(fetcher, url, "secret-key")).toMatchObject({ ok: false, error: { code: "timeout" } });
  });

  it("maps a network failure without exposing the cause", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => {
      throw new TypeError("connect ECONNREFUSED secret-host");
    });

    const result = await fetchUnsplash(fetcher, url, "secret-key");

    expect(result).toMatchObject({ ok: false, error: { code: "upstream_error" } });
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});

describe("errorResponse", () => {
  it("sets the status, no-store, and Retry-After", async () => {
    const response = errorResponse({ code: "rate_limited", message: "Slow down.", retryAfter: 30 });

    expect(response.status).toBe(429);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("retry-after")).toBe("30");
    expect(await response.json()).toEqual({ error: { code: "rate_limited", message: "Slow down.", retryAfter: 30 } });
  });

  it("returns 500 for a misconfigured server", () => {
    expect(errorResponse({ code: "misconfigured", message: "Not configured." }).status).toBe(500);
  });
});
