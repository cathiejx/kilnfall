/* Every beast there is. */
import { addBeasts } from './index.js';
import desert from './desert.js';
import water from './water.js';
import air from './air.js';
import odd from './odd.js';
[desert, water, air, odd].forEach(addBeasts);
