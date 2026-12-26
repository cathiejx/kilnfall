/* Which land lies where, from the south round by the east. */
import { settleLand } from './index.js';
import snow from './snow.js';
import marsh from './marsh.js';
import wood from './wood.js';
import canyon from './canyon.js';
import ember from './ember.js';
import reef from './reef.js';
import town from './town.js';
import sky from './sky.js';
[snow, marsh, wood, canyon, ember, reef, town, sky].forEach((l, i) => settleLand(i, l));
