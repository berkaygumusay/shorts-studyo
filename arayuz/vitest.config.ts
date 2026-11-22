import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    env: { ARAYUZ_TEST: "1", UV_OFFLINE: "1" },
  },
});
