import {MAPS} from '../src/core/data.js';
import {validateMap} from '../src/core/maps.js';
for (const id of Object.keys(MAPS)) {
  const r = validateMap(id);
  console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${id.padEnd(10)} деревни:${r.villages} лес:${r.forests} вода:${r.water ?? 0} дист:${r.dist ?? '-'}`);
  if (r.errors.length) console.log('      ошибки: ' + r.errors.join(' | '));
  if (r.warns.length) console.log('      предупреждения: ' + r.warns.join(' | '));
}
