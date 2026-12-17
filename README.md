# byasking

A Socratic tutor that teaches by asking. It keeps each learner's courses, checks and reviews, and you use it from an MCP client such as claude.ai or in the browser. It runs on Cloudflare Workers with Effect, and Alchemy deploys it.

- [`code/`](code/): the pnpm monorepo with the API and web Workers, the domain packages, and the Alchemy stack. [`code/README.md`](code/README.md) covers the checks and deploying.
- [`docs/`](docs/): the design. [`docs/artifacts/`](docs/artifacts/) has the system, API, table, cost and component designs, and [`docs/research/`](docs/research/) has the notes behind them.

## License

[MIT](LICENSE)
