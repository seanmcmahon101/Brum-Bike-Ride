# Where the north stands (23 December, evening)

Owner's rules: 1:1 scale; no pavement like a cliff (`npm test`); generic kits, varied enough that no pattern shows.

Done: the plan (NORTH.md, NORTH-DATA.md); pavement tests and the levelled centre; heights for the whole corridor (`data/north/lidar`, `data/north/coarse.tif`, not in git); trees kit `src/north/greens*.js`.

Half done, on disk:
- `pipeline/north_osm.py`: street data, 28 blocks, skips what it has; the public servers are busy, just run it again.
- `pipeline/north_land.py`, then `pipeline/north_bake.py [i,j ...]`: work on the data so far; six Erdington tiles were written to `public/north/`, not looked at in the game. To fix: tree count is far too high (1.17 million: crowns must only be looked for inside AREA, on heights that were not filled in); the ride (`spine`) cannot be joined up until all blocks are there; land is moved over 3 m on 18,000 m2, mostly where the Aston Expressway and the ring road cross in cuttings: look at the small bridges ("dam") there.
- Kits stopped part way: houses, big buildings, yards (`src/north/`), and the streaming (`src/north.js`, `src/north/ground.js`, `land.js`, edits in `src/`). Untested together.

Not started: a scale test (`tests/scale.test.mjs`), opening the centre's edge, viaducts (`decks` rows, no kit), maps in the HUD, traffic and people, the final checks.

The pavement test fails on the six trial tiles (`npm test`, "the north"): steep paving is left there, not looked into yet. src/ has uncommitted, unreviewed edits by the streaming work; "black silhouettes" were being chased when it stopped.
