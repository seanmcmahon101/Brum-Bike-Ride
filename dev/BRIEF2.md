# Round 2: ten times better

Read `dev/BRIEF.md` first: its contract, rules, units and coordinate system still hold (exposure and light values there are out of date, see `src/main.js`). Then read this.

## Why
The owner's words: "Improve this 10 fold in every respect, places like Peck Lane look shit." Peck Lane (x 195→176, z 178→235, running south from New Street to Stephenson Street) is the test case. It fails like every side street does: nothing in it, blank identical beige glass at ground level, no lamps, bins, deliveries, tables, signs or colour. New Street and Victoria Square are decent; the lanes and everything modern are not. So fix things BY RULE so that every street gains, then check Peck Lane by eye until it is one of the best places on the map.

Other test streets: Needless Alley `100,66,1.7,195,3`, Union Passage `270,95,1.7,215,3`, Warwick Passage `215,86,1.7,120,3`, Fore Street `165,80,1.7,60,3`, Cannon Street `112,140,1.7,20,3`, Ethel Street `-63,150,1.7,180,3`, Temple Street `60,70,1.7,10,3`, Bennett's Hill `-14,70,1.7,170,3`, Pinfold Street `-120,157,1.7,135,2`, Stephenson Street `60,212,1.7,100,3`, Cherry Street `250,0,1.7,60,3`, Church Street `-30,-190,1.7,320,3`.
Peck Lane views: `194,182,1.7,198,2`, `186,206,1.7,198,2`, `178,231,1.7,18,4`, and close up at the frontages `188,200,1.6,110,2`, `186,204,1.6,280,2`.

## Who owns what (write ONLY your files; read anything)
- FRONTAGES: `src/buildings.js`, `src/facade.js`, `src/signs.js`
- LANES: `src/street.js`, `src/cars.js`, `src/traffic.js`, and a new `src/lanes.js` (main.js already loads it straight after `street`, same contract)
- PEOPLE: `src/people.js`, `src/bike.js`
- LEAD (the main session): `src/main.js`, `world.js`, `ground.js`, `daylight.js`, `trees.js`, `landmarks*`, `hud.js`, `controls.js`, `sound.js`, `style.css`, everything in `public/`, `pipeline/`
Lead is replacing the ground at the same time: real kerbstones, crisp yellow lines, better tarmac, lighter shade in narrow streets. Do not fix those. Kerb height stays .11, `W.y`/`W.surface` stay as they are. If you need a change in someone else's file, put it in your report.

## Looking at your work
`node dev/tour.mjs dev/out/<prefix>- [-q "only=buildings,street"] name=x,z,h,yaw,pitch name2=...` loads the city ONCE and photographs many views (about 13 s to load, 1 s a view). Always batch views into one run; never run more than one Chrome at a time; the machine is shared with three others. `python dev/sheet.py out.jpg cols width a.jpg b.jpg ...` makes a contact sheet. Read single pictures at full size too, not only sheets: faults hide in sheets. The dev server (http://localhost:5199) is running; do not stop or restart it. Use `only=` with your own modules if somebody else's half-written file breaks the page.
Critique each picture as a hostile art director would: what gives away that this is a computer picture? Fix the worst thing first. At least four rounds of look, criticise, fix.

## Budget
It must stay at 60 fps on an ordinary laptop. Whole view now: 180-310 draw calls, 1.0-2.1 M triangles. Ceilings for the finished game: 420 calls, 3.2 M triangles. Instancing, batching, merging by tile, near/far models, no per-frame allocation, creation under 1.5 s a module.

## Rules that matter
No downloads, packages, git or servers. Do not delete files you did not make. Seeded randomness only. No real brands or company names; keep the dry Brummie humour of the existing invented names. Keep every existing export working (`grep` for users before changing one). Match the code style: compact ES modules, short comments that say why. The untouched originals are in `dev/before/src` if you need to compare.
Report: under 250 words, only what you have seen in a picture or measured: what changed, what is still weak, calls/triangles/creation ms before and after, wishes for other files.
