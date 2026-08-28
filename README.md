# FidesLayer documentation

Documentation website for FidesLayer, built with Astro Starlight and authored in MDX.

The static site is deployed to Cloudflare Pages at `https://docs.fideslayer.com` from `main`. The docs MCP at `https://docs.fideslayer.com/mcp` is a separate dynamic service; it is not implemented by the static site.

## Local development

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

Build and validate the static site with:

```sh
pnpm run lint
pnpm run spellcheck
pnpm run format:check
pnpm run test:public-content-policy
pnpm run test:docs-index
pnpm run test:assets
pnpm run build
pnpm run test:wcag
pnpm run screenshots:test
```

When you intentionally update a screenshot baseline, run `pnpm run screenshots:update` and review the resulting diff before committing it.

The pre-push hook runs linting, spellchecking, formatting checks, the public-content policy and generated-index tests, the build, the WCAG browser audit, and screenshot generation plus validation for every documentation page in desktop and mobile viewports, followed by `git diff --check`. Each page's baselines are colocated beside its MDX file under `src/content/docs/<page>/screenshots/` and must be committed when they change.

## Repository layout

- `src/content/docs/` — MDX documentation pages.
- `scripts/build-docs-index.mjs` — generates the machine-readable docs bundle consumed by the docs MCP.
- `public/docs-index.json` — generated document metadata and Markdown.
- `public/llms.txt` and `public/llms-full.txt` — generated documentation exports.
- `src/content.config.ts` — Starlight content schema.
- `astro.config.mjs` — site metadata and navigation.
- `.github/workflows/docs.yml` — build, artifact, and Cloudflare Pages deployment.
- `DEPLOYMENT.md` — one-time Cloudflare and GitHub setup.

## MCP boundaries

FidesLayer has two separate MCP services:

- Global/customer MCP: `https://mcp.fideslayer.com/mcp`
- Docs-only MCP: `https://docs.fideslayer.com/mcp`

The global/customer service is backed by [`fideslayer/mcp-gateway`](https://github.com/fideslayer/mcp-gateway). The docs-only service is separate. Never combine their tool lists, credentials, or authorization assumptions.
