# North: from the city centre to Erdington and Sutton Coldfield

The game (see `dev/BRIEF.md` for its look and rules) covers 1.44 x 1.2 km of central Birmingham. Now the map grows about 10 km north-east: Aston, Gravelly Hill, Erdington High Street, Wylde Green, Sutton Coldfield, as one map you can ride through without a break. The centre stays as it is. The north is streamed in tiles and built from GENERIC KITS.

The owner's words: "have a bunch of generic assets you can use, but build enough where you can't easily detect a pattern". That is the measure of this work. Someone riding for ten minutes must not notice a house, a shop or a garden coming back.

## How things are placed
Same axes as the game: metres, x east, z south, y up; origin in the city centre; Erdington is near (4100, -4800), Sutton near (5200, -9200). Tiles are 240 m. A tile's data says what stands where; a kit turns that into geometry.

Every kit is one file `src/north/<kit>.js` (more files as `src/north/<kit>-*.js`):

    export async function create(ctx) -> kit
    kit.group                      a THREE.Object3D, added to the scene once
    kit.add(items) -> id           items of one tile (up to ~150, but be ready for 400). Under 4 ms per 60 items
    kit.remove(id)                 frees the room for later tiles: nothing may grow for ever
    kit.setOrigin(x, z)            world place of group.position. Called at the start and every ~1.5 km: move what is there
    kit.update(dt, t)              every frame, under .3 ms on average: near/far models, culling (ctx.camera). No allocation per frame
    export const demo = (X, Z, q) => items      a street (or more) round X,Z for the bench, realistic in layout, at least 80 items

Items are plain objects. World positions are 64-bit numbers of up to 10 000: subtract the origin BEFORE anything becomes a 32-bit float, or things will tremble. `yaw`: the front looks along (sin yaw, cos yaw), so yaw 0 looks to +z (south). `y` is the ground at the item. `s` is a seed 0..65535. Everything random comes from the seed and the position, never `Math.random()`: a tile that comes back must look the same as before.

`ctx` is the game's (BRIEF.md), plus `ctx.NW`: a stand-in for `ctx.W` with open sky everywhere. Use `ctx.NW`, never `ctx.W`, for `cityLight(mat, W)` and `glassMaterial(o, W)`.

## Variety: how
1. A library of base models (each near + far; far under ~150 triangles for a house), made by code in `create`. Many: the numbers below are the least.
2. Details that are chosen per item on top of the model, not baked in: wall colour and scan, roof colour, door style and colour, window style, curtains and blinds and what is behind the glass, porch, additions, dirt, mirrored or not. Per-item data goes in a texture or instanced attributes and is read in the shader, so it costs no draw calls.
3. A street has a family likeness (the same builder), and every house in it has been changed by eighty years of owners. Copies side by side are true to life only if their details differ.
4. `kit.look(item) -> string`: a signature of everything one can see that differs (model, colours, doors ...). Your own check must show: no two items within 100 m share a signature, and no base model is used for more than 2 of any 8 neighbours (rows of terraces and matching semis may share the body, not the signature).
5. Look down a long street and from 30 m up. If the eye finds a beat (every third door red, chimneys marching), break it.

## Budget
The whole view, everything together: 420 draw calls, 3.2 M triangles (shadows included), 60 fps on an ordinary laptop. Per kit at most 12 draw calls without shadows and 500 k triangles in a dense street. Creation under 1.2 s. `BatchedMesh` (see `batch`/`furnish` in `src/street.js`) or instancing. Small things far away are not drawn; do not cast shadows from what is smaller than ~.3 m.

## The bench
`node dev/kit/shot.mjs <kit> dev/out/<kit>/<prefix> name=x,height,z,yaw,pitch ...` photographs your kit on a plain street with the game's real sun, sky and lens and prints calls, triangles, creation and add times (x,z from the bench's middle; yaw 0 north, 90 east; the street runs along x). `Q=foo=1` in the environment adds query parameters. One run, many views; never more than one Chrome of yours at a time (others work on the same machine). It uses the dev server that already runs on port 5199 (no hot reload, just load again). Do not stop it or start another. LOOK at the pictures (Read tool) and judge them as a hostile art director: from 1.7 m eye height at 5, 15 and 60 m, and from above. At least four rounds of look, criticise, fix.

## Rules
Write ONLY your own files; anything else is read-only (import from it freely; if you need a change there, say so in your report). No downloads, no packages, no git, no new servers. Do not delete what you did not make. Scans are in `public/tex` (`ctx.load('red_brick_03.c.webp', true)`), pictures are drawn on a canvas. No real brands, shop names or logos; keep the dry Brummie humour of the invented ones (`src/signs.js`). Real street and building names are fine. British details, right-hand drive. Compact code in the style of the repo, short comments that say why. Leave no temporary files behind.

Report, under 300 words, only what you measured or saw in a picture: what is there (counts), the variety check's numbers, calls/triangles/times, what is still weak, what you need from others. Say plainly what you did not check.
