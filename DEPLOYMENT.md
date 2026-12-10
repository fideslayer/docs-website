# Deployment

## CI/CD contract

Every pull request and every push to `main` runs `.github/workflows/docs.yml`.

The workflow:

1. Installs the locked pnpm dependency tree with `pnpm install --frozen-lockfile`.
2. Checks out the canonical `fideslayer/assets` repository.
3. Synchronizes the logo (`logos/fideslayer-mark-small*.svg`) and favicons (`icons/`) into the docs site.
4. Generates `public/docs-index.json`, `public/llms.txt`, and `public/llms-full.txt` from the MDX source.
5. Builds Astro/Starlight into `dist/`.
6. Uploads the validated `dist/` directory as an artifact.
7. On `main`, deploys that exact artifact to Cloudflare Pages with Wrangler.

The deploy job does not rebuild. This keeps the production artifact identical to the one that passed CI.

The logo and videos come from the `assets` submodule (`fideslayer/assets`, the single source of
truth for FidesLayer media). To ship a new asset, bump the submodule pin in a pull request.
The `.mp4` videos there are stored in Git LFS, so the CI checkout sets `lfs: true`. Any other
build that clones the submodule needs Git LFS installed, or the videos are text pointer files.

## One-time Cloudflare setup

Create a Cloudflare Pages project with the exact name:

```text
fideslayer-docs
```

Attach the custom domain:

```text
docs.fideslayer.com
```

Cloudflare owns DNS and TLS for the Pages site. Do not configure this domain through Mintlify.

## GitHub setup

Create a protected GitHub environment named `production` and add these secrets to that environment:

- `CLOUDFLARE_API_TOKEN` — a custom token limited to `Account → Cloudflare Pages → Edit`.
- `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID; this is not a secret, but keep it in the environment for one source of truth.

Also add `ASSETS_REPO_TOKEN` as a repository secret. It must be a fine-grained token with
read-only `Contents` access to `fideslayer/assets`; the default workflow token cannot check out
the private `assets` submodule.

The workflow uses the `production` environment URL `https://docs.fideslayer.com`.

## MCP services are separate

Cloudflare Pages hosts only the static documentation site. It does not host either MCP service.

| Service             | Endpoint                          | Deployment boundary                                                                                      |
| ------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Global/customer MCP | `https://mcp.fideslayer.com/mcp`  | `fideslayer/mcp-gateway`, deployed separately.                                                           |
| Docs-only MCP       | `https://docs.fideslayer.com/mcp` | [`fideslayer/docs-mcp`](https://github.com/fideslayer/docs-mcp), deployed as a separate dynamic service. |

The same hostname namespace does not make the services the same MCP. Keep authentication, tool discovery, credentials, and authorization verification separate.

## Verification checklist

Before calling production ready, verify independently:

- the Pages project exists with the exact name `fideslayer-docs`;
- the GitHub `production` environment contains both secret names;
- the production workflow succeeds;
- `docs.fideslayer.com` resolves and serves the current `dist/` artifact over HTTPS;
- `https://docs.fideslayer.com/docs-index.json` returns schema version `1` and the current document bundle;
- `mcp.fideslayer.com/mcp` initializes and lists the global/customer tools;
- `docs.fideslayer.com/mcp` initializes and lists only docs tools.
