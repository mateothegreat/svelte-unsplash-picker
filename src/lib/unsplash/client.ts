import { isRecord, readJson } from "./json";
import {
  API_ERROR_CODES,
  type ApiError,
  type ApiErrorCode,
  type ApiResult,
  type SearchParams,
  type SearchResponse
} from "./types";

const SEARCH_ENDPOINT = "/api/unsplash/search";
const TRACK_ENDPOINT = "/api/unsplash/track";

const NETWORK_ERROR: ApiError = { code: "network", message: "Couldn't reach photo search. Check your connection." };
const UNEXPECTED_ERROR: ApiError = { code: "upstream_error", message: "Photo search sent an unexpected response." };

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;

const isErrorCode = (value: unknown): value is ApiErrorCode =>
  typeof value === "string" && (API_ERROR_CODES as readonly string[]).includes(value);

const isSearchResponse = (value: unknown): value is SearchResponse =>
  isRecord(value) &&
  isCount(value.total) &&
  isCount(value.totalPages) &&
  isCount(value.page) &&
  isRecord(value.rateLimit) &&
  Array.isArray(value.results);

const fallbackError = (status: number): ApiError => {
  if (status === 429) return { code: "rate_limited", message: "Too many photo searches. Try again shortly." };
  if (status >= 500) return { code: "upstream_error", message: "Photo search is unavailable right now." };
  return { code: "invalid_request", message: `Photo search failed with HTTP ${status}.` };
};

const readApiError = (body: unknown, status: number): ApiError => {
  const error = isRecord(body) ? body.error : null;
  if (!isRecord(error) || !isErrorCode(error.code) || typeof error.message !== "string") return fallbackError(status);
  return isCount(error.retryAfter)
    ? { code: error.code, message: error.message, retryAfter: error.retryAfter }
    : { code: error.code, message: error.message };
};

const toQueryString = (params: SearchParams): string => {
  const query = new URLSearchParams({ query: params.query });
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.perPage !== undefined) query.set("per_page", String(params.perPage));
  if (params.orientation) query.set("orientation", params.orientation);
  if (params.color) query.set("color", params.color);
  if (params.contentFilter) query.set("content_filter", params.contentFilter);
  return query.toString();
};

/**
 * Searches through the server proxy and resolves with a typed result. The only rejection is an abort through `signal`,
 * which rejects with the signal's reason so callers can drop stale responses.
 */
export const search = async (
  params: SearchParams,
  { signal }: { signal?: AbortSignal } = {}
): Promise<ApiResult<SearchResponse>> => {
  const response = await fetch(`${SEARCH_ENDPOINT}?${toQueryString(params)}`, {
    headers: { accept: "application/json" },
    signal
  }).catch((): null => null);
  signal?.throwIfAborted();
  if (!response) return { ok: false, error: NETWORK_ERROR };

  const body = await readJson(response);
  signal?.throwIfAborted();
  if (!response.ok) return { ok: false, error: readApiError(body, response.status) };
  return isSearchResponse(body) ? { ok: true, data: body } : { ok: false, error: UNEXPECTED_ERROR };
};

/**
 * Tells Unsplash, through the server proxy, that a photo was picked. Fire-and-forget: it never rejects and only logs
 * failures, so tracking can't block the pick.
 */
export const trackDownload = async (downloadLocation: string): Promise<void> => {
  const response = await fetch(TRACK_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ downloadLocation }),
    keepalive: true
  }).catch((): null => null);
  if (!response) {
    console.warn("Unsplash download tracking failed: network error.");
    return;
  }
  if (response.ok) return;
  const body = await readJson(response);
  console.warn(`Unsplash download tracking failed: ${readApiError(body, response.status).message}`);
};
