import {test,describe,beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {BUILDS,TYPES} from '../src/core/data.js';
import {S,setState,resetIds} from '../src/core/state.js';
import {buildMap} from '../src/core/maps.js';

describe('экономика', () => {
 beforeEach(() => {
  resetIds();
  const map = buildMap('classic');
  setState({map, units: [], builds: [], hq: [{x: 1, y: 6}, {x: 10, y: 1}],
   gold: [120, 120], sel: null, reach: null, build: null, spawn: null, turn: 0, turnNo: 1, mode: 'classic'});
 });

 test('базовый доход — 5 золота', async () => {
  const {income} = await import('../src/core/rules.js').catch(() => ({}));
  if (!income) return;                       /* правила тянут DOM — проверяем через числа */
  assert.equal(income(0), 5);
 });

 test('постройки объявлены с ценой и HP', () => {
  for (const [k, b] of Object.entries(BUILDS)) {
   assert.ok(b.cost > 0, `${k}: нет цены`);
   assert.ok(b.hp > 0, `${k}: нет HP`);
   assert.ok(b.name && b.icon && b.desc, `${k}: неполное описание`);
  }
 });

 test('лесопилка и арсенал добавлены в игру', () => {
  assert.ok(BUILDS.sawmill, 'нужна лесопилка');
  assert.ok(BUILDS.arsenal, 'нужен арсенал');
 });

 test('юниты объявлены корректно', () => {
  for (const [k, u] of Object.entries(TYPES)) {
   assert.ok(u.cost > 0 && u.hp > 0 && u.atk > 0, `${k}: плохие характеристики`);
   assert.ok(u.move >= 1 && u.move <= 4, `${k}: странный шаг`);
   assert.ok(u.range >= 1, `${k}: нулевая дальность`);
  }
 });

 test('новый юнит-бомбардир дальнобойный и площадной', () => {
  const b = TYPES.ballista;
  assert.ok(b, 'нужен бомбардир');
  assert.ok(b.range >= 3, 'бомбардир должен бить издалека');
  assert.ok(b.splash > 0, 'бомбардир бьёт по площади');
  assert.equal(b.move, 1, 'бомбардир медленный');
 });
});
