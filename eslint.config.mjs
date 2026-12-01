import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/*.sdPlugin/bin/**", "dist/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: { process: "readonly", console: "readonly" } },
  },
  {
    files: ["**/*.sdPlugin/ui/*.js"],
    languageOptions: {
      globals: { document: "readonly", window: "readonly", WebSocket: "readonly" },
    },
  },
);
