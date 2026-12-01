import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

// Physical Tailwind utilities break RTL/LTR mirroring (see CLAUDE.md). Optional prefixes cover
// variants ("md:ml-2"), negatives ("-ml-2") and the important modifier ("!ml-2").
const physicalUtility =
  "(^|[\\s:!-])((scroll-)?(ml|mr|pl|pr)-|(left|right)-|(border|rounded)-(l|r|tl|tr|bl|br)(-|\\s|$)|(text|float|clear)-(left|right)(\\s|$))";
const physicalUtilityMessage =
  "Use logical Tailwind utilities (ms-, me-, ps-, pe-, start-, end-, text-start, border-s, ...).";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/",
      "**/dist/",
      "**/build/",
      "**/.react-router/",
      "**/coverage/",
      "**/test-results/",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
  },
  {
    files: ["apps/web/app/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `JSXAttribute[name.name='className'] Literal[value=/${physicalUtility}/]`,
          message: physicalUtilityMessage,
        },
        {
          selector: `JSXAttribute[name.name='className'] TemplateElement[value.raw=/${physicalUtility}/]`,
          message: physicalUtilityMessage,
        },
      ],
    },
  },
);
