import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tools/**/tests/**/*.test.ts",
      "infra/**/tests/**/*.test.ts",
      "launchpad/template/tests/**/*.test.ts",
    ],
    exclude: ["**/node_modules/**"],
  },
});
