import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  {
    ignores: ["node_modules/**", "dist/**", "coverage/**", "build/**", "e2e/**"]
  },
  js.configs.recommended,
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...globals.browser,
        ...globals.es2021,
        chrome: "readonly"
      },
      parserOptions: {
        ecmaFeatures: { jsx: true }
      }
    },
    plugins: {
      "react-hooks": reactHooks
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      // Components live in .jsx files; plain .js files are modules/functions.
      "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "prefer-const": "error",
      eqeqeq: ["error", "smart"]
    }
  },
  {
    // Test files run under Vitest with its globals and full Node access.
    files: ["**/*.test.{js,jsx}", "test/**/*.{js,jsx}", "**/*.config.js"],
    languageOptions: {
      globals: {
        ...globals.node,
        expect: "readonly",
        vi: "readonly",
        describe: "readonly",
        test: "readonly",
        it: "readonly",
        beforeAll: "readonly",
        beforeEach: "readonly",
        afterEach: "readonly",
        afterAll: "readonly"
      }
    },
    rules: {
      "no-console": "off"
    }
  },
  {
    files: ["vite.config.js", "vitest.config.js", "playwright.config.js", "eslint.config.js"],
    languageOptions: {
      globals: {
        ...globals.node
      }
    }
  }
];
