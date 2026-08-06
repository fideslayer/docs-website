# Deployment

## Continuous integration

GitHub Actions runs on every pull request and every push to `main`:

- `mint validate` validates the Mintlify configuration and content build.
- `mint broken-links` checks internal documentation links.

Workflow: [`.github/workflows/docs.yml`](./.github/workflows/docs.yml).

## Production deployment

Mintlify deploys the connected repository automatically after a successful push to `main`. The deployment is managed by Mintlify rather than by a Cloudflare Pages workflow.

One-time setup required outside this repository:

1. Install/connect the Mintlify GitHub App for the `fideslayer` organization.
2. Create or connect a Mintlify deployment for `fideslayer/docs-website`.
3. Add `docs.fideslayer.com` as the custom domain in Mintlify.
4. Configure the DNS record Mintlify provides. For a dedicated subdomain this is normally:

   ```text
   CNAME docs → cname.mintlify.builders
   ```

5. Wait for DNS and TLS verification, then confirm the first deployment at `https://docs.fideslayer.com`.

Do not add Mintlify credentials to GitHub Actions. The GitHub App owns the deployment connection.
