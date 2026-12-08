# Season Recap Magazine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the `/recap/` online magazine shell (page-turn mode + scroll mode, jump-to-page, ~120-page skeleton) and Week 1 as its first finished article.

**Architecture:** Static page `GN-site/recap/index.html` loads `recap.js`, which reads `pages.json` (ordered sections with page counts), builds a 120-entry page list, and lazily fetches each section's HTML fragment (`sections/*.html`, one `<article class="page">` per page). Pages are a fixed 850×1100 design box scaled to fit. Missing pages render as "Coming soon" placeholders so numbering is stable. Only pages near the viewport are mounted.

**Tech Stack:** Plain HTML/CSS/JS, no build step, no libraries. Verification with the pre-installed Playwright (Node, CommonJS) against a tiny static server.

**Spec:** `docs/superpowers/specs/2026-12-08-season-recap-magazine-design.md`

## Global Constraints

- Plain HTML/CSS/JS, no build step, no libraries; publish dir stays `GN-site`.
- Pages are portrait 850×1100 design units (~8.5×11), scaled to fit; content must never overflow its page.
- Page mode: two-page spread on desktop, one page on phones; arrow keys, swipe, buttons. Scroll mode: same pages stacked. Mode toggle keeps the current page.
- Links: `#/page/N` and `#/<section-id>` (e.g. `#/week-1`); contents drawer, page-number jump box.
- Only pages near the viewport are real DOM; fragments fetched on demand; no autoplay media.
- Keep proxy image paths `/statmuse/`, `/nflcdn/`, `/logocdn/`; keep site palette (red `#D2402F`, green `#5F9A76`, band `#8DBF9F`, Georgia serif) and manager badge colours.
- `prefers-reduced-motion` disables the turn animation. Keyboard operable, page changes announced.
- Existing `GN-site/writeups/*` untouched. Week 1 numbers/copy carried over from `week1-2026-90s-cafeteria.html` unchanged.

## Review Focus

- Deep link to a page past the end (`#/page/999`) or garbage (`#/page/abc`): clamp/fall back to page 1, no blank screen.
- Window resized (desktop ↔ phone width) mid-read: current page preserved, spread re-pairs correctly.
- Cover and last page are single pages; last page 120 (even) must not pair with a missing page.
- Fragment fetch fails (offline / 404): page shows the placeholder, navigation keeps working.
- Fast repeated arrow presses / rapid mode toggling must not leave duplicate or stale pages mounted.

## File Structure

- `GN-site/recap/index.html` — shell markup (toolbar, stage, scroll container, contents drawer).
- `GN-site/recap/recap.css` — shell + page templates + manager badges.
- `GN-site/recap/recap.js` — manifest → page list, routing, both modes, lazy mounting, contents, jump box.
- `GN-site/recap/pages.json` — ordered sections (`id`, `title`, `count`, optional `file`, `group`, `ad`).
- `GN-site/recap/sections/front.html` — magazine cover + contents page. `week-01.html` — Week 1 pages.
- `tests/recap/recap.spec.cjs` — Playwright checks + tiny static server.

### Task 1: Manifest, page list, routing, placeholders

**Files:** Create `pages.json`, `index.html`, `recap.css` (shell part), `recap.js`; Test `tests/recap/recap.spec.cjs`.

**Interfaces:** Produces `window.Recap = { pages, total, goTo(n), current(), mode(), setMode(m) }` where `pages[i] = {n, sectionId, sectionTitle, idx}`; `total === 120`.

- [ ] **Step 1: Write failing tests** `total is 120`; `#/page/57` makes `Recap.current()===57`; `#/week-1` goes to the first Week 1 page; `#/page/999` and `#/page/abc` resolve to page 1; unbuilt page shows text "Coming soon".
- [ ] **Step 2: Run** `node tests/recap/recap.spec.cjs` — expect FAIL (no page).
- [ ] **Step 3: Implement** manifest (counts sum to 120: front 3, draft 10, weeks 6+11×4, teams 20, playoffs 8, Caddy Bowl 8, hall 6, records 6, eight single-page ad sections, back cover 1), `Recap` object, hash router, placeholder builder.
- [ ] **Step 4: Run tests** — PASS. **Step 5: Commit.**

### Task 2: Page mode

**Interfaces:** Consumes `Recap.pages`. Produces spread rule `spreadFor(n, single) -> number[]` (page 1 alone; then pairs `(even, even+1)`; last page alone when unpaired; `single` → `[n]`).

- [ ] **Step 1: Tests:** at 1400px wide, page 1 shows 1 page, `#/page/4` shows pages 4 and 5; page 120 shows only 120; at 420px wide shows exactly one page; ArrowRight/ArrowLeft move by one spread; swipe left advances; `#/page/5` on desktop shows 4–5 with `current()` 4.
- [ ] **Step 2–4:** implement scaling (`--s = min(availW/(850·pages), availH/1100)`), spread rendering, turn animation class (skipped under reduced motion), prev/next buttons, keys, swipe; re-run → PASS. **Step 5: Commit.**

### Task 3: Scroll mode and mode toggle

- [ ] **Step 1: Tests:** scroll mode creates 120 slots of identical size; after `goTo(57)` in scroll mode `current()===57`; toggling page→scroll→page at page 57 keeps 56/57 visible spread; mounted pages (`.page` elements with content) stay ≤ 12 in scroll mode and ≤ 4 in page mode after rapid toggling and 20 rapid ArrowRight presses (no duplicates of any page number).
- [ ] **Step 2–4:** slots with fixed size, IntersectionObserver mount/unmount, scroll→current tracking, `localStorage` mode, toggle button; PASS. **Step 5: Commit.**

### Task 4: Contents drawer, jump box, accessibility

- [ ] **Step 1: Tests:** contents drawer lists every non-ad section with its start page and clicking "Week 1" goes to its first page; jump box `Go` with `57` goes to 57, with `0`/`999`/empty is clamped/ignored; live region text updates to "Page N of 120"; with `prefers-reduced-motion: reduce` no turn animation class is applied; failed fragment fetch (route-blocked `sections/week-01.html`) shows the placeholder and navigation still works.
- [ ] **Step 2–4:** implement; PASS. **Step 5: Commit.**

### Task 5: Front section (cover + contents page)

- [ ] **Step 1: Test:** page 1 has the cover title "2026 Season Recap"; page 2 (contents page) lists the same sections as the drawer, each link navigating correctly.
- [ ] **Step 2–4:** write `sections/front.html` (cover, contents filled by `[data-fill="contents"]`, editor's letter left as the placeholder); PASS. **Step 5: Commit.**

### Task 6: Week 1 article

**Files:** Create `sections/week-01.html` (6 pages, from `writeups/week1-2026-90s-cafeteria.html`): 1 opener; 2 results + pecking order; 3–5 the ten manager write-ups; 6 draft board + immediate returns + keeper callout. Dropped (league manager's call): superlatives, starting nine, player report and bench watch, Next Up, The Matchup, Behind the Numbers.

- [ ] **Step 1: Tests:** each of the 6 pages has no overflow (`.page-body` `scrollHeight<=clientHeight` and `scrollWidth<=clientWidth`) at design size; all ten manager names and key figures present (170.2, 155.8, 135.3, 109.2, 107.1, 104.9, 96.5, 88.7, 86.2, 72.3); page 1 shows "Hardee Sets the Standard"; no console errors.
- [ ] **Step 2–4:** write the pages, tune until tests pass, screenshot desktop spread + phone for visual check. **Step 5: Commit and push.**
