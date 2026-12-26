import { clamp, smooth } from '../util.js';
/* THE LANDS ROUND THE BASIN. Eight of them stand in a ring, each a round of country about 75 m from its middle to its edge. A land says how its ground lies, what colour
   it is, what grows, and what stands there; it knows only distances from its own middle. */
export const OUTER = 285, RING = 204, REACH_ = 78;
const place = (i, l) => { const a = i / 8 * Math.PI * 2; return Object.assign(l, { i, a, x: Math.sin(a) * RING, z: Math.cos(a) * RING, r: REACH_ }); };
export const LANDS = [];
/** Put a land in one of the eight places. 0 is south of the courtyard (+z), and they go round by east. */
export const settleLand = (i, l) => { LANDS.push(place(i, l)); return l; };
/** How much a spot belongs to a land: 1 well inside, 0 outside. */
export const share = (l, x, z) => { const d = Math.hypot(x - l.x, z - l.z); return d >= l.r ? 0 : smooth(clamp((l.r - d) / 24)); };
export const landAt = (x, z) => LANDS.find(l => Math.hypot(x - l.x, z - l.z) < l.r);
