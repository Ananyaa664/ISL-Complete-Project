import { apiRequest } from "./client.js";

export async function fetchHealthStatus(signal) {
  return apiRequest("/health", { method: "GET", signal });
}
