import { forge, ARMS, KINDS_OF } from './arms.js';
import { height, solids, SITES } from './land.js';
import { props, RAW } from './cleave.js';

/** Stand a blade of this kind in the ground at k, in place of what was there. */
export function setIn(k, kind, scene) {
  k.parts?.forEach(o => scene.remove(o)); const g = forge(kind), l = ARMS[kind].len, deep = Math.min(.9, l * .3); g.position.set(k.x, k.y + l - deep, k.z); g.rotation.set(Math.PI + (k.tx || 0), k.turn || 0, k.tz || 0); scene.add(g); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  k.arm = kind; k.parts = [g]; k.top = k.y + l - deep + .5; k.solid.top = k.top; return k;
}
/** Where they stand: one of each round the courtyard, and more where the war was. */
const SPOTS = [[8.5, 9, 'falchion'], [-9.5, 7.5, 'glaive'], [-10, -7, 'reed'], [9.5, -8, 'monolith'], [13, 1, 'axe'], [-13, 0, 'flamberge'], [1, 14, 'hammer'], [-46, -49, 'long'], [92, 23.5, 'hammer'], [-14, 80, 'bough'], [8, -84, 'mirror'], [-30, 62, 'rime'], [1, -46, 'crescent'], [78, 50, 'saw'], [-80, 40, 'scythe'], [30, 84, 'needle'], [46, 40, 'anchor'], [48, -66, 'cleaver']];
export function plantAll(scene) {
  const { x: X, z: Z } = SITES.swords, kinds = KINDS_OF.filter(k => k !== 'great'); let n = 0;
  const put = (x, z, kind) => { let a = 0; while (a < 12 && solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r + .7)) { x += Math.sin(a * 2.4) * .8; z += Math.cos(a * 2.4) * .8; a++; } const i = n++, solid = { x, z, r: .2, top: 0 }, k = { x, z, y: height(x, z), r: .2, solid, cap: RAW.clay, turn: i * 1.3, tx: Math.sin(i * 3) * .13, tz: Math.cos(i * 5) * .13 }; solids.push(solid); props.push(setIn(k, kind, scene)); };
  for (const s of SPOTS) put(...s);
  let i = 0; for (const k of props) if (!k.arm && !k.solid.climb && k.parts?.length === 1 && Math.hypot(k.x - X, k.z - Z) < 21 && k.r < .33 && k.top - k.y > 1.2 && k.parts[0].children.length === 5) { k.r = .2; k.turn = i * 1.3; k.tx = Math.sin(i * 3) * .13; k.tz = Math.cos(i * 5) * .13; setIn(k, kinds[i++ % kinds.length], scene); } // every one that is not a tower
}
