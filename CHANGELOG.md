# Changelog

## 1.0.6

- Track stock and points eligibility separately. Alert on confirmed restocks even when points are insufficient. Preserve the previous confirmed stock through uncertain checks.
- Display eligibility in both languages, watchlist and history filters, CSV, browser alerts and optional Telegram alerts. No balance is retained or sent.
- Upgrade local storage from v1 to v2 while preserving watches, preferences, history, cooldowns and the previous confirmed stock. Watchlist JSON stays at v1.

## 1.0.5

- Check each reward's current point cost independently. Handle single-use offers, spent coupons and returns to full price without a calendar reset or a fixed discount.
- Clear stale prices after inconclusive checks and show verified savings in watchlists and alerts. Keep sold-out readings independent of pricing.
- Separate coupon controls from denominations and support single fixed-cost offers. Generalize setup instructions, screenshots and smoke tests across rewards.

## 1.0.4

- Recognize the discount badge and applied coupon as one adjustment when both show the same amount. Verify the displayed cost against the selected SKU and use it for that option only.
- Added English and Vietnamese regression cases for coupon pricing, conflicting discounts, absent final prices and disabled redemption controls.

## 1.0.3

- Match point costs to the selected SKU when a reward shows an original price, savings or repeated prices. Ignore crossed-out amounts, option labels and balance indicators.
- Separate missing prices from conflicting prices in English and Vietnamese. Explicit sold-out and insufficient-points messages are evaluated independently of pricing on a verified option.
- Added a digital currency regression fixture and kept the gift card restock check in both browser tests.

## 1.0.2

- Check loading indicators on the selected option and redemption controls. Unrelated pending widgets no longer hide a complete stock reading.
- Resolve completed streamed HTML segments in the Edge reader, including nested redemption controls, without executing remote scripts.
- Keep the configured interval for inconclusive readings and repair long delays inherited from 1.0.1. Network failures and server rate limits retain backoff.

## 1.0.1

- Recognize English point costs such as 5,460 pts and keep the account balance separate from the price of an offer.
- Read product data split across streamed page fragments. Keep the reward name and options while loading and distinguish a points progress meter from a loading indicator.
- Show the reason for new inconclusive checks in the watchlist and activity feed. Older history stays as recorded.

## 1.0.0

- Introduced a local watchlist, separate denomination settings, scheduled Chrome and Edge checks, and English and Vietnamese interfaces.
- Added transition-based browser alerts, optional Telegram delivery and manual controls for verification challenges.
- Added bounded history, watchlist JSON import and export, CSV reports and an overview based on observed events.
- Added the MIT license, original radar icon, test fixtures, smoke checks and CI artifacts.

See [verification status](docs/VERIFY.md) before distribution.
