// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IXID } from "@mateothegreat/unsplash-picker/unsplash/test-fixtures";

import { POST } from "./+server";

const env = vi.hoisted((): Record<string, string | undefined> => ({}));

vi.mock("$env/dynamic/private", () => ({ env }));

const KEY = "secret-access-key";
const LOCATION = `https://api.unsplash.com/photos/abc/download?ixid=${IXID}`;

const call = (body: string, fetcher: typeof fetch, contentType = "application/json") =>
  POST({
    request: new Request("http://localhost/api/unsplash/track", {
      method: "POST",
      headers: { "content-type": contentType },
      body
    }),
    fetch: fetcher
  } as unknown as Parameters<typeof POST>[0]);

const upstreamOk = () => vi.fn<typeof fetch>(async () => Response.json({ url: "https://images.unsplash.com/x" }));

beforeEach(() => {
  env.UNSPLASH_ACCESS_KEY = KEY;
  env.UNSPLASH_APP_NAME = "testapp";
});

describe("POST /api/unsplash/track", () => {
  it("triggers the download endpoint once, keeping ixid", async () => {
    const fetcher = upstreamOk();

    const response = await call(JSON.stringify({ downloadLocation: LOCATION }), fetcher);

    expect(response.status).toBe(204);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(
      expect.objectContaining({ href: LOCATION }),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `Client-ID ${KEY}` }) })
    );
  });

  it.each([
    "https://evil.test/photos/abc/download",
    "https://api.unsplash.com.evil.test/photos/abc/download",
    "https://api.unsplash.com@evil.test/photos/abc/download",
    "http://api.unsplash.com/photos/abc/download",
    "https://api.unsplash.com/photos/abc/download/../../../me",
    "https://api.unsplash.com/me",
    "http://169.254.169.254/latest/meta-data/"
  ])("rejects %j with 400 without fetching", async (downloadLocation) => {
    const fetcher = upstreamOk();

    const response = await call(JSON.stringify({ downloadLocation }), fetcher);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "invalid_request" } });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ["malformed JSON", "{", "application/json"],
    ["a missing downloadLocation", "{}", "application/json"],
    ["a non-JSON content type", `downloadLocation=${LOCATION}`, "application/x-www-form-urlencoded"]
  ])("rejects %s with 400", async (_, body, contentType) => {
    const fetcher = upstreamOk();

    const response = await call(body, fetcher, contentType);

    expect(response.status).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns 500 misconfigured when the access key is missing", async () => {
    delete env.UNSPLASH_ACCESS_KEY;
    const fetcher = upstreamOk();

    const response = await call(JSON.stringify({ downloadLocation: LOCATION }), fetcher);

    expect(response.status).toBe(500);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("maps an upstream 404", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => new Response("Not found", { status: 404 }));

    const response = await call(JSON.stringify({ downloadLocation: LOCATION }), fetcher);

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });
});
