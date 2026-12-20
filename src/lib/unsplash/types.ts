export const ORIENTATIONS = ["landscape", "portrait", "squarish"] as const;

export const COLORS = [
  "black_and_white",
  "black",
  "white",
  "yellow",
  "orange",
  "red",
  "purple",
  "magenta",
  "green",
  "teal",
  "blue"
] as const;

export const CONTENT_FILTERS = ["low", "high"] as const;

export const API_ERROR_CODES = [
  "invalid_request",
  "misconfigured",
  "unauthorized",
  "forbidden",
  "not_found",
  "rate_limited",
  "timeout",
  "upstream_error",
  "network"
] as const;

export type Orientation = (typeof ORIENTATIONS)[number];
export type Color = (typeof COLORS)[number];
export type ContentFilter = (typeof CONTENT_FILTERS)[number];
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/**
 * Query accepted by `GET /api/unsplash/search`. The proxy clamps `page` to 1-1000 and `perPage` to 1-30.
 */
export type SearchParams = {
  query: string;
  page?: number;
  perPage?: number;
  orientation?: Orientation;
  color?: Color;
  contentFilter?: ContentFilter;
};

/**
 * Hotlinkable image URLs exactly as Unsplash returned them, including their `ixid` query param.
 */
export type UnsplashUrls = {
  raw: string;
  full: string;
  regular: string;
  small: string;
  thumb: string;
};

/**
 * The value `pickUnsplashImage()` resolves with. Every link already carries the app's utm params.
 */
export type UnsplashPick = {
  id: string;
  urls: UnsplashUrls;
  width: number;
  height: number;
  color: string;
  blurHash: string | null;
  alt: string;
  pageUrl: string;
  author: { name: string; username: string; profileUrl: string };
  unsplashUrl: string;
};

/**
 * A search result. `downloadLocation` is the photo's `links.download_location`, query params included, which the
 * picker sends to the track proxy when the user confirms the photo.
 */
export type UnsplashPhoto = UnsplashPick & { downloadLocation: string };

export type RateLimit = { remaining: number | null; limit: number | null };

export type SearchResponse = {
  total: number;
  totalPages: number;
  page: number;
  rateLimit: RateLimit;
  results: UnsplashPhoto[];
};

/**
 * `retryAfter` is in seconds.
 */
export type ApiError = { code: ApiErrorCode; message: string; retryAfter?: number };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
