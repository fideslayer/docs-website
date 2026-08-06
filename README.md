# FidesLayer Documentation

Documentation website for FidesLayer, built with Mintlify and authored in MDX.

The site is deployed from the default branch through Mintlify's GitHub integration. See [DEPLOYMENT.md](./DEPLOYMENT.md) for CI checks and one-time domain setup.

## Development

Install the [Mintlify CLI](https://www.npmjs.com/package/mint) to preview your documentation changes locally. To install, use the following command:

```
npm i -g mint
```

Run the following command at the root of your documentation, where your `docs.json` is located:

```
mint dev
```

View your local preview at `http://localhost:3000`.

## Troubleshooting

- If your dev environment isn't running: Run `mint update` to ensure you have the most recent version of the CLI.
- If a page loads as a 404: Make sure you are running in a folder with a valid `docs.json`.

- [Mintlify documentation](https://mintlify.com/docs)
