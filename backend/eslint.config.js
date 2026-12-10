import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

// Flat config (ESLint 9). Lints backend source and test files; generated/vendored output is ignored.
// Type-aware rules are not enabled: tsconfig.json excludes tests/, so parsing with project info would fail there.
export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "uploads/**", "coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts", "**/*.js"],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: "module",
      globals: { ...globals.node, ...globals.es2021 },
    },
    rules: {
      "no-console": "off", // útil para backend
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/explicit-function-return-type": "off",
    },
  }
);
