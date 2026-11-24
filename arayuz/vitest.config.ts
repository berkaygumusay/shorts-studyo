import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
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
