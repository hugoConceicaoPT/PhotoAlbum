// Test-only stand-in for "@stackframe/react", aliased in e2e/vite.e2e.config.ts. It lets the browser tests run
// the real application without Stack Auth credentials or network access. It is never part of the app build.
//
// Signed-in state is a flag in localStorage (key below) set by the tests; nothing here is a real token.
import type { ReactNode } from "react";

export const E2E_USER_KEY = "pm.e2e.user";

interface E2eUser {
  id: string;
  displayName: string | null;
  primaryEmail: string | null;
  signOut: () => Promise<void>;
  getAuthJson: () => Promise<{ accessToken: string; refreshToken: string }>;
}

function readUser(): E2eUser | null {
  try {
    const raw = window.localStorage.getItem(E2E_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { id: string; displayName?: string; email?: string };
    return {
      id: parsed.id,
      displayName: parsed.displayName ?? null,
      primaryEmail: parsed.email ?? null,
      signOut: async () => window.localStorage.removeItem(E2E_USER_KEY),
      // Obviously fake placeholder; the mocked API ignores it.
      getAuthJson: async () => ({ accessToken: "e2e-not-a-real-token", refreshToken: "" }),
    };
  } catch {
    return null;
  }
}

export class StackClientApp {
  urls = { signIn: "/login", signUp: "/registar", forgotPassword: "/handler/forgot-password" };
  async getUser() {
    return readUser();
  }
  // No OAuth providers: the Google button stays hidden (the app's default while unknown).
  async getProject() {
    return { config: { oauthProviders: [] as { id: string }[] } };
  }
  async signInWithCredential() {
    return { status: "error", error: { message: "disabled in e2e" } };
  }
  async signUpWithCredential() {
    return { status: "error", error: { message: "disabled in e2e" } };
  }
  async signInWithOAuth() {}
}

export function useUser() {
  return readUser();
}
export function StackProvider({ children }: { app?: unknown; children?: ReactNode }) {
  return children;
}
export function StackTheme({ children }: { children?: ReactNode }) {
  return children;
}
export function StackHandler() {
  return null;
}
