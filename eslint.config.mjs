import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
    },
  },
  {
    files: ["devconnect-hub/service/**/*.mjs"],
    languageOptions: {
      globals: {
        AbortSignal: "readonly",
        atob: "readonly",
        btoa: "readonly",
        crypto: "readonly",
        fetch: "readonly",
        Request: "readonly",
        Response: "readonly",
        TextDecoder: "readonly",
        TextEncoder: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
      },
    },
  },
  {
    files: ["devconnect-hub/site/**/*.js"],
    languageOptions: {
      globals: {
        crypto: "readonly",
        document: "readonly",
        fetch: "readonly",
      },
    },
  },
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/coverage/**",
      "**/.data/**",
      ".specify/**",
      ".claude/**",
      "launchpad/template/starters/**",
      "scoreboard/**",
      "**/.terraform/**",
    ],
  },
);
