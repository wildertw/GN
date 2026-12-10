# 2026 End-of-Season Recap Magazine — Design

Status: draft for approval. Nothing has been built.
First deliverable: **Week 1 (90s Cafeteria Food)** as the first article, plus the shell it runs in.

## Intent and why

The league wants a season-end keepsake: an online magazine that recaps the whole 2026 Greenville Natives season. Each weekly write-up (currently a standalone newsletter-style page in `GN-site/writeups/`) becomes a magazine article. The magazine has to feel like an issue you flip through, but also work as a normal scrolling page, with the ability to jump to any page.

## Goals

- ~120 pages, readable two ways from the same content:
  - **Page mode**: two-page spread on desktop, single page on phones; page-turn animation, arrow keys, swipe.
  - **Scroll mode**: the same pages stacked vertically.
- Jump to any page or section: contents menu, a page-number jump box, and a link for every page (`#/page/57`, `#/week-1`). Switching modes keeps your place.
- Fast to open and smooth on a phone despite 120 pages.
- Reusable page templates so 120 pages stay consistent and are cheap to author.
- Week 1 sets the visual language for everything else.
- Stays in the site's existing look (green/red, Georgia serif, manager colour badges) and its hosting (static files on Netlify).

## Non-goals

- Not a printable or PDF issue (no print layout, no page-size guarantees for paper).
- No realistic page-curl physics; a clean turn animation is enough.
- No backend, accounts, comments, or CMS.
- Not rewriting the existing weekly write-up pages; they stay as they are.
- This doc covers the shell and Week 1 only. The other sections (draft, teams, playoffs, Caddy Bowl, Hall of Champions, records) and Weeks 2–12 are separate follow-on work using the same shell.

## Anti-goals (failure even if it "works")

- Looks like a web page cut into boxes rather than a magazine.
- Slow or janky on a phone, or loads all 120 pages up front.
- Content only reachable in one mode, or position lost when switching modes.
- A page that overflows or clips its content at some screen size.

## Constraints

- Plain HTML/CSS/JS, no build step, no libraries (matches the existing site and `netlify.toml`, publish dir `GN-site`).
- Player headshots and logos must keep using the existing `/statmuse/`, `/nflcdn/`, `/logocdn/` proxy paths.
- Existing media (video, large images) must not autoplay or load until its page is near the viewport.
- Must work from Netlify (fetching page files is fine); opening via `file://` need not work.

## Approaches considered

- **A. Shared shell, articles authored as fixed-proportion pages (chosen).** One shell renders both modes from the same pages. Costs hand-designing pages to fit; gives real magazine layout and one source of truth.
- **B. Flipbook library (StPageFlip / turn.js).** Nicer curl, but poor on phones with fixed pages, scroll mode would be a separate build, adds a dependency.
- **C. Export to PDF/images and flip those.** Fastest, but text is not searchable, ads/links are not live, soft on retina screens.

A was picked by the league manager for the single-source-of-truth benefit across ~120 pages.

## Design

### Files

```
GN-site/recap/
  index.html            # the shell (markup + loads css/js)
  recap.css             # shell + page templates + shared magazine styling
  recap.js              # shell behaviour
  pages.json            # manifest: every page, in order
  sections/
    week-01.html        # fragment: the Week 1 pages
    (later) draft.html, week-02.html, teams-*.html, ...
  img/ ...              # recap-specific images (reuse existing where possible)
```

### Manifest (`pages.json`)

An ordered list; the array position is the page number. Each entry: `id`, `section` (for the contents menu), `title`, `src` (fragment file + page id within it). The shell never hard-codes page counts. Pages not built yet appear as placeholder pages ("Coming soon") so the 120-page skeleton, numbering and contents menu work from day one.

### Page fragments

A section file contains one `<article class="page tpl-…" id="…">` per page. Each page is a fixed-proportion box (about 8.5 × 11 portrait) that scales to fit the viewport; type and layout are sized relative to the page so a page looks identical at any scale and never overflows its box.

### Templates (built for Week 1, reused after)

cover · contents · full-page feature · two-column article · stat grid / tiles · table page (results, standings) · photo page · manager-blurb page · ad page. Week 1 builds whichever of these it needs; the rest are added when first used.

### Shell behaviour

- **Page mode:** current spread (two pages desktop, one phone). Turn via arrow keys, swipe, click edges/buttons. Cover and back cover sit alone; interior pages pair as spreads (even left, odd right).
- **Scroll mode:** pages stacked vertically with a small gap; the same scale-to-fit rule.
- **Mode toggle** preserves the current page.
- **Navigation:** contents drawer grouped by section, page-number jump box, deep links via the URL hash, browser back/forward works.
- **Performance:** only the current spread ±N pages are real DOM/images; others are empty placeholders of the same size (so scroll length and page numbers stay correct). Section fragments are fetched when first needed. Videos and large images load only when their page is near the viewport; no autoplay across the book.
- **Accessibility:** keyboard operable, page changes announced, reduced-motion setting turns off the turn animation, alt text kept from the source pages.

### Week 1 article (~4 pages, from `week1-2026-90s-cafeteria.html`)

| Page | Content |
|---|---|
| 1 | Cover/opener: title, standfirst, lunch-line photo, headline stat tiles |
| 2 | The results + the pecking order |
| 3–4 | The write-up: the ten manager blurbs (themed "90s Cafeteria Food") across a spread |
| (folded in) | Report-card superlatives and the All-League Lunch Table (starting nine) as a sidebar/inset on pages 2–4 |
| (folded in) | Player report highlights and the draft's immediate returns as short insets |

Dropped as week-bound: "Next Up", "The Matchup", and the "Behind the Numbers" check section. Facts and numbers are carried over from the existing page unchanged; no new numbers are invented. If Week 1 content cannot fit 4 pages without crowding, it takes a 5th page rather than shrinking type.

### Page budget (whole magazine, for the manifest skeleton)

Cover/contents/editor's letter ~4 · Draft ~10 · Regular season weeks ~50 (~4 each) · Team histories ~20 (2 per team) · Playoffs ~8 · Caddy Bowl + history ~8 · Hall of Champions ~6 · Records ~6 · Ads ~8 (full pages between sections). Total ≈ 120.

## Decided by the league manager

- Online magazine with both page-turn and scroll modes, jump to any page.
- Approach A (shared shell).
- ~120 pages, split as in the page budget above.
- Start with Week 1.

## My calls (please check)

- Page proportion ~8.5 × 11 portrait, scaled to fit.
- Hash-based deep links, no router.
- Placeholder pages for everything not yet written, so numbering is stable from the start.
- Week 1 target is ~4 pages and which sections get folded into insets versus dropped.
- Lives at `/recap/` inside the existing site; the weekly write-up pages stay untouched.

## Left to the builder

Exact template markup and CSS, turn-animation implementation, prefetch distance (±N), scaling method, fragment loading mechanics, and the placeholder page design.

## Open items for later (not blocking Week 1)

- Where data-heavy sections (records, team histories) get their numbers: derive from `regular-season.csv` / `draft.csv` at build time vs. hand-written. Decide when those sections start.
- What the custom ads contain and who supplies them.

## As built (2026-12-08)

- `pages.json` stores sections with page counts rather than one entry per page; the shell expands it to 120 pages.
- Week 1 is 6 pages (opener, results + pecking order, three write-up pages, draft). Per the league manager, Week 1 omits the superlatives, the All-League "starting nine" table, and the player report / bench watch, as well as Next Up, The Matchup and Behind the Numbers. The weeks section is 50 pages; Records stays at 6.
- Week 2 is 5 pages (opener, early-season playoff-odds analysis with scoreboard and power rankings, three pages of the ten write-ups under their four tiers). It follows the same cuts as Week 1 (no superlatives, starting nine, bench/player report, Odometer check, matchup previews or bigstats), and drops the intro paragraph that points readers to those previews. Records is 5 pages to keep the total at 120.
- Week 3 is 5 pages, same treatment as Week 2 (intro sentence pointing to the Week 4 previews removed). Hall of Champions is 5 pages to keep the total at 120.
- Week 4 (Mascot Issue) is 6 pages: opener, results cards + mascot power rankings, three pages of the ten roasts under their three menu tiers, and a page with the best four-week starts and the playoff-odds history. Dropped as in earlier weeks: awards, all-league nine, season-to-date stats, "Where everybody stands", the schedule-swap tool and the Week 5 previews. Records is 4 pages and Playoffs 7 to keep the total at 120. Weeks 3–4 cover photos are no longer side-cropped.
- Week 5 (Heavyweight Division) is 6 pages: opener with the box-art cover and results, power rankings + most points through five weeks, three pages of the ten tale-of-the-tape entries, and a record-book page (top single-game scores, all-time and active head-to-head streaks). Dropped: big-stat strip, awards, all-league lineup, season to date and Week 6 previews. Caddy Bowl is 6 pages to keep the total at 120.
- Week 6 (Songs of the 1960s) is 6 pages: opener with the turntable art, results + power rankings, three pages of the ten track-list entries, and Shain's entry with "The Closing Track". Dropped: big-stat strip, each entry's "Week 7" line, the closing paragraph previewing Week 7, season to date and Week 7 previews. Results and rankings names now carry manager badges.
- Page count: the league manager chose to let the magazine grow past 120 rather than squeeze the weeks. Records, Hall of Champions, Playoffs and Caddy Bowl are back to their planned 6/6/8/8, and the total is 128. The total is read from `pages.json`; the back cover always sits alone even when the total is odd.
- Week 7 (Halloween Havoc) is 9 pages: full-page box-art cover, the "Hud-astrophe" opening segment with its two ruled-out/zero-point tables, results + standings, four pages of the tag team ladder (with the GIFs and the two videos, which load only when their page is mounted and never autoplay), playoff odds, and Caddy Bowl odds + the draft revisited. Dropped: the cover's preview line, awards, the odds methodology box, one Week 8 preview sentence in Clod's entry and the Week 8 previews. Total is 133.
- Week 8 (As Seen on TV) is 7 pages: opener with the infomercial cover and "Opening pitch", three pages of the product lineup, Shain's entry + final scores, standings + playoff odds, and Caddy Bowl odds + "But wait! There's more". Dropped: the cover's preview line, awards, the odds methodology box, the Week 9 matchup preview, and the closing paragraph in nine of the ten entries that previewed the Week 9 opponent (ShamWow's last paragraph is not a preview and stays). Total is 136.
- Week 9 (Will Ferrell Cinematic Universe) is 5 pages: opener with the DVD-wall cover and "Now showing", then four pages of the casting call (each entry with its DVD cover), with the final scores at the foot of the last page. Dropped: the cover's preview line, the Ricky Bobby Award section (treated as an award, like the weekly awards), the Week 10 preview, and the Week 10 preview sentences or paragraphs at the end of eight entries. Total is 137.
- Week 10 (Animated Movie Villains) is 7 pages: opener with the villains banner and "Now renting" (its looping clip is click-to-play, never autoplay), five pages of the ten villain entries, each with its poster and its "Road home" box (kept as playoff-race analysis, not a matchup preview), and a Hermania Bot page with the opponents'-best-weeks tables. Dropped: the cover's preview line, the Week 11 previews, and two Week 11 preview sentences in Trey's and Waivers' entries. Total is 140.
- Week 11 (9–2, So We're Doing '92) is 5 pages: a text-masthead opener with "Roll the tape" and Hermania Bot's positional top-five/bottom-five table, the 1992 mixtape rankings table with the first two entries, three more pages of entries (each with its "Road home" box), and the Week 11 results at the foot of the last page. Dropped: the Week 12 previews. Total is 141.
- Week 12 (The 12 Weeks of Shitmas) is 10 pages: opener with the header video (click-to-play, poster shown until then) and "Deck the halls", the naughty-and-nice rankings table with the first two entries, three more pages of the movie-poster entries with the Week 12 results at the foot of the last, four Hermania Bot pages ("The Ghost of Christmas Past": double-ups, best power records and points, worst power records, points against, Week 12 milestones), the playoff and Caddy Bowl odds ("Christmas miracles"), and the closing poem. Dropped: the Ricky Bobby Award line, the Week 13 previews, and Week 13 matchup-preview sentences in six entries (seeding and clinch scenarios kept). Total is 147.
- Week 13 (The Road to the Caddy Bowl) is 5 pages: opener with the character-select cover and "Tee time", the Caddy Bowl alert box with the rest of "Tee time", the playoffs intro video (click-to-play) and the Mario Golf leader board, three pages of the ten golfer entries, and the write-up's sign-off. Dropped as matchup previews: "The Final Four" (semifinal previews) and "The 2026 Caddy Bowl" preview, both candidates for the Playoffs and Caddy Bowl sections. The Week 13 write-up came from main, merged into this branch. Total is 152.
- Texts of the week: group-chat messages for Weeks 2–13, supplied by the league manager, sit in spare room on one of that week's own pages, not on a page of their own. They are a compact block of chat bubbles with manager badges, and attached images are shown as thumbnails (stored in `recap/img/texts/`). `tools/recap_texts.py` places them: its `PLACE` table names the page and whether the block goes full width at the foot or flows into the last column. Those pages were picked by trying the block on every page of the week and keeping the latest one with no overflow. Re-run the script after rebuilding a week's fragment. If a rebuilt page loses its room, choose a new page in `PLACE`; a list of (page, mode, end) entries splits a week's texts across pages. The script first removes earlier copies, and taking out an old stand-alone texts page also takes it back out of the week's count. Total is 152. The week tests load every image before measuring, and also check for clipped two-column text, because a late-loading photo can push text out of a column without making the page overflow. Each thumbnail links to its full-size picture; tapping it opens the picture over the page (a modal dialog: Escape, the × button or a tap outside closes it, arrow keys do not turn the page while it is open, and focus returns to the thumbnail). Without JavaScript the link opens the image itself.
- Ads: an ad slot in `pages.json` can carry `img`, `alt`, `bg`, `w` and `h`; the ad then fills the page, letterboxed on `bg`. Images live in `recap/img/ads/`, cropped of screenshot borders and resized to 1275px wide. Half- and quarter-page ads sit inside content pages as `aside.ad-half` with a small "Advertisement" tag.
- The Caddy Bowl & Its History opens with "From the Maddy to the Caddy" (`sections/caddy-bowl.html`, 2 pages): the league manager's text kept word for word, rebuilt in the magazine's style. It uses two photos cut from the supplied pages, and Pardon Trey's Take as a half-page ad. The section's other 6 pages are still placeholders.
- Page turn is a quick spread animation, not a page curl.
- Tests: `node tests/recap/recap.spec.cjs` (Playwright, 37 checks).
