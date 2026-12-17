// @ts-check
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import prettier from "eslint-config-prettier";
import jsdoc from "eslint-plugin-jsdoc";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

/**
 * Lint rules for the web code. Prettier owns formatting (eslint-config-prettier switches off any
 * rule that would fight it); ESLint owns correctness and documentation:
 *  - typescript-eslint "strict" + "stylistic" with type information: no floating promises, no `any`,
 *    no unnecessary conditions, consistent type imports...
 *  - react-hooks: the rules of hooks, exhaustive dependencies, and the React Compiler's checks
 *    (no state set during render, no ref reads during render...).
 *  - jsx-a11y: accessible markup (labels, roles, keyboard access).
 *  - jsdoc: every function, class and method in src/ has a description comment.
 * Tests, tools and configs are linted too, with the documentation rule relaxed.
 */
export default defineConfig(
  // tools/templates holds placeholders, not code: `pnpm lint` skips it and so does the commit hook
  {
    ignores: [
      "dist/**",
      "flows/**",
      ".venv/**",
      "test/.coverage/**",
      "test/.report/**",
      "test/.results/**",
      "tools/templates/**",
      "tools/.out/**",
      // Root configs are outside every tsconfig the type-aware rules use; tsc -p test checks them
      "vitest*.mts",
      "playwright.config.ts",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      eqeqeq: ["error", "always"],
      "no-console": "off",
      // A generic return type (`byId<HTMLInputElement>`) is the caller's assertion about the DOM; it cannot be avoided.
      "@typescript-eslint/no-unnecessary-type-parameters": "off",
      // No enums exist in the project; disabling avoids inspecting every assignment expression against the type checker.
      "@typescript-eslint/no-unsafe-enum-assignment": "off",
    },
  },
  {
    // React components and hooks.
    files: ["src/**/*.tsx", "src/**/use*.ts", "test/**/*.tsx"],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    // JSX accessibility: applies only to JSX markup.
    files: ["**/*.tsx"],
    extends: [jsxA11y.flatConfigs.recommended],
  },
  {
    // Web resource code: documented functions, classes and methods.
    files: ["src/**/*.{ts,tsx}"],
    plugins: { jsdoc },
    languageOptions: { globals: globals.browser },
    rules: {
      "jsdoc/require-jsdoc": [
        "error",
        {
          publicOnly: false,
          require: {
            FunctionDeclaration: true,
            ClassDeclaration: true,
            MethodDefinition: true,
            ArrowFunctionExpression: false,
          },
          contexts: ["TSInterfaceDeclaration", "TSTypeAliasDeclaration"],
          checkConstructors: false,
          checkGetters: false,
          checkSetters: false,
        },
      ],
      "jsdoc/require-description": [
        "error",
        {
          contexts: [
            "FunctionDeclaration",
            "ClassDeclaration",
            "MethodDefinition",
            "TSInterfaceDeclaration",
            "TSTypeAliasDeclaration",
          ],
        },
      ],
      "jsdoc/no-types": "error",
      "jsdoc/check-param-names": "error",
      "jsdoc/tag-lines": ["error", "any", { startLines: 1 }],
    },
  },
  {
    // Tests: browser and Node globals, no documentation rule, `any` is allowed for the fake Xrm.
    files: ["test/**/*.{ts,tsx}"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unsafe-assignment": "off",
      "@typescript-eslint/no-unsafe-member-access": "off",
      "@typescript-eslint/no-unsafe-call": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/no-unsafe-return": "off",
      "@typescript-eslint/no-empty-function": "off",
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/no-base-to-string": "off",
      "@typescript-eslint/no-implied-eval": "off",
      "@typescript-eslint/no-meaningless-void-operator": "off",
      "@typescript-eslint/no-unsafe-enum-assignment": "off",
      "@typescript-eslint/no-deprecated": "off",
    },
  },
  {
    // Tools: plain JavaScript run by Node (and the preview's browser stand-ins), outside every tsconfig, so the
    // recommended rules apply without type information.
    files: ["tools/**/*.{mjs,js}"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    // `x == null` (null or undefined) is the plain JavaScript idiom here; every other comparison stays strict.
    // An empty catch is a best-effort step (formatting, an optional check), with its reason in a trailing comment.
    rules: { eqeqeq: ["error", "smart"], "no-empty": ["error", { allowEmptyCatch: true }] },
  },
  prettier,
);
