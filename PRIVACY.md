# Privacy policy

Rewards Stock Monitor 1.0.6 is a local extension. There is no developer-operated service, account, telemetry, advertising, data sale or analytics SDK.

## Stored on your device

The extension stores reward SKUs, names, option labels, validated product image links, point costs, observed discount amounts, monitoring preferences, check times, stock and eligibility outcomes, alert events, the queue, and optional Telegram settings in `chrome.storage.local`. It stores a temporary tab ID in `chrome.storage.session`. It does not sync across profiles. Anyone who has access to your profile may be able to read this data, including bot secrets. Local storage is not an encrypted secrets vault.

The history limit is 3,000 events or the configured retention period (30 days by default), whichever is reached first. Expired records are pruned on worker startup and during updates. Removal of an item preserves its past events. Settings lets you clear history, export data, or reset all extension records. Uninstalling removes local extension storage. Exported files and messages already delivered remain under your control.

## Network activity

- The browser loads the official redemption pages you select on `rewards.bing.com`. Requests use the current profile's ordinary session. The extension never reads cookies, credentials, personal profile fields or authentication tokens. The checker evaluates relevant page text and product metadata locally. It retains normalized product fields and outcomes, never raw HTML. A visited page may appear in browser history. The dashboard and popup can load product thumbnails directly from `bing.com`. Microsoft receives the corresponding web requests and normal network metadata.
- Browser notifications can display item names, options, prices, observed discounts and account status on the lock screen. You can turn them off. Opening a reward automatically is opt-in.
- Telegram is off by default. When you save an enabled configuration, the browser asks for permission to contact `api.telegram.org`. The extension uses the supplied bot token and chat ID with Telegram's sendMessage API. A test sends a fixed phrase. Alerts include a reward name (including your edits), denomination, required points, observed discount amounts, stock status, points eligibility for restocks, time and official link. Treat custom names as public to the destination chat. No points balance or Microsoft session data is included. Disabling Telegram and saving clears the stored credentials and releases the optional permission. See the [Telegram privacy policy](https://telegram.org/privacy).
- JSON exports contain watchlist fields only. CSV history can contain custom names and status information including points eligibility. Neither export includes Telegram settings.

For privacy questions, use the repository's private security reporting channel when available. Do not include personal data or credentials in public issues.
