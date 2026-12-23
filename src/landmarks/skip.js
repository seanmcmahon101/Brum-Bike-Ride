// Blocks from W.buildings that landmarks.js replaces completely. buildings.js should leave these out: if (skip(b)) continue;
// First corners of: Council House dome block; St Martin's (3 prisms); Town Hall podium; St Philip's; Hall of Memory
const first = [[-198, 39], [441.65, 385.4], [444, 386], [-213.4, 124.85], [59.86, -79.36], [-477.27, 119.4]];
export const skip = b => first.some(([x, z]) => Math.abs(b.p[0] - x) < .02 && Math.abs(b.p[1] - z) < .02);
