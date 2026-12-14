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
];
