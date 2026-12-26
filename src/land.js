import { clamp, lerp, smooth } from './util.js';
import { LANDS, OUTER, share } from './lands/index.js';
import './lands/all.js';
export { LANDS, OUTER, share };

/* The lie of the land: how high the ground is, what can be stood on, and what is in the way.
   Nothing is drawn here; places.js and world.js draw what this describes. */

export const RADIUS = 112;
export const POND = { x: -38, z: 56, r: 8.5 };
/** Where everything is. Each place stands well apart, on ground that is level for `r` around it. */
export const SITES = { steps: { x: 52, z: -14, r: 0 }, bridge: { x: 1, z: -56, r: 17 }, ribs: { x: 46, z: 50, r: 0 }, lair: { x: -72, z: -10, r: 8 }, spire: { x: -46, z: -58, r: 8 }, idol: { x: 10, z: -96, r: 11 }, bell: { x: 92, z: 14, r: 8 }, swords: { x: 84, z: -46, r: 0 }, wheel: { x: 78, z: 62, r: 11 }, mesas: { x: 48, z: -78, r: 0 }, jars: { x: -88, z: 34, r: 10 }, grove: { x: -14, z: 90, r: 8 }, mill: { x: 30, z: 90, r: 5 } };
const rolling = (x, z) => {
  const r = Math.hypot(x, z), h = Math.sin(x * .13 + 1) * Math.cos(z * .11) * .95 + Math.sin(x * .05 - z * .07) * 1.05;
  return (h + Math.sin(x * .031 + 2) * Math.cos(z * .035 + .6) * 1.9 * smooth(clamp((r - 18) / 24))) * clamp((r - 6) / 9) + smooth(clamp((r - RADIUS + 4) / 14)) * smooth(clamp((RADIUS + 30 - r) / 18)) * (2.6 + Math.sin(Math.atan2(z, x) * 5) * 1.8) + smooth(clamp((r - OUTER + 12) / 30)) * (13 + Math.sin(Math.atan2(z, x) * 9) * 4); // a low ring of dunes round the basin, and high ones at the end of everything
};
for (const s of Object.values(SITES)) s.y = rolling(s.x, s.z); const flat = Object.values(SITES).filter(s => s.r);
POND.bank = rolling(POND.x, POND.z); POND.water = POND.bank - .3;
for (const l of LANDS) l.y = rolling(l.x, l.z);
/** The bare ground. */
export function height(x, z) {
  let h = rolling(x, z); if (x * x + z * z > 14400) { for (const l of LANDS) { const k = share(l, x, z); if (k) { h = lerp(h, l.y + l.height(x - l.x, z - l.z), k); break; } } return h; } for (const s of flat) { const d = Math.abs(x - s.x) < s.r + 9 ? Math.hypot(x - s.x, z - s.z) : 99; if (d < s.r + 9) { h = lerp(s.y, h, smooth(clamp((d - s.r) / 9))); break; } }
  const d = Math.hypot(x - POND.x, z - POND.z); if (d > POND.r + 6) return h;
  return lerp(POND.bank, h, smooth(clamp((d - POND.r) / 6))) - .6 * smooth(clamp((POND.r - d) / 2.5));
}
/** Other water: { x, z, r, top }. */
export const waters = [];
export const wet = p => (Math.hypot(p.x - POND.x, p.z - POND.z) < POND.r - .6 && p.y < POND.water) || waters.some(w => p.y < w.top && Math.hypot(p.x - w.x, p.z - w.z) < w.r);

export const solids = []; // round things: { x, z, r, top }. With no top they go up for ever; climb: true can be climbed; lid is the radius to stand on. A neck is where a kiln narrows. base: the underside of one that is off the ground
export const decks = []; // flat spans: { x, z, w, d, top }. You pass under them and land on them
/** How thick a solid is at height y. Kilns narrow as they rise. */
export function wide(s, y) { if (!s.prof) return s.r; const h = (y - s.y) / s.s, P = s.prof; let i = 0; while (i < P.length - 2 && h > P[i + 1][1]) i++; const [r0, h0] = P[i], [r1, h1] = P[i + 1]; return s.s * lerp(r0, r1, clamp((h - h0) / ((h1 - h0) || 1))); }
/* Hundreds of things stand about, and only the ones near him matter. */
const here = { x: 1e9, z: 0, n: -1, l: [], d: [] }, FAR = 60;
export function attend(p) { if (Math.hypot(p.x - here.x, p.z - here.z) < 7 && here.n === solids.length) return; here.x = p.x; here.z = p.z; here.n = solids.length; here.l = solids.filter(s => Math.hypot(s.x - p.x, s.z - p.z) < FAR + (s.r || 0)); here.d = decks.filter(k => Math.hypot(k.x - p.x, k.z - p.z) < FAR + Math.max(k.w, k.d)); }
const by = (x, z) => here.n === solids.length && Math.hypot(x - here.x, z - here.z) < FAR - 9 ? here.l : solids, flats = (x, z) => Math.hypot(x - here.x, z - here.z) < FAR - 9 ? here.d : decks;
const STEP = .36; // as high as the knight climbs without jumping

/** The highest thing at this spot that is not above y. */
export function floor(x, z, y) {
  let f = height(x, z);
  for (const s of by(x, z)) if (s.top <= y && s.top > f && Math.hypot(x - s.x, z - s.z) < (s.lid ?? s.r)) f = s.top;
  for (const k of flats(x, z)) if (k.top <= y && k.top > f && Math.abs(x - k.x) < k.w / 2 && Math.abs(z - k.z) < k.d / 2) f = k.top;
  return f;
}
export const footing = (x, z, y) => floor(x, z, y + STEP);
/** Push a circle at height y out of whatever stands there, and in from the rim. Returns the wall's normal if it touched one. */
export function collide(p, r, y = p.y, wade = false) {
  let n = null;
  for (const s of by(p.x, p.z)) { if (wade && s.loose || y >= s.top - STEP || y + 1.8 < s.base) continue; const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || .01, m = wide(s, y) + r;
    if (d < m) { n = { x: dx / d, z: dz / d, top: s.top ?? 99, s }; p.x = s.x + dx / d * m; p.z = s.z + dz / d * m; } }
  const d = Math.hypot(p.x, p.z); if (d > OUTER) { p.x *= OUTER / d; p.z *= OUTER / d; }
  return n;
}
/** How much of the way from a to b is clear of anything big, for the camera. `also` are more round things: { pos, r, tall }. */
export function sight(a, b, also = []) {
  const l = Math.hypot(b.x - a.x, b.z - a.z), big = by(a.x, a.z).filter(s => s.r > 1.5 && !s.titan && !s.loose && Math.hypot(s.x - a.x, s.z - a.z) < l + s.r + 1);
  for (let i = 1; i <= 48; i++) { const t = i / 48, x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t);
    for (const s of big) if (y < (s.top ?? 99) + .1 && !(y < s.base) && Math.hypot(x - s.x, z - s.z) < wide(s, y) + .35) return (i - 1) / 48;
    for (const g of also) if (y < g.pos.y + g.tall && Math.hypot(x - g.pos.x, z - g.pos.z) < g.r + .35) return (i - 1) / 48; }
  return 1;
}
