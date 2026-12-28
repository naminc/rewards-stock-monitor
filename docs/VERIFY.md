# Verification record and manual checklist

## Coverage for 1.0.6

- Vitest uses sanitized fixtures and mocks for stock outcomes, selection, discount changes, login, access restrictions, ownership, timeouts, scheduling, retention and delivery. The shared-coupon scenario models two rewards, a return to full price, a browser restart and a later discount. The dates and promotion terms in the fixtures are illustrative.
- The browser smoke test uses isolated profiles. It checks a gift card restock with insufficient points, one native notification API call, a later eligibility change without a repeat alert, a digital code with two options and one discount shown twice, a return to full price without a second alert, language/theme persistence and bulk removal.
- A signed-out Edge check of a public digital reward in 1.0.5 returned two options, a 13,400-point price and a login prompt. Earlier checks in Chrome for Testing also found multiple options. These observations do not establish a signed-in price. The restart test verified alarm recovery without an early check when startup checks were disabled.
- Real signed-in pricing and stock transitions, account-specific coupon rules, Telegram delivery, desktop notification visibility and sound, interactive stable Chrome installation and store review remain pending. Load unpacked manually for retail Chrome. A command-line attempt to load that browser did not start the worker.

The public page displayed an h1, a radiogroup of type-button controls with aria-pressed, a split number and points unit, a disabled action button and a signed-out warning. It streamed parts of the page outside main. Its inline product list included SKU-specific href, price, group and denominationTitle. Those non-contractual fields only corroborate the UI. No private endpoint is assumed. Edge denied scripting on this host during testing. The Edge package uses the regular HTTPS redemption document and no scripting or webRequest permission.

## Reproduce

After `pnpm build`, install the Playwright browser with `pnpm exec playwright-core install chromium`. The following commands use isolated profiles. Default smoke tests intercept the sample SKU with a synthetic document. They do not require a Rewards account. The Edge build can also be checked with installed Edge by setting `BROWSER_CHANNEL=msedge` for that command.

```sh
node scripts/smoke.mjs chrome
node scripts/smoke.mjs edge
node scripts/restart.mjs
```

For a deliberate public-page check, append `--live SKU [SKU...]` to a smoke command, replacing the arguments with identifiers from supported official product URLs. This contacts Microsoft and expects the signed-out login prompt. Availability of public pages varies by market. Use `node scripts/smoke.mjs chrome --screenshots` to refresh the neutral screenshots in an isolated profile.

## Manual release checks

- [ ] Extract each browser's ZIP separately. Load its root on stable desktop Chrome and Edge. Check the extension manager for worker or CSP errors and compare permissions with the README.
- [ ] Open a supported reward. Add the current page, try a duplicate and an unrelated link. Confirm that no existing tab is closed. Activate a temporary tab during another check and verify it is retained.
- [ ] Sign in manually in a test profile where eligible. Compare every value with the visible page for each enabled denomination. Check ordinary, discounted and insufficient-points states. Verify selected option and price after a switch. Do not confirm any redemption.
- [ ] In a low-points test profile, check for a confirmed stock change while redemption is disabled. Verify the inventory badge and separate eligibility label, notification, history filters and CSV. A shortage warning alone must leave stock unknown. Compare again after eligibility changes independently. Verify there is no extra alert. Live signed-in low-points behavior remains unverified.
- [ ] Compare two eligible rewards while a single-use coupon is offered. Check that repeated savings labels count once and balances never appear as prices. Confirm the monitor leaves the coupon selection untouched.
- [ ] Check a sold-out option with no coupon. When stock returns, compare the displayed final price with and without a discount when possible. Verify the disabled action alone stays inconclusive.
- [ ] After a coupon expires or is used independently, recheck both rewards. Confirm the new prices and no restock alert for price-only changes. At the next monthly offer, verify that a new saving appears only after the site shows it.
- [ ] Observe an actual natural restock. Confirm one alert for the affected option, none for unchanged availability, correct click destination, cooldown and sound settings. Check that automatic open requires opt-in.
- [ ] Test the shortest interval, pause/resume, disabled startup checks, browser restart, worker termination, offline recovery and a missed alarm. Simulate rate limits or challenges with fixtures only.
- [ ] Test browser and OS notification controls. Opt in with a disposable bot, send one test, verify chat output and no link preview, disable it and check optional permission removal.
- [ ] Exercise both languages, themes, keyboard navigation, search, filters, bulk actions, price changes and analytics. Export, clear and import the watchlist. Confirm no Telegram values in exports and verify reset.
- [ ] Check current policies, listing text, screenshot rights and public privacy URL before submitting anything.

## Design references

[WXT entrypoints](https://wxt.dev/guide/essentials/entrypoints.html), [MV3 worker lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle) and [alarms](https://developer.chrome.com/docs/extensions/reference/api/alarms) informed the durable queue and recovery alarm. Edge uses the [extension cross-origin request model](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests).

The [Microsoft Services Agreement](https://www.microsoft.com/en-us/servicesagreement) addresses automated searches for points, program abuse and circumventing restrictions. This implementation only observes selected redemption pages, makes no search or earning requests, never redeems, and stops for access challenges. The review does not establish Microsoft authorization for every market. If monitoring is disallowed in a user's context, switch monitoring off and use the watchlist's manual links.

The [Chrome Web Store policies](https://developer.chrome.com/docs/webstore/program-policies/policies) and [Edge Add-ons policies](https://learn.microsoft.com/en-us/legal/microsoft-edge/extensions/developer-policies) informed the single purpose, narrow permissions, bundled executable code and optional Telegram disclosure. Store approval is pending.
