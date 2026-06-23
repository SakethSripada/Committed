# Committed

Committed looks at recent Git changes and decides whether they are worth turning into a social post. It can run locally, in the web dashboard, or from GitHub Actions.

By default, Committed is cautious:

- It starts in dry-run mode.
- It blocks secret-looking content before AI analysis.
- It only publishes when you explicitly enable auto-posting.
- It skips routine commits such as formatting, dependency bumps, and low-signal refactors.

## Requirements

- Node.js 20+
- Git
- An OpenAI API key for AI decisions and writing
- A GitHub token if you want repository discovery or scheduled repository scans

Without `OPENAI_API_KEY`, Committed uses a local heuristic engine. That is useful for setup checks, but AI analysis gives better decisions and posts.

## Quickstart

```bash
git clone https://github.com/committed-dev/committed.git
cd committed
npm install
cp .env.example .env
npm run committed -- init
npm run committed -- dry-run
```

To run the dashboard:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The dashboard and CLI share settings through `.committed/automation.json`. That file is ignored by Git because it can contain OAuth tokens.

If you expose the dashboard outside localhost, set `COMMITTED_WEB_PASSWORD` to protect the site and API routes with basic authentication.

## CLI

Run these commands inside a Git repository:

```bash
npm run committed -- analyze  # decision only; never publishes
npm run committed -- dry-run  # decision plus post preview
npm run committed -- post     # publishes only if autoPost is enabled
npm run committed -- init     # writes committed.config.json
```

### Repositories and schedules

```bash
npm run committed -- repo list --available
npm run committed -- repo add owner/repo --private
npm run committed -- schedule every 60
npm run committed -- schedule at 09:00 18:00 --timezone Asia/Kolkata
npm run committed -- run
npm run committed -- worker
```

`repo list --available` shows repositories readable by `GITHUB_TOKEN`. Keep `worker` running for local schedules.

For hosted scheduling, call `/api/cron` every minute with:

```http
Authorization: Bearer $COMMITTED_CRON_SECRET
```

## Configuration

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

`COMMITTED_AUTO_POST`, `COMMITTED_MIN_SCORE`, and `COMMITTED_PROVIDER` override the config file.

Custom post instructions can be saved in the Automation screen or from the CLI:

```bash
npm run committed -- instructions "Keep it direct. Never use emojis or hashtags."
```

## Environment variables

| Key | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Enables AI decisions and writing |
| `OPENAI_MODEL` | Optional; defaults to `gpt-5.4-nano` |
| `GITHUB_TOKEN` | Reads repository metadata and commits |
| `X_CLIENT_ID` | X OAuth connection through the dashboard |
| `X_CLIENT_SECRET` | X confidential web app token exchange and refresh |
| `X_USER_ACCESS_TOKEN` | CLI-only X user access token |
| `X_REFRESH_TOKEN` | CLI-only X refresh token |
| `LINKEDIN_CLIENT_ID` | LinkedIn OAuth connection through the dashboard or CLI |
| `LINKEDIN_CLIENT_SECRET` | LinkedIn OAuth token exchange |
| `LINKEDIN_ACCESS_TOKEN` | Optional CLI-only LinkedIn member token |
| `LINKEDIN_MEMBER_ID` | Member ID for a CLI-only LinkedIn token |
| `LINKEDIN_EXPIRES_AT` | Optional ISO expiry for a CLI-only LinkedIn token |
| `COMMITTED_CRON_SECRET` | Protects the hosted cron endpoint |
| `COMMITTED_WEB_PASSWORD` | Protects a remotely accessible dashboard |
| `COMMITTED_CONFIG_PATH` | Optional path for shared automation settings |
| `BLUESKY_IDENTIFIER` | Bluesky publishing account |
| `BLUESKY_APP_PASSWORD` | Bluesky app password |

For a fine-grained GitHub token, grant `Metadata: read` and `Contents: read` only for the repositories Committed should inspect.

## Dashboard setup

1. Add `OPENAI_API_KEY` to `.env`.
2. Add `GITHUB_TOKEN` to `.env` if you want repository discovery.
3. Run `npm run dev`.
4. Open the dashboard.
5. Select repositories, choose destinations, and configure schedules.

Secrets stay in the server environment. The dashboard does not ask you to paste provider secrets into the browser.

## Publishing to X

1. Create an X developer app and enable OAuth 2.0.
2. Add `http://localhost:3000/api/auth/x/callback` as an exact callback URL.
3. Add `X_CLIENT_ID` and, for a confidential app, `X_CLIENT_SECRET` to `.env`.
4. Open the dashboard and choose **Connect X**.
5. Select repositories, configure a schedule, choose X, and enable auto-publishing.

Requested scopes:

- `tweet.read`
- `tweet.write`
- `users.read`
- `offline.access`

X may charge for API usage, including post creation. Check your X Developer account pricing and spending limits before enabling automatic publishing.

For CLI-only use:

```bash
npm run committed -- x connect
npm run committed -- auto-post on --provider x
```

For `x connect`, register `http://127.0.0.1:8787/callback` in the X developer console.

## Publishing to LinkedIn

1. Create a LinkedIn app.
2. Enable **Sign In with LinkedIn using OpenID Connect** and **Share on LinkedIn**.
3. Add `http://localhost:3000/api/auth/linkedin/callback` as an exact authorized redirect URL.
4. Add `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET` to `.env`.
5. Restart Committed, connect LinkedIn in the Automation screen, and enable auto-posting.

LinkedIn member access tokens normally expire after 60 days. The dashboard shows the remaining authorization time, warns during the final seven days, and stops LinkedIn publishing after expiry until you reconnect.

For CLI-only use, register `http://127.0.0.1:8788/callback`, then run:

```bash
npm run committed -- linkedin connect
npm run committed -- linkedin status
npm run committed -- auto-post on --provider linkedin
```

## Publishing to Bluesky

Use an app password, not your account password.

Set:

```bash
BLUESKY_IDENTIFIER=
BLUESKY_APP_PASSWORD=
```

Then enable Bluesky in the dashboard or run:

```bash
npm run committed -- auto-post on --provider bluesky
```

Committed still publishes only when the score clears your threshold.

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

The Action is a dry run unless `auto-post: true` is set.

## How decisions work

Committed sends a compact change summary to the decision engine after a local secret scan. The engine returns structured data:

```json
{
  "shouldPost": true,
  "score": 84,
  "category": "feature",
  "reason": "User-facing functionality changed",
  "angle": "progress update",
  "post": "The posting flow now filters routine commits before writing anything, so only meaningful product changes reach the preview step."
}
```

Posts never include repository names, branch names, commit hashes, conventional-commit prefixes, em dashes, or en dashes.

## Project map

```text
packages/core       decision engine, prompts, and safety checks
packages/adapters   dry-run, X, LinkedIn, and Bluesky publishing
packages/automation GitHub sources, shared settings, schedules, and runs
packages/cli        local CLI and GitHub Action entrypoint
apps/web            Next.js dashboard and analysis API
examples            ready-to-copy examples
```

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

Keep pull requests focused and include tests when decision logic, scheduling, or publishing behavior changes.

## License

MIT
