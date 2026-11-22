import react from "@vitejs/plugin-react";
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
      {
        plugins: [react()],
        test: {
          name: "istemci",
          include: ["istemci/test/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: ["istemci/test/kurulum.ts"],
        },
      },
    ],
  },
});
