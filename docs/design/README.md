# Design canvas

Source of the design passes (doc §8). The files in `canvas/` are a copy of the Design canvas project, taken 2026-12-02. The live private copy is https://claude.ai/artifact/GR9Agyh1n1Wb99F4EZ3NEz; if they differ, the live canvas is newer.

- `canvas.json`: pages, board positions and notes
- Page "Style directions" (pass 1): `Main`, `MidCentury`, `Notebook`, `Cottage`, `Mix` are directions A–E. E (`Mix`) was chosen in pass 1.
- Page "Screens (style E)" (pass 1): `WfList`, `WfRecipe`, `WfEditor`, `WfImport`
- Page "Pass 2 directions": `P2Poster` (F), `P2Editorial` (G), `P2Playful` (H), `P2Bolder` (I), `P2Notebook` (J), and `P2Hands` (J's handwriting options)
- Page "Screens (notebook J)": `P2JList`, `P2JRecipe`, `P2JEditor`, `P2JImport`. J was picked on 2026-11-27, then dropped.
- Page "J vs E (same recipe)": `CmpJRecipe`, `CmpJList` (these import J's boards), `CmpERecipe`, `CmpEList`
- Page "K · Editorial + corrections": `KRecipe`, `KList`
- Page "L · Kitchen instrument" (**chosen 2026-12-02**): `LRecipe`, `LList`, `LEditor`, `LImport`, `LScale` (the scale sheet); `LCook` (cook mode, added 2026-12-10, only on the live canvas)

The boards load `./support.js` from the canvas runtime, so they don't render as plain HTML files; open them in the Design canvas. Photos on the pass 2 boards are canvas uploads (`/_blob/…` URLs), so they show only there. The originals are in `photos-src/`.

Recipe amounts on the boards are embedded `render()` output from `lib/culinary`. Pass 1 uses brownies (9 in round → 9×13 pan); pass 2 uses a butterscotch cake (same pans) and a red velvet cake. If a display rule changes, the embedded data goes stale. Regenerate it, or treat the canvas as a picture of the date above.
