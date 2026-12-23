// What the real buildings look like. src/identity.json (made by pipeline/identity.py) says which building of the map each block is, when it was built, on which street and whether it is listed.
// The well-known ones are described by hand below, by their number in the map; for the rest the date and the district decide, as they do in the real town:
// stucco and brick before 1860, red brick, terracotta and stone up to 1914, Portland stone between the wars, concrete after them, stone and brick panels in the 1980s, then glass.
import facts from './identity.json';

// ways to build a front. `roll` picks the kind of wall inside design() in buildings.js
const ribbon = { st: 'concrete', roll: .2 }, precast = { st: 'concrete', roll: .6 }, ribs = { st: 'concrete', roll: .9 }, grid = { st: 'newbrick', roll: .3 }, flats = { st: 'newbrick', roll: .9 }, curtain = { st: 'glass', roll: .3 }, bands = { st: 'glass', roll: .9 }, stone = { st: 'stone' }, brick = { st: 'brick' }, terra = { st: 'terracotta' };
// colours. pal: one of these; tint: exactly this
const RED = [0x7a513a, 0x714b38, 0x825b41, 0x6d4937, 0x856047], TERRA = [0x895641, 0x814d3c, 0x93624e], BUFF = [0xb8a07f, 0xaf9676, 0xbfa98a], PORT = [0xd9d5c9, 0xd2cdbf, 0xcbc6b8], SAND = [0xcdbf9f, 0xc6b594, 0xd6cbb2, 0xbfb195], STUCCO = [0xe4dfd0, 0xdcd4c0, 0xe8e4da, 0xd8cfb8], CONC = [0xb4aea2, 0xa39d92, 0xbdb7aa, 0x98928a], PANELS = [0xc4b498, 0xcfc3ab, 0xa18671, 0x956f5e, 0xd2cbbd];
const plain = { gable: 0, oriel: 0, one: 1 }, victorian = { one: 1, works: 0 }, office = { flat: 1 };
const PORTLAND = { ...stone, ...plain, pal: PORT, works: 0 }, BANK = { ...stone, ...plain, pal: SAND }, GEORGIAN = { ...stone, ...plain, pal: STUCCO, course: 0, lay: 4, bars: 3, pil: 0, multi: 0, rise: 0, sk: 1 }, MODERN = { ...curtain, ...office };
const g = (r, G, b) => [r, G, b];                                  // the colour of coated glass, linear light

const REAL = {
  25078214: { ...stone, ...plain, tint: 0xcdbf9f }, 28288365: { ...stone, ...plain, tint: 0xcbbd9e, multi: 0 }, 28288366: { ...stone, ...plain, tint: 0xc9bb9c, multi: 0 },     // the Council House, the Museum & Art Gallery and the extension
  // ---- Victoria Square, Chamberlain Square, Paradise
  1561340883: { ...stone, one: 1, tint: 0xcfc09e, multi: 0, rise: .28, sk: 5, pil: 1, gable: 3, frame: 0xe6e4dc, gfRustic: 1 },   // the old Head Post Office, French Renaissance
  118786958: { ...precast, ...office, tint: 0xc1b59d, frame: 0x4a4038 },                       // No. 1 Victoria Square
  883020076: { ...ribs, ...office, tint: 0xe9e4d8, trim: 0xd8d2c4, frame: 0x3a3f42, bay: 1.7, panel: 0x5b6468 },                 // One Chamberlain Square: white glazed fins round a curved plan
  798329924: { ...ribs, ...office, tint: 0xd3c8b0, frame: 0x54483a, bay: 3.1, panel: 0x4c4a44 },                                // Two Chamberlain Square: tall porticoes in the tone of the Town Hall
  933328350: { ...ribs, ...office, tint: 0xa9583e, frame: 0x3b2e28, bay: 2.4, panel: 0x4a3a34 },                                // Three Chamberlain Square: terracotta
  798329937: { ...curtain, ...office, tint: 0x24262a, frame: 0x1d1f22, glass: g(.05, .07, .08), bay: 4 },                        // One Centenary Way: black steel cage
  1436375109: { ...flats, tint: 0xdedad0, frame: 0x8b8a86, bay: 2.6, flat: 1, h: 155 },        // the Octagon
  118786960: { ...terra, ...victorian, tint: 0xc4a074, gable: 1, rise: 1 }, 118786964: { ...stone, ...plain, tint: 0xd8cfb8 }, 118786962: { ...terra, one: 1, tint: 0x895641 }, 118786956: { ...precast, tint: 0xc4b79c }, 163582487: { ...precast, tint: 0xb9b0a0 }, 1560596666: { ...flats, tint: 0xd8d2c4 },
  56395994: { ...precast, ...office, tint: 0xb0a898 },
  // ---- Centenary Square and Broad Street
  22820818: { ...PORTLAND, tint: 0xddd9ce, pil: 1, multi: 0, sk: 1 }, 30955839: { ...PORTLAND, tint: 0xdcd8cc, pil: 1, multi: 0 },    // Baskerville House, the Municipal Bank
  145229283: { ...ribs, ...office, tint: 0xd6d2c6, bay: 4.2, panel: 0x2e3438 }, 22820906: { ...precast, ...office, tint: 0xc9c2b4 }, 22820907: { ...bands, ...office, tint: 0xc3c4c2, frame: 0x2f4c78 },
  30616874: { ...curtain, ...office, tint: 0x2a4a72, frame: 0x24364c, glass: g(.02, .07, .17), mirror: .74, one: 1 },              // the Hyatt: blue mirror
  28299284: { ...ribs, ...office, tint: 0xdcd8cc, trim: 0xd2cec2, frame: 0x33363a, bay: 1.6, panel: 0x4a5158 },                  // Alpha Tower
  559460943: { ...ribs, ...office, tint: 0xcfc6b4, frame: 0x57493a, bay: 2.8 }, 749350720: { ...MODERN, tint: 0x6e7478, glass: g(.05, .08, .1) }, 473271915: { ...flats, tint: 0x7f858a, flat: 1 }, 118784719: { ...ribbon, ...office, tint: 0xc9c3b6, corr: 0 },
  650596387: { ...grid, tint: 0xbbae96, lay: 0, size: .8, h: 74 }, 862054312: { ...grid, tint: 0xbbae96, lay: 0, size: .8 }, 594169527: { ...flats, tint: 0xd6d2c8 }, 748643136: { ...flats, tint: 0xc9c5bb, flat: 1 }, 31472766: { ...grid, ...office, tint: 0x8b5b4b, lay: 0, size: .8 },
  // ---- the Mailbox and the Cube
  934448: { ...grid, ...office, tint: 0xa8241c, lay: -1, frame: 0x2a2c2e, bay: 3.3, solid: 1, trim: 0xb9b5ac }, 25093333: { ...grid, tint: 0xb4412f, lay: -1 }, 60064098: { ...flats, ...office, tint: 0xa8834a, frame: 0x5e4a2c, bay: 2.1 },
  // ---- Colmore Row, St Philip's
  983900731: { ...curtain, ...office, tint: 0x5c6266, frame: 0x2c3034, glass: g(.05, .08, .095), mirror: .6, h: 108, alone: 1 },   // 103 Colmore Row. The survey still has the tower that stood here before
  56395995: { ...stone, one: 1, tint: 0xd9cfb6, multi: 0, rise: .28, sk: 5, gable: 1, frame: 0xe6e4dc, pil: 0 },                    // Grand Hotel
  1532815274: BANK, 72887446: { ...BANK, tint: 0xcabb98, pil: 1, multi: 0 }, 158798939: { ...PORTLAND, pil: 1 }, 93418824: { ...PORTLAND, pil: 1 },
  89710857: { ...precast, ...office, tint: 0xcabd9f, frame: 0x3c3a36 }, 95661552: { ...precast, ...office, tint: 0xc9c0ae }, 245418036: { ...precast, ...office, tint: 0xd2c7ae }, 95670211: { ...precast, ...office, tint: 0xbba593 }, 170424739: { ...bands, ...office, tint: 0xb5a090, frame: 0x3a3330 },
  533199008: { ...precast, ...office, tint: 0xcdbfa8, frame: 0x33302c }, 144206704: { ...precast, ...office, tint: 0xcdbfa8 }, 89817614: { ...precast, ...office, tint: 0xcdbfa8, frame: 0x33302c }, 144379352: { ...precast, ...office, tint: 0xc9bca4 }, 449737365: { ...grid, ...office, tint: 0xc9b99c }, 449737364: { ...grid, ...office, tint: 0xc9b99c },
  1532865754: { ...precast, ...office, tint: 0xb2aca0 }, 227753079: { ...precast, ...office, tint: 0xb2aca0 }, 145156260: { ...precast, ...office, tint: 0xaba498 }, 1533584359: { ...grid, ...office, tint: 0x956956 }, 104396769: { ...grid, ...office, tint: 0xa37761 },
  // ---- Newhall Street, Edmund Street, Church Street: the terracotta offices
  87356450: { ...terra, ...victorian, tint: 0x844d3c, gable: 3, oriel: 1, rise: 1, trim: 0x93614d }, 49591309: { ...stone, one: 1, tint: 0xc7b896 }, 72893149: { ...brick, one: 1, tint: 0x7a513a, trim: 0x986a4a, rise: 1, gable: 1, multi: 1 },   // Bell Edison exchange, Midland Institute, School of Art
  95656406: { ...brick, one: 1, tint: 0x7f573e, trim: 0x9a6f4f, gable: 1 }, 95976605: { ...brick, one: 1, tint: 0x7d533d, trim: 0xc8a678, gable: 2 }, 95656393: { ...brick, one: 1, tint: 0x7f5740, trim: 0x986a4a, multi: 0 }, 89816901: { ...terra, one: 1, tint: 0x895641, gable: 3 }, 1540125475: { ...brick, one: 1, tint: 0x79513b },
  95656400: { ...terra, one: 1, tint: 0x996851 }, 95656409: { ...ribbon, ...office, tint: 0xa9a398 }, 89816890: { ...grid, ...office, tint: 0x9f7260 }, 31247469: { ...precast, ...office, tint: 0xb6ae9f }, 1384293: { ...ribbon, ...office, tint: 0x9b8a78 }, 98707432: { ...ribbon, ...office, tint: 0x9a8d7e },
  72976932: { ...brick, one: 1, tint: 0x805b42, gable: 0 }, 48601403: { ...ribbon, ...office, tint: 0xa8a195 }, 145229327: { ...flats, tint: 0xc3bfb6 },
  // ---- Snow Hill, Steelhouse Lane, the law courts
  29998252: { ...MODERN, tint: 0x9fb4b2, glass: g(.07, .13, .125), mirror: .62 }, 217640078: { ...MODERN, tint: 0x9fb4b2, glass: g(.07, .13, .125), mirror: .62 }, 29998257: { ...MODERN, tint: 0xa9bcc6, glass: g(.07, .12, .15), mirror: .62 },
  28286888: { ...bands, ...office, tint: 0xd0cec6 }, 28292471: { ...bands, ...office, tint: 0xcac3b4 }, 28287113: { ...ribs, ...office, tint: 0xb79c92, frame: 0x3a2f2a, panel: 0x4a3a34, bay: 2.4 }, 28814005: { ...precast, ...office, tint: 0xd2cec3 }, 72842609: { ...ribbon, ...office, tint: 0xa39c90 }, 104256568: { ...ribbon, ...office, tint: 0xaba597 }, 240460891: { ...ribbon, ...office, tint: 0xc4bfb4 },
  49602067: { ...terra, ...victorian, tint: 0x824737, trim: 0x8d5340, gable: 3, rise: .28, multi: 1, oriel: 0 }, 89268832: { ...terra, ...victorian, tint: 0x844c3a, trim: 0x905a46, multi: 1, rise: 1, gable: 2 },     // Victoria Law Courts and the Methodist Central Hall, the reddest things in town
  52065038: { ...brick, one: 1, tint: 0x7b4d38, trim: 0x986a4a, gable: 1 }, 32639388: { ...grid, ...office, tint: 0xa07d67, lay: 0, size: .8, solid: 1 }, 1534426470: { ...terra, one: 1, tint: 0x8a5641, gable: 3, oriel: 1 }, 1534426469: { ...terra, one: 1, tint: 0x8a5641, gable: 3, oriel: 1 }, 72754224: { ...terra, one: 1, tint: 0x8d5b47, gable: 2, oriel: 1 }, 245422114: { ...terra, one: 1, tint: 0x8a5845, gable: 3 },
  268944431: { ...brick, one: 1, tint: 0x7e503a }, 25094469: { ...brick, ...plain, tint: 0x87655a }, 28425056: { ...ribbon, ...office, tint: 0x6a5b50, frame: 0x2a2622 },
  1534302267: { ...PORTLAND, tint: 0xd6d2c6, pil: 1, multi: 0 }, 1534302268: { ...PORTLAND, tint: 0xd6d2c6, pil: 1, multi: 0 }, 1534302269: { ...PORTLAND, tint: 0xd6d2c6, pil: 1, multi: 0 },    // Lewis's
  1470871280: { ...ribs, tint: 0xe2e0d8, frame: 0x6a6e72, bay: 2.1, panel: 0xb9b8b2 }, 1470874065: { ...flats, tint: 0xb6a48a },    // One Eastside: white and fluted
  667468398: { ...grid, tint: 0x81685b, lay: 0, size: .8 }, 666720769: { ...grid, tint: 0x81685b, lay: 0, size: .8 }, 752701506: { ...grid, tint: 0x9c836f, lay: 0, size: .8 }, 1421203944: { ...grid, tint: 0xb9ab98, lay: 0, size: .8 }, 1472342734: { ...MODERN, tint: 0x8a9196, glass: g(.05, .08, .1) },
  // ---- New Street, Corporation Street, High Street
  97247437: { ...BANK, tint: 0xcfc3a8, pil: 1, multi: 0, rise: 1 },                            // the Midland Bank of 1869
  10773622: { ...GEORGIAN, tint: 0xdccfb2, course: .4, rise: .28, sk: 3 }, 10773621: { ...GEORGIAN, tint: 0xdccfb2, course: .4, rise: .28, sk: 3 }, 10748407: { ...stone, ...plain, tint: 0xe3ddcc }, 97240585: { ...stone, ...plain, tint: 0xddd5c0 }, 504219670: { ...PORTLAND, tint: 0xd8d4c8, multi: 0 }, 135907298: { ...PORTLAND, tint: 0xdbd7cb },
  82097669: { ...ribs, ...office, tint: 0xcbc4b4, frame: 0x3c4a4c, bay: 2.2, panel: 0x4c6266 }, 111816769: { ...precast, ...office, tint: 0xc6bfb0 }, 97238830: { ...flats, ...office, tint: 0xc8b79a }, 20260889: { ...grid, ...office, tint: 0x9f7560 }, 28511015: { ...precast, ...office, tint: 0xc0b8a8 },
  1533718825: { ...terra, one: 1, tint: 0x91614d, gable: 2, oriel: 1 }, 87290889: { ...terra, one: 1, tint: 0x8c6652, trim: 0x8fa593, gable: 1 }, 163582906: PORTLAND, 56396568: { ...terra, one: 1, tint: 0x895641 },
  87296310: { ...flats, tint: 0xe0ddd4, flat: 1 }, 227068708: { ...flats, tint: 0xe0ddd4 }, 104394557: { ...flats, tint: 0xe0ddd4, flat: 1 },             // the Orion
  28466530: { ...ribbon, ...office, tint: 0x8f897e, corr: 1 },                                 // the signal box: corrugated concrete
  // ---- the Bullring, Smallbrook, Digbeth
  142149393: { ...flats, ...office, tint: 0xcbbb9c }, 17273169: { ...flats, ...office, tint: 0xcbbb9c }, 17272404: { ...brick, one: 1, tint: 0x845b42, trim: 0xc8a678, gable: 2, multi: 1, rise: .28 },
  30826721: { ...ribbon, ...office, tint: 0xbfb8aa, corr: 1 }, 29051394: { ...ribbon, ...office, tint: 0xbfb8aa, corr: 1 }, 29051396: { ...ribbon, ...office, tint: 0xbfb8aa }, 29051397: { ...ribbon, ...office, tint: 0xbfb8aa }, 31515967: { ...ribbon, ...office, tint: 0xb9b2a4 },     // the Ringway Centre
  73039005: { ...curtain, ...office, tint: 0x4d7ba4, frame: 0x34526c, glass: g(.03, .09, .19), mirror: .72 }, 29044663: { ...ribbon, ...office, tint: 0xc7c6c0 }, 55449258: { ...grid, tint: 0xb9bdbf, lay: -1 }, 23975772: { ...grid, ...office, tint: 0x8d6959 }, 72765514: { ...grid, ...office, tint: 0x71584b, lay: 0, size: .8, solid: 1 },
  103195737: { ...stone, ...plain, tint: 0xd6ccb6 }, 98470062: { ...brick, ...plain, tint: 0x77553f }, 72982411: { ...PORTLAND, tint: 0xcfc8b8 }, 89574878: { ...stone, one: 1, tint: 0xd8cfba }, 72981346: { ...terra, one: 1, tint: 0x895845 },
  // ---- the churches that are not modelled one by one
  // (their roofs, towers and spires are in landmarks/spires.js, so only the walls are wanted here)
  688147623: { ...stone, church: 1, tint: 0xc4b89f, rise: 1, h: 11.6, alone: 1 }, 72663919: { ...brick, church: 1, tint: 0x744b38, trim: 0xc9b48c, rise: 1, h: 12.6, alone: 1 }, 455326806: { gone: 1 },
};
const AS_BAKED = new Set([239275918, 239275919, 195934961, 240386329, 238700643, 238700642, 233040488]);      // the Library, its boxes and the round court in front of it
const KEEP = new Set(['carpark', 'discs', 'library', 'mirror', 'rotunda', 'blank']);
const h = (id, k) => { const s = Math.sin(id % 99991 * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Great Charles Street divides the offices from the Jewellery Quarter. */
const quarter = (x, z) => (x + 494) * -322 - (z + 93) * 425 > 9000 ? 'jewel' : x > 540 && z > 290 || x > 610 && z > 90 ? 'digbeth' : z > 420 ? 'south' : x > 480 && z < 80 || z < -430 ? 'east' : 'core';
const BANKS = /^(Colmore Row|Bennett's Hill|Waterloo Street|Temple Row|Temple Row West|Victoria Square|Paradise Street)$/, FANCY = /^(Newhall Street|Cornwall Street|Church Street|Edmund Street|Barwick Street|Margaret Street|Corporation Street|Great Charles Street Queensway|Steelhouse Lane)$/, STONY = /^(New Street|High Street|Stephenson Street|Union Street|Cherry Street|Cannon Street|Needless Alley|Lower Temple Street)$/;

/** The look of an ordinary building from its age and its street. */
function usual(id, year, listed, use, street, top, x, z, was) {
  const q = quarter(x, z), r = h(id, 1), live = use === 1 ? {} : office, old = was === 'brick' || was === 'stone' || was === 'terracotta';
  if (use === 2) return { ...brick, church: 1, pal: RED, rise: 1 };
  if (!year) {
    if (top > 30) return top > 46 && r < .35 ? { ...MODERN } : r < .55 ? { ...precast, ...live, pal: CONC } : r < .8 ? { ...ribbon, ...live, pal: CONC } : { ...flats, ...live, pal: PANELS };
    if (listed) year = q === 'core' ? BANKS.test(street) ? 1850 : 1890 : q === 'jewel' ? 1850 + 50 * r : 1895;
    else if (q === 'jewel' || q === 'digbeth') { if (top < 17 || old) year = 1890; else year = 2005; }
    else if (!old) year = was === 'concrete' ? 1965 : 1992; else year = q === 'core' ? 1885 : q === 'south' ? 1900 : 1895;
  }
  if (q === 'jewel' && year < 1946) return { ...brick, pal: RED, works: r < .4 ? 1 : 0, gable: r > .85 ? 1 : 0, oriel: 0, trimPal: [0xbaa38d, 0x9c6a56, 0xbfb39b] };                        // workshops and Georgian houses, red all over
  if (q === 'digbeth' && year < 1946) return { ...brick, pal: RED, works: r < .55 ? 1 : 0, gable: r > .7 ? 1 : 0, oriel: 0 };
  if (year < 1860) return BANKS.test(street) || r < .5 ? GEORGIAN : { ...brick, ...plain, pal: RED, bars: 3, multi: 0, rise: 0, sk: 1 };
  if (year < 1914) {
    if (BANKS.test(street) && r < .82) return BANK;
    if (FANCY.test(street)) return r < .46 ? { ...brick, ...victorian, pal: RED, trimPal: [0xa26a56, 0xb8a07f, 0xbfb39b] } : r < .74 ? { ...terra, ...victorian, pal: TERRA } : r < .86 ? { ...terra, ...victorian, pal: BUFF } : BANK;
    if (STONY.test(street)) return r < .16 ? { ...brick, ...victorian, pal: RED } : r < .28 ? { ...terra, ...victorian, pal: TERRA } : r < .48 ? { ...terra, ...victorian, pal: BUFF } : r < .82 ? { ...stone, one: 1, pal: SAND } : GEORGIAN;
    return r < .4 ? { ...brick, ...victorian, pal: RED } : r < .58 ? { ...terra, ...victorian, pal: TERRA } : r < .7 ? { ...terra, ...victorian, pal: BUFF } : r < .86 ? { ...stone, one: 1, pal: SAND } : GEORGIAN;
  }
  if (year < 1946) return r < .68 ? PORTLAND : { ...brick, ...plain, pal: RED, multi: 0 };
  if (year < 1980) return r < .5 ? { ...precast, ...live, pal: CONC } : r < .82 ? { ...ribbon, ...live, pal: CONC } : { ...grid, ...live, pal: [0x7c5a4d, 0x8b6959] };
  if (year < 2002) return r < .55 ? { ...grid, ...live, pal: PANELS } : r < .85 ? { ...precast, ...live, pal: SAND } : { ...bands, ...live };
  return use === 1 ? { ...grid, pal: [0x956f5e, 0xa98972, 0x7c5a4d, 0xc4b498] } : r < .55 ? { ...MODERN } : { ...flats, ...live, pal: PANELS };
}

/** Puts a look on every block, and corrects the few towers that are newer than the survey. Heights are metres above the pavement. */
export function realise(B) {
  if (facts.of.length !== B.length) { console.warn('src/identity.json does not fit public/world/buildings.json: run python pipeline/identity.py'); return B; }
  const top = new Map(); B.forEach((b, i) => { const id = facts.of[i]?.[0]; if (id) top.set(id, Math.max(top.get(id) || 0, b.y1 - b.g)); });
  return B.filter((b, i) => {
    const f = facts.of[i]; if (!f) return true; const [id, year, listed, , , use, street] = f, real = REAL[id]; b.id = id; if (KEEP.has(b.style) || AS_BAKED.has(id)) return true;
    if (real?.gone) return false; const k = b.look = real || usual(id, year, listed, use, facts.streets[street], top.get(id), b.p[0], b.p[1], b.style); b.style = k.st;
    if (k.church) { b.look = { ...k, ...plain, multi: 0, works: 0, chimneys: 0 }; b.f = 8; } else if (OLD.has(k.st)) b.f = Math.min(b.f, 4.2);
    if (k.h) { if (b.k) return !k.alone; b.y1 = b.g + k.h; delete b.m; if (!k.church) b.f = 3.6; }
    if (b.m && !OLD.has(k.st)) { b.y1 += b.m * .6; delete b.m; }      // nothing modern has a slate roof
    return true;
  });
}
const OLD = new Set(['brick', 'stone', 'terracotta']);
