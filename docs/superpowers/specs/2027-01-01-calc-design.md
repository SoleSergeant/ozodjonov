# Calculator at /calc

**Why:** an AS level calculator for online lessons, easier than the ones online, laid out like a Casio.
**Goals:** everyday AS Maths (Cambridge 9709 Papers 1, 2, 4, 5); usable in a narrow window beside a video, and on a phone.
**Not goals:** graphs, algebra, exam use (computers aren't allowed there), anything that needs an account or a paid service.

## Approaches
1. **A page on this site (picked by the owner).** Free, no key. Pictures are read by the Tesseract copy the money app already uses; speech by the browser.
2. A page inside Claude. Reads pictures better, but not at ozodjonov.com.
3. A browser extension. One-click capture, but must be installed and doesn't work on phones.

## Decisions
- Design: the "AS level design" mockups: Calculate, Solve, Table, Statistics; no SHIFT.
- Welcome, word for word: "your brain couldn't do it, now you come to me". Shown once per tab; any key skips it.
- Exact answers (fractions, roots, π) come from exact arithmetic, not from guessing at decimals.
- What a picture or speech gave is always shown for checking before it is used.
- The microphone is allowed on /calc only (`scripts/subdomain-routes.mjs`).

## Parts
`src/calc/math.ts` reading and working out · `tools.ts` equations, tables, statistics · `speech.ts` words to maths ·
`picture.ts` picture text to maths · `ui.ts`, `style.css`, `src/pages/calc.astro` the page · `tests/calc.test.mjs`.
