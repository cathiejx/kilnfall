import * as T from 'three';
import { V, C, mat, mesh, soft, veil, leafGap, closed, rnd, clamp, smooth, elbow, facet } from './util.js';
import { height, solids, decks, POND, SITES } from './land.js';
import { props, RAW } from './cleave.js';

/* The landmarks. Each is a few big plain shapes that can be told apart from across the basin, and each is for moving on. */

const rock = mat(0xb9604f), cap = mat(0xe2a07c), pale = mat(0xe9c7a0), brick = mat(0xb04a4a), bark = mat(0x5a3350), leaf = mat(0x2f8f8c), leaf2 = mat(0x44a894), bloom = mat(0xf0a8ac, { emissive: 0x6b2f3c }), bloom2 = mat(0xffd0c4, { emissive: 0x6b3a3c });
[leaf, leaf2, bloom, bloom2].forEach(m => veil(m, leafGap)); veil(bark, .4);
const crowns = [], glazed = mat(0x44a894); [rock, cap, pale, brick, glazed].forEach(m => veil(m, 1.6)); // the camera looks through these too

/** A round block to stand on: sides of one colour, top of another. */
export function block(scene, x, z, r, top, side = rock, lid = cap, n = 14) {
  const foot = height(x, z) - 1.2, h = top - foot; mesh(new T.CylinderGeometry(r * .97, r * 1.05, h - .16, n), side, x, foot + h / 2 - .08, z, scene); mesh(new T.CylinderGeometry(r, r, .18, n), lid, x, top - .09, z, scene);
  solids.push({ x, z, r, top, climb: true });
}
export function deck(scene, x, z, w, d, top) { mesh(new T.BoxGeometry(w, .5, d), pale, x, top - .25, z, scene); mesh(new T.BoxGeometry(w, .22, d * .3), brick, x, top - .6, z, scene); decks.push({ x, z, w, d, top }); }
/** Several shapes in one mesh. `runs` tells the blade where each closed shell ends. */
export function join(list) { const g = new T.BufferGeometry(), l = list.map(a => a.index ? a.toNonIndexed() : a), runs = []; let n = 0; for (const a of l) runs.push(n += a.attributes.position.count); for (const k of ['position', 'normal']) { const out = new Float32Array(n * 3); let at = 0; for (const a of l) { out.set(a.attributes[k].array, at); at += a.attributes[k].array.length; } g.setAttribute(k, new T.BufferAttribute(out, 3)); } g.userData.runs = runs; return g; }
/** What stands still and cannot be cut is melted into one mesh for each material, place by place. */
export function fuse(scene, from) {
  const cuttable = new Set(props.flatMap(p => p.parts)), by = new Map(), gone = [];
  for (const top of scene.children.slice(from)) { if (cuttable.has(top) || !(top.isMesh || top.userData.still)) continue; top.updateMatrixWorld(true); top.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.material.isMeshToonMaterial) return; const k = o.material.uuid + o.castShadow + o.receiveShadow; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }); }
  for (const l of by.values()) { if (l.length < 2) continue; const o = new T.Mesh(join(l.map(m => (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld))), l[0].material); o.castShadow = l[0].castShadow; o.receiveShadow = l[0].receiveShadow; scene.add(o); gone.push(...l); }
  gone.forEach(o => o.removeFromParent()); return by.size;
}
const lumps = l => join(l.map(([x, y, z, r]) => new T.IcosahedronGeometry(r, 2).scale(1, .78, 1).translate(x, y, z))), CROWN = [lumps([[0, 1.2, 0, 1.75], [1.35, .75, .4, 1.15], [-1.2, .85, -.5, 1.25]]), lumps([[.2, 2.3, .1, 1.1]])], TRUNK = new T.CylinderGeometry(.17, .36, 4, 9).translate(0, 1.8, 0);
export function tree(scene, x, z, y, s, a = leaf, b = leaf2) {
  const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); g.rotation.y = rnd(6); scene.add(g);
  soft(TRUNK, bark, 0, 0, 0, g).rotation.z = .06; const crown = new T.Group(); crown.position.y = 3.6; g.add(crown);
  soft(CROWN[0], a, 0, 0, 0, crown); soft(CROWN[1], b, 0, 0, 0, crown);
  const solid = { x, z, r: .4 * s, top: y + 6.65 * s, lid: .85 * s, climb: true }; solids.push(solid); props.push({ x, z, y, top: y + 3.7 * s, r: .32 * s, parts: [g], solid, cap: RAW.wood, leaf: a.color.getHex() }); crowns.push({ o: crown, p: x + z });
}

function courtyard(scene) { // the round floor in the middle, where most fights start
  const flat = (a, b, m, y) => { const o = new T.Mesh((a ? new T.RingGeometry(a, b, 40) : new T.CircleGeometry(b, 40)).rotateX(-Math.PI / 2), m); o.position.y = y; o.receiveShadow = true; scene.add(o); };
  flat(0, 5.4, mat(0xd99a7e), .02); flat(4.5, 4.9, mat(0xb8655a), .035); flat(1.5, 1.8, mat(0xb8655a), .035);
}
function pond(scene, uniforms) {
  const m = new T.ShaderMaterial({ uniforms, vertexShader: 'varying vec3 w;varying float d;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vec4 v=viewMatrix*p;d=-v.z;gl_Position=projectionMatrix*v;}',
    fragmentShader: `varying vec3 w;varying float d;uniform float time,night;uniform vec3 hero,haze,low,high,sunC,to;void main(){vec2 q=w.xz-vec2(${POND.x}.,${POND.z}.);float r=length(q);
      vec3 c=mix(vec3(.035,.2,.23),vec3(.07,.36,.35),smoothstep(3.,8.5,r));
      float s=sin(w.z*2.6+sin(w.x*.7+time*.6)*1.3+time*.5)*sin(w.x*.9-time*.35);c=mix(c,vec3(.2,.52,.47),step(.86,s)*.6);
      float h=length(w.xz-hero.xz),near=smoothstep(2.6,.4,h)*smoothstep(1.2,.2,abs(hero.y-w.y));c=mix(c,vec3(.45,.75,.68),step(.72,sin(h*9.-time*9.))*near*.6);
      c*=mix(1.,.38,night);vec3 e=normalize(w-cameraPosition);float sheen=pow(1.-abs(e.y),3.);c=mix(c,mix(high,low,sheen),.18+.6*sheen);
      vec3 b=reflect(e,normalize(vec3(sin(w.x*3.+time)*.05,1.,cos(w.z*4.-time*1.3)*.05)));c+=sunC*smoothstep(.985,.99,dot(b,to))*.7;c=mix(c,haze,smoothstep(38.,185.,d));gl_FragColor=vec4(c,1.);}` });
  const o = new T.Mesh(new T.CircleGeometry(POND.r + .8, 48).rotateX(-Math.PI / 2), m); o.position.set(POND.x, POND.water, POND.z); scene.add(o);
  const at = (a, r) => [POND.x + Math.sin(a) * r, POND.z + Math.cos(a) * r], top = POND.water + .35;
  [[2.6, 6.9, .95], [2.75, 4.4, .85], [5.6, 6.9, .95], [5.45, 4.4, .85], [4.1, 5.6, 1.1], [1.1, 5.4, 1.1]].forEach(([a, r, s], i) => block(scene, ...at(a, r), s, top + (i > 3 ? .5 : 0), brick, pale, 12)); // dishes to hop across on
  block(scene, POND.x, POND.z, 2.3, top + .3, rock, cap, 14); tree(scene, POND.x - .7, POND.z + .6, top + .2, 1.05, bloom, bloom2);
  const n = 34, petals = new T.InstancedMesh(new T.PlaneGeometry(.13, .1), new T.MeshBasicMaterial({ color: 0xf5b5a6, side: T.DoubleSide }), n), seeds = Array.from({ length: n }, () => [rnd(1), rnd(6.28), rnd(.4, 2.6), rnd(.06, .11)]), k = new T.Object3D(); petals.frustumCulled = false; scene.add(petals);
  return t => { seeds.forEach(([u, a, r, v], i) => { const f = (u + t * v) % 1; k.position.set(POND.x + Math.sin(a) * r + f * 3.5 + Math.sin(t * 1.4 + a) * .4, POND.water + .04 + 5.4 * (1 - f), POND.z + Math.cos(a) * r + Math.cos(t * 1.1 + a) * .4); k.rotation.set(t * 1.7 + a, a, t + a); k.scale.setScalar(Math.min(1, f * 8, (1 - f) * 8)); k.updateMatrix(); petals.setMatrixAt(i, k.matrix); }); petals.instanceMatrix.needsUpdate = true; };
}
function steps(scene) { // the stepped rock: one leap to each ledge, and the whole basin to look at from the top
  const { x, z } = SITES.steps, y = height(x, z); block(scene, x - 7.2, z + 2.6, 1.5, y + 1); block(scene, x, z, 6, y + 1.9); block(scene, x + 1.4, z - 1, 4, y + 3.7); block(scene, x + 2.2, z - 1.6, 2.3, y + 5.5);
  block(scene, x + 1, z + 7.4, 1.3, y + 1); tree(scene, x - 3.4, z + 3, y + 1.8, .72); tree(scene, x + 2.9, z - 2.3, y + 5.4, .62);
}
function bridge(scene) { // a waterway that has lost most of its spans; run it and leap the gaps
  const X = SITES.bridge.x + 3, z = SITES.bridge.z, xs = [-15, -9, -3, 3, 9].map(x => x + X), y = Math.max(...xs.map(x => height(x, z))) + 3.5;
  xs.forEach(x => { mesh(new T.CylinderGeometry(.85, 1.1, y - height(x, z) + .7, 10), brick, x, (y + height(x, z)) / 2 - .85, z, scene); solids.push({ x, z, r: .95, top: y - .5 }); });
  deck(scene, X - 12, z, 8, 2.4, y); deck(scene, X - 2.6, z, 4.2, 2.4, y); deck(scene, X + 6.2, z, 8, 2.4, y);
  block(scene, X - 18.6, z + .4, 1.3, y - 1.7, brick, pale, 10); block(scene, X - 20.6, z + 2.4, 1.2, y - 2.8, brick, pale, 10); block(scene, X + 12.6, z + .6, 1.3, y - 1.7, brick, pale, 10); block(scene, X + 14.4, z + 2.7, 1.2, y - 2.8, brick, pale, 10);
}
function ribs(scene) { // what is left of a pot as big as a house; a tunnel to run through
  const a = .75; for (let i = 0; i < 5; i++) { const x = SITES.ribs.x + Math.sin(a) * (i - 2) * 2.7, z = SITES.ribs.z + Math.cos(a) * (i - 2) * 2.7, R = [3.1, 3.8, 4.1, 3.8, 3][i], y = height(x, z) - .3;
    const o = soft(new T.TorusGeometry(R, .34, 7, 22, Math.PI * (i === 3 ? .68 : 1)), i % 2 ? pale : brick, x, y, z, scene); o.rotation.y = a; const feet = (i === 3 ? [1] : [1, -1]).map(s => ({ x: x + Math.cos(a) * R * s, z: z - Math.sin(a) * R * s, r: .4 })); solids.push(...feet);
    props.push({ x, z, y, top: y + R + .34, r: .4, parts: [o], feet, fall: V(Math.sin(a), 0, Math.cos(a)), cap: RAW.clay, solid: { get top() { return feet[0].top; }, set top(v) { feet.forEach(f => f.top = v); } } }); } // both legs go together
}
function giant(scene) { // far off, over the dunes: the great kiln, still smoking
  const m = mat(0x8d4350), g = new T.Group(); g.position.set(-232, 3, -224); g.scale.setScalar(7.5); scene.add(g);
  mesh(new T.LatheGeometry([[2.9, 0], [3, 1], [2.3, 2.6], [1.2, 3.7], [.9, 4.6], [.8, 6.4], [1.05, 6.5], [1.05, 6.9], [.6, 6.9]].map(p => new T.Vector2(...p)), 12), m, 0, 0, 0, g).castShadow = false;
  const puffs = Array.from({ length: 9 }, () => { const o = new T.Mesh(new T.IcosahedronGeometry(1, 2), mat(0xc98a86)); scene.add(o); return o; });
  return t => puffs.forEach((o, i) => { const f = (i / 9 + t * .018) % 1; o.position.set(-232 + f * f * 48, 55 + f * 36, -224 + Math.sin(i * 2 + f * 5) * 1.5); o.scale.setScalar((2.4 + f * 9) * Math.min(1, f * 8, (1 - f) * 3)); });
}
const SHAPES = [[[.22, 0], [.42, .3], [.4, .62], [.2, .84], [.27, .96], [.16, .96]], [[.26, 0], [.5, .22], [.52, .46], [.34, .62], [.38, .7], [.26, .7]], [[.18, 0], [.32, .3], [.34, .8], [.15, 1.15], [.2, 1.3], [.1, 1.3]]];
const out = ([x, z, ...a]) => { const r = Math.hypot(x, z), k = r < 15 ? 1 : 2.35; return [x * k, z * k, ...a]; }, clear = (x, z, m) => !solids.some(s => Math.hypot(s.x - x, s.z - z) < Math.min(s.r, 9) + m) && Math.hypot(x - POND.x, z - POND.z) > POND.r + m;
export const pots = []; // to be broken. They are back when nobody is looking
export function pot(scene, x, z, s, i) {
  const y = height(x, z), col = [0xb04a4a, 0xe9c7a0, 0x3c9a94][i % 3], o = new T.Group(); o.position.set(x, y - .04, z); o.rotation.y = i; o.scale.setScalar(s); scene.add(o);
  mesh(new T.LatheGeometry(closed(SHAPES[i % 3]), 9), [brick, pale, glazed][i % 3], 0, 0, 0, o);
  const solid = { x, z, r: .42 * s, top: y + [.96, .7, 1.3][i % 3] * s }; solids.push(solid); pots.push({ x, y, z, r: .45 * s, o, col, solid, top: solid.top, gone: 0 });
}
function stones(scene) { // a broken ring round the courtyard, and boulders half sunk in the sand
  [[.5, 3.2], [.95, 1.1], [1.75, 3.8], [2.35, .9], [3.95, 2.6], [4.5, 1.2], [5.1, 3.9], [5.75, 1.7]].forEach(([a, h], i) => { const x = Math.sin(a) * 9.6, z = Math.cos(a) * 9.6, y = height(x, z), parts = []; mesh(new T.CylinderGeometry(.62, .7, .4, 10), pale, x, y + .1, z, scene); parts.push(mesh(new T.CylinderGeometry(.46, .54, h, 9), i % 2 ? pale : brick, x, y + h / 2, z, scene)); if (h > 3) parts.push(mesh(new T.CylinderGeometry(.66, .5, .35, 10), pale, x, y + h, z, scene)); const top = y + h + (h > 3 ? .17 : 0), solid = { x, z, r: h > 3 ? .62 : .56, top, climb: true }; solids.push(solid); props.push({ x, z, y, top, r: .5, parts, solid, cap: RAW.clay }); });
  const g = new T.IcosahedronGeometry(1, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const k = 1 + Math.sin(q.getX(i) * 5 + q.getZ(i) * 3) * .1; q.setXYZ(i, q.getX(i) * k, q.getY(i) * k, q.getZ(i) * k); }
  [[13, 9, 1.1], [14.4, 10, .6], [-12, -8, 1.3], [-10.4, -7.4, .6], [30, 7, 1.4], [28.5, 8.4, .8], [-31, -9, 1.5], [5, 31, 1.2], [6.8, 31.6, .7], [-24, 12, 1], [16, -34, 1.6], [18, -33, .9], [-37, 5, 1.3], [38, -8, 1.5], [-6, 16, .7], [-20, -34, 1.4], ...wild(44, 3, 1.7)].map(out).forEach(([x, z, s], i) => { if (!clear(x, z, s + .8)) return; const o = mesh(g.clone(), i % 3 ? rock : cap, x, height(x, z) + s * .3, z, scene); o.scale.set(s * 1.15, s * .8, s); o.rotation.y = i * 1.7; const y = height(x, z), solid = { x, z, r: s, top: y + s * 1.02, climb: true }; solids.push(solid); props.push({ x, z, y, top: solid.top, r: s, parts: [o], solid, cap: RAW.clay, hard: true }); });
}
function banners(scene, uniforms) { // tall cloths beside the paths; they show which way the wind is going
  const cloth = [C.scarf, 0x3c9a94].map(col => { const m = mat(col, { side: T.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = 'uniform float time;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q=position.x;transformed.z+=sin(q*3.4-time*4.+modelMatrix[3].x)*.2*q;transformed.y-=q*q*.1;'); }; return m; });
  [[4.2, 12.6], [-7.5, 11.2], [12.2, 1.6], [12.6, -5.4], [-7.6, -12.2], [-4.4, -18.8], [14.6, 15.6], [-21, 15], [70, 30], [66, -40], [-30, -50], [-60, 26], [14, -78], [20, 70], [-62, -34], [84, 40]].forEach(([x, z], i) => { const y = height(x, z), h = 4.6 - i % 3 * .5; const parts = [mesh(new T.CylinderGeometry(.05, .08, h, 6), bark, x, y + h / 2, z, scene), mesh(new T.IcosahedronGeometry(.11, 0), pale, x, y + h, z, scene)]; const o = new T.Mesh(new T.PlaneGeometry(1.7, 1.05, 10, 1).translate(.85, 0, 0), cloth[i % 2]); o.position.set(x, y + h - .7, z); o.rotation.y = 2.8; o.castShadow = true; scene.add(o); o.userData.whole = true; parts.push(o); const solid = { x, z, r: .12 }; solids.push(solid); props.push({ x, z, y, top: y + h, r: .1, parts, solid, cap: RAW.wood }); });
}
/** `n` spots strewn over the whole basin, the same every time: [x, z, size], as `out` wants them. */
const wild = (n, seed, big) => Array.from({ length: n }, (_, i) => { const q = k => { const v = Math.sin((i + 1) * 12.9898 * k + seed * 78.233) * 43758.5453; return v - Math.floor(v); }, a = i * 2.39996 + seed, r = 16 + Math.sqrt((i + q(1) * .8) / n) * 29; return [Math.sin(a) * r, Math.cos(a) * r, .6 + q(2) * big]; });
/** Things that glow at night. */
export const lamps = [];
export const lamp = (g, x, y, z, parent) => { const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: C.ink })); m.position.set(x, y, z); parent.add(m); lamps.push(m); return m; };
/** Great turntables that carry whoever stands on them. */
export const spins = [];
const lathe = (pts, n = 12) => new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n);
const steel = mat(0x8d97b0), gold = mat(0xf2c14e), stone = mat(0x8a5a72); [steel, gold, stone].forEach(m => veil(m, 1.6));

function spire(scene) { // a watchtower with its stair on the outside. Walk up it: the top looks over everything
  const { x, z, y } = SITES.spire, n = 46, rise = .33, R = 4.35, H = n * rise + .1; mesh(new T.CylinderGeometry(3.1, 3.7, H + 1, 12), brick, x, y + H / 2 - .5, z, scene); mesh(new T.CylinderGeometry(3.5, 3.2, .5, 12), pale, x, y + H - .25, z, scene); solids.push({ x, z, r: 3.45, top: y + H, climb: true });
  for (let i = 0; i < n; i++) { const a = i * .235, sx = x + Math.sin(a) * R, sz = z + Math.cos(a) * R, top = y + (i + 1) * rise; mesh(new T.CylinderGeometry(1.15, .8, .42, 7), i % 2 ? pale : cap, sx, top - .21, sz, scene); solids.push({ x: sx, z: sz, r: 1.1, top, base: i ? top - .5 : -99 }); }
  for (let i = 0; i < 4; i++) { const a = i * 1.55 + .5; lamp(new T.BoxGeometry(.5, 1, .3), x + Math.sin(a) * 3.35, y + 3 + i * 3.2, z + Math.cos(a) * 3.35, scene).rotation.y = a; }
  const a0 = n * .235; for (let i = 0; i < 9; i++) { const a = a0 + .55 + i * .6; if (i < 8) mesh(new T.BoxGeometry(.9, i % 3 === 1 ? 1.5 : .8, .45), brick, x + Math.sin(a) * 3.1, y + H + .3, z + Math.cos(a) * 3.1, scene).rotation.y = a; } // broken battlements
}
function idol(scene) { // the first of the tomcats, in stone, as tall as a tower. Its eyes open at night
  const { x, z, y } = SITES.idol, g = new T.Group(); g.userData.still = true; g.position.set(x, y, z); scene.add(g); block(scene, x, z, 8.6, y + 1.1, stone, pale, 16);
  mesh(lathe([[0, 1], [5, 1], [5.2, 2.6], [4.4, 5], [3.1, 8.2], [2.5, 9.6], [0, 9.6]], 14), stone, 0, 0, 0, g); mesh(new T.IcosahedronGeometry(3, 1).scale(1.1, .9, 1), stone, 0, 11.6, .3, g); for (const k of [-1, 1]) { mesh(new T.ConeGeometry(1.15, 2.9, 4).scale(1, 1, .6), stone, k * 1.75, 14.6, 0, g).rotation.z = -k * .22; mesh(new T.IcosahedronGeometry(1.05, 1).scale(1.1, .8, .8), stone, k * .62, 10.8, 3, g); lamp(new T.IcosahedronGeometry(.52, 1).scale(1.2, .7, .5), k * 1.2, 12.1, 2.9, g).rotation.z = k * .25;
    mesh(new T.CylinderGeometry(.95, 1.15, 6.4, 8), stone, k * 1.7, 4.2, 3.7, g).rotation.x = -.12; mesh(new T.IcosahedronGeometry(1.3, 1).scale(1, .65, 1.3), stone, k * 1.7, 1.6, 4.9, g); mesh(new T.IcosahedronGeometry(2.4, 1).scale(.8, .95, 1.15), stone, k * 3.5, 2.6, .7, g); solids.push({ x: x + k * 1.7, z: z + 4.6, r: 1.25, top: y + 2.4, climb: true }); }
  mesh(lathe([[2.55, 9], [2.9, 9.2], [2.9, 9.8], [2.5, 10]], 12), gold, 0, 0, 0, g); const tail = mesh(new T.TorusGeometry(6, .75, 7, 22, 3.6), stone, 0, 1.6, 0, g); tail.rotation.set(Math.PI / 2, 0, -.6); const w = sword(6.6); w.position.set(0, 7.4, 6.6); w.rotation.x = Math.PI; g.add(w); solids.push({ x, z: z + 6.6, r: .6, top: y + 8.9 });
  solids.push({ x, z, r: 5.1, y, s: 1, prof: [[5, 0], [5.2, 2.6], [4.4, 5], [3.1, 8.2], [2.6, 9.6], [3.1, 11.6], [1.7, 14.2]], top: y + 14.2, lid: 1.7, climb: true });
}
/** A sword of any size, pointing up, from the middle of its guard. */
function sword(l) { const g = new T.Group(), w = l * .085; mesh(new T.CylinderGeometry(w * .72, w, l * .9, 4).scale(1, 1, .28), steel, 0, l * .45, 0, g); mesh(new T.ConeGeometry(w * .72, l * .1, 4).scale(1, 1, .28), steel, 0, l * .95, 0, g); mesh(new T.BoxGeometry(l * .27, l * .04, l * .05), gold, 0, 0, 0, g); mesh(new T.CylinderGeometry(l * .018, l * .02, l * .2, 7), bark, 0, -l * .11, 0, g); mesh(new T.IcosahedronGeometry(l * .034, 0), gold, 0, -l * .22, 0, g); return g; }
function swords(scene) { // somebody lost a war here. They can all be cut down
  const { x: X, z: Z } = SITES.swords; for (let i = 0; i < 26; i++) { const a = i * 2.39996, d = i ? 3.6 + Math.sqrt(i) * 3.1 : 0, x = X + Math.sin(a) * d, z = Z + Math.cos(a) * d, l = i ? 2.1 + (i * 7 % 5) * .55 + (i % 6 === 0 ? 3.4 : 0) : 14, y = height(x, z), g = sword(l), deep = l * .3; g.position.set(x, y + l - deep, z); g.rotation.set(Math.PI + Math.sin(i * 3) * .14, 0, Math.cos(i * 5) * .14); g.rotation.y = i * 1.3; scene.add(g); const top = y + l * 1.2 - deep, solid = { x, z, r: Math.max(.16, l * .075), top, climb: l > 5 }; solids.push(solid); props.push({ x, z, y, top, r: Math.max(.15, l * .07), parts: [g], solid, cap: RAW.clay }); }
}
/** How often the great bell has been rung. */
export const tolls = { n: 0, at: null };
function bell(scene) { // hit it
  const { x, z, y } = SITES.bell; for (const k of [-1, 1]) { mesh(new T.CylinderGeometry(1, 1.35, 9, 10), brick, x, y + 4.3, z + k * 5, scene); mesh(new T.CylinderGeometry(1.5, 1.6, .7, 10), pale, x, y + .3, z + k * 5, scene); solids.push({ x, z: z + k * 5, r: 1.2, top: y + 8.6, climb: true }); }
  deck(scene, x, z, 2.6, 14, y + 9.3); mesh(lathe([[0, .9], [1.8, 0], [2.3, .25], [.6, 1.5], [0, 2.1]], 4), cap, x, y + 9.2, z, scene).scale.set(.8, 1, 2.6);
  const g = new T.Group(); g.position.set(x, y + 8.6, z); scene.add(g); mesh(new T.CylinderGeometry(.13, .13, 2, 6), bark, 0, -.8, 0, g); mesh(lathe([[0, -6.6], [1.6, -6.9], [2.05, -7.1], [1.75, -6.2], [1.45, -4.4], [1.25, -2.9], [.7, -2], [0, -1.8]], 14), gold, 0, 0, 0, g); mesh(lathe([[1.62, -5.2], [1.75, -5.1], [1.75, -4.8], [1.55, -4.7]], 14), brick, 0, 0, 0, g); mesh(new T.IcosahedronGeometry(.45, 1), bark, 0, -7, 0, g);
  const s = { x, z, r: 1.7, top: y + 6.8, base: y + 1.5, strike(d) { s.a = d.x * .9; s.b = d.z * .9; tolls.n++; } }; tolls.at = { x, z, y }; solids.push(s); let ax = 0, az = 0, vx = 0, vz = 0, was = 0; return t => { const dt = Math.min(.05, t - was); was = t; if (s.a !== undefined) { vx += s.a; vz += s.b; s.a = undefined; } vx += (-ax * 5 - vx * .22) * dt; vz += (-az * 5 - vz * .22) * dt; ax += vx * dt; az += vz * dt; g.rotation.set(-az, 0, ax); };
}
function wheel(scene) { // the wheel the golems were thrown on. It has never stopped turning, and it takes you with it
  const { x, z, y } = SITES.wheel, g = new T.Group(); g.position.set(x, y, z); scene.add(g); mesh(new T.CylinderGeometry(9, 9.3, .8, 28), cap, 0, .5, 0, g); mesh(new T.CylinderGeometry(9.35, 9.35, .3, 28), brick, 0, .4, 0, g); for (const r of [4.6, 6.4, 8.2]) { const o = new T.Mesh(new T.RingGeometry(r, r + .22, 40).rotateX(-Math.PI / 2), brick); o.position.y = .915; o.receiveShadow = true; g.add(o); }
  mesh(lathe([[0, .8], [2.4, .8], [3.1, 1.8], [3.2, 3.2], [2.5, 4.8], [1.6, 5.8], [1.9, 6.6], [2.1, 6.7], [1.7, 6.6], [1.3, 5.9], [0, 5.6]], 13), glazed, 0, 0, 0, g); mesh(new T.TorusGeometry(3.18, .16, 6, 26).rotateX(Math.PI / 2), pale, 0, 2.7, 0, g); for (let i = 0; i < 5; i++) { const a = i * 1.257, o = mesh(lathe(SHAPES[i % 3], 9), [brick, pale, glazed][i % 3], Math.sin(a) * 7.3, .9, Math.cos(a) * 7.3, g); o.scale.setScalar(1.2); }
  solids.push({ x, z, r: 9.1, top: y + .9, climb: true }, { x, z, r: 3.1, y, s: 1, prof: [[2.4, .8], [3.1, 1.8], [3.2, 3.2], [2.5, 4.8], [1.7, 5.8], [2, 6.6]], top: y + 6.6, lid: 2, climb: true }); const w = .16; spins.push({ x, z, r: 9.1, top: [y + .9, y + 6.6], w }); return t => { g.rotation.y = t * w; };
}
function mesas(scene) { // three flat-topped rocks with bridges slung between them, each higher than the last
  const { x, z } = SITES.mesas, ax = x - 9, az = z + 6, bx = x + 7, cz = z - 10, y = Math.max(height(ax, az), height(bx, az), height(bx, cz)); block(scene, ax, az, 5.2, y + 4.6); block(scene, bx, az, 5, y + 4.6); block(scene, bx - .6, az - .8, 3.2, y + 8); block(scene, bx, cz, 5.2, y + 8); block(scene, bx + .8, cz - .8, 2.9, y + 11.6);
  deck(scene, (ax + bx) / 2, az, 8.6, 2.2, y + 4.7); deck(scene, bx, (az + cz) / 2 - .6, 2.2, 9.6, y + 8.1); block(scene, ax - 6.6, az + 1, 1.7, y + 1.5); block(scene, ax - 4.6, az + 4, 1.6, y + 3); tree(scene, ax + 1, az + 2.6, y + 4.5, .8); tree(scene, bx + 2.8, cz + 2.6, y + 7.9, .7, bloom, bloom2); tree(scene, bx + 1.2, cz - 1.4, y + 11.5, .9);
}
function jars(scene) { // the potters' yard: rows of jars, some taller than a golem. Go on
  const { x: X, z: Z } = SITES.jars; for (let i = 0; i < 30; i++) { const c = i % 6, w = Math.floor(i / 6); if ((c === 2 || c === 3) && w === 2 || i * 7 % 11 === 0) continue; pot(scene, X + (c - 2.5) * 3.3 + Math.sin(i * 4) * .3, Z + (w - 2) * 3.6 + Math.cos(i * 7) * .3, 1.3 + (i * 5 % 7) * .24, i); }
  const g = new T.Group(), s = 7.4, y = SITES.jars.y; g.position.set(X, y - .1, Z); g.scale.setScalar(s); scene.add(g); mesh(lathe(closed(SHAPES[0]), 12), glazed, 0, 0, 0, g); mesh(new T.TorusGeometry(.425, .02, 6, 20).rotateX(Math.PI / 2), gold, 0, .42, 0, g); const solid = { x: X, z: Z, r: .43 * s, y: y - .1, s, prof: [[.24, 0], [.42, .3], [.4, .62], [.2, .84], [.27, .96]], top: y - .1 + .96 * s, lid: .27 * s, climb: true }; solids.push(solid); props.push({ x: X, z: Z, y, top: solid.top, r: .43 * s, parts: [g], solid, cap: RAW.clay, big: true });
}
function grove(scene) { // blossom, a ring of old trees, and a table in the middle for nobody
  const { x, z, y } = SITES.grove; block(scene, x, z, 1.9, y + .8, stone, pale, 9); for (let i = 0; i < 17; i++) { const a = i * 2.39996, d = 6.4 + Math.sqrt(i) * 2.9, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d; tree(scene, px, pz, height(px, pz) - .1, 1 + i % 4 * .2, bloom, bloom2); } for (let i = 0; i < 6; i++) { const a = i * 1.047 + .3; lamp(new T.IcosahedronGeometry(.22, 1), x + Math.sin(a) * 4, y + 1.35, z + Math.cos(a) * 4, scene); mesh(new T.CylinderGeometry(.16, .24, 1.2, 6), stone, x + Math.sin(a) * 4, y + .5, z + Math.cos(a) * 4, scene); }
}
function mill(scene) { // four patched sails, still going round
  const { x, z, y } = SITES.mill, H = 10.5; mesh(lathe([[3.2, -.6], [2.9, 1], [2.1, 7], [1.9, H - 1.6], [2.3, H - 1.4], [2.3, H - 1.1], [0, H - 1.1]], 9), pale, x, y, z, scene); mesh(new T.ConeGeometry(2.5, 2.4, 9), brick, x, y + H + .1, z, scene); lamp(new T.BoxGeometry(.7, 1.1, .4), x, y + 5, z - 2.35, scene); mesh(new T.BoxGeometry(1.3, 2.2, .4), bark, x, y + 1, z - 2.85, scene);
  solids.push({ x, z, r: 3, y, s: 1, prof: [[3, 0], [2.9, 1], [2.1, 7], [2.2, H - 1.2], [1, H + .6]], top: y + H + .6, lid: 1, climb: true }); const g = new T.Group(); g.position.set(x, y + H - 2, z - 2.9); scene.add(g); mesh(new T.CylinderGeometry(.35, .35, 1.6, 8).rotateX(Math.PI / 2), bark, 0, 0, .4, g);
  for (let i = 0; i < 4; i++) { const a = new T.Group(); a.rotation.z = i * Math.PI / 2; g.add(a); mesh(new T.BoxGeometry(.2, 6.6, .18), bark, 0, 3.4, 0, a); mesh(new T.BoxGeometry(1.5, i === 2 ? 3 : 4.9, .07), [cap, brick, pale, glazed][i], .85, i === 2 ? 3.1 : 4, .02, a); } return t => { g.rotation.z = t * .45; };
}
/* Far away. The basin is the floor of a bowl so big that its broken rim stands on the horizon like mountains, and the painted band round it still runs from shard to shard.
   Between it and the dunes the old walking jars go round and round. All this lies past the end of the camera's sight, so its depth is pressed into the last few metres. */
/* Sun and moon each have a gap to go down through, at -.61 and .8. Each row: which way, half its width, height, lean */
const SHARDS = [[2.62, .25, 172, .04], [3.16, .22, 98, -.03], [3.62, .16, 132, .08], [4.16, .3, 82, -.03], [4.74, .22, 156, -.05], [5.14, .13, 78, .08], [6.22, .27, 112, .04], [.4, .15, 66, -.09], [1.22, .15, 106, .05], [1.62, .18, 164, -.04], [2.1, .22, 84, .05]];
export function horizon(scene, uniforms) {
  const press = 'vec4 v=viewMatrix*w;float far=-v.z;if(far>250.)v*=(250.+75.*(1.-exp((250.-far)/300.)))/far;gl_Position=projectionMatrix*v;';
  const kiln = own => new T.ShaderMaterial({ uniforms: { ...uniforms, ...own }, vertexShader: `attribute vec3 tint;varying vec3 vT,vP,vN;varying float vH;void main(){vT=tint;vec4 l=vec4(position,1.);vec3 n=normal;
    #ifdef USE_INSTANCING
    l=instanceMatrix*l;n=mat3(instanceMatrix)*n;
    #endif
    vec4 w=modelMatrix*l;vP=position;vH=w.y;vN=normalize(mat3(modelMatrix)*n);${press}}`,
    fragmentShader: `varying vec3 vT,vP,vN;varying float vH;uniform vec3 from,lit,dim,haze,low,mid;uniform float night,thin,foot;void main(){vec3 c=vT;
      if(c.x<0.){float y=vP.y,u=atan(vP.x,vP.z)*36.;c=vec3(.5,.2,.15);c=mix(c,vec3(.4,.15,.13),step(y,20.));vec3 glaze=vec3(.1,.4,.38),gold=vec3(.8,.5,.17);
        c=mix(c,glaze,step(34.,y)*step(y,54.));float tooth=abs(fract(u*.5)*2.-1.);c=mix(c,vec3(.78,.5,.33),step(37.,y)*step(y,37.+13.*tooth));c=mix(c,gold,step(56.,y)*step(y,59.)+step(29.,y)*step(y,31.5));c=mix(c,vec3(.6,.27,.19),step(96.,y));c=mix(c,glaze,step(92.,y)*step(y,96.)); }
      float s=dot(normalize(vN),from);vec3 l=mix(dim,lit,s>.42?1.:s>.12?.62:0.);c*=l;
      vec3 air=mix(haze,mix(low,mid,.45),.5);c=mix(c,air,clamp(thin+(1.-thin)*exp(-max(vH-foot,0.)/26.)*.75,0.,1.));gl_FragColor=vec4(c,1.);}` });
  /* the shards: each a piece of the bowl's wall, jagged along the top and down its sides, with the pale raw clay showing where it broke */
  const P = [], N = [], K = [], a = V(), b = V(), n = V(), tri = (p, q, r, t) => { n.crossVectors(a.subVectors(q, p), b.subVectors(r, p)).normalize(); for (const o of [p, q, r]) { P.push(o.x, o.y, o.z); N.push(n.x, n.y, n.z); K.push(...t); } }, quad = (p, q, r, o, t) => { tri(p, q, r, t); tri(p, r, o, t); };
  const wild = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, wall = [-1, 0, 0], raw = [.74, .43, .29];
  SHARDS.forEach(([az, half, tall, lean], i) => {
    const C = 12, R = 6, at = (u, h, back) => { const y = h - 12, r = 372 + 96 * Math.pow(clamp(h / 190), .6) + back, A = az + half * u + lean * h / 190; return V(Math.sin(A) * r, y, Math.cos(A) * r); };
    const peak = wild(i, 1) * 1.2 - .6, slope = .08 + wild(i, 2) * .16, top = Array.from({ length: C + 1 }, (_, k) => { const u = k / C * 2 - 1, d = Math.abs(u - peak), notch = wild(i, k + 5); return tall * clamp(1 - d * slope - (d > .15 ? notch * .1 + (notch > .74 ? .2 : 0) + (Math.abs(u) > .7 ? wild(i, k + 50) * .4 : 0) : 0), .25, 1); });
    const side = (k, h) => (k / C * 2 - 1) * (1 - (.05 + .14 * wild(i, Math.round(h * R) + (k ? 40 : 20))) * (k === 0 || k === C ? 1 : 0) - h * .05), p = (k, j, back = 0) => at(side(k, j / R), top[k] * j / R, back), thick = 15;
    for (let k = 0; k < C; k++) { for (let j = 0; j < R; j++) quad(p(k, j), p(k, j + 1), p(k + 1, j + 1), p(k + 1, j), wall); quad(p(k, R), p(k, R, thick), p(k + 1, R, thick), p(k + 1, R), raw); }
    for (let j = 0; j < R; j++) { quad(p(0, j), p(0, j, thick), p(0, j + 1, thick), p(0, j + 1), raw); quad(p(C, j), p(C, j + 1), p(C, j + 1, thick), p(C, j, thick), raw); }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('tint', new T.Float32BufferAttribute(K, 3)); const m = kiln({ thin: { value: .3 }, foot: { value: 8 } }); m.side = T.DoubleSide; const ring = new T.Mesh(g, m); ring.frustumCulled = false; scene.add(ring);
  /* the walking jars, three of them, as tall as towers: a body slung between four long legs that are set down one at a time */
  const near = kiln({ thin: { value: .2 }, foot: { value: 4 } }), dye = (g, f) => { const p = g.attributes.position, t = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { const c = f((p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3); for (let k = 0; k < 9; k++) t[i * 3 + k] = c[k % 3]; } g.setAttribute('tint', new T.BufferAttribute(t, 3)); return g; };
  const jar = dye(facet(lathe([[0, -8], [3, -7.6], [7.4, -3], [8.6, 1], [8.4, 3], [7.8, 5], [4.6, 9], [3.2, 10.6], [3, 14], [4.4, 15], [4.4, 16], [0, 15.4]], 11)), y => y > 1 && y < 3 ? [.8, .5, .17] : y > 3 && y < 5.4 ? [.1, .4, .38] : [.42, .16, .14]), bone = dye(facet(new T.CylinderGeometry(1.15, .7, 1, 6)), () => [.36, .14, .15]);
  const herd = [[0, 1.35, 318], [.13, 1, 332], [-.1, .8, 325]], legs = new T.InstancedMesh(bone, near, 24), jars = new T.InstancedMesh(jar, near, 3); legs.frustumCulled = jars.frustumCulled = false; scene.add(legs, jars);
  const M = new T.Matrix4(), Q = new T.Quaternion(), S = V(), hip = V(), foot = V(), knee = V(), out = V(), d = V(), UP = V(0, 1, 0), mid = V(), feet = [[1, 1], [-1, -1], [1, -1], [-1, 1]]; let n1 = 0;
  const limb = (p, q, w) => { d.subVectors(q, p); const l = d.length(); mid.addVectors(p, q).multiplyScalar(.5); Q.setFromUnitVectors(UP, d.divideScalar(-l)); legs.setMatrixAt(n1++, M.compose(mid, Q, S.set(w, l, w))); };
  return (t, h) => { ring.position.set(h.x * .8, 0, h.z * .8); n1 = 0; herd.forEach(([lead, s, r], i) => {
      const v = 3.1, len = 15 * s, go = t * v + i * 40, A = 2.15 + lead - go / r, y = height(Math.sin(A) * r, Math.cos(A) * r) - 1, X = Math.sin(A) * r, Z = Math.cos(A) * r, fx = -Math.cos(A), fz = Math.sin(A), sx = -fz, sz = fx, beat = go / len * Math.PI * 2, high = y + 27 * s + Math.sin(beat * 2) * .5 * s;
      mid.set(X, high, Z); Q.setFromEuler(E.set(Math.sin(beat * 2 + 1) * .025, Math.atan2(fx, fz), Math.sin(beat) * .045)); jars.setMatrixAt(i, M.compose(mid, Q, S.set(s, s, s)));
      feet.forEach(([l, f], k) => { let u = go / len + k * .25; u -= Math.floor(u); const step = u < .72 ? .5 - u / .72 : -.5 + smooth((u - .72) / .28), lift = u < .72 ? 0 : Math.sin((u - .72) / .28 * Math.PI) * 6 * s, along = (f * 7 + step * .72 * 15) * s, wide = l * 9.5 * s;
        hip.set(X + sx * l * 5.6 * s + fx * f * 3.6 * s, high - 2 * s, Z + sz * l * 5.6 * s + fz * f * 3.6 * s); foot.set(X + sx * wide + fx * along, y + lift, Z + sz * wide + fz * along); out.set(sx * l + fx * f * .5, 1.3, sz * l + fz * f * .5); elbow(hip, foot, 17.5 * s, 21 * s, out, knee); limb(hip, knee, s * 1.15); limb(knee, foot, s); });
    }); legs.instanceMatrix.needsUpdate = jars.instanceMatrix.needsUpdate = true; };
}
const E = new T.Euler();
export function places(scene, uniforms) {
  const whole = f => { const n = scene.children.length, r = f(scene, uniforms); fuse(scene, n); return r; };
  whole(courtyard); const a = whole(pond); whole(steps); whole(bridge); ribs(scene); const live = [spire, idol, bell, swords, wheel, mesas, jars, grove, mill].map(whole).filter(Boolean), b = giant(scene, uniforms); stones(scene); banners(scene, uniforms);
  [[4, -7], [5, -7.8], [4.7, -6.2], [-4.4, -7.2], [-5.2, -8], [11, 5.4], [11.8, 6.2], [-9.6, 5], [-10.6, 5.8], [-10.4, 4.4], [15.4, 20], [20.6, 28], [22, 27], [-12.2, 14.6], [-13.4, 14], [-24, -17], [-23.2, -18.2], [22, -24], [23.4, -23.6], [16, -11.8], [15.4, -2.4], [30.4, 12.4], [-31, 13], [-30.4, 14.2], [2, 34], [6, 35], [-7, -28.4], [1, -28]].map(out).forEach(([x, z], i) => { const s = .8 + i * 7 % 5 * .11; if (clear(x, z, s * .5)) pot(scene, x, z, s, i); });
  [[-9, -15, .9], [12, -14, 1.1], [-23, -5, 1.2], [-30, 2, .85], [8, 24, .8], [30, 25, 1.15], [-26, 33, 1], [35, 0, .9], [-5, -36, 1.1], [-34, -13, 1], ...wild(46, 8, .5)].map(out).forEach(([x, z, s]) => { if (clear(x, z, 3.2)) tree(scene, x, z, height(x, z) - .1, s); });
  return t => { a(t); b(t); for (const f of live) f(t); for (const { o, p } of crowns) { o.rotation.z = Math.sin(t * .8 + p) * .03; o.rotation.x = Math.sin(t * .63 + p * 2) * .025; } };
}
