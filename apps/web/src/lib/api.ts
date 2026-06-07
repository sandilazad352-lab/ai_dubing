import axios, { AxiosError, AxiosInstance } from "axios";
import { useAuthStore } from "./stores/auth";
import type { ApiError } from "@avd/shared-types";

const baseURL = (import.meta.env.VITE_API_URL as string | undefined) ?? "http://localhost:4000/api/v1";

export const api: AxiosInstance = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.set("Authorization", `Bearer ${token}`);
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err: AxiosError<{ error?: { code: string; message: string } }>) => {
    if (err.response?.status === 401) {
      const refreshed = await useAuthStore.getState().refresh();
      if (refreshed && err.config) {
        const token = useAuthStore.getState().accessToken;
        if (token) {
          err.config.headers.set("Authorization", `Bearer ${token}`);
          return api.request(err.config);
        }
      }
      useAuthStore.getState().clear();
    }
    const apiError: ApiError = err.response?.data?.error
      ? new (class extends Error {
          status = err.response?.status ?? 0;
          code = err.response?.data?.error?.code ?? "unknown";
          details = undefined;
        })()
      : (err as unknown as ApiError);
    return Promise.reject(apiError);
  },
);

export function unwrapError(err: unknown): string {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as { error?: { message?: string } })?.error?.message ?? err.message;
  }
  return err instanceof Error ? err.message : "Unknown error";
}
