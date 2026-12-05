import {test,describe,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {TYPES,COLS,ROWS} from '../src/core/data.js';
import {S,setState,resetIds} from '../src/core/state.js';
import {buildMap} from '../src/core/maps.js';
import {computeReach,pathTo} from '../src/core/movement.js';

/* Тест на регресс: юниты не должны бегать по всей карте.
   Раньше move не копировался в юнита, и зона хода покрывала всё поле. */
function makeUnit(type, x, y, side = 0) {
 const d = TYPES[type];
 return {type, side, x, y, px: x * 64, py: y * 64, ox: 0, oy: 0,
  hp: d.hp, maxHp: d.hp, lvl: 1, atk: d.atk, heal: d.heal || 0, move: d.move,
  moved: false, acted: false, dead: false, id: 1};
}

describe('движение', () => {
 beforeEach(() => {
  resetIds();
  const map = buildMap('classic');
  const units = [makeUnit('knight', 5, 4)];
  setState({map, units, builds: [], hq: [{x: 1, y: 6}, {x: 10, y: 1}], gold: [120, 120],
   sel: null, reach: null, build: null, spawn: null, turn: 0, turnNo: 1, mode: 'classic'});
 });

 test('зона хода ограничена шагом юнита', () => {
  const u = S.units[0];
  const reach = computeReach(u);
  let maxCost = 0;
  for (const v of reach.values()) maxCost = Math.max(maxCost, v.c);
  assert.equal(maxCost, u.move, 'максимальная стоимость пути не равна шагу');
  assert.ok(reach.size < COLS * ROWS * 0.5, `зона хода слишком велика: ${reach.size}`);
 });

 test('диагональный шаг стоит два очка', () => {
  const u = S.units[0];
  const reach = computeReach(u);
  const diag = reach.get('4,3');            /* свободная диагональная клетка */
  assert.equal(diag && diag.c, 2, 'диагональ должна стоить 2 очка');
  const straight = reach.get('6,4');
  assert.equal(straight && straight.c, 1, 'прямая должна стоить 1 очко');
 });

 test('путь до клетки не длиннее шага', () => {
  const u = S.units[0];
  const reach = computeReach(u);
  let deepest = null, cost = -1;
  for (const [k, v] of reach) if (v.c > cost) { cost = v.c; deepest = k; }
  const [x, y] = deepest.split(',').map(Number);
  const path = pathTo(reach, x, y);
  assert.ok(path.length <= u.move, `путь длиннее шага: ${path.length}`);
 });

 test('горы, вода и штабы недоступны', () => {
  const u = S.units[0];
  const reach = computeReach(u);
  for (const k of reach.keys()) {
   const [x, y] = k.split(',').map(Number);
   const t = S.map[y][x].t;
   assert.ok(t !== 'mountain' && t !== 'water' && t !== 'hq' && t !== 'barricade',
    `клетка ${k} (${t}) не должна быть в зоне хода`);
  }
 });

 test('шаг юнита не превышает 4 клетки', () => {
  for (const type of Object.keys(TYPES)) assert.ok(TYPES[type].move <= 4, type);
 });
});
