# Where the map outside the centre stands (24 December)

Owner's rules: 1:1 scale; no pavement like a cliff; generic kits, varied enough that no pattern shows; no real brands.

Built: one map of 303 tiles of 240 m round the centre: north through Aston, Erdington and Wylde Green to Sutton Coldfield, west to Brindleyplace, Five Ways and Ladywood, east along Kingsbury Road and Inland Road. Contract: NORTH.md; data format: NORTH-DATA.md. The areas are lists in `pipeline/north_area.py` (`WAY`, `WEST`, `EAST`).

Rebuild, in this order: `pipeline/north_land.py` (9 minutes), `north_bake.py` (5; `--tiles` for the tiles alone), `north_marks.py` (writes `src/north/marks-net.js`, or new roads have no paint), `north_survey.py`, `north_wide.py`, `north_map.py`, then `npm test`. Try it out beside the real map with `--work data/north/next --out public/north-next` on every script, `?north=next` in the game and `NORTH_DIR=public/north-next npm test`. Sources are in `data/north/` (not in git): Environment Agency heights and the Geofabrik West Midlands extract, read by `north_extract.py`; the public Overpass servers were too busy. Do not ride while tiles are being baked: tiles fail to load.

Kits in `src/north/`: decks, houses, big (shops, flats, works), sights (15 real landmarks, shapes from written sources), yards, greens, life, marks (road paint and signs). `src/slim.js` frees what the graphics card has its own copy of; `src/reach.js` hides fine detail of the centre from afar; `src/warm.js` draws one of everything behind the start curtain, or shaders are finished during the ride and it stutters.

Checks: `npm test` (pavements, water, bumps, scale, the ways); `node dev/north-ride.mjs "" dev/out/north/x-` (frames, memory); `node dev/north-tour.mjs` (pictures of the whole ride); `node dev/north-ui.mjs` (maps and plates); `node dev/life-bench.mjs` (traffic); `node dev/phone.mjs` (a simulated touch phone); `node dev/fast.mjs` (a sprint to 40 mph with the real keys); `node dev/road-bike.mjs` (pictures of the bike). `node dev/turn.mjs <command>` keeps it to three Chromes at a time.

Known to be weak:
- Water is flat now, but the lock flights look broken up: narrow, with walls and bushes instead of gates and coping. Towpaths do not pass under bridges; one rides up and over.
- Five humps in streets would lift a wheel at 40 mph: 994,-2088 (a canal bridge), 4827,-9044, 1392,-1743, 33,-643, 2551,-3864.
- Buildings are generic: right place, size and height, not the real fronts, except the sights. Nothing in the west is hand-made yet; worth it: the Utilita Arena, the convention centre and Symphony Hall, The Cube, Eight Brindley Place.
- Traffic: about two collisions a minute near the rider, mostly buses turning; queues behind a rider in narrow roads; only 4 of 11 km of motorway carry cars, because decks end in mid-air or cut through each other (2687,-3222; 2855,-3139; 2245,-3739; 2379,-3402).
- Trams end in the open at -796,381. Bridge parapets shut a few short paths in the west.
- Near the join up to about 400 draw calls and 3.5 M triangles (budget 420 and 3.2 M).
- Overhead wires on every railway are a guess. Phones are only tested in simulation.
