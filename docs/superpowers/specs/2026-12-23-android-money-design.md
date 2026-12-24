# The app: Money and Website

Status: approved by the owner on 23 December 2026 ("Build the app here"), with one later addition: restyle the Keystatic admin and put Money inside it.

**This first part is current. Where the older Money notes below disagree with it, this part wins.**

## What changed and why

On weekdays the owner is on a laptop and can't reach their phone. So the laptop is a full way to use Money, not an extra, and it comes first. The app also adds movies, shows visitors' film suggestions and publishes blog posts.

| Way to log on weekdays | Good | Bad |
|---|---|---|
| **Private web page plus phone app (chosen)** | Full Money on both, kept in step | Data has to pass through a server |
| Telegram bot | Very quick | Telegram can see the spending |
| Catch up later on the phone | No syncing | Payments get forgotten |

## Order

1. Web app at `/app`, for laptop and phone browsers: Money, then Website (movies, suggestions, blog). Keystatic gets the same look and a Money page.
2. Android app: the same screens in a native shell (Capacitor), adding the home-screen button, fingerprint, Android's Share menu and the evening reminder. This replaces the Kotlin plan below, so the screens are built once.
   - Built as a small native shell in `android/` without Capacitor or any other library: a web view that shows only `www.ozodjonov.com/app`. The page is kept on the phone, so it also opens without internet after the first time, and website updates reach the app without a new install.
   - `src/app/phone.ts` is everything the page asks the phone for. The home-screen button, the Quick Settings tile and the Share menu open `/app?quick=1`, which shows only adding: no totals, history or past shops, because it opens without the lock.
   - Before the evening reminder the app opens `/app?check=1` unseen, so something added on the laptop also counts.
   - Publishing uses the website admin's GitHub sign-in, once, inside the app.
   - The app is signed with the owner's own key, which is never in this repository (`android/app/build.gradle` says how to pass it). An update must use the same key and a higher `versionCode`.

## Look

As drawn in `docs/mockups/app/`. Laptop: a side menu with Money (Home, History, Insights) and Website (Movies, Suggestions, Blog). Phone: tabs for Home, History, Insights and Website, plus Add.

## Entering a payment on a laptop

One line, then Enter: `25000 taxi`. What was understood shows beside it before saving.

- Amounts: `25000`, `25 000`, `25k`, `1.2m`, `$12.50`, `12.50 usd`. A leading `+` means received.
- Words: a category name, `card` or `cash`, `yesterday`. Anything else is the shop, whose last category is reused. An unknown shop goes to Other.
- Payment screenshots can be pasted, dropped or chosen. They are read in the browser and never uploaded.

## Privacy and syncing

- Entries, settings and blog drafts are encrypted on the device. The server stores only unreadable records, their count and when they changed.
- One password unlocks everything. A recovery code, shown once, can set a new password. Without the password, the code or an unlocked device, the data can't be recovered.
- Only the owner's GitHub account can set the password the first time.
- A device locks after 12 hours without use. The data stored on it is encrypted too.
- Works offline once opened; changes sync later. If two devices change the same entry, the latest change wins.
- Money never goes to GitHub or into logs.

## Website part

- **Movies:** search finds the title, year and poster. Rating, verdict, date watched, rewatch, Uzbek cinema and series are saved to that year's diary file.
- **Suggestions:** "I watched it" opens the movie form filled in; saving removes the suggestion. Delete removes it.
- **Blog:** drafts stay encrypted in the app. Publish saves the post to the website's files.
- Publishing uses the owner's Keystatic sign-in, or a `GITHUB_TOKEN` set in Vercel. The token is needed on devices without that sign-in.

## Keystatic

It keeps every feature and gets the app's font, colours, spacing and rounded shapes, in light and dark. Money comes first in its menu.

## Later

Statement import, an encrypted backup file, photos inside blog posts.

---

# Earlier notes: Money on Android

## Why

The owner wants one Android app to run everything they've built and to see where their money goes. Payment alerts aren't available to read, so spending can't be tracked automatically. Entry has to be quick enough to become a habit. The app only monitors: it shows clearly what was spent and received, and nothing more.

The whole app is several projects. This document covers the first: the app itself and Money. Later releases, each with its own design, in this order:

1. Inbox (guestbook, film suggestions, flower applications) and Create (films, books, posts, island days)
2. Files (Sandiq)
3. Bank statement import, once there is a real statement to work from

"Everything" means the website, My 2027 and Sandiq. It does not mean the phone's own settings.

## Goals

- Log a payment from the home screen in about three seconds: amount, then category.
- Share a payment screen or screenshot to the app and confirm what it read.
- See today, this month, categories and past months at a glance.
- Feel as modern, clear and simple as the best finance apps. Everyday use needs no explanation.

## Not in this release

- Website, My 2027 and Sandiq features. No empty tabs for them either.
- Statement import, reading SMS or notifications, bank connections.
- Balance checks, account balances, transfers and budgets. The owner asked for monitoring only. Without checks, a calculated balance would drift from the real one whenever a payment was forgotten.
- Several users, syncing between devices, iPhone, Play Store.

## It would be a failure if

- logging takes long enough that the owner stops doing it;
- a misread receipt is saved without being confirmed;
- financial data reaches the website, GitHub or any server;
- a lost phone or an app update loses the history.

## Approaches

| Way in | Good | Bad |
|---|---|---|
| Quick entry | Fast, works for cash and cards | Depends on habit |
| Share a receipt | Less typing, records the shop | Still one action per payment; can misread |
| Statement import | Catches everything | Late; depends on each bank's format |

**The owner chose quick entry plus receipt sharing, with Money built first.** Statement import waits. A reminder and repeating items help with forgotten payments. The owner turned down a weekly balance check, so an unlogged payment is missing from the totals.

## What the owner sees

Three tabs, with an Add button always in the same place:

- **Home:** the month's total, how it compares with the same day last month, a line for this month against last month, and today's entries. Tapping the month switches to an earlier one.
- **History:** every entry grouped by day, with search and filters. Entries can be edited or deleted, with undo.
- **Insights:** spending by category, and by month or year. Tapping a category shows its weeks and the shops where the money went. Received money is shown here too, separate from spending.

### Quick entry

- A home-screen widget and a Quick Settings tile open the number pad directly.
- Tapping a category saves and closes. "Saved, Undo" shows for a few seconds.
- It is spending, dated now and paid the same way as last time (card or cash), unless changed. Received, date, currency and note are one tap away.
- The seven most-used categories show first, then More.
- It works without the app's own lock (the phone itself must be unlocked), because it shows no totals or history. Everything else is behind the lock.

### Receipt sharing

- The app appears in Android's Share menu for images and text. PDFs are left out of this release.
- It reads the amount, currency, date and shop, then opens quick entry filled in. **Nothing is saved until the owner confirms.**
- If several amounts are plausible, they show as choices. If none is, the field is empty. It never guesses silently.
- The image shows above the fields and is discarded after saving or cancelling.
- If the same amount and shop already exist within ten minutes, it warns of a possible duplicate.
- It remembers the category last used for each shop and suggests it next time.

### Card, cash and currencies

- Each entry is marked card or cash. There are no accounts to set up and no card numbers.
- So'm is the default. An entry can be in US dollars. Totals in so'm and dollars are always shown separately, never converted into one number. **Changed later:** an amount typed in dollars is converted while entering it, at the Central Bank's current rate, and saved in so'm with the dollars and the rate beside it. Entries already in dollars, and repeating items in dollars, stay in dollars.

### Reminder and repeating items

- **Evening reminder:** at 21:00, only if nothing was logged that day. Time and on/off are in settings.
- **Repeating items:** weekly or monthly income, rent and subscriptions add themselves on their date and are marked as automatic. If the phone was off, missed ones are added once at the next start. A monthly item on the 31st falls on the last day of shorter months. They live in settings.

Months are calendar months in the phone's time zone. When there is no earlier month to compare with, the comparison is left out.

### First start

Set up the lock, choose categories from a starter list (Food, Cafe, Taxi, Shopping, Home, Phone and internet, Study, Health, Fun, Other), then offer the widget. Categories can be renamed, reordered and archived. Archiving keeps old entries.

## Privacy and safety

- The Money release has **no internet permission**, so it can't send data anywhere. When a later release needs internet, financial data still never goes to the website or GitHub.
- The database is encrypted, with its key in Android's secure key storage. Android's own cloud backup is off, since it would copy data without the owner's say.
- The lock uses fingerprint or the phone's PIN and returns after one minute away. The app's contents are hidden in the app switcher and screenshots are blocked.
- Reminders never show amounts.
- **Backup:** one encrypted file, protected by a passphrase the owner chooses, saved wherever they pick (Drive included, through Android's file picker). The app reminds them monthly. Restoring works on a new phone. It replaces the current data, after a confirmation. A forgotten passphrase can't be recovered, and the app says so when it is set.
- CSV export is available for spreadsheets, with a warning that it isn't encrypted.
- No crash or analytics service. Errors never put amounts or shop names in system logs.

## Constraints found

- Google's on-device text reader (ML Kit) supports Latin letters but not Cyrillic, so shops written in Russian or Cyrillic Uzbek would come out wrong. Tesseract has Uzbek (Latin and Cyrillic), Russian and English models and runs offline.
- Reading quality on the owner's real payment screens is unproven. Sharing is worth keeping only if amounts are right most of the time; test it early with redacted screenshots from the owner.
- Google is introducing developer verification for apps installed outside the Play Store. Installing stays possible, but the phone may show a warning or need a one-time setting with a one-day wait. Google says this expands worldwide in 2027. Google also offers free limited accounts for up to 20 devices. Recheck when it's time to install.
- This repository is public. Real receipts, statements, exports, backups and signing keys must never be committed; test samples are invented.
- An update must be signed with the same key as the installed app, or Android refuses it. The key must live outside the repository, with a copy kept by the owner.
- No Android emulator with hardware acceleration in the build environment. Logic and screens are tested there; the widget, fingerprint, sharing and notifications need a check on the owner's phone.

## How it is made (builder's calls)

- Native Android in Kotlin with Jetpack Compose, in `android/` in this repository. Native, because the widget, Share menu, tile, fingerprint and reminders are the point. Android 8 or newer.
- Room over SQLCipher for storage, Glance for the widget, WorkManager for reminders and repeating items, Tesseract for reading.
- Amounts are whole numbers in the smallest unit (tiyin, cents), never decimals. Totals are calculated from entries, not stored.
- The receipt reader has two parts: image to text, and text to fields. The second is plain Kotlin, tested on sample texts in all three scripts.
- English interface, with text kept in resource files so Uzbek can be added.
- Look: its own modern style, not the website's. Light grey background, white rounded cards, one strong blue for actions and charts, soft coloured icons for categories, large clear totals, light and dark. Typeface: Onest, which covers Latin and Cyrillic. Green is only for good news and received money.
- Checks run in GitHub Actions beside the existing ones, only when `android/` changes.

## Tests that matter

- Totals, months, comparisons with last month (including months of different lengths), currencies and repeating items, including undo and late entries.
- Amount reading: `25 000`, `25,000.00`, `25.000,00`, `25 000 so'm`, `25 000 сум`, `$12.50`; fees, balances and phone numbers on the same screen; no amount at all.
- Backup, wipe, restore; wrong passphrase; damaged file. A failed restore leaves existing data untouched.
- Every database version upgrades without losing entries.
- The built app declares no internet permission.

## Done when

The owner has the app installed, can log a payment from the widget in about three seconds, has shared a real receipt and confirmed it, and has restored a backup successfully.

## Left to the builder

Screen details, icons, animation, chart style, library versions and code structure.

## Island

The island ("My 2027", `/island`) has its own place in the menu, on the phone and the laptop. It's the same page, shown inside the app. The unlocked app gives the browser a pass (an HttpOnly cookie, two hours, renewed while the island is open), so the island's password isn't asked for. The pass ends when the app locks. `/island` on its own still asks for its password.
