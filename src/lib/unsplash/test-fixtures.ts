import type { SearchResponse, UnsplashPhoto } from "./types";

export const IXID = "M3wxMjA3fDB8MXxzZWFyY2h8MXx8bW91bnRhaW5zfGVufDB8fHx8MTcwMDAwMDAwMHww";

const imageUrl = (id: string, size: string): string =>
  `https://images.unsplash.com/photo-${id}?ixid=${IXID}&ixlib=rb-4.0.3&${size}`;

/**
 * A photo as the Unsplash API returns it.
 */
export const rawPhoto = (id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id,
  width: 4000,
  height: 3000,
  color: "#60544d",
  blur_hash: "LoC%a7IoIVxZ_NM|M{s:%hRjWAo0",
  description: "A mountain at dusk",
  alt_description: "snow-covered mountain under a blue sky",
  urls: {
    raw: imageUrl(id, "fm=jpg"),
    full: imageUrl(id, "q=85&fm=jpg"),
    regular: imageUrl(id, "q=80&w=1080"),
    small: imageUrl(id, "q=80&w=400"),
    thumb: imageUrl(id, "q=80&w=200")
  },
  links: {
    self: `https://api.unsplash.com/photos/${id}`,
    html: `https://unsplash.com/photos/${id}`,
    download: `https://unsplash.com/photos/${id}/download`,
    download_location: `https://api.unsplash.com/photos/${id}/download?ixid=${IXID}`
  },
  user: {
    id: "user-1",
    username: "jane",
    name: "Jane Doe",
    links: { self: "https://api.unsplash.com/users/jane", html: "https://unsplash.com/@jane" }
  },
  ...overrides
});

/**
 * A photo as the search proxy returns it, for an app named `testapp`.
 */
export const photo = (id: string): UnsplashPhoto => ({
  id,
  urls: {
    raw: imageUrl(id, "fm=jpg"),
    full: imageUrl(id, "q=85&fm=jpg"),
    regular: imageUrl(id, "q=80&w=1080"),
    small: imageUrl(id, "q=80&w=400"),
    thumb: imageUrl(id, "q=80&w=200")
  },
  width: 4000,
  height: 3000,
  color: "#60544d",
  blurHash: "LoC%a7IoIVxZ_NM|M{s:%hRjWAo0",
  alt: `Photo ${id}`,
  pageUrl: `https://unsplash.com/photos/${id}?utm_source=testapp&utm_medium=referral`,
  author: {
    name: "Jane Doe",
    username: "jane",
    profileUrl: "https://unsplash.com/@jane?utm_source=testapp&utm_medium=referral"
  },
  unsplashUrl: "https://unsplash.com/?utm_source=testapp&utm_medium=referral",
  downloadLocation: `https://api.unsplash.com/photos/${id}/download?ixid=${IXID}`
});

export const searchResponse = (results: UnsplashPhoto[], page = 1, totalPages = 1): SearchResponse => ({
  total: totalPages * 30,
  totalPages,
  page,
  rateLimit: { remaining: 49, limit: 50 },
  results
});
