import { apiRequest } from "./client.js";

/**
 * Prepared client helpers for future Flask ISL dictionary endpoints.
 * These endpoints are not implemented on the backend yet.
 */
export async function fetchDictionaryEntries(
  { query, category, letter } = {},
  signal
) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category && category !== "all") params.set("category", category);
  if (letter) params.set("letter", letter);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiRequest(`/dictionary/entries${qs}`, { method: "GET", signal });
}
