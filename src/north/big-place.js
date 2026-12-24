// Where a building stands decides what it looks like: the districts between town and Sutton, their high streets, and what the survey's vaguer labels ("plain", "flats", "office") most likely are there.
const { hypot } = Math;
/** gosta: Gosta Green, 1960s blocks and works; aston: Victorian works; erd: Gravelly Hill and Erdington, Edwardian and inter-war red brick; wylde: Chester Road and Wylde Green, tiled and half-timbered; sutton: older render and brick, a 1970s precinct */
export const district = z => z > -1500 ? 'gosta' : z > -3250 ? 'aston' : z > -5550 ? 'erd' : z > -8000 ? 'wylde' : 'sutton';
// shopping streets as rounds of 100 m, so that a building knows its street even when the shops next door lie in another tile
const HIGH = [[2850, -3750], [3000, -3900], [3000, -4050], [3000, -4200], [3750, -4650], [3900, -4800], [4050, -4800], [3900, -5100], [4050, -5250], [3900, -5250], [4350, -5250], [4050, -5400], [4050, -5700], [4800, -5850], [4950, -6000], [4950, -6150], [4350, -6300], [4350, -6450], [4800, -8250], [4950, -8700], [5100, -8850], [5100, -9000], [5100, -9150], [5250, -9150], [5250, -9450], [5550, -9150], [5550, -9450]];
export const highStreet = (x, z) => HIGH.some(h => hypot(h[0] - x, h[1] - z) < 105);

/** What a building is, from its label, its size and its company. shops = how many shops within 55 m, L = its longest street edge, A = its area, r = a number from its seed */
export function recast(it, x, z, L, A, shops, r) {
  const k = it.k, h = it.e, d = district(z), old = d === 'aston' || d === 'gosta', street = it.front?.length > 0 && (shops > 1 || highStreet(x, z)) && L > 3.2; if (it.name || k === 'shop') return k;
  if (k === 'plain') {
    if (street && h > 2.5 && L < 34 && A < 650 && h < 13) return 'shop'; if (h < 4.6 && A < 60 || h < 3.4 && A < 90) return 'plain'; if (h > 8.5 && A > 800 && d !== 'wylde' && r < .4) return 'park'; if (h < 4.2) return A < 420 || r < .4 ? 'low' : 'works';
    if (A > 450) return old ? r < .7 ? 'works' : 'office' : r < .35 && h < 9 ? 'works' : r < .5 && h < 11 ? 'civic' : 'office'; return old ? r < .6 && h < 9 ? 'works' : 'office' : r < .55 ? 'flats' : 'office';
  }
  if (k === 'office') return street && L < 34 && h < 13 && h > 2.5 && A < 1000 && r < .92 ? 'shop' : h < 3.4 ? 'low' : k;
  if (k === 'flats') return street && L < 24 && A < 320 && h < 12 && h > 2.5 ? 'shop' : h < 3.4 ? A < 40 ? 'plain' : 'low' : A < 130 && h < 6 && old && r < .6 ? 'works' : k;
  if (k === 'works') return street && L < 16 && A < 260 && r < .6 ? 'shop' : k;
  if (k === 'retail') return h > 10 ? A > 900 && r < .5 ? 'park' : 'office' : k; return k;
}

// what a district likes (below nothing) and does not have (above); a neighbour's design weighs up to 4
const LIKE = {
  gosta: { shop: { infill: -.4, slabs: -.4, ribs: -.3, tudor: 2, tudorbay: 2, bands: -.3 }, flats: { slabs: -.5, deck: -.5, mixed: -.7, brick: -.6, hipped: .8, timber: .8, mansion: .5 }, works: { daylight: -.5, mill: -.4, saw: -.3 }, office: { ribbon: -.3, curtain: -.4, precast: -.4, park: .8 } },
  aston: { shop: { plain: -.6, bands: -.6, stone: -.3, painted: -.3, tudor: 1.5, tudorbay: 1.5, stucco: .8, deco: .3 }, flats: { deck: -.4, slabs: -.4, balcony: -.2, moderne: .8, mansion: .8 }, works: { saw: -.6, mill: -.6, barrel: -.3, asbestos: -.2 }, office: { villa: -.2, ribbon: -.3, george: -.2 }, pub: { corner: -.7, terracotta: -.6, roadhouse: .6, whitewash: .8 } },
  erd: { shop: { terra: -.8, shaped: -.7, pilaster: -.5, oriel: -.4, crittall: -.4, georgian: -.4, infill: -.3, hung: -.2, bands: .2, stucco: .6 }, flats: { hipped: -.4, moderne: -.3, balcony: -.3 }, works: { barrel: -.3, asbestos: -.4, yard: -.2 }, office: { george: -.4, ribbon: -.3 }, pub: { terracotta: -.6, roadhouse: -.4 }, civic: { library: -.8 } },
  wylde: { shop: { tudor: -1.2, tudorbay: -1.2, rough: -.8, georgian: -.3, deco: -.1, faience: -.2, hung: -.5, shaped: -.4, oriel: -.5, crittall: .2, bands: .6, plain: .4 }, flats: { hipped: -.8, moderne: -.5, timber: -.4, slabs: .9, deck: 1.2 }, office: { park: -.4, george: -.5, precast: .8 }, pub: { tudor: -1, roadhouse: -.7, corner: 1 }, low: { lodge: -.5 } },
  sutton: { shop: { stucco: -1.1, painted: -.9, georgian: -.7, stone: -.3, shaped: .3, rough: -.2, ribs: -.6, strip: -.5, slabs: -.4, spar: .3, bands: .8, plain: .3, render: -.4 }, flats: { timber: -.6, brick: -.4, hipped: -.4, mansion: -.4, deck: 1.4, slabs: .6 }, office: { george: -.7, park: -.4, villa: -.5, precast: -.2 }, pub: { whitewash: -1, tudor: -.4, corner: .8 }, low: { lodge: -.5, dairy: -.4 } } };
export const likes = (d, k, s) => LIKE[d][k]?.[s] ?? 0;
/** the brick of the place: sooty in Aston, hard red in Erdington, orange in Sutton */
const HUE = { gosta: [.95, .95, .97], aston: [.9, .88, .9], erd: [1.05, .94, .9], wylde: [1.02, 1, .97], sutton: [1.08, 1.03, .97] };
export const local = (h, d) => { const m = HUE[d]; return [16, 8, 0].reduce((a, s, i) => a | Math.min(255, (h >> s & 255) * m[i]) << s, 0); };
