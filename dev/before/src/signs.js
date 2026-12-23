// Shops: invented names, the sign and window-display pictures, and the shopfront joinery.
import * as THREE from 'three';
export const rng = s => { let a = (s * 2654435761) >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

// Every name is made up. "|" starts a small second line.
const NAMES = {
  clothes: ['Bobby Dazzler', 'Glad Rags & Donkey Jackets|frocks · coats · hats', 'The Cut Road Tailor|suits made while you wait, and wait', "Bab's Boutique", 'Round The Wrekin Outfitters', 'Suits You, Our Kid', 'Half-Soaked Rainwear', 'Tranklement Togs', 'Big Coat Weather'],
  food: ["Our Kid's Kebabs", 'Batter Late Than Never|fish & chips', 'Gravy Or Not', 'Pikelet Pete', 'Hot Cob Corner', 'Piece & Quiet|sandwiches', 'Wrap It Up, Bab', 'Chip Off The Old Cut', 'Cod Almighty, Bab', 'Pie On The Cut', 'Bap Trap', 'Bread & Dripping', 'Orange Chips, Proper'],
  restaurant: ['Balti & The Beast', 'Naan The Wiser', 'Tikka Chance On Me, Bab', 'The Table Naan', "Yampy's Kitchen", 'Saag Of The Century', 'Bostin Fittle|good food, that', 'Deritend Dumplings', 'Miso Brum', 'Pasta Caring', 'Bhuna Sunday Lunch', 'Wok A Palaver', 'Thali Ho', 'Grill Seekers', 'Curry On, Our Kid', 'Lock, Stock & Dim Sum', 'The Spice Is Right, Bab', 'Pierogi Tek It', 'Mezze Around', 'Souvlaki Dip', 'Ramen Holiday', 'The Gosta Grill'],
  cafe: ['Ta-ra Tea Rooms', 'Mash The Tea', 'Cuppa, Bab?', 'Bean Round The Wrekin', 'The Kipper Tie|cup of tea, love?', 'Steamhouse Lane Coffee', 'Five Ways To Froth', 'Mithered Mug', 'Latte For Work', 'Brew Must Be Joking', 'Tea Cosy Nook', 'Frothy Our Nan', 'The Saucer & Spoon', 'Bab-uccino', 'Sup Up', 'Cut Above Coffee'],
  pub: ['The Gambol Inn', 'Ta-ra a Bit', 'The Yampy Duck', 'The Brass Button|fine ales', 'The Number Eleven|goes round and round', 'The Cut & Lock', 'The Bab in the Wood', 'The Mardy Mare', 'The Long Face|as long as Livery Street', "The Toolmaker's Rest", 'The Rusty Nib', 'The Half-Soaked Heron', 'The Idle Lathe', 'The Bishop & Button', 'The Dog In The Cut', 'The Pen & Whistle', 'The Damp Canary'],
  bakery: ['Tara Bab Bakery', 'Got A Cob On|bread since five this morning', 'Batch Perfect', 'Pikelet & Crumb', 'Proper Cobs'],
  news: ['Rocks & Kali|sweets · papers · pop', 'Bits & Bobs', 'The Corner Outdoor', 'Pop & Papers', 'Two Fer A Quid', 'Sherbet & Sundries', 'Milk, Stamps & Gossip', 'Open Till Late-ish'],
  hair: ['Bab & Co|hair', 'Shear Brum', 'Barnet Fair Barbers', 'A Bit Off The Top', 'The Tidy Barnet', 'Bostin Barnets', 'Nails By Our Jan', 'Fringe Theatre', 'Short Back & Snow Hill'],
  jewel: ['Quarter Carat', 'Ring Road Rings', 'The Gilt Trip', 'Assay So'],
  books: ['Bostin Books', 'Canal Knowledge', 'Spine & Tonic', 'Overdue Books|mostly second-hand', 'Bull Ring Binders|stationery', 'Paper Weighbridge'],
  phone: ['Ow Bist Mobile', 'Phone Our Mom|repairs & cases', 'Dog & Bone Repairs', 'Cracked It'],
  bank: ['Brass & Bob', 'Bank Of Our Nan', 'Tuppence Building Society', 'The Tin Bath|building society', 'Fair Dos Lettings', 'Cost A Bomb Estates', 'Ackers Exchange'],
  health: ['Bad Donny Chemist', 'Specs On Toast|opticians', 'Better Now, Bab?|pharmacy', 'Open Wide Dental', 'Eye Eye, Our Kid', 'The Poorly Shop'],
  home: ['The Miskin Shop|homewares', 'Odds & Sods', 'Lamps & Lino', 'Bloomin Bostin|flowers', 'Wheely Bostin Cycles', "Nan's Front Room"],
  empty: ['TO LET', 'Closing Down Since 1998', 'Opening Soon (Honest)', 'Back In 5 Mins', 'Gone To Solihull'],
};
export const KINDS = Object.keys(NAMES);
const serif = 'Georgia, "Times New Roman", serif', FONTS = { trad: [`bold 1px ${serif}`, `1px "Palatino Linotype", Palatino, "Book Antiqua", ${serif}`, `bold italic 1px ${serif}`, `1px Rockwell, "Rockwell Nova", "Courier New", ${serif}`, `bold 1px Garamond, "EB Garamond", ${serif}`, `1px "Copperplate Gothic Bold", Copperplate, ${serif}`], modern: ['bold 1px "Century Gothic", Futura, "Trebuchet MS", sans-serif', '900 1px "Arial Black", Arial, sans-serif', '1px "Gill Sans MT", "Gill Sans", Calibri, sans-serif', 'bold 1px "Franklin Gothic Medium", "Arial Narrow", Arial, sans-serif', 'bold 1px Verdana, sans-serif', '1px Impact, "Arial Narrow Bold", sans-serif', 'bold 1px "Trebuchet MS", sans-serif'], script: ['1px "Brush Script MT", "Segoe Script", cursive', 'bold 1px "Segoe Script", "Brush Script MT", cursive', 'bold 1px "Comic Sans MS", "Chalkboard SE", cursive'] };
const FONTMIX = { pub: ['trad'], bakery: ['trad', 'script'], cafe: ['trad', 'script', 'modern'], books: ['trad'], bank: ['trad', 'modern'], jewel: ['trad'], clothes: ['trad', 'modern', 'script'], hair: ['script', 'modern'], empty: ['modern'], restaurant: ['trad', 'modern', 'script'] };

const CW = 1024, CH = 128;
/** All names in one picture. Red, green and blue each hold their own set of white-on-black signs, so each shop can colour its own. */
export function signAtlas(phone) {
  const all = KINDS.flatMap(k => NAMES[k].map(t => ({ k, t }))), rows = Math.ceil(all.length / 12) + 1, z = phone ? .5 : 1, c = new OffscreenCanvas(4096 * z, rows * CH * z), g = c.getContext('2d'), byKind = {}; g.scale(z, z);
  g.fillStyle = '#000'; g.fillRect(0, 0, 4096, rows * CH); g.globalCompositeOperation = 'lighter'; g.textAlign = 'center'; g.textBaseline = 'middle'; const R = rng(77);
  all.forEach(({ k, t }, i) => {
    const ch = i % 3, cell = (i / 3) | 0, x = (cell % 4) * CW, y = ((cell / 4) | 0) * CH, [name, small] = t.split('|'), mix = FONTMIX[k] || ['modern', 'trad'], set = FONTS[mix[(R() * mix.length) | 0]], font = set[(R() * set.length) | 0], caps = !font.includes('Script') && R() < .4, s = caps ? name.toUpperCase() : name, col = ['#f00', '#0f0', '#00f'][ch];
    let px = small ? 74 : 92; const at = p => font.replace('1px', p + 'px'); g.font = at(px); g.letterSpacing = caps ? '4px' : '0px'; let w = g.measureText(s).width; if (w > 960) { px *= 960 / w; g.font = at(px); w = g.measureText(s).width; }
    g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.fillStyle = col; g.fillText(s, x + CW / 2, y + (small ? 50 : 67));
    if (small) { g.font = `italic 27px ${serif}`; g.letterSpacing = '2px'; g.globalAlpha = .85; g.fillText(small, x + CW / 2, y + 107); w = Math.max(w, g.measureText(small).width); g.globalAlpha = 1; }
    g.restore(); const cw = Math.min(w + 70, CW - 4); (byKind[k] ??= []).push({ name, ch, u0: (x + CW / 2 - cw / 2) / 4096, u1: (x + CW / 2 + cw / 2) / 4096, v0: (y + 1) / (rows * CH), v1: (y + CH - 1) / (rows * CH), asp: cw / CH });
  });
  // small pictures for the signs that hang over the pavement
  const iy = (rows - 1) * CH, icon = {}; g.letterSpacing = '0px';
  KINDS.forEach((k, i) => {
    const x = i * 128, p = new Path2D(), C = 64, M = (a, b) => p.moveTo(x + a, iy + b), L = (...v) => { for (let j = 0; j < v.length; j += 2) p.lineTo(x + v[j], iy + v[j + 1]); }, O = (a, b, r) => { M(a + r, b); p.arc(x + a, iy + b, r, 0, 7); };
    if (k === 'cafe') { M(32, 48); L(88, 48, 82, 92, 38, 92); O(94, 64, 12); } else if (k === 'pub') { M(38, 32); L(82, 32, 78, 98, 42, 98); M(82, 46); L(98, 46, 96, 76, 80, 76); } else if (k === 'hair') { M(40, 28); L(74, 82, 68, 86, 34, 34); M(88, 28); L(54, 82, 60, 86, 94, 34); O(48, 92, 11); O(80, 92, 11); } else if (k === 'books') { M(28, 40); L(62, 48, 62, 96, 28, 88); M(100, 40); L(66, 48, 66, 96, 100, 88); } else if (k === 'jewel') { O(64, 76, 24); M(52, 40); L(76, 40, 86, 28, 42, 28); } else if (k === 'bakery') { p.ellipse(x + 64, iy + 66, 38, 24, 0, 0, 7); } else if (k === 'health') { M(52, 28); L(76, 28, 76, 52, 100, 52, 100, 76, 76, 76, 76, 100, 52, 100, 52, 76, 28, 76, 28, 52, 52, 52); } else if (k === 'phone') { M(46, 26); L(82, 26, 82, 102, 46, 102); } else if (k === 'clothes') { M(64, 40); L(104, 74, 104, 84, 24, 84, 24, 74); } else if (k === 'bank') { M(64, 26); L(102, 48, 26, 48); for (const a of [34, 58, 82]) { M(a, 54); L(a + 12, 54, a + 12, 86, a, 86); } M(26, 92); L(102, 92, 102, 100, 26, 100); } else if (k === 'home') { M(64, 28); L(102, 62, 90, 62, 90, 98, 38, 98, 38, 62, 26, 62); } else if (k === 'restaurant' || k === 'food') { M(44, 28); L(52, 28, 52, 100, 44, 100); O(48, 40, 13); M(76, 28); L(90, 40, 88, 64, 82, 64, 82, 100, 76, 100); } else { O(C, C, 34); }
    g.fillStyle = '#fff'; g.fill(p); if (k === 'bakery') { g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#000'; g.lineWidth = 4; for (const a of [46, 62, 78]) { g.beginPath(); g.moveTo(x + a, iy + 50); g.lineTo(x + a + 8, iy + 78); g.stroke(); } g.globalCompositeOperation = 'lighter'; }
    icon[k] = { ch: 0, u0: (x + 3) / 4096, u1: (x + 125) / 4096, v0: (iy + 3) / (rows * CH), v1: (iy + 125) / (rows * CH) };
  });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return { texture: t, byKind, icon };
}

/** What stands in the windows: a 4 m by 2 m picture per kind of shop, see-through where the shop behind shows. */
export function displays(phone) {
  const w = 512, h = 256, c = new OffscreenCanvas(2048, 1024), g = c.getContext('2d'), R = rng(5), pick = a => a[(R() * a.length) | 0], hue = (s, l) => `hsl(${(R() * 360) | 0} ${s * .62}% ${l * .86}%)`;
  const box = (f, x, y, a, b, r = 0) => { g.fillStyle = f; if (r) { g.beginPath(); g.roundRect(x, y, a, b, r); g.fill(); } else g.fillRect(x, y, a, b); }, disc = (f, x, y, r, s = 1) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r, r * s, 0, 0, 7); g.fill(); };
  const lamp = (x, y, f = '#ffd896', r = 11) => { box('#222', x - 1, 0, 2, y); const q = g.createRadialGradient(x, y, 2, x, y, r * 4); q.addColorStop(0, 'rgba(255,215,140,.75)'); q.addColorStop(1, 'rgba(255,215,140,0)'); g.fillStyle = q; g.fillRect(x - 60, y - 60, 120, 120); disc(f, x, y, r); };
  const shelf = (y, f = '#6b4a30') => box(f, 0, y, w, 6);
  const poster = (x, y, a, b, f, t = '#fff', title = '') => {
    box('#211a172f', x + 3, y + 3, a, b);
    box(f, x, y, a, b);
    const sheen = g.createLinearGradient(x, y, x + a, y + b);
    sheen.addColorStop(0, '#ffffff32'); sheen.addColorStop(.48, '#ffffff04'); sheen.addColorStop(1, '#10152188');
    box(sheen, x, y, a, b);
    g.fillStyle = t;
    g.font = 'bold ' + Math.min(a * .16, b * .15) + 'px sans-serif';
    g.fillText(title || 'In store', x + a * .09, y + b * .24, a * .8);
    for (let i = 0; i < 7; i++) box(t, x + a * .1, y + b * (.35 + i * .04), a * (.35 + .4 * R()), b * .012);
    box(t, x + a * .1, y + b * .82, a * .33, b * .044);
  };
  const draw = {
    clothes() { box('#8b8178', 0, 236, w, 20); for (let i = 0; i < 6; i++) { const x = 44 + i * 84, col = pick(['#1d2a44', '#7a1f2b', '#c9b38c', '#2d4a3a', '#e6e0d4', '#1b1b1d', '#a8542f', '#6d7f97']), low = pick(['#20222a', '#3b3f4a', '#8a7a62', '#1c1c1e']); if (i === 3) { box('#aaa', x - 34, 70, 70, 4); for (let j = 0; j < 9; j++) box(hue(35, 40), x - 32 + j * 7.5, 74, 6, 90); continue; } disc('#d8cbbd', x, 44, 11, 1.25); box('#d8cbbd', x - 4, 54, 8, 10); g.fillStyle = col; g.beginPath(); g.moveTo(x - 23, 68); g.lineTo(x + 23, 68); g.lineTo(x + 29, 130); g.lineTo(x + 21, 132); g.lineTo(x + 20, 158); g.lineTo(x - 20, 158); g.lineTo(x - 21, 132); g.lineTo(x - 29, 130); g.fill(); if (i % 2) { g.beginPath(); g.moveTo(x - 20, 140); g.lineTo(x + 20, 140); g.lineTo(x + 31, 205); g.lineTo(x - 31, 205); g.fill(); box('#d8cbbd', x - 10, 205, 6, 30); box('#d8cbbd', x + 4, 205, 6, 30); } else { box(low, x - 18, 156, 16, 80); box(low, x + 2, 156, 16, 80); } } },
    food() { box('#b9b4aa', 0, 150, w, 106); box('#8d1f1a', 0, 150, w, 16); for (let i = 0; i < 4; i++) { box('#fff4d8', 10 + i * 126, 10, 114, 58); for (let j = 0; j < 3; j++) { disc(pick(['#c9772e', '#8c4a1e', '#d9a441', '#5d8a35']), 32 + i * 126 + j * 34, 34, 12, .7); box('#a02020', 22 + i * 126 + j * 34, 52, 22, 4); } } for (let i = 0; i < 7; i++) { box('#d7dadb', 14 + i * 72, 122, 56, 28); disc(pick(['#d9a441', '#c4622d', '#a8b545', '#e8c46a']), 42 + i * 72, 124, 24, .35); } },
    restaurant() { for (let i = 0; i < 4; i++) { const x = 64 + i * 128; lamp(x, 58, '#ffcf80', 13); box('#f1ede4', x - 38, 150, 76, 34); box('#4a2f1f', x - 4, 184, 8, 60); for (const s of [-1, 1]) { box('#3a2418', x + s * 50 - 7, 120, 14, 70, 4); box('#3a2418', x + s * 50 - 5, 190, 4, 54); } for (const s of [-14, 14]) { box('#cfe0e4', x + s - 4, 132, 8, 12); box('#dfe8ea', x + s - 1, 143, 2, 7); } disc('#fff', x, 150, 12, .25); } },
    cafe() { box('#5a3d28', 0, 168, w, 88); box('#caa275', 0, 160, w, 10); for (let i = 0; i < 5; i++) lamp(50 + i * 104, 40, '#ffe0a0', 10); box('#b9bdc0', 30, 108, 90, 52, 5); box('#333', 40, 136, 70, 10); box('rgba(225,240,245,.35)', 190, 104, 220, 56); for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) disc(pick(['#c98a4b', '#7b4a2a', '#f0ddb8', '#c44a4a', '#e8b860']), 206 + i * 24, 126 + r * 28, 10, .7); box('#1f2624', 430, 60, 70, 90); for (let i = 0; i < 5; i++) box('#ddd', 438, 70 + i * 15, 30 + R() * 24, 3); },
    pub() { box('#2b1a10', 0, 0, w, 256); for (let s = 0; s < 3; s++) { const y = 74 + s * 46; for (let x = 6; x < w; x += 11 + R() * 5) { const b = 24 + R() * 12, f = pick(['#8a5a1e', '#2d5a34', '#c98a2e', '#d8d2c0', '#6b1f1a', '#3a4a5a']); box(f, x, y - b, 8, b, 2); box(f, x + 2.5, y - b - 8, 3, 9); } shelf(y, '#5d3a20'); } box('#4a2a16', 0, 196, w, 60); box('#a8702e', 0, 190, w, 8); for (let i = 0; i < 6; i++) { box('#efe6d0', 60 + i * 74, 160, 7, 32, 3); box('#b08a3a', 56 + i * 74, 180, 15, 12); } for (let i = 0; i < 4; i++) lamp(70 + i * 124, 36, '#ffc870', 12); },
    bakery() { for (let s = 0; s < 3; s++) { const y = 84 + s * 66; shelf(y, '#9a7148'); for (let x = 14; x < w - 20; x += 40) { const t = R(); if (t < .5) disc(pick(['#b8743a', '#a05c28', '#d09a58']), x + 14, y - 13, 19, .7); else if (t < .75) { box('#c08040', x, y - 26, 34, 26, 9); } else { box('#fff', x + 2, y - 8, 30, 8); disc(pick(['#f4d6dc', '#6b3f28', '#f6ecd2']), x + 17, y - 18, 14, .8); } } } },
    news() { for (let s = 0; s < 4; s++) { const y = 66 + s * 58; shelf(y, '#c8c8c4'); for (let x = 4; x < w - 12;) { const a = 12 + R() * 22, b = 24 + R() * 24; box(hue(75, 45), x, y - b, a, b); box('#fff', x + 2, y - b * .7, a - 4, b * .2); x += a + 2; } } poster(20, 8, 84, 112, '#f2d21f', '#c01818'); poster(400, 14, 90, 110, '#1c5fa8'); },
    hair() { for (let i = 0; i < 4; i++) { const x = 64 + i * 128; box('#e9f2f5', x - 32, 24, 64, 106, 6); box('#9fb0b6', x - 27, 29, 54, 96, 4); for (let j = 0; j < 4; j++) for (const s of [-1, 1]) disc('#fff3cf', x + s * 38, 34 + j * 28, 5); box('#d9d2c8', x - 50, 146, 100, 7); box('#1d1d20', x - 25, 158, 50, 40, 8); box('#1d1d20', x - 22, 196, 44, 14, 4); box('#aaa', x - 4, 210, 8, 30); for (let j = 0; j < 5; j++) box(hue(50, 60), x - 44 + j * 9, 130, 6, 16, 2); } },
    jewel() { box('#1b2036', 0, 0, w, 256); for (let i = 0; i < 6; i++) { const x = 44 + i * 85; disc('#ded6e6', x, 118, 22, 1.5); box('#ded6e6', x - 9, 74, 18, 30); g.strokeStyle = '#ffe28a'; g.lineWidth = 3; g.beginPath(); g.arc(x, 98, 18, .3, 2.85); g.stroke(); disc('#fff', x, 117, 4); } for (let i = 0; i < 12; i++) { box('#f0eaf2', 8 + i * 42, 186, 34, 22, 3); for (let j = 0; j < 4; j++) disc(j % 2 ? '#ffe9a8' : '#fff', 14 + i * 42 + j * 7.5, 194, 2.6); } for (let i = 0; i < 8; i++) lamp(32 + i * 64, 14, '#fff', 5); },
    books() { box('#4a3020', 0, 0, w, 256); for (let s = 0; s < 4; s++) { const y = 62 + s * 62; for (let x = 2; x < w - 6;) { if (R() < .1) { const a = 30; box(hue(50, 45), x, y - 44, a, 42); box('#fff', x + 5, y - 36, 20, 5); x += a + 4; continue; } const a = 5 + R() * 7, b = 34 + R() * 15; box(`hsl(${pick([5, 25, 45, 120, 210, 230, 350])} ${30 + R() * 40}% ${22 + R() * 36}%)`, x, y - b, a, b); x += a + .8; } shelf(y, '#7a5636'); } },
    phone() { poster(16, 14, 110, 180, '#222a66'); poster(384, 14, 110, 180, '#d62f5b'); for (let s = 0; s < 3; s++) { const y = 92 + s * 62; box('#e8ebee', 146, y, 220, 5); for (let i = 0; i < 9; i++) { box('#15171c', 152 + i * 24, y - 38, 18, 37, 3); box(hue(70, 55), 154 + i * 24, y - 35, 14, 30, 1); } } },
    bank() {
      for (const [x, colour, title] of [[24, '#123f63', 'Savings'], [192, '#0d6b52', 'Mortgages'], [360, '#7c2230', 'Business']]) {
        for (const dx of [6, 120]) box('#999', x + dx, 0, 1, 234);
        box('#90928f', x - 2, 24, 130, 175);
        poster(x, 26, 126, 171, colour, '#fff', title);
      }
      for (const x of [170, 340]) {
        box('#8a8f94', x - 9, 200, 20, 40);
        for (let i = 0; i < 26; i++) disc(pick(['#243923', '#516838', '#293e20']), x + (R() - .5) * 32, 190 - R() * 47, 4, 2.5);
      }
    },
    health() { box('#eef3f2', 0, 0, w, 256); for (let s = 0; s < 4; s++) { const y = 64 + s * 60; shelf(y, '#cfd8d8'); for (let x = 4; x < w - 12;) { const a = 14 + R() * 12, b = 18 + R() * 24; box(pick(['#fff', '#2a8f6a', '#3b78b8', '#e8e4d8', '#d9534f', '#8ec5e0']), x, y - b, a, b, 2); x += a + 4; } } box('#0a8a4a', 236, 20, 28, 84); box('#0a8a4a', 208, 48, 84, 28); },
    home() { box('#8f4f3a', 40, 150, 180, 60, 14); box('#a35f46', 52, 114, 156, 50, 14); for (const x of [36, 206]) box('#8f4f3a', x, 134, 26, 76, 10); lamp(262, 92, '#ffe5b0', 20); box('#9a7a4a', 259, 100, 6, 128); box('#caa67a', 310, 176, 120, 8); box('#caa67a', 318, 184, 8, 56); box('#caa67a', 414, 184, 8, 56); for (let i = 0; i < 5; i++) { const x = 324 + i * 24; box(hue(40, 55), x, 148, 15, 28, 5); for (let j = 0; j < 3; j++) disc(hue(70, 60), x + 7 + (j - 1) * 7, 134 - R() * 16, 6); } poster(330, 24, 70, 74, '#355a6b'); box('#7a6a5a', 0, 238, w, 18); },
    empty() { box('rgba(216,214,205,.93)', 0, 0, w, 256); g.globalAlpha = .4; for (let i = 0; i < 90; i++) { g.strokeStyle = pick(['#fff', '#b4b1a6']); g.lineWidth = 9 + R() * 12; g.beginPath(); const x = R() * w, y = R() * h; g.arc(x, y, 16 + R() * 34, R() * 6, R() * 6 + 2); g.stroke(); } g.globalAlpha = 1; poster(70, 50, 66, 92, '#f6f3ea', '#333'); poster(150, 64, 52, 74, '#f0e64a', '#222'); poster(330, 58, 90, 60, '#c8242b'); },
  };
  KINDS.forEach((k, i) => { g.save(); g.beginPath(); g.translate((i % 4) * w, ((i / 4) | 0) * h); g.rect(0, 0, w, h); g.clip(); draw[k](); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}

// A continuous high street for reflections. One strip spans 88 m. The wall shader
// places it at the measured distance to the facing wall and clips it at roof level.
export function reflectedStreet(show) {
  const c = new OffscreenCanvas(1024, 512), g = c.getContext('2d'), R = rng(431);
  const box = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  const walls = ['#a26c55', '#cabba5', '#aeada3', '#894d38', '#baac93', '#888f96', '#b7755a', '#d7cdb9'];
  const signs = ['#202328', '#7b2825', '#51423c', '#282b33', '#254941', '#d6c9ad', '#965029', '#233249'];
  for (let i = 0; i < walls.length; i++) {
    const x = i * 128, modern = i === 2 || i === 5, bays = modern ? 6 : 3 + i % 3, step = 128 / bays;
    box(x, 0, 128, 512, walls[i]);
    for (let y = 458; y > -40; y -= 44) {
      box(x, y, 128, 3, '#1c17144d');
      box(x, y, 128, 1, '#ffffff8f');
      for (let j = 0; j < bays; j++) {
        const w = step * (modern ? .94 : .55), u = x + (j + .5) * step - w / 2, v = y - 35;
        if (!modern) {
          box(u - 2, v - 2, w + 4, 31, '#e2d5bb');
          box(u - 3, v + 29, w + 6, 3, '#281c1b88');
        }
        const glass = g.createLinearGradient(0, v, 0, v + 27);
        glass.addColorStop(0, modern ? '#677784' : '#434a50');
        glass.addColorStop(1, '#171b22');
        box(u, v, w, 27, glass);
        if (R() < .5) box(u, v, w, R() * 24, R() < .6 ? '#abac9f' : '#777470');
        box(u, v, w, 4, '#17141565');
        box(u, v + 12, w, 1, modern ? '#20262b' : '#b9b4ad');
        if (w > 17) box(u + w / 2, v, 1, 27, '#b9b4ad');
      }
    }
    box(x, 461, 128, 51, '#191920');
    box(x, 463, 128, 10, signs[i]);
    g.save(); g.translate(x + 64, 471); g.scale(-1, 1);
    g.fillStyle = i === 5 ? '#282423' : '#e9dbcb'; g.textAlign = 'center'; g.font = 'bold 8px serif';
    g.fillText(['& CO.', 'THE ARCADE', 'B R E A D', 'MILL LANE', 'PARK HOUSE', 'Coffee', 'MARKET', 'HOTEL'][i], 0, 0);
    g.restore();
    const k = (i * 7) % 15;
    for (let j = 0; j < 2; j++) {
      g.drawImage(show.image, k % 4 * 512, Math.floor(k / 4) * 256, 512, 256, x + j * 62 + 4, 477, 58, 29);
      box(x + j * 62 + 4, 477, 58, 29, '#1a273590');
      box(x + j * 62 + 34, 477, 1, 29, '#85827e');
    }
    box(x, 0, 5, 512, '#21141444');
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// [paintwork, fascia, lettering] by kind
const PAINT = {
  pub: [[0x14281f, 0x14281f, 0xd8b45a], [0x161616, 0x161616, 0xe0c070], [0x4a1018, 0x4a1018, 0xe8cf8a], [0x13203c, 0x13203c, 0xe3c678], [0x2c4a3e, 0x20362d, 0xf2ead2], [0x5a3a20, 0x2a1a10, 0xe6c46c]],
  cafe: [[0x2f5d5a, 0x2f5d5a, 0xf4ecd8], [0xe9e1cd, 0xe9e1cd, 0x4a2c1a], [0x26282b, 0x26282b, 0xf0e4c8], [0x8fa89a, 0x8fa89a, 0x1f2a26], [0xc08a2c, 0x2a2420, 0xf0c060], [0x5c2e3c, 0x5c2e3c, 0xf3dccb]],
  restaurant: [[0x1c1c1e, 0x1c1c1e, 0xe9c46a], [0x7a1f1f, 0x7a1f1f, 0xffe9b8], [0x1e3b52, 0x1e3b52, 0xf3efe4], [0x3a3330, 0xb8482a, 0xfff3dc], [0x2a4a32, 0x2a4a32, 0xf5e6b4], [0xd9cfbc, 0x3a1f2a, 0xf0d9a8]],
  food: [[0xb3261e, 0xb3261e, 0xfff0b0], [0x1b1b1b, 0xe0a81c, 0x1b1b1b], [0x23418a, 0x23418a, 0xffffff], [0xd9d4c8, 0x1f7a4a, 0xffffff], [0x222222, 0x222222, 0xff8a3a]],
  clothes: [[0x18181a, 0x18181a, 0xf6f4ee], [0xe8e4da, 0xe8e4da, 0x1c1c1c], [0x3b2030, 0x3b2030, 0xeed9c4], [0x5b6b66, 0x5b6b66, 0xffffff], [0x1d2c4c, 0x1d2c4c, 0xf0e6cf]],
  news: [[0x2a5fa8, 0x2a5fa8, 0xffffff], [0x9b1c22, 0x9b1c22, 0xffe36a], [0x1f7a48, 0x1f7a48, 0xffffff], [0x4c2a78, 0x4c2a78, 0xffe05a], [0xd8d8d4, 0xe8bf1e, 0x202020]],
  hair: [[0x1a1a1c, 0x1a1a1c, 0xe8d4c0], [0xd8b8b8, 0xd8b8b8, 0x3a2030], [0x35544f, 0x35544f, 0xf0e8d8], [0xf0ece4, 0xf0ece4, 0x2a2a2a], [0x2a3560, 0x2a3560, 0xf4f0f0]],
  bakery: [[0x3e5c74, 0x3e5c74, 0xf8ecd2], [0xe8d9b8, 0xe8d9b8, 0x6a3a1c], [0x6a2a2a, 0x6a2a2a, 0xf6dfae]],
  jewel: [[0x101830, 0x101830, 0xdcc070], [0x24332c, 0x24332c, 0xe6cc84], [0x2a1420, 0x2a1420, 0xe8cfa0]],
  books: [[0x23423a, 0x23423a, 0xeed9a0], [0x6e2a22, 0x6e2a22, 0xf4e6c4], [0x22304c, 0x22304c, 0xf0dfb0]],
  phone: [[0x222428, 0x222428, 0x5ad0e8], [0xd9dcde, 0xd42f62, 0xffffff], [0xd9dcde, 0x2c50b8, 0xffffff]],
  bank: [[0x1c3850, 0x1c3850, 0xffffff], [0xd6d2c8, 0x1d5a44, 0xf4f1e6], [0x4a1c28, 0x4a1c28, 0xf0e2c4], [0x2a2c30, 0x2a2c30, 0xe6e6e6]],
  health: [[0xe4e8e6, 0x1c7a52, 0xffffff], [0x24507a, 0x24507a, 0xffffff], [0xe4e8e6, 0xe4e8e6, 0x1c5a8a]],
  home: [[0x4c5a48, 0x4c5a48, 0xf4eeda], [0xb8683a, 0x3a2a22, 0xf2dcb8], [0x34485a, 0x34485a, 0xf6f0e0]],
  empty: [[0x6a6a66, 0x8a8a84, 0x2a2a2a], [0x4a4844, 0xd8d6cc, 0xb02020]],
};
const deep = (c, k) => ((c >> 16 & 255) * k | 0) << 16 | ((c >> 8 & 255) * k | 0) << 8 | ((c & 255) * k | 0);

/** Decide what a shop looks like. Its `row` is laid out for type 5 in facade.js. */
export function shopLook(kind, seed, atlas, old, apart = () => 999) {
  const R = rng(seed * 13 + 7), k = KINDS[kind], names = atlas.byKind[k], sign = names.map((_, i) => names[(seed + i) % names.length]).reduce((a, n) => { const d = Math.min(apart(n.name), 170); return d > a[0] ? [d, n] : a; }, [-1])[1], [paint, fascia, text] = PAINT[k][(R() * PAINT[k].length) | 0], shut = k === 'empty' && R() < .45, trad = !shut && R() < (old ? .72 : .22) || k === 'pub', side = R() < .4 ? 0 : R() < .5 ? -1 : 1;
  const c = new THREE.Color(), rgb = h => (c.setHex(h), [c.r, c.g, c.b]), frame = trad ? rgb(R() < .7 ? paint : 0xe8e2d2) : rgb(R() < .5 ? 0x2a2c2e : 0xb4b8ba), warm = k === 'phone' || k === 'health' || k === 'news' || k === 'food' ? [.98, 1.02, 1.02] : k === 'pub' ? [1.05, .68, .36] : k === 'empty' ? [.35, .36, .36] : [1.08, .9, .66];
  return { k, R, sign, icon: atlas.icon[k], paint, fascia, text, trad, shut, row: [...rgb(paint), 0, 0, 0, 0, kind, ...(shut ? rgb(0x8c9092) : frame), shut ? 2 : trad ? 0 : 1, side, trad ? .55 : R() < .5 ? .12 : .3, trad ? 2.25 : 9, trad ? 1.15 : 2.3, ...warm, trad ? .7 : R() < .5 ? .7 : .12, (seed % 97) / 97, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

/** Joinery of one shopfront. T is a trim writer; F the frame {x,y,z,rx,rz,nx,nz} at the foot of the wall in the middle of the shop; w its width; drop = how far the pavement falls below y at each end. */
export function shopfront(T, F, w, s, dl, dr) {
  const { R, paint, fascia, text, trad, sign } = s, h = w / 2, lo = 2.94, hi = 3.68, G = 13, dark = deep(paint, .72), z = trad ? .26 : .2;
  for (const [a, b, d] of [[-h, -h + (trad ? .26 : .14), dl], [h - (trad ? .26 : .14), h, dr]]) {       // pilasters
    T.box(F, a, b, -d - .1, lo, 0, z - .06, paint, G); if (trad) { T.box(F, a - .03, b + .03, -d - .1, .32 - Math.min(d, 0), 0, z - .02, dark, G); T.box(F, a + .06, b - .06, .5, lo - .3, z - .06, z - .035, dark, G); T.box(F, a - .02, b + .02, lo - .18, hi + .04, 0, z + .1, paint, G); T.box(F, a + .04, b - .04, hi - .5, hi - .08, z + .1, z + .15, dark, G); }
  }
  const a = -h + (trad ? .26 : 0), b = h - (trad ? .26 : 0);                                             // fascia, its letters part of the front face
  T.box(F, a, b, lo, hi, 0, z, fascia, G, 'lrbt'); let tw = Math.min(b - a - .12, (hi - lo - .02) * sign.asp), th = tw / sign.asp; const m = (lo + hi) / 2;
  T.face(F, -tw / 2, tw / 2, m - th / 2, m + th / 2, z, fascia, 20, text, sign); T.face(F, a, b, m + th / 2, hi, z, fascia, G); T.face(F, a, b, lo, m - th / 2, z, fascia, G); T.face(F, a, -tw / 2, m - th / 2, m + th / 2, z, fascia, G); T.face(F, tw / 2, b, m - th / 2, m + th / 2, z, fascia, G);
  if (trad) { T.box(F, -h - .04, h + .04, hi, hi + .07, 0, z + .16, paint, G); T.box(F, -h - .08, h + .08, hi + .07, hi + .15, 0, z + .26, paint, G); T.box(F, a, b, lo - .05, lo, 0, z + .04, paint, G); } else { T.box(F, -h, h, hi, hi + .04, 0, z + .03, dark, 14); }
  const q = R(); if (q < .2 && !s.shut && s.k !== 'pub' && s.k !== 'bank') {                              // a striped awning
    const n = Math.max(4, Math.round((w - .5) / .32)), st = (w - .5) / n, c1 = R() < .5 ? paint : [0x8a2b22, 0x1f4a3a, 0x24406a][(R() * 3) | 0], out = 1.25, y0 = lo - .02, y1 = 2.36;
    for (let i = 0; i < n; i++) { const u = -w / 2 + .25 + i * st, c = i % 2 ? 0xe9e4d8 : c1; T.quad(F, [u, y1, out], [u + st, y1, out], [u + st, y0, z], [u, y0, z], c, 12); T.quad(F, [u, y0 - .02, z], [u + st, y0 - .02, z], [u + st, y1 - .02, out], [u, y1 - .02, out], deep(c, .6), 12); T.quad(F, [u, y1 - .2, out], [u + st, y1 - .2, out], [u + st, y1, out], [u, y1, out], c, 12); T.quad(F, [u + st, y1 - .2, out - .01], [u, y1 - .2, out - .01], [u, y1, out - .01], [u + st, y1, out - .01], deep(c, .6), 12); }
  } else if (q < .55 && !s.shut) {                                                                       // a sign that hangs over the pavement
    const u = R() < .5 ? -h + .2 : h - .2, pub = s.k === 'pub', y = pub ? 4.05 : 3.05, r = pub ? .8 : .58, d = pub ? .4 : .32; T.box(F, u - .035, u + .035, y, y + r, d, d + r, fascia, G); T.box(F, u - .012, u + .012, y + r + .04, y + r + .07, 0, d + r + .04, 0x1a1a1a, 14); if (pub) T.box(F, u - .05, u + .05, y + r, y + r + .04, d - .04, d + r + .04, 0xb8923c, G);
    T.side(F, u + .0365, 1, y + .03, y + r - .03, d + .03, d + r - .03, fascia, 20, text, s.icon); T.side(F, u - .0365, -1, y + .03, y + r - .03, d + .03, d + r - .03, fascia, 20, text, s.icon);
  }
  if (trad && R() < .35) for (let u = -h + .8; u < h - .5; u += Math.max(1.2, (w - 1.6) / 3)) { T.box(F, u - .01, u + .01, hi + .1, hi + .32, z, z + .42, 0x222222, 14); T.box(F, u - .07, u + .07, hi + .16, hi + .27, z + .36, z + .5, 0x222222, 14); }
}
