import { isRecord, readJson } from "./json";
import {
  COLORS,
  CONTENT_FILTERS,
  ORIENTATIONS,
  type ApiError,
  type ApiErrorCode,
  type ApiResult,
  type RateLimit,
  type SearchParams,
  type SearchResponse,
  type UnsplashPhoto,
  type UnsplashPick,
  type UnsplashUrls
} from "./types";

const API_ORIGIN = "https://api.unsplash.com";
const API_HOST = "api.unsplash.com";
const UNSPLASH_HOME = "https://unsplash.com/";
const UPSTREAM_TIMEOUT_MS = 8_000;
const MAX_QUERY_LENGTH = 100;
const MAX_PAGE = 1_000;
const MAX_PER_PAGE = 30;
const DEFAULT_PER_PAGE = 10;
const MAX_URL_LENGTH = 2_048;
const FALLBACK_COLOR = "#e5e5e5";
const APP_NAME = /^[a-z0-9][a-z0-9._-]*$/;
const DOWNLOAD_PATH = /^\/photos\/[A-Za-z0-9_-]+\/download$/;
const HEX_COLOR = /^#(?:[0-9a-f]{3}){1,2}$/i;
const DIGITS = /^\d{1,9}$/;

const STATUS: Record<ApiErrorCode, number> = {
  invalid_request: 400,
  misconfigured: 500,
  unauthorized: 502,
  forbidden: 502,
  not_found: 404,
  rate_limited: 429,
  timeout: 504,
  upstream_error: 502,
  network: 502
};

export type UnsplashConfig = { accessKey: string; appName: string };

export type ValidSearchParams = SearchParams & { page: number; perPage: number };

const apiError = (code: ApiErrorCode, message: string, retryAfter?: number): ApiError =>
  retryAfter === undefined ? { code, message } : { code, message, retryAfter };

const failure = (code: ApiErrorCode, message: string): { ok: false; error: ApiError } => ({
  ok: false,
  error: apiError(code, message)
});

const isUnknownArray = (value: unknown): value is unknown[] => Array.isArray(value);

const isOneOf = <T extends string>(value: string, choices: readonly T[]): value is T =>
  (choices as readonly string[]).includes(value);

const readString = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

const readCount = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

const readDimension = (value: unknown): number | null => {
  const count = readCount(value);
  return count === null || count === 0 ? null : count;
};

const readColor = (value: unknown): string =>
  typeof value === "string" && HEX_COLOR.test(value) ? value : FALLBACK_COLOR;

/**
 * Accepts only http(s) URLs on unsplash.com or its subdomains and upgrades them to https, so API strings never reach
 * an `href` or `src` with another scheme or host.
 */
const readUnsplashUrl = (value: unknown): string | null => {
  const url = typeof value === "string" ? URL.parse(value.trim()) : null;
  const trusted =
    url !== null &&
    (url.protocol === "https:" || url.protocol === "http:") &&
    (url.hostname === "unsplash.com" || url.hostname.endsWith(".unsplash.com")) &&
    url.username === "" &&
    url.password === "";
  if (!trusted) return null;
  url.protocol = "https:";
  return url.href;
};

const readUrls = (value: unknown): UnsplashUrls | null => {
  if (!isRecord(value)) return null;
  const raw = readUnsplashUrl(value.raw);
  const full = readUnsplashUrl(value.full);
  const regular = readUnsplashUrl(value.regular);
  const small = readUnsplashUrl(value.small);
  const thumb = readUnsplashUrl(value.thumb);
  return raw && full && regular && small && thumb ? { raw, full, regular, small, thumb } : null;
};

const readHeaderCount = (headers: Headers, name: string): number | null => {
  const value = headers.get(name)?.trim() ?? "";
  return DIGITS.test(value) ? Number(value) : null;
};

/**
 * Reads `Retry-After` as delay-seconds or an HTTP date, returning whole seconds.
 */
const readRetryAfter = (headers: Headers): number | undefined => {
  const value = headers.get("retry-after")?.trim() ?? "";
  if (DIGITS.test(value)) return Number(value);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - Date.now()) / 1000));
};

const readQuery = (value: string | null): ApiResult<string> => {
  const query = value?.trim() ?? "";
  return query.length >= 1 && query.length <= MAX_QUERY_LENGTH
    ? { ok: true, data: query }
    : failure("invalid_request", `query must be 1-${MAX_QUERY_LENGTH} characters.`);
};

const readBoundedInt = (name: string, value: string | null, fallback: number, max: number): ApiResult<number> => {
  if (value === null || value === "") return { ok: true, data: fallback };
  return DIGITS.test(value)
    ? { ok: true, data: Math.min(Math.max(Number(value), 1), max) }
    : failure("invalid_request", `${name} must be a whole number.`);
};

const readChoice = <T extends string>(
  name: string,
  value: string | null,
  choices: readonly T[]
): ApiResult<T | undefined> => {
  if (value === null || value === "") return { ok: true, data: undefined };
  return isOneOf(value, choices)
    ? { ok: true, data: value }
    : failure("invalid_request", `${name} must be one of: ${choices.join(", ")}.`);
};

/**
 * Reads the server-only configuration. The access key never leaves this module except in the upstream
 * `Authorization` header.
 */
export const readConfig = (
  env: Readonly<Record<string, string | undefined>> = typeof process !== "undefined" ? process.env : {}
): ApiResult<UnsplashConfig> => {
  const accessKey = env.UNSPLASH_ACCESS_KEY?.trim();
  const appName = env.UNSPLASH_APP_NAME?.trim();
  if (!accessKey) {
    return failure("misconfigured", "Photo search is not configured: UNSPLASH_ACCESS_KEY is not set on the server.");
  }
  if (!appName || !APP_NAME.test(appName) || appName.includes("unsplash")) {
    return failure(
      "misconfigured",
      'Photo search is not configured: UNSPLASH_APP_NAME must be a lowercase app name without "unsplash".'
    );
  }
  return { ok: true, data: { accessKey, appName } };
};

/**
 * Appends `utm_source` and `utm_medium=referral`, joining with `&` when the URL already has a query.
 */
export const withUtm = (href: string, appName: string): string => {
  const url = new URL(href);
  const utm = `utm_source=${encodeURIComponent(appName)}&utm_medium=referral`;
  url.search = url.search ? `${url.search}&${utm}` : utm;
  return url.href;
};

/**
 * Builds the "Photo by NAME on Unsplash" data from the photographer's raw profile URL.
 */
export const buildAttribution = (
  photographer: { name: string; username: string; profileUrl: string },
  appName: string
): Pick<UnsplashPick, "author" | "unsplashUrl"> => ({
  author: {
    name: photographer.name,
    username: photographer.username,
    profileUrl: withUtm(photographer.profileUrl, appName)
  },
  unsplashUrl: withUtm(UNSPLASH_HOME, appName)
});

/**
 * SSRF guard for the download trigger: only `https://api.unsplash.com/photos/:id/download`, with its query params
 * (such as `ixid`) kept, as Unsplash requires.
 */
export const parseDownloadLocation = (value: unknown): URL | null => {
  if (typeof value !== "string" || value.length > MAX_URL_LENGTH) return null;
  const url = URL.parse(value);
  const trusted =
    url !== null &&
    url.protocol === "https:" &&
    url.host === API_HOST &&
    url.username === "" &&
    url.password === "" &&
    DOWNLOAD_PATH.test(url.pathname);
  if (!trusted) return null;
  url.hash = "";
  return url;
};

/**
 * Narrows one raw Unsplash photo. Returns `null` when a field the picker needs is missing or untrusted.
 */
export const mapPhoto = (value: unknown, appName: string): UnsplashPhoto | null => {
  if (!isRecord(value)) return null;
  const { links, user } = value;
  if (!isRecord(links) || !isRecord(user) || !isRecord(user.links)) return null;

  const id = readString(value.id);
  const username = readString(user.username);
  const name = readString(user.name) ?? username;
  const profileUrl = readUnsplashUrl(user.links.html);
  const pageUrl = readUnsplashUrl(links.html);
  const urls = readUrls(value.urls);
  const width = readDimension(value.width);
  const height = readDimension(value.height);
  const downloadLocation = parseDownloadLocation(links.download_location);
  if (!id || !username || !name || !profileUrl || !pageUrl || !urls || !width || !height || !downloadLocation) {
    return null;
  }

  return {
    id,
    urls,
    width,
    height,
    color: readColor(value.color),
    blurHash: readString(value.blur_hash),
    alt: readString(value.alt_description) ?? readString(value.description) ?? `Photo by ${name}`,
    pageUrl: withUtm(pageUrl, appName),
    ...buildAttribution({ name, username, profileUrl }, appName),
    downloadLocation: downloadLocation.href
  };
};

export const mapSearchResponse = (
  body: unknown,
  page: number,
  rateLimit: RateLimit,
  appName: string
): SearchResponse | null => {
  if (!isRecord(body) || !isUnknownArray(body.results)) return null;
  const total = readCount(body.total);
  const totalPages = readCount(body.total_pages);
  if (total === null || totalPages === null) return null;
  return {
    total,
    totalPages: Math.min(totalPages, MAX_PAGE),
    page,
    rateLimit,
    results: body.results.flatMap((item): UnsplashPhoto | UnsplashPhoto[] => mapPhoto(item, appName) ?? [])
  };
};

export const readRateLimit = (headers: Headers): RateLimit => ({
  remaining: readHeaderCount(headers, "x-ratelimit-remaining"),
  limit: readHeaderCount(headers, "x-ratelimit-limit")
});

export const parseSearchParams = (input: URLSearchParams): ApiResult<ValidSearchParams> => {
  const query = readQuery(input.get("query"));
  if ("error" in query) return query;
  const page = readBoundedInt("page", input.get("page"), 1, MAX_PAGE);
  if ("error" in page) return page;
  const perPage = readBoundedInt("per_page", input.get("per_page"), DEFAULT_PER_PAGE, MAX_PER_PAGE);
  if ("error" in perPage) return perPage;
  const orientation = readChoice("orientation", input.get("orientation"), ORIENTATIONS);
  if ("error" in orientation) return orientation;
  const color = readChoice("color", input.get("color"), COLORS);
  if ("error" in color) return color;
  const contentFilter = readChoice("content_filter", input.get("content_filter"), CONTENT_FILTERS);
  if ("error" in contentFilter) return contentFilter;

  return {
    ok: true,
    data: {
      query: query.data,
      page: page.data,
      perPage: perPage.data,
      orientation: orientation.data,
      color: color.data,
      contentFilter: contentFilter.data
    }
  };
};

export const buildSearchUrl = (params: ValidSearchParams): URL => {
  const url = new URL("/search/photos", API_ORIGIN);
  url.searchParams.set("query", params.query);
  url.searchParams.set("page", String(params.page));
  url.searchParams.set("per_page", String(params.perPage));
  if (params.orientation) url.searchParams.set("orientation", params.orientation);
  if (params.color) url.searchParams.set("color", params.color);
  if (params.contentFilter) url.searchParams.set("content_filter", params.contentFilter);
  return url;
};

export const parseTrackRequest = async (request: Request): Promise<ApiResult<URL>> => {
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return failure("invalid_request", "Send the download location as JSON.");
  }
  const body = await readJson(request);
  const location = parseDownloadLocation(isRecord(body) ? body.downloadLocation : null);
  return location
    ? { ok: true, data: location }
    : failure("invalid_request", "downloadLocation must be an https://api.unsplash.com/photos/:id/download URL.");
};

/**
 * Maps a non-2xx Unsplash response to an `ApiError` without forwarding its body.
 */
export const toUpstreamError = (response: Response): ApiError => {
  const { status, headers } = response;
  // UNVERIFIED: Unsplash documents no 429; an exhausted hourly quota is reported to return 403 "Rate Limit Exceeded",
  // so a 403 that also reports zero remaining requests counts as rate limiting.
  if (status === 429 || (status === 403 && readRateLimit(headers).remaining === 0)) {
    return apiError("rate_limited", "Photo search has reached its hourly Unsplash limit.", readRetryAfter(headers));
  }
  if (status === 401) return apiError("unauthorized", "Unsplash rejected this site's access key.");
  if (status === 403) return apiError("forbidden", "This site's Unsplash access key lacks permission.");
  if (status === 404) return apiError("not_found", "Unsplash could not find that photo.");
  return apiError("upstream_error", "Unsplash is having trouble right now.");
};

/**
 * Releases an unread response body so the upstream connection can be reused.
 */
export const discardBody = async (response: Response): Promise<void> => {
  await response.body?.cancel().catch((): undefined => undefined);
};

/**
 * Signed, time-limited request to the Unsplash JSON API.
 */
export const fetchUnsplash = async (
  fetcher: typeof fetch,
  url: URL,
  accessKey: string
): Promise<ApiResult<Response>> => {
  try {
    const response = await fetcher(url, {
      headers: { Authorization: `Client-ID ${accessKey}`, "Accept-Version": "v1" },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
    });
    if (response.ok) return { ok: true, data: response };
    const error = toUpstreamError(response);
    await discardBody(response);
    return { ok: false, error };
  } catch (cause) {
    return cause instanceof Error && cause.name === "TimeoutError"
      ? failure("timeout", "Unsplash took too long to respond.")
      : failure("upstream_error", "Unsplash is having trouble right now.");
  }
};

export const errorResponse = (error: ApiError): Response =>
  Response.json(
    { error },
    {
      status: STATUS[error.code],
      headers: {
        "cache-control": "no-store",
        ...(error.retryAfter === undefined ? {} : { "retry-after": String(error.retryAfter) })
      }
    }
  );
