import { env } from "$env/dynamic/private";
import { json } from "@sveltejs/kit";

import { readJson } from "@mateothegreat/unsplash-picker/unsplash/json";
import {
  buildSearchUrl,
  errorResponse,
  fetchUnsplash,
  mapSearchResponse,
  parseSearchParams,
  readConfig,
  readRateLimit
} from "@mateothegreat/unsplash-picker/unsplash/server";

import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ url, fetch }) => {
  const config = readConfig(env);
  if ("error" in config) return errorResponse(config.error);
  const params = parseSearchParams(url.searchParams);
  if ("error" in params) return errorResponse(params.error);

  const upstream = await fetchUnsplash(fetch, buildSearchUrl(params.data), config.data.accessKey);
  if ("error" in upstream) return errorResponse(upstream.error);

  const body = await readJson(upstream.data);
  const result = mapSearchResponse(body, params.data.page, readRateLimit(upstream.data.headers), config.data.appName);
  if (!result) return errorResponse({ code: "upstream_error", message: "Unsplash sent an unexpected response." });

  return json(result, { headers: { "cache-control": "private, max-age=60" } });
};
