import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev-server config used ONLY by Playwright (see playwright.config.ts). It serves the real app sources but
// swaps the Stack Auth SDK for a local stub and points the API at an address that the tests mock, so no
// credentials, tokens or backend are needed. The regular vite.config.ts is untouched.
export const E2E_PORT = 5180;
export const E2E_API_ORIGIN = "http://127.0.0.1:5999";

export default defineConfig({
  root: fileURLToPath(new URL("..", import.meta.url)),
  plugins: [react()],
  resolve: {
    alias: {
      "@stackframe/react": fileURLToPath(new URL("./support/stackframe-react.stub.ts", import.meta.url)),
    },
  },
  define: {
    "import.meta.env.VITE_API_URL": JSON.stringify(E2E_API_ORIGIN),
    "import.meta.env.VITE_STACK_PROJECT_ID": JSON.stringify("e2e"),
    "import.meta.env.VITE_STACK_PUBLISHABLE_CLIENT_KEY": JSON.stringify("e2e"),
  },
  server: { host: "127.0.0.1", port: E2E_PORT, strictPort: true },
});
