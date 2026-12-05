import {test,describe} from 'node:test';
import assert from 'node:assert/strict';
import {MAPS,COLS,ROWS} from '../src/core/data.js';
import {buildMap,validateMap} from '../src/core/maps.js';

describe('карты', () => {
 test('все карты проходят проверку', () => {
  for (const id of Object.keys(MAPS)) {
   const r = validateMap(id);
   assert.deepEqual(r.errors, [], `карта ${id}: ${r.errors.join(' | ')}`);
   assert.equal(r.ok, true);
  }
 });
 test('в каждой карте ровно по одному штабу', () => {
  for (const id of Object.keys(MAPS)) {
   const map = buildMap(id);
   let p = 0, e = 0;
   for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (map[y][x].t === 'hq') map[y][x].owner === 0 ? p++ : e++;
   }
   assert.equal(p, 1, `карта ${id}: штаб игрока`);
   assert.equal(e, 1, `карта ${id}: штаб противника`);
  }
 });
 test('строки карт одинаковой длины', () => {
  for (const id of Object.keys(MAPS)) {
   for (const row of MAPS[id].rows) assert.equal(row.length, COLS, `карта ${id}`);
  }
 });
 test('штабы соединены проходимым путём', () => {
  for (const id of Object.keys(MAPS)) {
   const map = buildMap(id);
   const hq = [];
   for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
    if (map[y][x].t === 'hq') hq[map[y][x].owner] = { x, y };
   const seen = new Set([hq[0].x + ',' + hq[0].y]);
   const q = [[hq[0].x, hq[0].y]];
   while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
     const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
     if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS || seen.has(k)) continue;
     const t = map[ny][nx].t;
     if (t === 'mountain' || t === 'water' || t === 'barricade') continue;
     seen.add(k); q.push([nx, ny]);
    }
   }
   assert.ok(seen.has(hq[1].x + ',' + hq[1].y), `карта ${id}: штабы отрезаны друг от друга`);
  }
 });
 test('есть карта обороны деревни и карта артиллерии', () => {
  assert.ok(MAPS.village, 'нужна карта «Защита деревни»');
  assert.ok(MAPS.artillery, 'нужна карта «Артелерия»');
  assert.ok(MAPS.village.rows.join('').includes('V'), 'на карте обороны должны быть деревни');
 });
});
