# Security policy

The maintained release line is 1.x. Use GitHub private vulnerability reporting for this repository when enabled. Otherwise ask the maintainer for a private contact method without posting sensitive details. Include the affected version, browser, expected behavior and the smallest sanitized reproduction. If a Telegram token leaked, revoke it through BotFather.

## Trust boundaries

- Only bundled popup and dashboard URLs from this extension can send management commands. A strict discriminated schema checks command shape, quantities, labels and SKUs. The worker serializes writes. Content scripts cannot access local storage. A future schema version is rejected without overwriting user data.
- The only monitored links are canonical HTTPS Rewards SKU URLs built from validated identifiers. Queries and fragments are discarded. No arbitrary link from a page, import or notification is opened. Image URLs are constrained to the Rewards image pattern. React renders plain text. CSV fields are quoted and formula prefixes neutralized.
- Chrome observes response status and Retry-After only for the temporary tab's main document on Rewards SKU paths. The isolated probe never submits a form or presses redemption controls. Edge reads the official URL in a local reader tab, disallows redirect following and uses a detached HTML document. No remote markup is mounted into the extension UI. Production CSP allows only packaged scripts.
- A session-scoped tab ID tracks ownership. Activating the tab releases it. The cleanup routine also skips active and pinned tabs. A verification challenge or denied access pauses monitoring until explicit resumption. Resolve these conditions manually.
- The only optional outbound integration is Telegram. Its credentials stay in local profile storage. No logs contain request URLs or raw errors from the bot. HTTPS requests omit credentials and refuse redirects. No Microsoft authentication data is read or relayed.

The browser, its profile storage, Microsoft and an explicitly selected Telegram bot/chat are trust dependencies. Delivery can fail during a crash or outage. Inspect [the release checks](docs/VERIFY.md) after browser or site changes.
