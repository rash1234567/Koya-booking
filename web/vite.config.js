import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/slots": "http://localhost:8080",
      "/bookings": "http://localhost:8080",
      "/reset": "http://localhost:8080",
      "/healthz": "http://localhost:8080",
    },
  },
});
