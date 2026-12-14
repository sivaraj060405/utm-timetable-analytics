/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

// Vite config - https://vitejs.dev/config/
// Production: Vercel serves the built SPA (dist/) and the API (/api) from one domain,
// so the browser always calls relative /api/... paths and there is no CORS.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    // localhost only by default; run `pnpm dev:web --host` to test from a phone on the same Wi-Fi.
    host: "localhost",
    // VITE_PORT, not PORT: PORT in .env belongs to the Express API (4000).
    port: parseInt(process.env.VITE_PORT || "5173"),
    strictPort: true,
    watch: {
      ignored: ["**/database/**", "**/server/**"],
    },
    // The SPA calls /api/...; in development Vite forwards it to the Express server.
    proxy: {
      "/api": { target: process.env.API_PROXY_TARGET || "http://127.0.0.1:4000", changeOrigin: false },
    },
  },
  preview: {
    port: parseInt(process.env.VITE_PORT || "4173"),
    proxy: {
      "/api": { target: process.env.API_PROXY_TARGET || "http://127.0.0.1:4000", changeOrigin: false },
    },
  },
  test: {
    // Server code has its own checks; Vitest covers the React app and its utilities.
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
