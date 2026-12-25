# FidesLayer documentation

Documentation website for FidesLayer, built with Astro Starlight and authored in Markdown or MDX.

The static site documents FidesLayer at `https://docs.fideslayer.com`. The docs MCP at `https://docs.fideslayer.com/mcp` is a separate dynamic service; it is not implemented by the static site.

## Setup

From a fresh clone, run:

```sh
scripts/setup.sh
```

It initializes the `design-system` and `assets` submodules, installs dependencies from `pnpm-lock.yaml`, and makes sure the design-system build output exists. It needs Git, Node.js 22 or newer, and pnpm 11.22.0 (`corepack enable` provides it). It is safe to run again.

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
pnpm run build
pnpm run test:wcag
pnpm run screenshots:update
pnpm run screenshots:test
git diff --check
git diff --exit-code
```

When you intentionally update a screenshot baseline, run `pnpm run screenshots:update` and review the resulting diff before committing it.

The `Documentation CI/CD` workflow runs linting, spellchecking, formatting checks, the public-content policy and generated-index tests, the build, the WCAG browser audit, and screenshot validation for every documentation page in desktop and mobile viewports, then verifies generated files are committed. Each page's baselines are colocated beside its MDX file under `src/content/docs/<page>/screenshots/` and must be committed when they change.

## Repository layout

- `src/content/docs/` — Markdown and MDX documentation pages.
- `scripts/build-docs-index.mjs` — generates the machine-readable docs bundle consumed by the docs MCP.
- `public/docs-index.json` — generated document metadata and Markdown.
- `public/llms.txt` and `public/llms-full.txt` — generated documentation exports.
- `src/content.config.ts` — Starlight content schema.
- `astro.config.mjs` — site metadata and navigation.
- `.github/workflows/docs.yml` — build and publication automation.
- `DEPLOYMENT.md` — one-time Cloudflare and GitHub setup.
- `.changeset/` — pending release notes for Changesets.
- `videos/` — sources of the documentation videos.

## MCP boundaries

FidesLayer has two separate MCP services:

- Global/customer MCP: `https://mcp.fideslayer.com/mcp`
- Docs-only MCP: `https://docs.fideslayer.com/mcp`

The global/customer service and the docs-only service are separate. Never combine their tool lists, credentials, or authorization assumptions.
