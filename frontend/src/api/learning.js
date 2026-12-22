import { apiRequest } from "./client.js";

/**
 * Prepared client helpers for future Flask ISL learning module endpoints.
 * These endpoints are not implemented on the backend yet.
 */
export async function fetchLearningContent({ category }, signal) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  const query = params.toString() ? `?${params.toString()}` : "";
  return apiRequest(`/learning/lessons${query}`, { method: "GET", signal });
}

export async function evaluatePracticeAttempt(payload, signal) {
  return apiRequest("/learning/evaluate", {
    method: "POST",
    body: payload,
    signal,
  });
}
