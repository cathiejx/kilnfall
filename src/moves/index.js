/* Every weapon's own movements. They have to be known before the first one is stuck in the ground. */
import { EVEN } from './even.js';
import { adopt } from '../arms.js';
import great from './great.js';
import small from './small.js';
import blades from './blades.js';
import crush from './crush.js';
import poles from './poles.js';
import tools from './tools.js';
import strange from './strange.js';
import odd from './odd.js';
import bows from './bows.js';
import throwers from './throwers.js';
import pairs from './pairs.js';
import classes from './classes.js';
import movers from './movers.js';
export const SETS = [great, small, blades, crush, poles, tools, strange, odd, bows, throwers, pairs, classes, movers];
for (const set of SETS) for (const kind in set) { const s = set[kind], e = EVEN[kind]; adopt(kind, e ? { ...s, moves: s.moves.map((m, i) => ({ ...m, dmg: (m.dmg ?? 1) * e[i] })) } : s); }
