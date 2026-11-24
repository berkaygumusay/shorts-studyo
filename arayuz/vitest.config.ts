import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Önbellekler arayuz/ (ve node_modules) dışında tutulur: arayuz/ ağacı sunucunun bütünlük kapısının korunan
// köküdür; bir test koşusu orada dosya değiştirirse çalışan sunucu kilitlenir. Kullanıcıya özel, depo başına yol.
const kok = path.dirname(fileURLToPath(import.meta.url));
const uid = typeof process.getuid === "function" ? String(process.getuid()) : "0";
const onbellek = path.join(
  os.tmpdir(),
  `shorts-studyo-vitest-${uid}`,
  createHash("sha256").update(kok).digest("hex").slice(0, 16),
);

export default defineConfig({
  cacheDir: path.join(onbellek, "vite"),
  test: {
    fsModuleCachePath: path.join(onbellek, "modul"),
    projects: [
      {
        test: {
          name: "sunucu",
          include: ["test/**/*.test.ts"],
          env: { ARAYUZ_TEST: "1", UV_OFFLINE: "1" },
          environment: "node",
        },
      },
    ],
  },
});
