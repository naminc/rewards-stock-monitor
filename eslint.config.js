import js from "@eslint/js";
import ts from "typescript-eslint";
export default [
  { ignores: [".wxt/**", ".output/**", "coverage/**", ".github/modernize/**"] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ["**/*.mjs"],
    languageOptions: {
      globals: {
        chrome: "readonly",
        console: "readonly",
        process: "readonly",
        URL: "readonly",
        setTimeout: "readonly",
      },
    },
  },
];
