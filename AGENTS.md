# Documentation project instructions

This repository contains the FidesLayer static documentation site.

## Stack and deployment

- Use Astro Starlight with MDX.
- Configuration lives in `astro.config.mjs` and `src/content.config.ts`.
- Documentation pages live in `src/content/docs/`.
- Build with `pnpm run build`; the static output is `dist/`.
- Cloudflare Pages deploys the validated `dist/` artifact from every push to `main`.
- Do not add Mintlify configuration, Mintlify Hosting assumptions, or Mintlify deployment steps.

## MCP boundaries

FidesLayer has two intentionally separate MCP services:

- Global/customer MCP: `https://mcp.fideslayer.com/mcp`.
- Docs-only MCP: `https://docs.fideslayer.com/mcp`.

The global/customer MCP is backed by `fideslayer/mcp-gateway`. The docs-only MCP is another service. Never combine their tools, credentials, auth assumptions, or deployment instructions. The static Pages site is not an MCP server.

## Content rules

- Write published pages for FidesLayer users and integrators, not the FidesLayer development team.
- Never link to or name private repositories in `src/content/docs/` or generated public artifacts.
- The verified public `fideslayer/onboarding` repository (and its `main` branch `SKILL.md` raw URL) is the one explicit exception: `scripts/public-content-policy.mjs` allowlists only that exact reference, not `fideslayer/*` generally. Do not widen the allowlist to other repositories or paths.
- Do not describe internal services, deployment topology, hosting providers, repository layout, infrastructure, or implementation ownership in published pages.
- Describe only public, user-observable product behavior and supported public interfaces.
- Use active voice and second person (`you`).
- Keep sentences concise — one idea per sentence.
- Use sentence case for headings.
- Bold UI elements: Click **Settings**.
- Use code formatting for file names, commands, paths, URLs, and code references.
- Distinguish target architecture from currently implemented endpoints and tools.
- Do not invent MCP tool names, auth claims, or deployment behavior. Mark unknown operational details as TODO.

## Verification

Before committing documentation changes, run the full local validation gate:

```sh
pnpm install --frozen-lockfile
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
```

The `Documentation CI/CD` workflow runs the same checks on every pull request, but does not run `screenshots:update`. Commit the reviewed screenshot baselines when `screenshots:update` changes them.

Before claiming a live deployment, verify the GitHub Actions run and the public HTTPS URL. Verify each MCP endpoint independently; a reachable static site is not proof that either MCP is healthy.
