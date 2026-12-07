/* Тест режима «Оборона башен» без браузера: минимальный DOM-шим,
   затем полная симуляция волны — враги идут по пути, башни стреляют. */
import {test,describe} from 'node:test';
import assert from 'node:assert/strict';

/* ---- DOM-шим ---- */
const mkEl = () => ({
 style:{}, dataset:{}, classList:{add(){},remove(){},toggle(){},contains(){return false}},
 hidden:false, textContent:'', innerHTML:'', value:'', disabled:false, type:'button',
 addEventListener(){}, removeEventListener(){}, appendChild(){}, removeChild(){},
 querySelectorAll(){return []}, querySelector(){return null}, closest(){return null},
 getBoundingClientRect(){return {left:0,top:0,width:100,height:100}},
 focus(){}, click(){}
});
globalThis.document = {
 getElementById:()=>mkEl(), querySelectorAll:()=>[], querySelector:()=>null,
 createElement:()=>mkEl(), addEventListener(){}, body:mkEl()
};
globalThis.window = {
 addEventListener(){}, innerWidth:1200, innerHeight:800, devicePixelRatio:1,
 localStorage:{_d:{},getItem(k){return this._d[k]??null;},setItem(k,v){this._d[k]=v;}},
 AudioContext:function(){}
};
globalThis.localStorage = globalThis.window.localStorage;
globalThis.requestAnimationFrame = () => 0;

const rules = await import('../src/core/rules.js');
const state = await import('../src/core/state.js');
const towers = await import('../src/core/towers.js');
const mapmod = await import('../src/core/map.js');
const {newGame, buy, handleClick, endTurn, playerUpgradeTower} = rules;
const {tickTowers, buildPath, waveComposition, WAVES} = towers;
const {canBuildAt} = mapmod;
const S = () => state.S;

describe('режим «Оборона башен»', () => {
 test('путь врага строится от вражего штаба к нашему', async () => {
  await newGame('normal', 'classic', 'towers');
  const p = buildPath();
  assert.ok(p && p.length > 4, 'путь должен быть длинным');
  const h0 = S().hq[0], h1 = S().hq[1];
  assert.equal(p[0].x, h1.x); assert.equal(p[0].y, h1.y);
  assert.equal(p[p.length - 1].x, h0.x); assert.equal(p[p.length - 1].y, h0.y);
 });

 test('волна растёт по составу и силе', () => {
  const w1 = waveComposition(1), w5 = waveComposition(5);
  assert.ok(w5.length > w1.length, 'поздние волны должны быть больше');
  assert.ok(w5.includes('boss'), 'каждая 5-я волна — с боссом');
 });

 test('башни убивают врагов, волна зачищается, золото растёт', async () => {
  await newGame('normal', 'classic', 'towers');
  const p = buildPath();
  const spots = [];
  for (let i = 1; i < p.length - 1 && spots.length < 5; i++) {
   const c = p[i];
   for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = c.x + dx, y = c.y + dy;
    if (canBuildAt(x, y)) { spots.push({ x, y }); break; }
   }
  }
  assert.ok(spots.length >= 3, 'нужно место под башни');
  S().gold[0] = 2000;
  let placed = 0;
  for (const sp of spots) {
   buy('T:archer');
   handleClick(sp.x, sp.y);
   if (S().towers.length > placed) placed = S().towers.length;
  }
  assert.ok(placed >= 3, 'башни должны стоять (' + placed + ')');
  await endTurn();
  assert.equal(S().wave.n, 1);
  assert.ok(S().wave.enemies.length > 0, 'враги должны появиться');
  const goldBefore = S().gold[0];
  for (let i = 0; i < 3000 && S().wave.active; i++) tickTowers(1 / 20);
  assert.equal(S().wave.active, false, 'волна должна быть отбита');
  assert.ok(S().gold[0] > goldBefore, 'за убийства капают монеты');
  assert.ok(S().hq[0].hp > 0, 'штаб должен выстоять');
 });

 test('прокачка башни тратит золото и усиливает урон', async () => {
  await newGame('normal', 'classic', 'towers');
  S().gold[0] = 1000;
  buy('T:archer');
  let cell = null;
  for (let y = 0; y < 10 && !cell; y++) for (let x = 0; x < 14; x++)
   if (canBuildAt(x, y)) { cell = { x, y }; break; }
  assert.ok(cell, 'нужна свободная клетка');
  handleClick(cell.x, cell.y);
  const tw = S().towers[0];
  assert.ok(tw, 'башня должна построиться');
  const goldBefore = S().gold[0];
  playerUpgradeTower(tw);
  assert.equal(tw.lvl, 2, 'уровень должен вырасти');
  assert.ok(S().gold[0] < goldBefore, 'монеты должны списаться');
 });

 test('враг, дошедший до штаба, отнимает HP', async () => {
  await newGame('normal', 'classic', 'towers');
  await endTurn();
  const hpBefore = S().hq[0].hp;
  S().towers.length = 0;
  for (let i = 0; i < 6000 && S().hq[0].hp === hpBefore; i++) tickTowers(1 / 20);
  assert.ok(S().hq[0].hp < hpBefore, 'штаб должен получить урон');
 });
});
