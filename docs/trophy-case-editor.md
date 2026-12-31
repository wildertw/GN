# Trophy case layout editor

Drag, resize, layer and re-shelve every piece in a cabinet, then export the layout as JSON.

## Open it

- `GN-site/trophy-editor.html`, or
- any page URL with `?edit=1`, then go to **Trophy Room** and click a cabinet.
  (`index.html?edit=1#trophyroom`)

Test locally: `cd GN-site && python3 -m http.server 8000`, then open
`http://localhost:8000/trophy-editor.html`.

The editor loads on demand, so visitors never download it.

## What you can do

| Action | How |
|---|---|
| Move | Drag. Sideways sets `x`; up/down jumps to the nearest shelf. |
| Resize | Drag the gold dot on the selected piece, or type a **Width %**. |
| Layer | **Layer (z)** box, **Bring to front**, **Send to back**, or `[` and `]`. |
| Lift off the shelf | **Raise %** (or `Alt` + up/down). For wall-hung pieces such as pennants. |
| Standing / back row / hanging | **Position** drop-down. |
| Pick a piece hidden behind another | Click it in the list on the right. |
| Undo | **Undo** button or `Ctrl`+`Z`. |
| Nudge | Arrow keys (`Shift` = bigger steps), `+` / `-` for size. |

Auto trophies, pennants, framed jerseys and personal items are all editable.
The cabinet is laid out by the live engine, so what you see is what visitors see.

## Save it

**Download lockers.json** (or **Copy JSON**) and replace `GN-site/data/lockers.json` with it.

- Only `shelf`, `x`, `w`, `z`, `place` and `raise` are written; stories, labels and art are untouched.
- Auto trophies (titles, 2nd, 3rd, ...) that you moved get their own entry with `award` and `year`.
- Cabinets you did not change are left exactly as they were.
- **Pin every piece** (on by default) writes a position for every piece on a cabinet you edited, so
  future auto awards cannot shuffle your arrangement. Turn it off to write only the pieces you moved.
- A piece can be no wider than its shelf allows. The editor stops you there, because the engine would anyway.

## Sizes

- `awards.json` `defaultWidth` is **% of the cabinet width**: champion 20, runner-up 13.33 (2/3 of
  champion), third 10 (1/2 of champion). Caddy bowl, red dragon (last place), crown and golden football match third.
  On the classic cabinet champions are `rows: 2` (two shelves tall); the 440 cabinet sets `awardRows: 1`
  because its bays are tall enough for one shelf. The 440 cabinet's `autoShelves` picks the shelf for each
  automatic award, and it never shrinks awards (`minScale: 1`, `overlap: 0`): a row that is full spills
  to the next shelf, so the tier ratio stays true.
- Framed jerseys sit in the top-right corner of the 440 cabinet (pinned `shelf`, `x`, `w`).
- Personal items give **`inches`** (their real width as drawn, left edge to right edge of the PNG) in
  `lockers.json`. One scale in `cabinet.json` (`inchesToW`, % of cabinet width per inch) turns it into `w`.
  An explicit `w` still wins. Pennants are 30 in.
- On a phone a 5% trophy is about 16 px wide: its shape reads, its year plate does not. Tap it for the year.

## 440-style cabinet (default)

The default cabinet is a tall gray-wall case with short ledges alternating with full shelves
(after 440 & Friends). `?cabinet=classic` shows the old wooden cabinet.

- Art: `img/trophy-case/awards/cabinet-440.webp` (source: `docs/art/cabinet-440.svg`, 520 x 1120).
- Geometry and scale: `variants.440` in `data/cabinet.json`. A shelf may have `left` / `right` limits.
- Positions you pin belong to one cabinet. The default uses `data/lockers.json`; with
  `?cabinet=classic` the engine prefers `data/lockers.classic.json` (falls back to `lockers.json`),
  and the editor downloads under that name. `?edit=1&cabinet=classic` edits it.

## Per-manager shelving (v2, work in progress: `?v2=1`)

Add `?v2=1` to see a manager's own shelving; without it nothing changes. With `?edit=1&v2=1` the editor saves
`data/layouts/<slug>.json` instead of `lockers.json`. A manager without a layout file looks exactly like the
440 cabinet. `lockers.json` stays about WHAT a manager owns; the layout says WHERE it goes.

Layout file fields (all % of the cabinet, 520 x 1120 frame):

| Field | Meaning |
|---|---|
| `shelves` | `[{top, base, lip, left?, right?}]`: boards and ledges. Any count; the last one (base >= 95.5) is the floor. |
| `hooks` | `[{x, y}]` wall hooks. A piece with `hook: n` hangs from hook n. |
| `dividers` | `[{x, top, bottom}]` vertical boards. Pieces keep clear of them. |
| `hang` | `{ "pointsLeader": {style: "ribbon"\|"medal", color, hooks: [0,1,2], w?} }`: those awards, oldest first, hang from the listed hooks as engine-drawn ribbons or medals with the year in the medallion. |
| `autoShelves` | which shelf each automatic award type goes on (0-based). |
| `items` | per piece, keyed as the editor lists them (`l<n>` = n-th entry in the manager's `lockers.json` list, `a-<type>-<year>` = automatic award): `shelf, x, w \| inches, z, place, rows, raise, rotate, lean ("left"\|"right"), hook, free, hide, pile`. |
| `allowEmpty` | shelf indexes that may stand empty (otherwise an empty shelf is logged as a layout mistake). |

Pieces: `rotate` tilts about the bottom centre (degrees, clockwise); `lean` is a tilt that rests against the wall,
divider or shelf end on that side; `pile: [{custom, inches, rotate?, dx?}]` is a hand-stacked heap of different
objects, bottom to top; `hide: true` drops a piece that a pile already contains; `free: true` ignores a position
pinned in `lockers.json`. Piles are written in the JSON (the editor keeps them but does not edit them).

Editor (v2): blue dot = move a shelf up or down, green dot = how far it reaches, grey = hook, orange = divider.
Buttons add or remove shelves, hooks and dividers. A piece can be tilted (Tilt) and hung from a hook (Hook #).
Dragging a hooked piece moves its hook. Everything is undoable.

Asset tooling (`tools/trophy_assets.py`): `key` removes the magenta background and trims, `qa` checks size, alpha,
margin, outline weight and shading against `docs/design-handoff/asset-manifest.csv`, `sheet` makes a contact sheet.
Example pilot: `data/layouts/cody.json`.


## Finished locker artwork (Gemini round)

Each manager's Trophy Room card and pop-up now shows their finished locker image from `GN-site/img/trophy-case/lockers/<slug>.webp`
(cropped from `docs/design-handoff/mockups/<slug>.jpg`). The pop-up shows the picture with its live widgets and tap hints; the old "What's inside" list was removed.
The built, interactive cabinet is unchanged: add `?built=1` (the editor, `?v2=1` and `?cabinet=classic` also use it).
To change one locker, replace its webp and, if the picture's shape changes, its `[width, height]` in `LOCKER_ART` in `js/trophy-case.js`.

The pictures are 1560 px wide (about 3x the cropped Gemini images), enlarged with Real-ESRGAN's anime model by `tools/upscale_lockers.py`. It enlarged the pictures as they were on the site, so every painted-out or added object came along, and `ART_LIVE` boxes still work because they are in the pixels of their `base` picture. If you ever repaint a locker, run the small-picture tools (`tools/remove_*.py`, `swap_*.py`) on the 518 px picture from git history, then enlarge it again, or run them on the large picture (they scale to any width).

## Locker edits (props, painted-out objects, Taylor's height)

Each of these tools edits the 1560 px picture in place (give it a copy of the original; they scale from the 672/518 px base coordinates). They rebuild the wall or floor behind a removed object by copying clean rows or slats, then composite the new sprites with soft shadows.

| Tool | What it does |
|---|---|
| `tools/install_bottle_props.py` | Installs the supplied Gemini bottle and can sprites (label text removed) into `img/trophy-case/props/`: Rumple Minze, Tito's, Bud Light, Maker's Mark, Natural Light, Jim Beam (Galt's bourbon), Evan Williams, Crown Royal, Miller Lite, Goose IPA, Fireball, Jose Cuervo and Woodford Reserve. Re-run the Galt, Hudson and Cody tools (then `pennants_flags.py` for Galt and Hudson) after changing a sprite. |
| `tools/place_bottles.py` | Swaps the plain blank-label bottles and cans in the finished pictures for those sprites: Taylor Evan Williams, T Wood Crown Royal, Waivers Miller Lite cans, Shain Goose IPA + Fireball, Ian Jose Cuervo + Woodford Reserve. Rebuilds the wall behind the old bottle, then places the sprite with a soft shadow. Run it once on a clean copy of the pictures (`--src`). |
| `tools/make_locker_props.py` | Draws the only procedural prop left: Ian's fishing poles (`props/fishing-poles.png`). |
| `tools/galt_cleanup.py` | Galt: poster and sneakers painted out, bourbon bottle on the shelf. The built-cabinet guitar sprite still has sneakers; the standalone LeBron and Harbaugh poster items are gone from both JSON files. |
| `tools/ian_cleanup.py` | Ian: caveman outfit and club painted out, two fishing poles leaning on the wall. |
| `tools/hudson_cleanup.py` | Hudson: Ouija board and planchette painted out; Rumple Minze, Tito's and two Bud Light bottles on the floor. |
| `tools/cody_cleanup.py` | Cody: red megaphone replaced by the Pirates megaphone with pom-poms (`img/trophy-case/decor/cody-pirates-megaphone.png`); Maker's Mark and two Natural Light cans on the floor. |
| `tools/trey_cleanup.py` | Trey: Jameis Winston jersey frame painted out; a small wall shelf holds the Jameis bobblehead (`img/trophy-case/decor/trey-jameis-bobblehead.png`). |
| `tools/stretch_taylor_bay.py` | Taylor: adds 600 rows to the empty bay under his lowest shelf so his picture is the same 1560 x 3367 shape as the others. `LOCKER_ART.taylor` and the `taylor` entry of `ART_LIVE` (base height 1451, T-Rex box moved down by 258) match. |
| `tools/add_locker_props.py` | December 2026 props, six batches. Shain: Zoolander, SpongeBob and Pain Heals posters, Flava Flav, American Dad, Stretch Armstrong (his cowboy hat moved right on its shelf), Riddler, blue Gatorade. Cody: banana peel, Embers poster, energy sword, Hungry Hungry Hippos (on the shelf; the sunglasses are on the parcel, and the singing bass and the Embers poster traded places, `ART_LIVE.cody`). Galt: Mario Kart star, needler, Bob Belcher, Spider-Man sticker, V for Vendetta mask, caddy suit. Taylor: the whole locker is laid out again (every object is lifted off with `tools/locker_cut.py`, the bare wall and shelves rebuilt): trophies, toys and gym gear mixed from top to bottom (Juggernaut on the top shelf, the Very Hungry Caterpillar beside the apple, the live T-Rex on the main shelf, the live boxing robots on the floor), one new shelf, Ed, Edd n Eddy and Space Jam posters. Waivers: Hamburglar on his football shelf (made longer), Ice Cube poster, Big Bird and a Madden 2021 case on a new shelf. Trey: Captain America's shield, Captain Planet poster, Hank Hill, D-Generation X sticker. T Wood: Catwoman on his cup shelf, Shake Weight box on the books with one cup on it, R2-D2, Home Alone snow globe. Potter: Powerpuff Girls poster, Joker mask, Stu Pickles, Ronald McDonald (on the small shelf; the earbuds sit on the live TV), snowman sticker, a Maker's Mark bottle in place of one Four Loko can. Hudson: Dennis the Menace on his last place shelf (now runs to the side wall), Loki beside the books (the picture frame took his place), green notebook on the books, shopping cart with a grape Gatorade in it (his bottles moved left and closer together), Captain Hook next to the red dragons. Ian: Luke Skywalker, tater tots, Aquaman and the Count on two new shelves, OxiClean on the floor, Grim Reaper on the wall. Always starts from the pictures at commit `BASE` (`aebe7f1`, the ones with the supplied bottles already placed) and cleans up scraps of the old bottles for Ian and T Wood, so add new props here (`place` stands one on a surface, `hang` puts one on the wall, `longer_shelf` extends a shelf, `draw_shelf` adds one) and re-run it instead of painting on top of the saved files. |
| Last place trophy | The red dragon (`awards/red-dragon.png`) replaced the toilet everywhere (Trey's request, December 2026). |
| `tools/locker_kit.py` | **One size for every trophy, medal and caddy suit in all ten lockers** (Trey's request, December 2026), in units of a 900 px wide locker: champion 192 tall, silver cup 140, red dragon 150, golden football 125, crown 120, medal 135, caddy suit 190 wide. `add_locker_props.py` clears each painted trophy (`bare` rebuilds the wall) and stands a standard one with `trophy`, `medal` or `bib`; each call records its plate, and the script writes them all to `plates.json`. Change a size in `SIZES`, re-run the script, then match `PLATE_HIT_UP` in `js/trophy-case.js`. The same file draws the light strips (`lights`): one in the ceiling and one under every shelf. |
| Fit rule | **Everything on a top shelf stands between the two corner posts, evenly spaced, touching nothing** (Trey's request, December 2026). `line_up` in `add_locker_props.py` does this: give it the pieces from left to right and it works out equal gaps (a number leaves room for a live widget). It stops with an error when the gaps would be under 8 units; then move a piece to another shelf, never squeeze or shrink a trophy. That is why Potter's 2014 football is on his main shelf, Hudson's golden football and Waivers' live Iron Man helmet stand on their jersey frames, Galt's crown is on the small shelf (his comb is on the floor), Ian's 2017 crown stands beside Luke, and Waivers' second can is on the floor. If a live widget moves, move its box in `ART_LIVE` too. |
| `tools/make_locker_art.py` | Draws T Wood's purple and gold ECU pennant, Taylor's caterpillar (body redrawn so every foot stands on the shelf) and Ian's ECU sticker. |
| Mixing rule | Toys and live animations are spread over all shelves, not parked in the bottom bay (Trey's request, December 2026). `add_locker_props.py` makes room by trading places: Ian's fish tank is on the top shelf, Galt's sawmill, Trey's laptop and Taylor's T-Rex are on the main shelf, and trophies or bottles stand on the floor instead. The big TVs, the PC, the Rotor ride, the tube man and the train stay on the floor. |
| `tools/make_star_prop.py` | Draws Galt's star (`props/star.png`). Replace that file to use other art, then run `add_locker_props.py galt`. |
| `tools/locker_cut.py` | Helpers for `add_locker_props.py`: `cut` lifts an object out of a picture along its dark outline, `refill` rebuilds bare wall or shelf from clean columns. |
| `tools/cut_caddy_suit.py` | Cuts the caddy suit out of Shain's picture (`props/caddy-suit.png`) for Galt's locker. The name box stays blank; the site writes on it. |
| `tools/build_train.py` | Builds Ian's toy train sprite (`live/toy-train.webp`) from `docs/design-handoff/live/toy-train-source.webp`: painted steam and connecting rod removed, edge smoothed. |
| `tools/build_dvd_stack.py` | Puts Men in Black, Super Sweet 16 and Superbad on Potter's DVD stack (`live/dvd-stack.webp`, now 520 x 504, drawn at `STACK_BOX` in `js/trophy-live.js`). They have no scene on the TV, which still plays five movies. |
| `tools/pennants_flags.py` | Swaps the painted Red Sox (Trey, Hudson) and Panthers (Waivers) pennants for the supplied ones and hangs flags: South Carolina (Galt), North Carolina (Hudson), Cuba (Ian), Colombia (Waivers). Hudson's Flint Tropics pennant is removed (picture and both JSON files). The old pennant is erased by rebuilding the wall (slat seams from a clean row, shading from the wall around it); trophies standing in front are put back on top. Sprites are `img/trophy-case/decor/*-pennant.png` and `*-flag.png`. Give it the untouched pictures with `--src DIR`. |
| `tools/upscale_lockers.py` | Real-ESRGAN enlargement to 1560 px wide; run at most two at once (memory). |

The Shain tube man crop (`TUBE_CROP` in `js/trophy-live.js`) was widened so the swaying figure is no longer clipped.

## Years on the name plates

The finished pictures show each plate's season over the plate itself, with a card (season, award, story) when you hover, focus or tap the trophy. Where the plates are lives in `GN-site/data/plates.json`; the seasons come from the sheet data. See `docs/trophy-nameplate-years-plan.md` for how it works and how to update it after a picture changes (`tools/add_locker_props.py` writes the file).

## Names on the caddy suits

Last place caddies for that season's champion. Cody (2023), Shain (2024) and Galt (2025) have a caddy suit, and the site writes the champion's last name in the box with the season under it. Each suit is a `{ t: 'caddy', year, b: name box, y: year box, h: tap area }` entry in `plates.json` (written by `bib` in `tools/locker_kit.py`). The champion comes from the sheet data; a suit stays blank if the sheet does not have that manager in last place for that season. For the next caddy, add a `bib(im, year, x, y)` line to that locker in `add_locker_props.py` and re-run it.

## BIG TAYLOR #1 belt

The belt hangs in the locker of whoever won the last game between T Wood and Taylor Hardee, regular season or playoffs. `taylorBeltHolder()` in `js/trophy-case.js` reads that from the Sheet's REGULAR SEASON and playoffs tabs, so it changes lockers by itself once the result is entered. A regular-season game counts as soon as its row has a `W`; a playoff game counts as later than every regular-season week of that year. `TAYLOR_BELT` holds its spot in each locker picture. The picture (`img/trophy-case/live/taylor-1-belt.webp`, with hooks and shadow) comes from `tools/hang_taylor_belt.py`, which also painted the old plain belt out of T Wood's locker. In the built cabinet (`?built=1`) both Taylors list it with `"belt": true` and only the holder shows it.

## Live motion on the locker pictures

The Gemini locker pictures are still images, so `ART_LIVE` in `GN-site/js/trophy-case.js` lays the built cabinet's animations back over them:

| Locker | Motion |
|---|---|
| Trey | also a live coding laptop (replaces the painted laptop) |
| Potter | live CRT TV and DVD player cycling through five DVDs, with the DVD stack beside them (replaces the TV, player and stack in the picture) |
| Taylor | a live wind-up T-Rex (the infomercial TV was removed) and live boxing robots on the floor; the mini Bowflex machine stands on his small upper shelf |
| Waivers | live 1998 PC playing a Doom-style shooter (replaces the iMac); also a live Iron Man helmet on the top shelf |
| T Wood | live CRT TV, Xbox 360 and a small controller playing NCAA Football (replaces the game stack, controller and surge protector), plus the lava lamp |
| T Wood, Shain | lava lamps (colours match the painted lamps) |
| Shain | also a live wacky inflatable tube man with a blower (replaces the basketball) |
| Cody | live singing largemouth bass on a wall plaque (replaces the record player) and a live pedal-powered sky car on a rail under the top shelf; a mounted buck head hangs where the HARDY #2 jersey was |
| Galt | a live bonsai lumberjack sawmill (replaces the chainsaw) |
| Hudson | neon hot dog glow flickers; also a live fairground Rotor ride (replaces the arcade golf cabinet) |
| Ian | live fish tank (replaces the grill); also a live toy train that waits by the plants and laps the locker floor, and a live Spartan who kicks a messenger off the small shelf |

Each entry is `{ anim, box: [left, top, width, height], ... }` in pixels of the picture it was measured on (`base`), so a larger render of the same picture keeps working. `squash` flattens a circle into an ellipse, `clip` is a CSS clip-path for tapered shapes, `rot` rotates the box. Animations pause when off screen, when the tab is hidden, while a pop-up covers the room, and with reduced motion.

**Fish tank.** `js/trophy-live.js` wraps the approved prototype (`docs/design-handoff/live/fish-tank-source.html`). The small tank in Ian's locker is a live canvas; tapping it opens the full tank with Feed, Bubble Burst, Add Fish, Tap Glass, Night Lamp and Sound. Esc goes back to the locker first, then closes it.

**Ian's grill.** It is painted out of `ian.webp` by `tools/remove_ian_grill.py` (it rebuilds the wall and floor behind it). If you install a larger render of Ian's locker with `tools/install_lockers.py`, run that script on the new `ian.webp` afterwards. The grill item is also removed from `lockers.json` and `lockers.classic.json`.

**1998 PC (Waivers).** Same mechanism as the fish tank (`createDoomPc` in `js/trophy-live.js`, source in `docs/design-handoff/live/doom-pc-source.html`). The small PC in the locker plays its demo on its own; tap it for the full view with Fire, Auto Demo, Weapon, Scanlines, Power and Sound. With Auto Demo off, WASD or the arrows steer and Space fires. The iMac, keyboard and mouse are painted out of `waivers.webp` by `tools/remove_waivers_imac.py`; re-run it on a larger render of that picture.

**NCAA Football TV (T Wood).** `createNcaaTv` in `js/trophy-live.js` (source in `docs/design-handoff/live/ncaa-tv-source.html`). The controller is drawn at 60% of the prototype size so the TV, Xbox 360 and controller all fit in the bay. Tap the TV (or press Space in the full view) to snap the ball; the full view has Snap / Pass, Play type, Auto Play, Scanlines, Power and Sound. The game stack, controller and surge protector are painted out of `twood.webp` by `tools/remove_twood_bay.py` (the coloring books stay); re-run it on a larger render. The surge protector item is removed from `lockers.json` and `lockers.classic.json`.

**TV and DVD player (Potter).** `createDvdTv` in `js/trophy-live.js` (source in `docs/design-handoff/live/dvd-tv-source.html`; the DVD stack sprite is `img/trophy-case/live/dvd-stack.webp`). It cycles Joe Dirt, Rounders, Zoolander, Austin Powers and Get Rich or Die Tryin' on its own. Tap the TV or the stack for the next DVD; the full view has Next DVD, Pause/Play, Auto Cycle, Scanlines, Power and Sound, and Space pauses. The TV, player and DVD stack are painted out of `potter.webp` by `tools/remove_potter_bay.py`; re-run it on a larger render. The old DVD-logo bounce stays only in the built cabinet (`?built=1`).

**Singing bass and buck mount (Cody).** The framed HARDY #2 jersey and the record player are painted out of `cody.webp` by `tools/paint_cody_bay.py`, which also places the mounted buck head (`img/trophy-case/decor/cody-buck-mount.png`) where the jersey hung. `createBassMount` in `js/trophy-live.js` (source in `docs/design-handoff/live/singing-bass-source.html`) hangs the singing bass on the wall where the record player stood. Tap the bass or the red button to start a song; the full view has Press Red Button, Tune, Tail Flap, Auto Sing and Sound. In `lockers.json` and `lockers.classic.json` the jersey entry (#9) became the buck mount and the record-player entry was removed, so the saved v2 layout (`data/layouts/cody.json`) still lines up. Re-run the tool on a larger render of the picture.

**Tube man (Shain).** `createTubeMan` in `js/trophy-live.js` (source in `docs/design-handoff/live/tube-man-source.html`) stands in the bottom-left bay where the basketball was; the basketball is painted out of `shain.webp` by `tools/remove_shain_basketball.py` and removed from `lockers.json` and `lockers.classic.json`. Tap him for a wind gust; the full view has Big Gust, Wind (Wacky, Turbo, Breezy), Color, Blower on/off (off deflates him) and Sound.

**Shain's cowboy hat.** The fedora on his small shelf is painted out of `shain.webp` and the cowboy hat (`img/trophy-case/decor/shain-cowboy-hat.png`) set there by `tools/swap_shain_hat.py`. In `lockers.json` and `lockers.classic.json` the fedora entry became "Cowboy hat". Re-run the tool on a larger render of the picture.

**Pennants (Shain, Cody, T Wood).** Shain's wolf pennant is now NC State, Cody's is Atlanta Braves and T Wood's purple pirate is ECU Pirates. `tools/swap_pennants.py` (needs scipy) finds each old pennant by colour, rebuilds the wall under it and sets the new art (`docs/design-handoff/pennants/`) on top; it also writes the 720 px sprites in `img/trophy-case/decor/` used by `?built=1`. Cody's old "BRAVES" text overlay was removed because the new art has its own lettering.

**Wind-up T-Rex (Taylor).** `createWindUpRex` in `js/trophy-live.js` (source in `docs/design-handoff/live/wind-up-trex-source.html`) stands on the main shelf (it was in the bottom bay, where Taylor's TV was). The TV is painted out of `taylor.webp` by `tools/remove_taylor_tv.py` and removed from `lockers.json` and `lockers.classic.json`; the little T-Rex figurine on his small shelf is painted out by `tools/remove_taylor_trex.py` and `tools/add_taylor_bowflex.py` then stands the mini Bowflex machine (already one of his items in the built cabinet) in that spot; run the two scripts in that order on a larger render. In the locker the toy paces a short stretch of the bay floor and roars now and then; the full view lets it patrol the whole shelf and has ROAR & Chomp!, Wind Up! (turbo), Color (Green, Red, Purple, Gold), Auto Stomp and Sound (Space also roars). The item is called "Wind-up T-Rex toy" in the data files.

**Bonsai sawmill (Lee Galt).** `createBonsaiSawmill` in `js/trophy-live.js` (source in `docs/design-handoff/live/bonsai-sawmill-source.html`) sits on the main shelf beside the star. The chainsaw is painted out of `galt.webp` by `tools/remove_galt_chainsaw.py` (the bit of guitar body it hid is redrawn) and removed from `lockers.json` and `lockers.classic.json`; its old overlays are gone from `ART_LIVE`. A tiny lumberjack saws a limb off the bonsai, mills a plank and stacks it in the lumber shed; tap it to jump to the next stage. The full view has Next Stage, Speed, Bundle Stack (empties the shed and regrows the bonsai), Pause (Space too) and Sound.

**Coding laptop (Trey).** `createCodeLaptop` in `js/trophy-live.js` (source in `docs/design-handoff/live/coding-laptop-source.html`) sits where the painted laptop was; the old laptop is painted out of `trey.webp` by `tools/remove_trey_laptop.py`. The code types itself in the locker; tap it for the full view with Run Build!, Code (App Build, AI Agent, ...), Speed, Pause (Space also pauses) and Sound. In the locker version only the laptop is drawn; the full view also shows the desk and the energy drink can. The built-cabinet "Laptop" item is kept in `lockers.json`.

**Rotor ride (Josh Hudson).** `createRotor` in `js/trophy-live.js` (source in `docs/design-handoff/live/rotor-source.html`) stands in the bottom-right of the bay, where the arcade golf cabinet was (that widget is removed; its source is still in `docs/design-handoff/live/`, and `tools/remove_hudson_golf.py` is what painted the golf driver and balls out). It runs the whole ride on its own: spin up, floor drops, riders stick to the wall, floor comes back. The full view has Drop / Raise Floor (Space or a click too), Spin, Auto Ride, Scene, Pause and Sound.

**Sky car (Cody).** `createSkyCar` (source `sky-car-source.html`). In the locker the car pedals back and forth on a rail under the top shelf; the full view is the prototype's park, with Pedal Boost! (Space or a click), Turn Around, Pace, Pause and Sound.

**Spartan ledge kick (Ian).** `createSpartanKick` (source `spartan-kick-source.html`). In the locker the end of the small shelf is the ledge (scene x = 28, y = 0) and the messenger falls past the apron; the full view is the prototype's cliff, with Kick Now!, Speed, Pause and Sound. The canvas is much larger than the Spartan, so the item has a `hit` box.

**Iron Man helmet (Waivers).** `createIronHelmet`. The supplied file was a still picture, so the motion is coded: the eyes flicker on, breathe, flare, and a light scans the faceplate; now and then it powers down and back up. The full view has Flare!, Scan, Power, Eyes (three colors), Auto and Sound.

These four share `liveHost` in `js/trophy-live.js` (canvas, loop, Space key and the API). A widget's `labels()` keeps its buttons' text true to its state.

**Boxing robots (Rex, `taylor`).** `createBoxingRobots` in `js/trophy-live.js`. The source is Trey's GIF (`docs/design-handoff/live/boxing-robots-source.gif`); `tools/build_boxing_robots.py` turns its five drawings into `img/trophy-case/live/boxing-robots.webp` with smooth edges, and the widget plays them with the GIF's timing: jabs, then the knockout. The full view has Knockout! (Space), Red Jab and Blue Jab (arrow keys, or click a robot), Auto Fight and Sound. With reduced motion they stand in guard.

**Toy train (Ian).** `createToyTrain` in `js/trophy-live.js`. The engine is a sprite (`tools/build_train.py`); the wheels, connecting rod and steam are drawn moving over it. In the locker it waits in front of the plants, then runs along the front of the floor, leaves on the left and comes back in from the right. Tap it at its stop for the full view: All Aboard! (Space or a click too), Whistle, Speed (Normal, Express, Easy), Auto Run and Sound. Its box covers the whole floor, so its `ART_LIVE` item has a `hit` box and the trophies behind it can still be tapped. With reduced motion it stays parked.

Adding another live widget: add a `createX` factory (return `liveHost(...)`) and an entry in `GNLive.kinds` (crop, full size, buttons, status line), then a `{ type: 'x', box: [...] }` item in `ART_LIVE`.
