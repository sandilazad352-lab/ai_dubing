import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api } from "../lib/api";
import type { AuthResponse, UserSummary } from "@avd/shared-types";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserSummary | null;
  loading: boolean;
  setSession: (data: AuthResponse) => void;
  clear: () => void;
  refresh: () => Promise<boolean>;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      loading: false,
      setSession: (data) => set({ accessToken: data.tokens.accessToken, refreshToken: data.tokens.refreshToken, user: data.user }),
      clear: () => set({ accessToken: null, refreshToken: null, user: null }),
      refresh: async () => {
        const { refreshToken } = get();
        if (!refreshToken) return false;
        try {
          const res = await api.post<{ tokens: { accessToken: string; refreshToken: string } }>("/auth/refresh", { refreshToken });
          set({ accessToken: res.data.tokens.accessToken, refreshToken: res.data.tokens.refreshToken });
          return true;
        } catch {
          return false;
        }
      },
    }),
    { name: "avd.auth.v1" },
  ),
);
