// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { rawPhoto } from "@mateothegreat/unsplash-picker/unsplash/test-fixtures";

import { GET } from "./+server";

const env = vi.hoisted((): Record<string, string | undefined> => ({}));

vi.mock("$env/dynamic/private", () => ({ env }));

const KEY = "secret-access-key";

const call = (query: string, fetcher: typeof fetch) =>
  GET({
    url: new URL(`http://localhost/api/unsplash/search?${query}`),
    fetch: fetcher
  } as unknown as Parameters<typeof GET>[0]);

const upstreamBody = { total: 2, total_pages: 1, results: [rawPhoto("a"), rawPhoto("b")] };

const upstreamOk = () =>
  vi.fn<typeof fetch>(async () =>
    Response.json(upstreamBody, { headers: { "x-ratelimit-remaining": "49", "x-ratelimit-limit": "50" } })
  );

beforeEach(() => {
  env.UNSPLASH_ACCESS_KEY = KEY;
  env.UNSPLASH_APP_NAME = "testapp";
});

describe("GET /api/unsplash/search", () => {
  it("proxies a search and returns mapped, cacheable results", async () => {
    const fetcher = upstreamOk();

    const response = await call("query=%20mountains%20&page=2&per_page=50&orientation=landscape", fetcher);
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, max-age=60");
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(
      expect.objectContaining({
        href: "https://api.unsplash.com/search/photos?query=mountains&page=2&per_page=30&orientation=landscape"
      }),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `Client-ID ${KEY}` }) })
    );
    expect(text).not.toContain(KEY);

    const body = JSON.parse(text);
    expect(body).toMatchObject({ total: 2, totalPages: 1, page: 2, rateLimit: { remaining: 49, limit: 50 } });
    expect(body.results).toHaveLength(2);
    expect(body.results[0].author.profileUrl).toBe("https://unsplash.com/@jane?utm_source=testapp&utm_medium=referral");
  });

  it.each(["", "query=", `query=${"x".repeat(101)}`, "query=cats&orientation=diagonal", "query=cats&page=two"])(
    "rejects %j with 400 before calling Unsplash",
    async (query) => {
      const fetcher = upstreamOk();

      const response = await call(query, fetcher);

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: "invalid_request" } });
      expect(fetcher).not.toHaveBeenCalled();
    }
  );

  it("returns 500 misconfigured when the access key is missing", async () => {
    delete env.UNSPLASH_ACCESS_KEY;
    const fetcher = upstreamOk();

    const response = await call("query=cats", fetcher);

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: "misconfigured" } });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("maps upstream rate limiting without leaking the upstream body", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () =>
        new Response("Rate Limit Exceeded for key secret-access-key", { status: 429, headers: { "retry-after": "60" } })
    );

    const response = await call("query=cats", fetcher);
    const text = await response.text();

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(JSON.parse(text)).toMatchObject({ error: { code: "rate_limited", retryAfter: 60 } });
    expect(text).not.toContain("Rate Limit Exceeded");
    expect(text).not.toContain(KEY);
  });

  it("returns 502 when Unsplash sends an unexpected body", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("<html>oops</html>"));

    const response = await call("query=cats", fetcher);

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: "upstream_error" } });
  });
});
