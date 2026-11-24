import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "./api-client";

/** Retry only what might fix itself (server hiccups, network). A 4xx will give the same answer. */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: shouldRetry },
    },
  });
}
