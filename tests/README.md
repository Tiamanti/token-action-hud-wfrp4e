# Tests

The tests run against a real Foundry server and client on a simulated DOM, using [foundryvtt-test-framework](https://github.com/Tiamanti/foundryvtt-test-framework). Foundry, the wfrp4e system, all modules and the test world are installed automatically. You need:

- Node.js 24.15+
- A local Foundry installation, or its API key (see `.env.example`)
- A Foundry licence whose account owns the WFRP4e Core Rulebook and Up in Arms

```bash
npm install
cp .env.example .env    # then fill it in
npm test                # or: npm test -- containers
```

The first run downloads everything and builds the world, which takes a few minutes. Later runs reuse it.

A licence covers one running instance per device. If the server does not start, close your own Foundry and try again.

`test-config.mjs` describes the world: package versions, users and actors. Each actor gets a token of the same name. The world is rebuilt when that file changes, and every run starts from a fresh copy.

When a test fails, the page HTML is saved to `test-results/`. Foundry's console output is in `.foundry-test/Logs/`.

Never commit or upload `.env` or `.foundry-test/`. They contain your licence, Foundry itself and paid content.
