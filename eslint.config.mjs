import globals from "globals";
import pluginJs from "@eslint/js";
import tseslint from "typescript-eslint";
import pluginReact from "eslint-plugin-react";

export default [
  { files: ["**/*.{js,mjs,cjs,ts,jsx,tsx}"] },
  // .claude has the working copies of the coding agents, with builds of their own
  {
    ignores: ["dist/*", "dist-web/**", "godot-dist/**", "site/.astro/**", "desktop/out/**", "coverage/*", ".claude/**"]
  },
  { languageOptions: { globals: globals.browser } },
  pluginJs.configs.recommended,
  ...tseslint.configs.recommended,
  pluginReact.configs.flat.recommended,
  { settings: { react: { version: "detect" } } },
  {
    rules: {
      "react/prop-types": "off"
    }
  }
];
