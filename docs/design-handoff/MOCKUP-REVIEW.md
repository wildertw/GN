# Gemini mock-ups: review (all ten received)

Files: `mockups/<slug>.jpg` (756x1344, 9:16). They are **composition guides only**. Production art comes from ChatGPT; I do not crop from these (objects are ~100 px wide).

## What works
- Ten different silhouettes: Potter (tall TV + DVD stack), Taylor (home gym), Waivers (desk + monitor), Shain (Kermit shelf + golf green), Ian (grill + hooks), Galt (guitar + chainsaw), etc.
- Medals hang under shelves; jerseys, posters and pennants fill the wall; items lean (pool cue, shotgun, bat, golf clubs).
- Cody (pilot): champions + pennant + crowns + golden footballs on the top shelf, medal under it, framed jersey and bib on the wall, megaphone/shades/comb/toilet bowls on a short shelf, music corner and gear on the floor. No dead shelf.

## Differences I will correct in the build (not Gemini's job to redo)
1. **Frame:** the mock-ups draw a recessed perspective bevel. The approved bible says flat frame, so I keep my frame art (`cabinet-440-bare`). Aspect is 9:16 here; the real cabinet is 520:1120, so every layout is re-fit.
2. **Counts and years come from the data, not the picture.** I place exactly what `manager-facts.json` says (for Cody: 2 champions, 2 crowns, 3 golden footballs, 1 x13 weekly medal, 2 toilet bowls; the mock-up's shell/pool ball counts are loose, so I use the manifest stacks: 4 shells, 6 balls).
3. **Sizes:** trophy tiers and inch sizes from the manifest win over the picture (e.g. Cody's shotgun is 48 in).
4. **Colors/identity:** where the mock-up changed a joke item (Cody's megaphone drawn red/white instead of the current purple and gold), the ChatGPT prompt says to keep the current art's colors.
5. **Years:** plates stay blank in art; the engine draws years.

## Per-manager notes to check at their batch
- Two managers show a cat/dog or other extra props I need to confirm against `manager-facts.json` (Trey's frame, Hudson's wall) before building.
- Waivers and Taylor mock-up cabinets are drawn taller than the rest; I use the standard cabinet.

## Next
Gate 2 still needs the Cody art: `GATE2-CODY.md` steps 2 and 3. Prompts for the other nine are pre-filled in `batches/` (run after Gate 2).
