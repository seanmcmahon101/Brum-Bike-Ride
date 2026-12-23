# Brum bike: shared brief

A first-person bike ride through the real centre of Birmingham (UK) in the browser: Victoria Square, New Street, Colmore Row, St Philip's. three.js r188 `WebGLRenderer`, Vite, plain ES modules, no framework. Benchmark for the look: https://bikenyc.netlify.app (photographic, sunlit streets). It has to look convincing from 1.6 m above the road at 2-60 m distance, and run at 60 fps on an ordinary laptop.

## Rules
- Write ONLY the files your task names. Others are being written by other people at the same time. Shared files (`src/main.js`, `src/world.js`, `src/ground.js`, `index.html`, `src/style.css`, `pipeline/`, `public/world/`) are read-only for you: if you need a change there, say so in your report.
- No new downloads, no new npm packages, no git, no servers. The dev server is already running at http://localhost:5199 (no hot reload). Do not stop it.
- Everything you add is modelled by code, or drawn on a canvas. No real company names, logos or brand marks. Real street, square and building names are fine.
- British details: drive on the LEFT, UK signs and signals, right-hand-drive cars.
- Clean compact code with short comments that say why. Deterministic (seeded) randomness, never `Math.random()` for placement.

## The contract
Your module exports `async function create(ctx)` and returns `{ group?, update?(dt, t), ...anything others need }`. `main.js` adds `group` to the scene and calls `update` each frame. Order: ground, buildings, landmarks, trees, street, traffic, people, bike, hud. A part that throws is skipped and logged in `ctx.errors`.
`ctx`: `renderer, scene, camera, W, load(file, isColour) -> repeating texture from public/tex, sunDir, sun, phone (bool, lower detail please), player {pos, heading (radians, 0 = north/-z, clockwise, +x = east = PI/2), speed (m/s), started}, mods (the other modules' return values, may be missing), time, q (URL params)`.
Units: metres; x east, z SOUTH, y up. The sun stands in the south-south-west, 48 degrees up.
`W` (see `src/world.js`): `W.y(x,z)` height of what you stand on (use this to place things), `W.ground(x,z)` bare road level, `W.surface(x,z)` 0 blocked, 1 road, 2 paving, 3 grass, 4 steps, 5 water; `W.buildings`, `W.things {points, bars, shops, paint, rails, kerb, ways}`, `W.names`, `W.tram`, `W.meta`.
Call `cityLight(material, W)` from `world.js` once on every opaque standard material: it darkens narrow streets using baked sky visibility. It wraps `onBeforeCompile`, so set your own `onBeforeCompile` first.
Lighting is set in main.js: one sun with a 200 m shadow box round the viewer, sky environment map, ACES filmic tone mapping (exposure .74), light fog. Set `castShadow`/`receiveShadow` on what matters.
Textures in `public/tex` (`<name>.c.webp` colour, `<name>.n.webp` OpenGL normal; 1024 px, repeating; real size in metres): red_brick_03 (1), large_red_bricks (2), brick_wall_006 (3), sandstone_blocks_08 (3), concrete_wall_008 (2.7), granite_tile (2.3), roof_slates_02 (3), stone_tiles_02 (2), brick_pavement_02 (2), pavement_03 (2), cobblestone_floor_08 (2). `data/tex.png` is a contact sheet, in alphabetical order of the names.

## Budget
Whole game: under 450 draw calls and about 2.5 M triangles in view, so merge, instance, and split big merged things into tiles of about 150 m so they can be culled. Creation time under 1.5 s for your module. No per-frame allocation.

## Looking at your work
`node dev/shot.mjs dev/out/<yourprefix>-1.png "view=x,z,height,yaw,pitch&only=<your modules>" [more pairs]` renders pictures in headless Chrome and prints frame time, draw calls and errors; then Read the PNG. Yaw 0 looks north, 90 east. Leave out `only` to see everything others have done so far. Frame times are only rough while others render too.
Good viewpoints: Victoria Square `-190,95,1.7,60,2`; Colmore Row looking NE `-60,40,1.7,50,3`; New Street looking E `-60,165,1.7,95,3`; St Philip's `40,-20,1.7,60,3`; Corporation Street `190,130,1.7,30,3`; above `0,140,140,0,-45`.
Look hard and critically at your own pictures, at eye level and near, compare with the real place as you know it, and improve at least three rounds. "It renders" is not the bar.

## Report
End with: what is there, what is weak or missing, what you exported for others, measured creation time / draw calls / triangles, and changes you want in shared files. Under 250 words. Do not claim anything you have not seen in a picture or measured.
