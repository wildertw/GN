# Handoff: GN site (data cleanup + trophy case rework)

Repo: `wildertw/gn` · Branch with finished work: `claude/gracious-galileo-edh240` (pushed, **no PR yet**).
Site lives in `GN-site/`. Test locally with `cd GN-site && python3 -m http.server 8000`.

> Important for everything below: the site reads the **Google Sheet first** (via `/api/sheet/*` or gviz).
> The CSVs in `GN-site/` are only fallbacks. `regular-season.csv` stops at 2025; the Sheet has 2026.

---

## Paste this to start the new chat

```
Repo wildertw/gn, work on branch claude/gracious-galileo-edh240 (already has 4 commits).
Read docs/HANDOFF.md first and follow it. Two jobs:
1) Finish the data-audit job (section 1: test at desktop + 375px, then open ONE PR, don't merge).
2) Trophy case rework (section 2). Ask me for the 440 & Friends reference screenshots
   and my updated jerseys before you redesign the layout. Build the drag/resize editor first.
Don't merge anything; I approve merges myself.
```

---

## 1. Data-audit job: status

`docs/data-audit.md` was **not in the repo** (no branch has it), and `~/fetch_2025.py` was not on the machine. Work was done from the instructions alone.

### Done and pushed
| Commit | What |
|---|---|
| `c9915ae` | **A1** `regular-season.csv` TEAM column only: `mark Potter`→`Mark Potter` (3), `taylor Hardee`→`Taylor Hardee` (1), `cody Clodfelter`/`cody clodfelter`→`Cody Clodfelter` (37), `t wood`→`T Wood` (132). Blank-TEAM row deleted. Verified no other column changed. |
| `25dd4a7` | **A2** `index.html` CURRENT_MEMBERS: `'T Wood'`, `'Cody Clodfelter'`. Every reader already compares in lower case (index.html `isCurrentName`, `buildMemberProfiles`; profiles.js `isCurrent`, `rankFor`; trophy-case.js via `managerAvatar`), so nothing else needed changing. |
| `4559ff0` | **C** `parseWeeklyPlayerRows` now skips blank Manager (564 rows) and `#REF!`/sheet-error Managers (the 2025 Wk 11 row). CSV untouched. Tested: before, 1 `#REF!` row got through; after, 0. |
| `a72e95d` | **B** W-L labels (details below). |

Not changed on purpose: the CSV **Opponent** column still has `t wood`, `cody clodfelter` etc. (instructions said change TEAM only). Code matches names case-insensitively, so it's harmless.

### B: what changed (every place a W-L shows)
Labels are `Regular season` or `Including playoffs` (constants `WL_REG` / `WL_ALL` and `regSeasonRecord()` in index.html).
- **Home → All-Time Leaderboard**: labelled *Including playoffs* (data from REGULAR SEASON + PLAYOFF STATS tab).
- **Home → Top of the Standings**: now *Regular season* (it used YearByYear Wins, which include playoffs, but fell back to a regular-season tally, so it mixed).
- **Standings page**: W, L, Win% switched to *Regular season* to match PF/PA/High/Low in the same row. Note says Rank is the final finish. ⚠ Numbers change for playoff teams (e.g. Potter 2009 shows 7-5, not 9-5). Easy to revert if not wanted.
- **Expected Wins table**: labelled *Regular season*.
- **Teams list cards** + sort options: labelled *Including playoffs*.
- **Team page → Overview**: hero pill "X–Y All-Time, incl. playoffs", "2026 reg. season: X–Y", "Win Rate · incl. playoffs"; Record/Win% tiles say *Including playoffs*; season table header "Reg. Season W–L"; season detail says *Regular season*; the Wins & Losses chart switched to regular season (it sat under the regular-season table but used totals).
- **Team page → Stats tab**: "Games Played" was playoff-inclusive but divided regular-season PF → now "Reg. Season Games", so Avg Pts/Game is right.
- **Team page → Versus tab**: note *Including playoffs*; "all-time, incl. playoffs".
- **Head-to-Head page**: filter options renamed *Including playoffs / Regular season / Playoffs only*; scope shown above the cards and under the pair score; Wins-per-season chart titled *Including playoffs*.
- **Records page**: W-L records get a scope tag (checked against the data: Trey 2010's 13 wins = 11-1 + 2-0 playoffs; Ian's 56.3% and Shain's 133 losses match the combined tab).
- **Power Lines** standings: *Regular season*. Comeback badge text says "in the regular season".
- **trophy-case.js** best-record award: fallback no longer uses the playoff-inclusive total.
- `openMemberModal` (dead code, nothing calls it) also labelled.

### D: weekly high scores (report only, nothing changed)
Ties would share the badge; there are **no tied weeks**.

| Manager | regular-season.csv (2009–2025) | Live Sheet REGULAR SEASON (2009–2026) | Records tab says |
|---|---|---|---|
| Trey Wilder | 31 | **32** | – |
| T Wood | 24 | **27** | **29** (and spelled `t wood`) |
| Shain Collins | 25 | 25 | – |
| Mark Potter | 24 | 25 | – |
| Taylor Hardee | 19 | 23 | – |
| Lee Galt | 20 | 22 | – |
| Michael Waivers | 19 | 20 | – |
| Josh Hudson | 16 | 17 | – |
| Cody Clodfelter | 13 | 13 | – |
| Ian Baro | 11 | 11 | – |
| Josh Johnston 3, Andrew Scercy 2, Taylor Ward 1, Keith Spinner 1 | | | |

The "Trey 32 / T Wood 27" numbers match the **live Sheet**, not the CSV; the CSV just lacks 2026.
**Cells to change in the Records tab** (row "Weekly Top Scorer → All Time:"; this is row 81 in the gviz export, so confirm the row in the Sheet):
- `F81`: `29` → `32`
- `G81`: `t wood` → `Trey Wilder`

### E: the 5 W-L rows: NOT verified
Blocked: `~/fetch_2025.py` isn't on this machine, and ESPN's hosts aren't allowed from this cloud environment. Run it on your own computer (only the year changed, league 176253), or allow `lm-api-reads.fantasy.espn.com` and add the ESPN cookies as an environment secret.
What the data shows (this is a comparison, **not proof** of which is right):

| Row | CSV regular season | YearByYear "Reg Season" cols | YearByYear playoffs | YearByYear Wins-Losses total | Expected total |
|---|---|---|---|---|---|
| Ian Baro 2014 | 4-8 | 4-8 | 0-0 | **4-9** | 4-8 |
| Mark Potter 2014 | 10-2 | 10-2 | 2-0 | **12-5** | 12-2 |
| Trey Wilder 2014 | 7-5 | 7-5 | 0-2 | **7-6** | 7-7 |
| Mark Potter 2023 | 5-8 | 5-8 | 0-0 | **5-7** | 5-8 |
| Trey Wilder 2023 | 7-6 | 7-6 | 0-0 | **7-7** | 7-6 |

In all 5, the CSV agrees with YearByYear's own Reg Season columns; only the **Wins/Losses total** column disagrees.
Other 2014/2023 rows have the same kind of mismatch: Taylor Hardee 2014 (5-6 vs 5-7), T Wood 2014 (5-8 vs 5-7), Josh Hudson 2014, Lee Galt 2014, Michael Waivers 2023 (7-5 vs 7-6), Taylor Hardee 2023 (4-8 vs 4-9), Shain Collins 2023, Lee Galt 2023.
Also: the career tab has Ian at 98-76, but summing YearByYear gives 98-77 (that's the 2014 extra loss).
2014 on ESPN: unknown whether ESPN still serves it; check when the script runs.

### Still to do for this job
1. Test at 1280px and 375px (Playwright is pre-installed), especially Standings, Teams list, team Overview/Versus, H2H, and Records.
2. Open ONE PR from `claude/gracious-galileo-edh240` → `main`, listing every change above, with the D and E reports at the end. **Don't merge.**
3. E needs the ESPN check (see above).

---

## 2. Trophy case rework: spec

Code: `GN-site/js/trophy-case.js` (engine), `GN-site/data/awards.json` (award sizes/art), `GN-site/data/lockers.json` (per-manager items: `custom`, `w`, `stack`, `place`, `shelf`, `x`, `z`), `GN-site/data/cabinet.json` (shelf geometry). Widths are **% of the cabinet width**. Items without `w` get the award's `defaultWidth`, or **12** for custom items and **28** for jerseys. Try layouts with `?lockers=demo` (`data/lockers.demo.json`).

1. **Trophy sizes, halving.** `awards.json` now has champion 14, runner-up 12, third 11. Wanted: 2nd = ½ of 1st, 3rd = ½ of 2nd. E.g. champion 20 → runner-up 10 → third 5 (check that 5% is still readable on a phone). The auto-layout can shrink rows (`minScale` 0.7, `overlap` in cabinet.json / `AUTO_GROUPS` in trophy-case.js), so check final rendered sizes, not just the JSON.
2. **First place art = our cartoon trophy.** It's `GN-site/trophy.png`, but it's only **160×160** and will blur at that size. `GN-site/trophy.svg` (vector) exists, so export a ~512px-tall PNG from it into `img/trophy-case/awards/` and point `champion.img` at it.
3. **Same size as 3rd place:** `caddy-bowl`, `toilet-bowl` (last place), `crown` (regSeasonBest), `golden-football` (pointsLeader).
4. **Real-world item sizes.** Apple (`taylor-apple.png`, no `w` → 12), pool balls (`cody-pool-ball.png`, no `w` → 12, stack 6), shotgun shells (`w` 7, stack 4) must be smaller than the megaphone (no `w` → 12) and shotgun (`w` 26). Suggest adding a real size in inches per item and converting it to `w` with one scale, so everything stays consistent.
5. **Jersey cases: white background.** In `jerseySvg()` (~line 553 of trophy-case.js) the backing `<rect x="26" y="26" … fill="url(#…b)">` is a gradient of the team color. Change it to white, and check the dark inner stroke still looks right.
6. **Pennants too small / hidden.** They use `"place": "back"` (`backScale` 0.85), so trophies cover them. Make them bigger, give them a higher `z`, or hang them on the back wall above the shelf line.
7. **Restructure like 440 & Friends.** The reference photos are **not in the repo**, and the site couldn't be reached from the cloud. Upload screenshots (cabinet layout and how jerseys are shown). Jerseys are drawn as SVG from `lockers.json` entries with `"kind": "jersey"`.
8. **"I updated some jerseys"**: nothing newer than `main` (last trophy commit `db30305`, 2026-12-20) was found on any branch. Push them or upload the files/edits.
9. **Editable layout file (build this first).** Add `GN-site/trophy-editor.html` (or `?edit=1` on the trophy case) that loads `lockers.json` + `cabinet.json`, lets every piece be dragged, resized, layered (z) and moved between shelves, including auto trophies, pennants and jerseys, then exports updated JSON (download or copy). `lockers.json` already supports hand placement (`shelf` + `x` + `w` + `z`), so the editor only has to write those fields.
10. Test the Trophy Room and pop-ups at 1280px and 375px; save screenshots to `docs/screenshots/`.
