import {test,describe} from 'node:test';
import assert from 'node:assert/strict';
import {LEVELS,MAPS,DIFF,TYPES,BUILDS} from '../src/core/data.js';
import {validateMap} from '../src/core/maps.js';

describe('уровни (кампания)', () => {
 test('уровни идут подряд и без дублей', () => {
  const ids = LEVELS.map(l => l.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b), 'id должны идти по возрастанию');
  assert.equal(new Set(ids).size, ids.length, 'id не должны повторяться');
 });
 test('каждый уровень ссылается на существующие карту и сложность', () => {
  for (const l of LEVELS) {
   assert.ok(MAPS[l.map], `уровень ${l.id}: нет карты ${l.map}`);
   assert.ok(DIFF[l.diff], `уровень ${l.id}: нет сложности ${l.diff}`);
   assert.ok(l.name && l.desc, `уровень ${l.id}: нет названия или описания`);
   assert.ok(l.par > 0, `уровень ${l.id}: нет нормы по ходам`);
  }
 });
 test('цели уровней корректны', () => {
  const kinds = new Set(['destroy', 'build', 'gold', 'units', 'survive']);
  for (const l of LEVELS) {
   assert.ok(kinds.has(l.goal.type), `уровень ${l.id}: неизвестная цель ${l.goal.type}`);
   if (l.goal.type !== 'destroy') assert.ok(l.goal.n > 0, `уровень ${l.id}: цель без числа`);
  }
 });
 test('в кампании встречаются все типы целей', () => {
  const kinds = new Set(LEVELS.map(l => l.goal.type));
  assert.ok(kinds.size >= 4, 'разнообразие целей слишком низкое');
 });
 test('карта каждого уровня проходит валидацию', () => {
  for (const l of LEVELS) {
   const r = validateMap(l.map);
   assert.equal(r.ok, true, `карта ${l.map} (уровень ${l.id}): ${r.errors.join(' | ')}`);
  }
 });
});

describe('экономика', () => {
 test('все постройки имеют цену, HP и описание', () => {
  for (const [k, b] of Object.entries(BUILDS)) {
   assert.ok(b.cost > 0, `${k}: нет цены`);
   assert.ok(b.hp > 0, `${k}: нет HP`);
   assert.ok(b.desc, `${k}: нет описания`);
  }
 });
 test('есть склад, рудник, лесопилка и арсенал', () => {
  for (const k of ['warehouse', 'mine', 'sawmill', 'arsenal']) assert.ok(BUILDS[k], 'нет постройки ' + k);
 });
 test('все юниты сбалансированы', () => {
  for (const [k, u] of Object.entries(TYPES)) {
   assert.ok(u.cost > 0 && u.hp > 0 && u.atk > 0, `${k}: плохие характеристики`);
   assert.ok(u.move >= 1 && u.move <= 4, `${k}: странный шаг`);
   assert.ok(u.range >= 1, `${k}: нулевая дальность`);
  }
 });
});
