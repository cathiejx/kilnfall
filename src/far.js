/* What is too small to be seen from where he stands is not drawn at all. */
import * as T from 'three';

const box = new T.Box3(), ball = new T.Sphere(), at = new T.Vector3();

/** Call the result every frame with the place the eye is at. */
export function far(scene, skip = () => false) {
  const known = new WeakSet(); let list = [], turn = 0, scan = 0;
  const add = o => {
    if (o.isLight || o.isCamera || o.frustumCulled === false || skip(o)) return;
    box.setFromObject(o); if (box.isEmpty()) return; box.getBoundingSphere(ball); if (!isFinite(ball.radius)) return;
    if (ball.radius > 7 && o.children.length) { for (const c of o.children) add(c); if (o.isMesh) keep(o, [o]); return; }
    const all = []; o.traverse(m => { if (m.isMesh || m.isPoints || m.isLine) all.push(m); }); if (all.length) keep(o, all);
  };
  const keep = (o, all) => { const e = o.matrixWorld.elements; list.push({ o, all, x: ball.center.x - e[12], y: ball.center.y - e[13], z: ball.center.z - e[14], r: ball.radius, off: false }); };
  const show = (k, off) => { k.off = off; for (const m of k.all) if (off) { if (m.layers.isEnabled(0)) { m.layers.disable(0); m.userData.far = true; } } else if (m.userData.far) { m.layers.enable(0); m.userData.far = false; } };
  const rooted = o => { while (o.parent) o = o.parent; return o === scene; };
  return eye => {
    if (scan-- <= 0) { scan = 90; for (const c of scene.children) if (!known.has(c)) { known.add(c); c.updateMatrixWorld(true); add(c); } }
    const n = Math.ceil(list.length / 12); /* a twelfth of them each frame */
    for (let i = 0; i < n; i++) { if (turn >= list.length) { turn = 0; if (list.length > 400 && Math.random() < .1) list = list.filter(k => rooted(k.o)); if (!list.length) return; }
      const k = list[turn++], e = k.o.matrixWorld.elements; at.set(e[12] + k.x, e[13] + k.y, e[14] + k.z); const d = at.distanceTo(eye) - k.r, reach = 45 + k.r * 42, off = d > reach * (k.off ? .94 : 1); if (off !== k.off) show(k, off); }
  };
}
