import recommended from "eslint-config-agent/recommended-incremental";

export default [
  {
    ignores: [
      "dist/**",
      "design-system/**",
      ".astro/**",
      "node_modules/**",
      "playwright-report/**",
      "test-results/**",
      "src/assets/**",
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
