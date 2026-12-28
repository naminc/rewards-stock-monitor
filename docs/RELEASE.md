# Rewards Stock Monitor 1.0.6

## GitHub release draft

[Developed by naminc](https://naminc.dev) · [GitHub](https://github.com/naminc) · © 2026 naminc · [MIT License](../LICENSE)

**Never miss a restock.** Track individual Microsoft Rewards options on desktop Chrome and Edge. Version 1.0.6 separates stock from points eligibility and includes local stock history, configurable 5–60 minute checks, browser alerts, optional Telegram delivery, and English and Vietnamese interfaces.

Download the ZIP matching your browser, extract it and follow the [installation steps](../README.md#install-locally). Keep the profile running. Stock results depend on the current page, region and account. See [verification scope](VERIFY.md) before using an alert to make a decision.

Attach `rewards-stock-monitor-1.0.6-chrome.zip` and `rewards-stock-monitor-1.0.6-edge.zip`. Generate checksums from the exact files attached. CI produces artifacts only. Publishing and signing are separate maintainer actions.

## Store listing for Chrome Web Store and Microsoft Edge Add-ons

**Name** — Rewards Stock Monitor

**Short description** — Track Microsoft Rewards items by option and get alerts when previously unavailable rewards return.

**Category** — Productivity

**Description**

Add a Microsoft Rewards redemption link or pick the reward you're viewing. Track each denomination separately, see the latest point cost and verified savings, and get a notification after a confirmed return to stock. Choose your check interval and pause individual rewards whenever you like.

Use the dashboard to review recent changes, search your watchlist, export a CSV or move your list with JSON. English and Vietnamese are included, with light, dark and system appearance.

Checks use temporary inactive tabs while your browser profile runs. You sign in and redeem manually. The extension never spends points. If the page cannot be verified, availability may be unknown. Browser notifications are on by default. Telegram is optional and sends selected reward information to your chosen chat after consent.

Rewards Stock Monitor is an independent browser extension and is not affiliated with, endorsed by, or sponsored by Microsoft, Bing, or Microsoft Rewards.

**Chrome-specific note** — The Chrome version inspects rendered Rewards SKU pages and can select a denomination in a temporary tab.

**Edge-specific note** — The Edge version reads the returned HTML for each SKU in a local temporary tab. Some interactive-only offers cannot be verified.

## Review materials

- Single purpose is to track the availability of user-selected Microsoft Rewards items and alert users to restocks.
- Upload the matching browser archive. The original 128 px icon is in `public/icon/128.png`. Dashboard screenshots at 1280 × 800 are in `docs/screenshots/overview.png` and `docs/screenshots/settings-vi.png`.
- Use [PRIVACY.md](../PRIVACY.md) as the privacy notice. Verify that a public, stable URL serves it before submission. Link support to the repository's Issues page after enabling it.
- Declare processing of user-selected redemption URLs, product content and local status history. State that visits and thumbnail requests reach Microsoft. Optional Telegram transmission includes the chat identifier, user-supplied bot credential and chosen reward information including points eligibility on restocks. No developer server, advertising, resale, telemetry, Microsoft credentials, or general browsing history collection.
- Both packages need storage for watchlists, history, preferences and temporary tab IDs, alarms for scheduling, notifications for local alerts, and the Rewards host for recognizing SKU links and reading product pages. Chrome additionally requires scripting for the packaged detector and webRequest for main-document response status and Retry-After. Neither package needs broad tab access. Telegram host access is optional and requested only on saving an enabled configuration.
- Reviewers can start with any supported reward from the official redemption catalog in their region. A signed-out profile can review discovery and login status. Browser test alerts work without an account. For live stock review use an eligible account and the [manual checks](VERIFY.md). No account or bot credential ships with the product.

Before release, complete outstanding checks, verify permission prompts and the two production manifests, confirm the privacy URL and select the appropriate store-specific note. Do not publish from CI.
