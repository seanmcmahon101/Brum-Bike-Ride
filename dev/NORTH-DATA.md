# The north's data: public/north/ (made by pipeline/north*.py, read by src/north.js)

Tile (i, j) covers x = -720 + 240 i .. +240, z = -600 + 240 j .. +240. The centre is i 0..5, j 0..4 and has no tiles here; the north has negative j.

`index.json`: `{ tiles: [[i, j, bytes], ...], streets: [[name, district], ...], spine: [x, z, ...] }` (spine: the ride from town to Sutton).
`land.binz`: the wide country round the map, gzip: uint32 header length, JSON header `{x0, z0, cell, nx, nz}` padded to 4 bytes, then (nz+1)*(nx+1) uint16 heights, then nx*nz uint8 cover (0 fields and grass, 1 houses, 2 works, 3 woods, 4 water, 5 town, 9 = covered by a tile or the centre).

`t/<i>_<j>.binz`: gzip: uint32 header length, JSON header padded with spaces to 4 bytes, then blobs, each aligned to 4. Header:

    b: { h: [offset, bytes], qx, qz, cl, ix, mask, a, bb, c }     offsets count from the end of the header
      h     uint16 81 x 81, rows from the north, a node every 3 m: metres = v / 200 - 50 (same zero as the centre, W.meta.base = 103 m above the sea). Same split of the cells into triangles as W.ground
      qx qz uint16, ground mesh vertices, 1/50 m from the tile's corner. cl uint8 per vertex: 0 road, 1 raised by KERB. ix uint32 triangles. Same meaning as the centre's ground.binz
      mask  uint8 480 x 480, half a metre: 0 blocked, 1 road, 2 paving, 3 grass, 4 steps, 5 water
      a bb c  webp pictures 480 x 480, the same channels as ground-a, ground-b, ground-c in the centre (pipeline/bake.py)
      hard  uint8 240 x 240, a metre: 0 soft, 1 paved or road, 2 steps (for the tests)
    decks:  [[kind, width, [x, y, z, ...]], ...]      0 road, 1 rail, 2 footbridge, 3 a road the LAND carries over a cutting (kit: parapets, side walls with a dark opening); y in game height
    rail:   [[x, z, ...], ...]
    houses: [[kind, x, z, yaw, w, d, e, r, age, row, street, n, s], ...]
    big:    [{ k, p, y, e, r, fl, age, front, s, name? }, ...]
    plots:  [[x, z, yaw, w, f, age, kind, s], ...]
    trees:  [[x, z, h, form, s], ...]          woods: [[polygon x, z, ...], ...]
    things: { lamp: [[x, z, yaw], ...], stop, signal, post, bin, bench, cabinet, sign, car ... }
    roads:  [[street, class, width, oneway, [x, z, ...]], ...]        class: 0 lane .. 4 main road
    lines:  [[kind, x, z, ...], ...]           walls, fences, hedges, railings: kind w f h r

x, z in the header are metres from the tile's corner, rounded to centimetres. yaw in radians (front looks along (sin yaw, cos yaw)). Things on a border belong to the tile their middle is in.

## The items the kits get (north.js turns the rows above into these; x, y, z in the world)
houses: `{ k, x, y, z, yaw, w, d, e, r, age, row, st, n, s }`. k: semi (a PAIR, w ~11-16), terrace (ONE house, w ~4-6.5), detached, bungalow, maisonette. x, z: middle of the footprint; w along the street, d deep; e eaves and r ridge above y; age: vic (to 1918), inter (1919-39), post (1945-79), new. row: 0 alone, 1 left end, 2 middle, 3 right end of a terrace (seen from the street). st: street number, n: place along the street (neighbours differ by 1).
big: `{ k, p, y, lo, e, r, fl, age, front, s, name }`. k: shop (a unit in a parade or high street, flat above), flats, tower, pub, church, school, works, retail (sheds, supermarkets), office, civic, garage, plain, wing (a back extension of a house: `hs` the house's seed, `at` the edges against it). p: footprint in the world, flat list, no repeated end point, outside on the left when you walk it with z towards you (counter-clockwise from above, x right, z up the page mirrored: see `outline()` in src/landmarks/kit.js, which puts any order right); lo: lowest ground; front: numbers of the edges on a street.
plots: `{ x, y, z, yaw, w, f, age, k, s }`: the front boundary's middle, looking at the street; w wide, f metres from the pavement to the house; k the kind of house. `ctx.NW.ground(x, z)` gives the ground anywhere.
