# Rewards Stock Monitor

[![Extension CI on main](https://github.com/naminc/rewards-stock-monitor/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/naminc/rewards-stock-monitor/actions/workflows/ci.yml)
[![Package version](https://img.shields.io/github/package-json/v/naminc/rewards-stock-monitor?label=version&color=047857)](CHANGELOG.md)
[![Browsers: Chrome and Edge](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge-2563eb)](#install-locally)
[![Manifest V3](https://img.shields.io/badge/manifest-V3-475569)](#permissions-and-security)
[![Languages: English and Vietnamese](https://img.shields.io/badge/languages-EN%20%7C%20VI-0f766e)](#dashboard-and-data)
[![MIT license](https://img.shields.io/badge/license-MIT-047857)](LICENSE)

**Never miss a restock.**

A standalone Manifest V3 extension for desktop Chrome and Edge. Track Microsoft Rewards gift cards, digital codes and other fixed-cost rewards by option, compare point costs and receive alerts when a previously unavailable item returns. No developer backend, account, subscription, tracking or payment.

**Download v1.0.6** · [Chrome ZIP](https://github.com/naminc/rewards-stock-monitor/releases/download/v1.0.6/rewards-stock-monitor-1.0.6-chrome.zip) · [Edge ZIP](https://github.com/naminc/rewards-stock-monitor/releases/download/v1.0.6/rewards-stock-monitor-1.0.6-edge.zip) · [Installation](#install-locally)

Upgrading from an earlier version? Replace the unpacked files in the existing directory, click the extension's **Reload** button in the browser extension manager, reopen the dashboard and choose **Check all**. Keep the existing installation to preserve local data. Older activity rows do not change after a new check.

Public, signed-out Microsoft Rewards pages were checked on Chrome for Testing and Edge. Authenticated stock changes and Telegram delivery to a real chat still need [manual verification](docs/VERIFY.md).

![Dashboard in a new profile](docs/screenshots/overview.png)

| Popup                                      | Add a reward by URL                                |
| ------------------------------------------ | -------------------------------------------------- |
| ![Empty popup](docs/screenshots/popup.png) | ![Add reward dialog](docs/screenshots/product.png) |

![Vietnamese settings in dark mode](docs/screenshots/settings-vi.png)

The screenshots show the built extension with a clean test profile. Point costs and availability vary by option, region and account.

## Install locally

Choose the ZIP for your browser above or under **Assets** in [GitHub Releases](https://github.com/naminc/rewards-stock-monitor/releases). Each package contains a built extension. GitHub's **Source code** archives require a [local build](#develop-and-build).

To verify your download, compare its SHA-256 hash with [SHA256SUMS.txt](https://github.com/naminc/rewards-stock-monitor/releases/download/v1.0.6/SHA256SUMS.txt). Extract the browser ZIP to a permanent directory with `manifest.json` at its root, or use the unpacked build directly.

| Browser | Extension manager     | Unpacked build       | Archive in `.output/`                    |
| ------- | --------------------- | -------------------- | ---------------------------------------- |
| Chrome  | `chrome://extensions` | `.output/chrome-mv3` | `rewards-stock-monitor-1.0.6-chrome.zip` |
| Edge    | `edge://extensions`   | `.output/edge-mv3`   | `rewards-stock-monitor-1.0.6-edge.zip`   |

1. Open the manager in the profile you use for Rewards. Enable **Developer mode**.
2. Choose **Load unpacked**, select the directory containing the manifest, then pin Rewards Stock Monitor.
3. Open [Microsoft Rewards](https://rewards.bing.com/redeem) and sign in yourself. The extension never signs you in or redeems items.
4. Visit a reward and choose **Add current page** in the popup. Alternatively, select **Add reward** and paste the official product URL in the form `https://rewards.bing.com/redeem/sku/<SKU>`.
5. Expand **Track another option** after discovery to add a denomination. Each row has separate check times, points, last availability, history, pause, alert and interval controls. The pencil edits a row. Use the dashboard for bulk actions.
6. Keep this browser and profile running. Browser sleep, throttling and network access can delay checks.

## How monitoring works

- The default interval is 10 minutes. Pick 5, 10, 15, 30 or 60 minutes globally or per item. Startup checks are enabled by default. Turning startup checks off still allows overdue work to resume. Check one item or the full list on demand.
- A service worker serializes requests, stores pending item IDs and restores missing alarms. One owned inactive tab handles up to six options per batch. Activation transfers control of that tab to you. The checker spaces product loads, applies exponential backoff, honors observable Retry-After responses and stops on verification or denied access. Resolve restrictions on the official site before resuming.
- **Chrome** loads the official page in the inactive tab. The isolated detector checks the SKU, heading, visible messages, pressed option, points, loading state and redemption control. It can select an option and waits for stable evidence. It never clicks the redemption button.
- **Edge** uses a temporary local reader tab because the tested Edge version rejected script injection at the Rewards origin. The reader fetches each exact SKU URL through the profile and inspects inert HTML. It requires corroborating signed-in product data, selected option and price for a positive result. JavaScript-only options or missing markup may return Unknown.
- The detector treats login, points eligibility, region restrictions, ambiguous markup and technical failures separately. An enabled control alone or a disabled control alone cannot confirm stock. Only a confirmed **Out of stock → Available** transition triggers a restock alert. Intervening unknown or login results preserve the last confirmed stock state. First observation of an available item establishes a baseline.
- Browser alerts are enabled by default. Sound follows the optional setting and OS preferences. Clicking a reward alert opens the official SKU. Automatic opening is off. Repeat transitions within the cooldown (default 30 minutes) are recorded without a new alert. Failed checks and sign-in issues can generate separate alerts.

### Stock and points eligibility

Stock and points eligibility are tracked separately for each option. A confirmed restock can generate an alert with **Available** and **Insufficient points** together. Earning enough points later does not trigger another alert. The extension does not read or store your points balance.

An explicit shortage without independent evidence leaves inventory **Unknown**. With a disabled redemption button the detector looks for a standalone in-stock message or an explicitly enabled, eligible offer in signed-in SKU data, plus a matching price and verified selection. A missing disabled flag is insufficient by itself. Conflicting, loading or unsupported pages may remain Unknown. "Enough points" is inferred from a verified enabled redemption action without a shortage warning. Final eligibility is determined by Microsoft.

The watchlist and history filters include both stock and points eligibility. CSV exports include both fields. Storage upgrades keep the last confirmed stock state and treat older shortage-only readings as unknown inventory. JSON watchlists remain compatible.

### Discounts and one-time coupons

Each check reads the selected option's visible price. A discount badge and a matching coupon line can describe the same saving. The monitor shows that saving once when the final price agrees with the original cost and discount. It never applies a coupon or spends points.

A single-use coupon may appear on several rewards at once. Redeeming one can change the other prices. Check again after using a coupon. The monitor never assumes a fixed amount, a monthly reset date or a separate coupon per reward. Each row shows the latest observation for that option.

A clear sold-out message with no enabled redemption action can establish stock even if the price is absent. An inconclusive check clears the last quoted price on the card and preserves confirmed stock history. Price changes alone never trigger a restock alert.

## Dashboard and data

Open **Overview** for recent activity, the last successful check and scheduled checks. Summary counts reflect the last recorded outcome, including paused rows. The observed average uses consecutive restock times for the same monitored option, pooled across retained history. A dash means there is insufficient data. These statistics do not forecast stock.

Use **Watchlist** to search, filter and manage up to 100 options. **Stock history** supports timeline and table views, search, local date boundaries, status and product filters, and CSV export of the filtered rows. Settings includes a full CSV export, JSON watchlist transfer and reset. Import merges valid v1 watchlists and skips duplicates. It never restores credentials, stock history or trusted stock readings. History is bounded to 3,000 events and 30 days by default. Retention can be changed to 1–365 days.

English is the fallback. Vietnamese browser locales select Vietnamese on first use. Change language or choose light, dark or system appearance in **Settings**.

## Optional Telegram alerts

1. In Telegram, create a bot with [BotFather](https://t.me/BotFather) using `/newbot`. Save the token privately. Start the bot in the destination chat or add it with permission to post.
2. Use the numeric chat ID from your own bot's incoming update (the `message.chat.id` field) or a public channel username such as `@example_channel`. See the official [Bot API](https://core.telegram.org/bots/api#getupdates).
3. Open **Notifications**, enable Telegram, enter both values and save. Approve the optional Telegram host permission and choose **Send test message**.
4. Disable Telegram and save to forget the token and chat and release the permission. Local storage is not an encrypted secrets vault.

The integration sends plain text using [sendMessage](https://core.telegram.org/bots/api#sendmessage). It limits attempts to three, stops on invalid credentials and refuses long rate-limit retries. Exports omit bot settings. Read [Privacy](PRIVACY.md) before enabling delivery.

## Permissions and security

| Access                                  | Purpose                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `storage`                               | Local settings, monitored items, history and durable queue. Session storage holds temporary tab ownership.   |
| `alarms`                                | Scheduled checks and recovery after worker suspension.                                                       |
| `notifications`                         | Restock, login, error and test notifications.                                                                |
| `https://rewards.bing.com/*`            | Recognize supported active tabs and check official redemption pages. Only validated SKU paths are monitored. |
| `scripting` (Chrome)                    | Run the bundled isolated probe on the temporary Rewards tab.                                                 |
| `webRequest` (Chrome)                   | Read the status and Retry-After of the owned tab's main SKU navigation. No blocking or modification.         |
| `https://api.telegram.org/*` (optional) | Send messages only after explicit opt-in.                                                                    |

No `tabs`, `activeTab`, cookie or blanket host permissions. No remotely hosted executable code. Product images may be loaded directly from Bing. See [Security](SECURITY.md) and [the implementation review](docs/VERIFY.md).

## Develop and build

Use Node.js 22.24 and pnpm 10.26.1. TypeScript 6 is pinned to the supported range of the lint parser. WXT uses Vite, React, Tailwind and Lucide. Zod validates storage, page results, messages and imports.

```sh
pnpm install
pnpm dev
pnpm dev:edge
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm zip
```

The two dev commands start separate development sessions. Run one at a time. Build and ZIP each target both browsers. Regenerate PNGs from [the original SVG](public/logo.svg) with `pnpm icons`. Use `pnpm format` for Prettier.

```text
entrypoints/       MV3 worker, popup, dashboard and Edge reader
core/              typed schemas, migration, history, statistics and locales
services/          page detection, tab lifecycle, scheduler, storage and alerts
ui/                shared React controls, screens and Tailwind styles
public/            packaged SVG, PNG icons and temporary tab page
scripts/           icon generation, browser smoke and restart tests
tests/             Vitest suites and sanitized HTML fixture
docs/              screenshots, release materials and verification
.github/workflows/ checks and release artifacts
```

## Troubleshooting and limitations

| Symptom                       | What to check                                                                                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Unknown or inconsistent price | Compare the selected option on the official page. Changing layouts, localization, loading, promotions or unsupported widgets may prevent confirmation. |
| Sign in required              | Sign in manually in the same profile. A redirect or unavailable profile session may look like a login prompt.                                          |
| Verification or rate limit    | Complete verification manually. Respect the next allowed time.                                                                                         |
| No restock notification       | Confirm an earlier out-of-stock reading, cooldown, global and item preferences, browser permissions and OS focus settings. Check delivery events.      |
| Missing Telegram message      | Verify the bot token, chat ID, chat membership, optional permission and ability to post.                                                               |
| Missing checks                | Confirm the browser is running, the item is enabled and the correct browser package is installed.                                                      |

Alerts are best effort. A crash between saving a transition and sending may lose an alert. A network timeout after Telegram accepts a request may cause a retry. Unavailable pages and unsupported options are never evidence of a restock. Microsoft may change page structure and terms at any time.

## Roadmap

Expand verified signed-in fixtures across regions, add more locale-specific status evidence and measure compatibility with future browser releases. See [Contributing](CONTRIBUTING.md), [Changelog](CHANGELOG.md), [verification](docs/VERIFY.md) and [release materials](docs/RELEASE.md).

## Author and license

[Developed by naminc](https://naminc.dev) · [GitHub](https://github.com/naminc)

© 2026 naminc · [MIT License](LICENSE)

Rewards Stock Monitor is an independent browser extension and is not affiliated with, endorsed by, or sponsored by Microsoft, Bing, or Microsoft Rewards.
