import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Derleme çıktısı istemci/dist: sunucu (src/statik.ts) yalnız index.html ve assets/ sunar.
export default defineConfig({
  root: "istemci",
  base: "/",
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // CSP satır içi betiğe izin vermez: modulepreload çok dolgusu da kapalı.
    modulePreload: { polyfill: false },
  },
});
