import { env } from "$env/dynamic/private";
import {
  discardBody,
  errorResponse,
  fetchUnsplash,
  parseTrackRequest,
  readConfig
} from "@mateothegreat/unsplash-picker/unsplash/server";

import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, fetch }) => {
  const config = readConfig(env);
  if ("error" in config) return errorResponse(config.error);
  const location = await parseTrackRequest(request);
  if ("error" in location) return errorResponse(location.error);

  const upstream = await fetchUnsplash(fetch, location.data, config.data.accessKey);
  if ("error" in upstream) return errorResponse(upstream.error);
  await discardBody(upstream.data);

  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
};
