import recommended from "eslint-config-agent/recommended-incremental";

export default [
  {
    ignores: [
      "dist/**",
      "design-system/**",
      "videos/**",
      ".astro/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  ...recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // ESLint 10 removed context.getFilename and sourceCode helpers that
    // eslint-plugin-react 7.37 and eslint-plugin-default 1.1 still call, so
    // those rules crash on load. Pin the React version (the plugin cannot
    // detect it) and turn off the four rules that crash. Turn them on again
    // when both plugins declare ESLint 10 support. Until then,
    // default/no-localhost and default/no-hardcoded-urls do not guard URLs in
    // the docs source: review new URLs by hand.
    settings: { react: { version: "19" } },
    rules: {
      "react/jsx-filename-extension": "off",
      "react/forward-ref-uses-ref": "off",
      "default/no-localhost": "off",
      "default/no-hardcoded-urls": "off",
    },
  },
];
