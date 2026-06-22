# Committed

**Build in public without thinking about posting.**

Committed reads recent Git activity, filters out the noise, and turns meaningful progress into a thoughtful social post. It is conservative by design: not every commit deserves a post.

## Quickstart

You need Node.js 20+ and Git.

```bash
git clone https://github.com/committed-dev/committed.git
cd committed
npm install
cp .env.example .env
npm run committed -- init
npm run committed -- dry-run
```

Add `OPENAI_API_KEY` to `.env` for AI decisions. Without it, the local heuristic engine still works, so you can try the full dry-run immediately. To open the dashboard:

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

## CLI

Run these inside any Git repository:

```bash
npm run committed -- analyze  # decision only; never publishes
npm run committed -- dry-run  # decision + post preview
npm run committed -- post     # obeys autoPost in config
npm run committed -- init     # writes committed.config.json
```

The safe starter config is:

```json
{
  "mode": "daily-summary",
  "provider": "dry-run",
  "autoPost": false,
  "minScore": 75,
  "tone": "casual-builder",
  "platforms": ["bluesky"]
}
```

`COMMITTED_AUTO_POST`, `COMMITTED_MIN_SCORE`, and `COMMITTED_PROVIDER` override the file.

## GitHub Action

```yaml
name: Committed
on:
  push:
    branches: [main]
  schedule:
    - cron: "0 18 * * *"

jobs:
  committed:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: committed-dev/committed@v1
        with:
          mode: daily-summary
          auto-post: false
        env:
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

The Action is a dry run unless `auto-post: true` is explicitly set.

## Environment keys

| Key | When you need it |
| --- | --- |
| `OPENAI_API_KEY` | AI decisions and writing |
| `OPENAI_MODEL` | Optional; defaults to `gpt-4.1-mini` |
| `BLUESKY_IDENTIFIER` | Publishing to Bluesky |
| `BLUESKY_APP_PASSWORD` | Publishing to Bluesky |

To publish on Bluesky, set `provider` to `bluesky`, set `autoPost` to `true`, and add both Bluesky keys. Committed still publishes only when the score clears your threshold. Use an app password, not your account password.

## How it decides

Committed favors features, releases, meaningful fixes, performance wins, milestones, and interesting technical decisions. It suppresses typos, formatting, dependency bumps, WIP, internal refactors, repeated updates, and security-sensitive work. A local secret scan runs before any text can reach the LLM.

The core returns structured JSON:

```json
{
  "shouldPost": true,
  "score": 84,
  "category": "feature",
  "reason": "User-facing functionality changed",
  "angle": "progress update",
  "post": "Shipped smart commit filtering today..."
}
```

## Project map

```text
packages/core       decision engine, prompts, and safety
packages/adapters   dry-run and Bluesky publishing
packages/cli        local CLI and GitHub Action entrypoint
apps/web            Next.js dashboard and analysis API
examples            ready-to-copy examples
```

## Roadmap

- Approval queue and persisted history
- GitHub App installation flow
- X and Mastodon adapters
- Multi-post daily summaries and stronger repetition memory
- More LLM providers

## Contributing

Run `npm install`, then `npm test`, `npm run typecheck`, and `npm run build`. Small, focused pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

MIT licensed.
