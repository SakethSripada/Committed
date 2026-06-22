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

Add `OPENAI_API_KEY` to `.env` for AI decisions. Without it, the local heuristic engine still works, so you can try a dry run immediately. To open the dashboard:

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

Add a fine-grained GitHub token to `.env`, then choose public or private repositories directly in the dashboard. Secrets are environment-only and are never entered or stored through the browser. The dashboard starts its scheduler worker automatically.

If the dashboard is reachable beyond localhost, set `COMMITTED_WEB_PASSWORD`. The browser will show a standard sign-in prompt and all pages/API routes will be protected.

The site and CLI use the same project settings at `.committed/automation.json`, so changes made in either place stay in sync. The file is user-only and ignored by Git because it can contain OAuth tokens.

## CLI

Run these inside any Git repository:

```bash
npm run committed -- analyze  # decision only; never publishes
npm run committed -- dry-run  # decision + post preview
npm run committed -- post     # obeys autoPost in config
npm run committed -- init     # writes committed.config.json
```

### Repositories and scheduling

```bash
npm run committed -- repo list --available
npm run committed -- repo add owner/repo --private
npm run committed -- schedule every 60
npm run committed -- schedule at 09:00 18:00 --timezone Asia/Kolkata
npm run committed -- run
npm run committed -- worker
```

`repo list --available` includes every public or private repository readable by `GITHUB_TOKEN`. Keep `worker` running for local schedules. In a hosted setup, call `/api/cron` every minute with `Authorization: Bearer $COMMITTED_CRON_SECRET`.

### X auto-posting

1. Create an X developer App and enable OAuth 2.0.
2. Add `http://localhost:3000/api/auth/x/callback` as an exact callback URL.
3. Add `X_CLIENT_ID` and, for a confidential app, `X_CLIENT_SECRET` to `.env`.
4. Open the dashboard and choose **Connect X**.
5. Select repositories, configure a schedule, choose X, then enable auto-publish.

The requested X scopes are `tweet.read`, `tweet.write`, `users.read`, and `offline.access`. Access tokens refresh automatically. A scheduled run publishes only when auto-post is explicitly enabled and the analysis clears the configured score.

X currently bills API usage on a pay-per-use basis, including create-post requests. Review [X API pricing](https://docs.x.com/x-api/getting-started/pricing) and set a spending limit in the X Developer Console before enabling automation.

For CLI-only environments, place an OAuth 2.0 user token and optional refresh token in `X_USER_ACCESS_TOKEN` and `X_REFRESH_TOKEN`, then run:

```bash
npm run committed -- x connect
# or, when tokens are already supplied through the environment:
npm run committed -- x connect-token
npm run committed -- auto-post on --provider x
```

For `x connect`, also register `http://127.0.0.1:8787/callback` in the X developer console.

### LinkedIn auto-posting

1. Create a LinkedIn app and enable **Sign In with LinkedIn using OpenID Connect** and **Share on LinkedIn**.
2. Add `http://localhost:3000/api/auth/linkedin/callback` as an exact authorized redirect URL.
3. Add `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` to `.env`, then restart Committed.
4. Open Automation, connect LinkedIn, select LinkedIn as the provider, and enable auto-posting.

LinkedIn member access tokens normally expire after 60 days. Committed shows the remaining authorization time, adds a dashboard warning during the final seven days, and stops publishing after expiry until you reconnect. LinkedIn only offers programmatic refresh tokens to approved Marketing Developer Platform partners, so reconnecting is the dependable self-serve path.

For CLI-only use, register `http://127.0.0.1:8788/callback`, then run:

```bash
npm run committed -- linkedin connect
npm run committed -- linkedin status
npm run committed -- auto-post on --provider linkedin
```

The safe starter config is:

```json
{
  "mode": "daily-summary",
  "provider": "dry-run",
  "autoPost": false,
  "minScore": 75,
  "tone": "casual-builder",
  "customInstructions": "",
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
| `GITHUB_TOKEN` | Repository discovery and commit access, including authorized private repos |
| `X_CLIENT_ID` | X OAuth 2.0 connection through the site |
| `X_CLIENT_SECRET` | X confidential web app token exchange/refresh |
| `X_USER_ACCESS_TOKEN` | CLI-only X OAuth user access token |
| `X_REFRESH_TOKEN` | CLI-only long-lived X refresh token |
| `LINKEDIN_CLIENT_ID` | LinkedIn OAuth connection through the site or CLI |
| `LINKEDIN_CLIENT_SECRET` | LinkedIn OAuth token exchange |
| `LINKEDIN_ACCESS_TOKEN` | Optional CLI-only pre-issued LinkedIn member token |
| `LINKEDIN_MEMBER_ID` | Member ID paired with a pre-issued LinkedIn token |
| `LINKEDIN_EXPIRES_AT` | Optional ISO expiry for a pre-issued LinkedIn token |
| `COMMITTED_CRON_SECRET` | Protects the hosted cron endpoint |
| `COMMITTED_WEB_PASSWORD` | Protects a remotely accessible dashboard |
| `BLUESKY_IDENTIFIER` | Publishing to Bluesky |
| `BLUESKY_APP_PASSWORD` | Publishing to Bluesky |

For a fine-grained GitHub token, grant **Metadata: read** and **Contents: read** only for the repositories Committed should inspect. Private repositories never become public; Committed sends only the selected change context through the same secret scanner used for public repositories.

Custom post instructions can be saved in the Automation screen or from the CLI:

```bash
npm run committed -- instructions "Keep it direct. Never use emojis or hashtags."
```

Committed always removes repository names and em/en dashes from generated posts, regardless of provider or custom instructions.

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
  "post": "Not every code change needs a post. Low-signal commits are now filtered before they reach the writing queue, so routine work does not drown out meaningful progress."
}
```

## Project map

```text
packages/core       decision engine, prompts, and safety
packages/adapters   dry-run, X, LinkedIn, and Bluesky publishing
packages/automation GitHub sources, shared settings, schedules, and runs
packages/cli        local CLI and GitHub Action entrypoint
apps/web            Next.js dashboard and analysis API
examples            ready-to-copy examples
```

## Roadmap

- Approval queue and persisted history
- GitHub App installation flow
- Mastodon and Threads publishing
- Discord and Telegram community destinations
- DEV / Forem long-form summaries
- Multi-post daily summaries and stronger repetition memory
- More LLM providers

See the [June 2026 platform research](docs/platforms.md) for verified API availability and exclusions.

## Contributing

Run `npm install`, then `npm test`, `npm run typecheck`, and `npm run build`. Small, focused pull requests are welcome; see [CONTRIBUTING.md](CONTRIBUTING.md).

MIT licensed.
