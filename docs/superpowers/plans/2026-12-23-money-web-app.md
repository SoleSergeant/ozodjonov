# Money and Website web app: plan

**Goal:** the private app at `/app`, and Keystatic restyled with Money inside.
**Spec:** `docs/superpowers/specs/2026-12-23-android-money-design.md` (first part).
**Stack:** the existing Astro site, React, Upstash Redis, WebCrypto, Tesseract.js. Tests: `node --test`.
**Execution:** in this session, one task after another, tests first for the logic.

## Constraints

- Amounts are whole numbers in the smallest unit (x100). So'm and dollars are never added together.
- The server never receives a readable entry, the password or the recovery code.
- `src/app/` must not depend on Astro, so the Android app can reuse it. Styles stay under `.oz`, so Money can sit inside Keystatic.

## Tasks

1. `src/app/money/{types,parse,stats,receipt}.ts`: reading a typed line, totals, reading a receipt's text. `tests/money.test.mjs`
2. `src/app/vault/crypto.ts`, `src/lib/vault.ts`, `src/pages/api/app/{vault,records}.ts`: keys, sign-in, encrypted records. `tests/vault.test.mjs`, against a real Redis
3. `src/app/vault/store.ts`: storage on the device, offline use, syncing between devices
4. `src/app/ui/`, `src/pages/app.astro`: the Money screens
5. `src/app/receipt/`: reading screenshots in the browser
6. `src/lib/publish.ts`, `src/pages/api/app/site.ts`: movies, suggestions, blog. `tests/publish.test.mjs`
7. Keystatic look and Money page
8. Whole-app check in a browser, laptop and phone, light and dark

## Most likely to go wrong

- Two devices edit the same entry while one is offline: the latest change wins and nothing is duplicated.
- A repeating item is created on both devices: it appears once.
- A month with no earlier month, or shorter than this one: the comparison still makes sense.
- A receipt shows a balance, fee or phone number: it isn't taken as the amount.
- The diary file changed on GitHub meanwhile: no film is lost.
