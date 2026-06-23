# Publishing platform research

Verified against official platform documentation on June 22, 2026.

## Recommended integrations

| Priority | Platform | Why it fits | Access considerations |
| --- | --- | --- | --- |
| 1 | Mastodon | Native text statuses, OAuth, idempotency, and support for scheduled statuses. | Each user supplies their instance URL and a token with `write:statuses`. [Official status API](https://docs.joinmastodon.org/methods/statuses/) |
| 1 | Threads | Strong fit for short build updates and supports text-only publishing. | Requires a Meta app, OAuth, `threads_basic`, and `threads_content_publish`. Publishing uses a container followed by `threads_publish`. [Official Meta API workspace](https://www.postman.com/meta/threads/documentation/dht3nzz/threads-api) |
| 2 | LinkedIn | Useful for professional and technical build updates; text-only organic posts are supported. | OAuth and `w_member_social` or `w_organization_social` are required. Some products and permissions require LinkedIn approval. [Official Posts API](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api) |
| 2 | Discord | Excellent for project communities, release channels, and contributor servers. | Incoming webhooks can publish without a bot or persistent connection. This is a community destination, not a public social profile. [Official webhook docs](https://docs.discord.com/developers/platform/webhooks) |
| 2 | Telegram | Good for public project channels and broadcast communities. | A bot can post to a channel where it is an administrator. Normal bot messaging is free; optional high-volume paid broadcasts can incur Telegram Stars charges. [Official Bot API](https://core.telegram.org/bots/api/) |
| 3 | DEV / Forem | Strong developer audience and stable API-key publishing. | The API publishes articles, not short status updates, so this needs a separate long-form summary format rather than cross-posting the same 280-character draft. [Official Forem API](https://developers.forem.com/api/v1) |

## Existing integrations

- X
- Bluesky

## Intentionally excluded

- **Reddit:** not a dependable general-purpose integration for this project. Reddit now requires explicit approval before API access, including automated activity, and commercial use needs written approval. Committed should not advertise an integration most users cannot activate. [Reddit Responsible Builder Policy](https://support.reddithelp.com/hc/en-us/articles/42728983564564-Responsible-Builder-Policy)
- **Instagram:** its publishing workflow is media-first, while Committed currently produces text updates. It would require generating and uploading image/video assets rather than publishing the existing post format.
- **Facebook personal profiles:** automated publishing is not a stable general-purpose path. A future Facebook integration should be limited to Pages with the appropriate reviewed permissions.
- **Slack:** useful for internal notifications, but it is a workplace tool rather than a build-in-public destination. A generic webhook adapter can cover it later without presenting it as social publishing.

## Recommended implementation order

1. Mastodon
2. Threads
3. Discord and Telegram
4. LinkedIn after confirming app-review requirements
5. DEV as a separate long-form output mode
