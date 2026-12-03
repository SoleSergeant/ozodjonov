# Ideas for ozodjonov.com

The site already has a strong identity: the whole thing reads like a screenplay, it's split across four subdomains, it's edited in Keystatic, and it has likes, film suggestions, a montage and OG cards. These ideas build on that identity. They're grouped by section and roughly ordered by **value ÷ effort** inside each group.

Status: ✅ done on branch `claude/adoring-lovelace-qpe1w0` · ⭐ recommended next · 💡 later

---

## Already done on this branch

- ✅ **Leading men update by themselves.** The build saves the top-billed cast of every diary entry (`src/data/credits.json`, from TMDB). Actor pages and counts are worked out from it, so a new film shows up under its actors with no list to edit. Typed titles still work as extras, and a new **"Not in"** field in the admin removes wrong matches. Leading men are ordered by how many of their films you've seen.
- ✅ **Search by any actor** in the diary, not only the leading men.
- ✅ **Leading men are the most frequent faces**: the 8 men who appear most often in the diary, picked on every build. Admin "Actor notes" add a note, fix films, or keep someone out ("Never a leading man").
- ✅ **Ratings and verdicts**: ½–5 stars and a one-sentence verdict per diary film, shown under the poster, with a "★ Top rated" filter.
- ✅ **Decade chart** (by release year) that also works as a filter.
- ✅ **"Can't decide? Pick one"** spotlights a random poster from the ones showing.
- ✅ **Previous and next scene** links at the end of every blog post.

- ✅ **⌘K / Ctrl+K search** across posts, pages, films, actors, collections and books (header button too).
- ✅ **Blog posts**: reading progress bar, "Scene list" table of contents (posts with 3+ headings), "If you liked this scene" related posts.
- ✅ **Quote cards**: select text in a post → "Share as image" makes a screenplay-styled square image (shares on phones, downloads on desktop).
- ✅ **Bookshelf** at www.ozodjonov.com/books: a reading diary edited in the admin under "Reading", covers found on Open Library automatically.
- ✅ **Guestbook** ("Sign the call sheet") at /guestbook, with approval at /guestbook/admin (same password as /suggestions).
- ✅ **Fonts served from the site** (no Google Fonts), **fade-to-black page transitions**, **Vercel Web Analytics** (turn on in the Vercel dashboard).

Not wanted for now: newsletter, /now page, projects page, Uzbek version, /uses.

---

## Movies (movie.ozodjonov.com)

1. ✅ **Ratings and one-line verdicts.** Add an optional `rating` (½–5 stars, or a "Two thumbs / One thumb" scale) and a `verdict` field per diary entry. Show them on hover or under the poster, and add a "Highest rated" filter. This is what makes a film diary personal rather than a list.
2. ⭐ **A page for every film** (`/film/<slug>`): poster, year, director, runtime, your rating, verdict, reflection, the leading men in it, which collections it's in, and every date you watched it. Turns posters into real links and gives search engines hundreds of pages.
3. ⭐ **Director pages, like the leading men.** Save the director in `credits.json` alongside the cast and get "The directors" (Nolan, Scorsese, Fincher…) with no extra typing.
4. ⭐ **Year in review ("Wrapped")** at `/movies/2026`: total titles, hours watched (runtime from TMDB), top actor, top director, most-watched decade, longest film, first and last film of the year. Plus a shareable OG image for each year.
5. **Watchlist ("Coming soon")**: a Keystatic list of films you plan to watch. Visitor suggestions you accept could move there with one click from `/suggestions`.
6. **Letterboxd sync**: import or export the diary as CSV so it stays in step with Letterboxd if you use it.
7. **Rewatch streaks and "anniversaries"**: "One year ago today you watched *Prisoners*" on the diary page.
8. **Genre and country breakdowns** from TMDB (needs one more field saved by the build script).
9. **Visitor reactions on films** (reuse the blog like system): "Seen it too" counter per poster.
10. **Compare taste**: a visitor ticks films they've seen and gets "You've seen 34% of my diary" plus a list of the ones they haven't seen. Shareable, and very viral for a film diary.
11. **Collections built from rules**: like `allUzbek`, allow "all films by director X" or "all films with actor Y", so collections update by themselves too.

## Blog (blog.ozodjonov.com)

1. ⭐ **Newsletter**: an email signup ("Get the next scene in your inbox") using Buttondown or Resend, sent from the RSS feed. The single biggest thing for building an audience.
2. ⭐ **Reading progress bar** styled as a film strip at the top of long posts, and a "time left" counter.
3. ⭐ **Table of contents** for posts with headings, as a "scene list" on the side on desktop.
4. **Series**: group posts into multi-part "acts" (a `series` field), with "Act II of III" navigation.
5. **Tags pages**: the tag field exists but no post uses it yet. Once used, add `/tags/<tag>` pages.
6. **Related posts** by shared tags or linked films.
7. **Footnotes as "director's notes"**: margin notes on desktop.
8. **Uzbek / English versions** of posts (Astro i18n), since you write from Fergana.
9. **Highlight to share**: select a sentence and get a quote card image to share on Telegram.
10. **Comments via Telegram**: link each post to a discussion thread in a Telegram channel.

## Home and identity (www.ozodjonov.com)

1. ⭐ **"/now" page**: what you're building, reading, watching and studying this month. Easy to update from Keystatic, and people love it.
2. ⭐ **Projects showcase** with screenshots and outcomes (the CV already has the data; give it a visual page).
3. **"/uses"**: your setup, apps and tools.
4. **Reading diary** (books), built exactly like the film diary, with covers from Open Library.
5. **Guestbook** ("Sign the call sheet"), stored in the same Redis as likes and suggestions.
6. **Command palette** (⌘K / Ctrl+K) to jump to any post, film, actor or page.
7. **Telegram channel feed**: show your latest Telegram posts on the home page.

## CV (cv.ozodjonov.com)

1. ⭐ **Download as PDF** button (print stylesheet or a generated PDF at build time).
2. **Timeline view** of experience and honors.
3. **Uzbek and Russian versions**.

## Technical and quality

1. ⭐ **Store credits.json between builds.** Right now Vercel looks up the cast of every film on each build (about 400 quick TMDB requests). Running `npm run posters` once locally with a TMDB key and committing `src/data/credits.json` makes builds faster and the data reviewable.
2. ⭐ **Analytics**: Vercel Web Analytics (privacy-friendly, no cookie banner) to see which posts and films people read.
3. **Self-host fonts**: Courier Prime is already in `src/assets/fonts`; serving it locally instead of from Google Fonts makes the first load faster and more private.
4. **Image optimisation**: proxy TMDB posters through Astro's image service for AVIF/WebP and blur placeholders.
5. **View transitions**: Astro's `<ClientRouter />` with a "cut" or "fade to black" transition between pages fits the screenplay theme perfectly.
6. **Search across the whole site** with Pagefind (static, no server).
7. **PWA / offline**: installable on a phone, diary readable offline.
8. **Tests**: a small Vitest suite for `src/lib/films.js` (actor matching, collections, poster keys) so admin edits can't silently break pages.
9. **Broken-title check in the admin build**: titles typed in collections or actors that don't match the diary are only logged. Surface them on a private `/health` page.

---

### Suggested next three

1. A page for every film, with director pages (Movies 2 + 3)
2. Newsletter signup (Blog 1)
3. Year in review (Movies 4)

Together they make the site something people come back to, not only visit once.
