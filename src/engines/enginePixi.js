/* ============================================================
   2D-движок на PixiJS (WebGL) — альтернатива Three.js и canvas.
   Погода, цветокоррекция по карте, свечение и мягкие тени.
   ============================================================ */
import * as PIXI from '../../vendor/pixi.min.mjs';
import {MAPS,TYPES,SIDES,BUILDS} from '../core/data.js';
import {S,popups,prunePopups,setHover,hover} from '../core/state.js';
import {hash,inB} from '../core/util.js';
import {texTile} from '../core/textures.js';
import {canBuildAt,tile,spawnTiles} from '../core/map.js';
import {handleClick,actionTargets,cancelMode} from '../core/rules.js';
import {updateInfo} from '../core/ui.js';
import {tickTowers,enemyPos,TOWERS} from '../core/towers.js';

const CW = 64, COLS = 14, ROWS = 10, VW = 896, VH = 640;

/* ---------- атмосфера по картам ---------- */
const ATMO = {
 classic: { grade: 0x1a3a24, gradeA: .10, weather: 'leaves', wcol: 0x9be36a, wcount: 46, fog: 0x0d1622, light: 0xfff0d6 },
 river: { grade: 0x14385c, gradeA: .13, weather: 'rain', wcol: 0x9fd0ff, wcount: 90, fog: 0x0a1626, light: 0xdfe9ff },
 islands: { grade: 0x0d4a5c, gradeA: .12, weather: 'spark', wcol: 0xbdf0ff, wcount: 40, fog: 0x08161f, light: 0xe8fbff },
 arena: { grade: 0x5a3a12, gradeA: .12, weather: 'dust', wcol: 0xd9b98a, wcount: 70, fog: 0x1a1410, light: 0xffd9a0 },
 artillery: { grade: 0x3a1c0c, gradeA: .14, weather: 'embers', wcol: 0xff9a3c, wcount: 54, fog: 0x160d08, light: 0xffc08a },
 pass: { grade: 0x1e2f4a, gradeA: .12, weather: 'wind', wcol: 0xcfe4ff, wcount: 40, fog: 0x0b1220, light: 0xe4f0ff },
 fortress: { grade: 0x241c34, gradeA: .15, weather: 'smoke', wcol: 0x9aa4b8, wcount: 42, fog: 0x0d0a14, light: 0xdfe6ff },
 valley: { grade: 0x1a3a2a, gradeA: .10, weather: 'leaves', wcol: 0x9be36a, wcount: 50, fog: 0x16241c, light: 0xfff2d0 },
 labyrinth: { grade: 0x3a352c, gradeA: .13, weather: 'dust', wcol: 0xd9c9a8, wcount: 60, fog: 0x14120f, light: 0xffe6c0 },
 village: { grade: 0x101c3e, gradeA: .22, weather: 'flies', wcol: 0xffe08a, wcount: 34, fog: 0x060a18, light: 0xffd9a0 }
};

let app = null, root = null;
let L = {};                       /* слои */
let unitG = null, propG = null, overG = null, fxG = null, gradeG = null, vignette = null;
let weatherSprites = [], weatherBox = null;
let started = false;
let towerG = null, foeG = null;

export function available() {
 try {
  const c = document.createElement('canvas');
  return !!(c.getContext('webgl2') || c.getContext('webgl'));
 } catch (e) { return false; }
}

/* ---------- текстуры частиц ---------- */
function particleTexture(kind, color) {
 const c = document.createElement('canvas');
 c.width = c.height = 32;
 const g = c.getContext('2d');
 const hex = '#' + color.toString(16).padStart(6, '0');
 if (kind === 'rain') {
  g.strokeStyle = hex; g.lineWidth = 2; g.globalAlpha = .8;
  g.beginPath(); g.moveTo(16, 2); g.lineTo(16, 28); g.stroke();
 } else if (kind === 'leaf') {
  g.fillStyle = hex; g.globalAlpha = .85;
  g.beginPath(); g.ellipse(16, 16, 9, 5, .6, 0, 7); g.fill();
 } else if (kind === 'streak') {
  g.strokeStyle = hex; g.lineWidth = 2.5; g.globalAlpha = .5;
  g.beginPath(); g.moveTo(0, 16); g.lineTo(30, 16); g.stroke();
 } else {
  const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  gr.addColorStop(0, hex); gr.addColorStop(.45, hex + '88'); gr.addColorStop(1, hex + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
 }
 return PIXI.Texture.from(c);
}

/* ---------- земля ---------- */
function buildGroundCanvas() {
 const c = document.createElement('canvas');
 c.width = VW; c.height = VH;
 const g = c.getContext('2d');
 if (!S || !S.map) { g.fillStyle = '#0b1220'; g.fillRect(0, 0, VW, VH); return c; }
 for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
  g.save(); g.translate(x * CW, y * CW);
  const h = [hash(x, y), hash(x + 41, y + 13), hash(x * 5 + 3, y * 7 + 29), hash(x * 11 + 7, y * 3 + 5)];
  texTile(g, x, y, S.map[y][x], h);
  g.restore();
 }
 return c;
}

/* ---------- объекты поля (рисуем векторно) ---------- */
function drawProps() {
 const g = propG;
 g.clear();
 if (!S || !S.map) return;
 for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
  const t = S.map[y][x];
  const px = x * CW, py = y * CW;
  const h = hash(x, y);
  if (t.t === 'forest') {
   const spots = [[0.22, 0.2, 1], [-0.24, -0.06, 0.8], [0.02, -0.28, 0.92]];
   for (const [sx, sy, sc] of spots) {
    const tx = px + 32 + sx * 40, ty = py + 32 + sy * 40;
    const r = 11 * sc;
    g.ellipse(tx + 2, ty + 12, r * .9, r * .35).fill({ color: 0x000000, alpha: .28 });
    g.rect(tx - 2, ty - 2, 4, 10).fill(0x6b4423);
    g.circle(tx, ty - 8, r * .75).fill(0x1c5f31);
    g.circle(tx - r * .4, ty - 12, r * .55).fill(0x2c8a45);
    g.circle(tx + r * .35, ty - 13, r * .5).fill(0x2f9450);
   }
  } else if (t.t === 'mountain') {
   const mx = px + 32 + (h - .5) * 10;
   g.ellipse(mx, py + 52, 22, 7).fill({ color: 0x000000, alpha: .3 });
   g.poly([mx - 24, py + 50, mx, py + 10, mx + 24, py + 50]).fill(0x8b95a1);
   g.poly([mx, py + 10, mx + 24, py + 50, mx + 6, py + 50]).fill({ color: 0x000000, alpha: .22 });
   g.poly([mx - 7, py + 14, mx + 1, py + 30, mx - 1, py + 28]).fill(0xf1f5f9);
  } else if (t.t === 'village') {
   g.ellipse(px + 32, py + 52, 25, 7).fill({ color: 0x000000, alpha: .25 });
   g.rect(px + 8, py + 24, 26, 20).fill(0xf2e7c6);
   g.poly([px + 4, py + 24, px + 21, py + 10, px + 38, py + 24]).fill(0xb5472f);
   g.rect(px + 36, py + 34, 16, 12).fill(0xa9713f);
   g.poly([px + 34, py + 34, px + 44, py + 27, px + 54, py + 34]).fill(0x7c4a1e);
   g.rect(px + 8, py + 46, 44, 3).fill({ color: 0x8b5a2b, alpha: .9 });
   const fc = t.owner == null ? 0x9ca3af : SIDES[t.owner].color;
   g.rect(px + 46, py + 8, 2, 20).fill(0x374151);
   g.poly([px + 48, py + 9, px + 60, py + 12, px + 48, py + 16]).fill(fc);
  } else if (t.t === 'hq') {
   g.ellipse(px + 32, py + 54, 28, 8).fill({ color: 0x000000, alpha: .32 });
   g.rect(px + 12, py + 28, 40, 26).fill(0xa8b3c0);
   g.rect(px + 18, py + 18, 28, 12).fill(0xc0cad6);
   for (let i = 0; i < 4; i++) g.rect(px + 20 + i * 8, py + 14, 6, 6).fill(0xb3bdc9);
   for (const [tx, ty] of [[10, 26], [46, 26], [10, 42], [46, 42]]) {
    g.rect(px + tx, py + ty, 10, 20).fill(0xb3bdc9);
    g.poly([px + tx - 2, py + ty, px + tx + 5, py + ty - 8, px + tx + 12, py + ty]).fill(0x4a5563);
   }
   g.rect(px + 27, py + 40, 11, 14).fill(0x39414d);
   g.rect(px + 31, py + 6, 2, 14).fill(0x374151);
   g.poly([px + 33, py + 7, px + 46, py + 10, px + 33, py + 13]).fill(SIDES[t.owner].color);
  } else if (t.t === 'barricade') {
   for (let i = 0; i < 3; i++) {
    g.rect(px + 6, py + 28 + i * 10, 52 - i * 4, 8).fill(i % 2 ? 0x9a6a38 : 0xa9713f);
   }
   g.ellipse(px + 32, py + 54, 24, 6).fill({ color: 0x000000, alpha: .26 });
  } else if (t.t === 'plain' && h > .86) {
   for (let i = 0; i < 2; i++) {
    g.circle(px + 18 + i * 22 + h * 10, py + 26 + h * 22, 4 + h * 3).fill(0x8b8f96);
   }
  }
 }
}

/* ---------- погода ---------- */
function buildWeather() {
 weatherBox.removeChildren();
 weatherSprites = [];
 const a = (S && ATMO[S.mapId]) || ATMO.classic;
 const tex = particleTexture(a.weather === 'wind' ? 'streak' : a.weather, a.wcol);
 for (let i = 0; i < a.wcount; i++) {
  const sp = new PIXI.Sprite(tex);
  sp.anchor.set(.5);
  sp.x = Math.random() * VW;
  sp.y = Math.random() * VH;
  sp.alpha = .3 + Math.random() * .5;
  sp.blendMode = (a.weather === 'embers' || a.weather === 'flies' || a.weather === 'spark') ? 'add' : 'normal';
  const sc = a.weather === 'rain' ? .9 : a.weather === 'leaf' ? 1.1 : .8;
  sp.scale.set(sc);
  weatherBox.addChild(sp);
  weatherSprites.push({ sp, vx: (Math.random() - .5) * .6, vy: .3 + Math.random() * .9, rot: (Math.random() - .5) * .12 });
 }
}

/* ---------- атмосферные эффекты ---------- */
function applyAtmosphere() {
 const a = (S && ATMO[S.mapId]) || ATMO.classic;
 gradeG.clear();
 gradeG.rect(0, 0, VW, VH).fill({ color: a.grade, alpha: a.gradeA });
 vignette.alpha = (S && S.mapId === 'village') ? .55 : .38;
 vignette.tint = a.fog;
}

/* ---------- юниты ---------- */
function drawUnit(u, g) {
 const cx = u.px + 32, cy = u.py + 32;
 const col = SIDES[u.side].color, lite = SIDES[u.side].light;
 const bob = Math.sin(performance.now() / 400 + u.id) * 1.5;
 g.clear();
 g.ellipse(cx + 3, cy + 13, 15, 5.5).fill({ color: 0x000000, alpha: .34 });
 const r = 15;
 g.circle(cx, cy + bob, r + 3).fill({ color: 0x0b1220, alpha: .55 });
 g.circle(cx, cy + bob, r).fill(col);
 g.circle(cx - 4, cy - 5 + bob, r * .45).fill({ color: lite, alpha: .55 });
 if (u.type === 'healer') { g.circle(cx, cy - 4 + bob, 6).fill(0xf6c9a0); g.rect(cx - 1.5, cy - 16 + bob, 3, 14).fill(0x8a5a2b); g.circle(cx, cy - 18 + bob, 4).fill(0x4ade80); }
 else if (u.type === 'mage') { g.circle(cx, cy - 4 + bob, 6).fill(0xf6c9a0); g.poly([cx - 10, cy - 8 + bob, cx, cy - 26 + bob, cx + 10, cy - 8 + bob]).fill(col); }
 else if (u.type === 'knight') { g.circle(cx, cy - 4 + bob, 7).fill(0xdbe3ec); g.rect(cx - 6, cy - 5 + bob, 12, 3).fill(0x111827); }
 else { g.circle(cx, cy - 4 + bob, 6).fill(0xf6c9a0); }
 if (u.type === 'warrior') { g.rect(cx + 10, cy - 12 + bob, 3, 18).fill(0xd7dee8); g.circle(cx - 11, cy + bob, 6).fill(lite); }
 if (u.type === 'archer') { g.arc(cx + 12, cy + bob, 10, -1.1, 1.1).stroke({ width: 2.4, color: 0x8a5a2b }); }
 if (u.type === 'ballista') { g.rect(cx - 9, cy + 2 + bob, 18, 6).fill(0x7c4a1e); g.rect(cx - 1, cy - 12 + bob, 2, 16).fill(0xd7dee8); }
 if (u.acted) g.circle(cx, cy + bob, r + 3).stroke({ width: 2, color: 0xffffff, alpha: .35 });
 /* полоска HP */
 const w = 30, bx = cx - w / 2, by = cy + 20;
 g.rect(bx - 1, by - 1, w + 2, 6).fill({ color: 0x000000, alpha: .65 });
 const rr = Math.max(0, u.hp / u.maxHp);
 g.rect(bx, by, w * rr, 4).fill(rr > .6 ? 0x22c55e : rr > .3 ? 0xeab308 : 0xef4444);
 if (u.lvl > 1) {
  g.circle(bx - 7, by + 2, 6).fill(0x1f2937);
  g.circle(bx - 7, by + 2, 5).fill(u.lvl >= 3 ? 0xf59e0b : 0xfbbf24);
  /* золотая аура вокруг прокачанного бойца */
  g.ellipse(cx, cy + 14, 18, 6.5).stroke({ width: 2, color: 0xfbbf24, alpha: .85 });
  if (u.lvl >= 3) {
   g.poly([cx, cy - 30, cx - 5, cy - 37, cx + 5, cy - 37]).fill(0xfbbf24);
   g.circle(cx, cy + bob, r + 7).stroke({ width: 2, color: 0xf59e0b, alpha: .55 });
  }
 }
 if (u === S.sel) {
  g.ellipse(cx, cy + 16, 17, 6).stroke({ width: 2, color: 0xffffff, alpha: .9 });
  g.poly([cx, cy - 26, cx - 5, cy - 33, cx + 5, cy - 33]).fill(0xffffff);
 }
}

/* ---------- сборка сцены ---------- */
function buildScene() {
 root = new PIXI.Container();
 app.stage.addChild(root);
 L.ground = new PIXI.Container();
 L.props = new PIXI.Container();
 L.over = new PIXI.Container();
 L.units = new PIXI.Container();
 L.fx = new PIXI.Container();
 L.weather = new PIXI.Container();
 L.grade = new PIXI.Container();
 root.addChild(L.ground, L.props, L.over, L.units, L.fx, L.weather, L.grade);

 const groundSprite = new PIXI.Sprite(PIXI.Texture.from(buildGroundCanvas()));
 L.ground.addChild(groundSprite);

 propG = new PIXI.Graphics(); L.props.addChild(propG);
 overG = new PIXI.Graphics(); L.over.addChild(overG);
 unitG = new PIXI.Graphics(); L.units.addChild(unitG);
 fxG = new PIXI.Graphics(); L.fx.addChild(fxG);
 weatherBox = new PIXI.Container(); L.weather.addChild(weatherBox);
 gradeG = new PIXI.Graphics(); L.grade.addChild(gradeG);

 const vig = document.createElement('canvas');
 vig.width = vig.height = 256;
 const vg = vig.getContext('2d');
 const gr = vg.createRadialGradient(128, 128, 40, 128, 128, 128);
 gr.addColorStop(0, 'rgba(0,0,0,0)');
 gr.addColorStop(1, 'rgba(2,6,16,.85)');
 vg.fillStyle = gr; vg.fillRect(0, 0, 256, 256);
 vignette = new PIXI.Sprite(PIXI.Texture.from(vig));
 vignette.width = VW; vignette.height = VH;
 L.grade.addChild(vignette);

 drawProps();
 buildWeather();
 applyAtmosphere();
}

/* ---------- перерисовка ---------- */
export function rebuild() {
 if (!app) return;
 L.ground.removeChildren();
 const sp = new PIXI.Sprite(PIXI.Texture.from(buildGroundCanvas()));
 L.ground.addChild(sp);
 drawProps();
 buildWeather();
 applyAtmosphere();
}

function drawOverlays() {
 overG.clear();
 if (!S) return;
 const cell = (x, y, color, alpha) => {
  overG.rect(x * CW + 2, y * CW + 2, CW - 4, CW - 4).fill({ color, alpha });
  overG.rect(x * CW + 2, y * CW + 2, CW - 4, CW - 4).stroke({ width: 2, color, alpha: alpha + .25 });
 };
 if (S.spawn) {
  for (const t of spawnTilesSafe()) cell(t.x, t.y, 0x3b82f6, .35);
 } else if (S.build) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (canBuildAt(x, y)) cell(x, y, 0x22c55e, .32);
 } else if (S.sel && !S.sel.acted && !S.sel.dead && S.turn === 0) {
  if (!S.sel.moved && S.reach) for (const k of S.reach.keys()) { const p = k.split(','); cell(+p[0], +p[1], 0xffffff, .16); }
  for (const t of actionTargets(S.sel, S.sel.x, S.sel.y)) cell(t.x, t.y, t.side === 0 ? 0x34d399 : 0xef4444, .42);
 }
 if (hover && inB(hover.x, hover.y)) {
  overG.rect(hover.x * CW + 1, hover.y * CW + 1, CW - 2, CW - 2).stroke({ width: 2, color: 0xffffff, alpha: .8 });
 }
}

function spawnTilesSafe() {
 try { return spawnTiles(0); } catch (e) { return []; }
}

/* ---------- всплывашки ---------- */
const popNodes = new Map();
function syncPopups() {
 const now = performance.now();
 prunePopups(now);
 const alive = new Set();
 for (const p of popups) {
  alive.add(p);
  let n = popNodes.get(p);
  if (!n) {
   n = new PIXI.Text({ text: p.text, style: { fontFamily: 'Segoe UI', fontSize: 17, fontWeight: 'bold', fill: p.color, stroke: { color: 0x000000, width: 4 } } });
   n.anchor.set(.5);
   L.fx.addChild(n);
   popNodes.set(p, n);
  }
  const k = (now - p.t0) / p.dur;
  n.x = p.x * CW + 32; n.y = p.y * CW + 20 - k * 26;
  n.alpha = Math.max(0, 1 - k);
 }
 for (const [p, n] of popNodes) if (!alive.has(p)) { n.destroy(); popNodes.delete(p); }
}

/* ---------- кадр ---------- */
function tick() {

 if (S && S.mode === 'towers') {
  const now = performance.now();
  const dt = Math.min(.05, (now - (tick._lt || now)) / 1000); tick._lt = now;
  tickTowers(dt);
  if (!towerG) { towerG = new PIXI.Graphics(); foeG = new PIXI.Graphics(); L.fx.addChild(towerG); L.fx.addChild(foeG); }
  towerG.clear(); foeG.clear();
  for (const tw of S.towers) {
   const x = tw.x * CW + CW / 2, y = tw.y * CW + CW / 2;
   towerG.ellipse(x, y + 14, 20, 8).fill(0x4b5563);
   towerG.rect(x - 9, y - 16, 18, 26).fill(0x7c8794);
   towerG.rect(x - 3, y - 18, 6, 20).fill(0x1f2937);
   if (tw.lvl > 1) towerG.ellipse(x, y + 14, 20, 8).stroke({ width: 2, color: 0xfbbf24 });
  }
  if (S.wave) for (const e of S.wave.enemies) {
   const p = enemyPos(e), x = p.x * CW + CW / 2, y = p.y * CW + CW / 2;
   foeG.circle(x, y - 14, 11).fill(e.color);
   foeG.rect(x - 15, y - 30, 30, 5).fill({ color: 0x0b1220, alpha: .8 });
   foeG.rect(x - 15, y - 30, 30 * Math.max(0, e.hp / e.maxHp), 5).fill(e.hp / e.maxHp > .5 ? 0x22c55e : 0xef4444);
  }
 } const t = performance.now();
 if (S) {
  drawOverlays();
  unitG.clear();
  for (const u of S.units) drawUnit(u, unitG);
  syncPopups();
 }
 for (const w of weatherSprites) {
  const sp = w.sp;
  sp.x += w.vx; sp.y += w.vy;
  sp.rotation += w.rot;
  const a = ATMO[S && S.mapId] || ATMO.classic;
  if (a.weather === 'rain') { if (sp.y > VH) { sp.y = -8; sp.x = Math.random() * VW; } }
  else if (a.weather === 'embers') { if (sp.y < -6) { sp.y = VH + 6; sp.x = Math.random() * VW; } }
  else if (a.weather === 'flies') { sp.x += Math.sin(t / 700 + w.vx * 9) * .6; if (sp.x < 0) sp.x = VW; if (sp.x > VW) sp.x = 0; }
  else if (a.weather === 'wind') { if (sp.x > VW) sp.x = -10; }
  else { if (sp.y > VH + 6) { sp.y = -6; sp.x = Math.random() * VW; } }
 }
}

/* ---------- ввод ---------- */
function bindInput() {
 const cv = app.canvas;
 const toCell = e => {
  const r = cv.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * VW;
  const y = (e.clientY - r.top) / r.height * VH;
  return { x: Math.floor(x / CW), y: Math.floor(y / CW) };
 };
 cv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const c = toCell(e);
  if (!inB(c.x, c.y)) return;
  setHover(c);
  handleClick(c.x, c.y);
  updateInfo();
 });
 cv.addEventListener('pointermove', e => {
  const c = toCell(e);
  if (!inB(c.x, c.y)) { if (hover) { setHover(null); updateInfo(); } return; }
  const ch = !hover || hover.x !== c.x || hover.y !== c.y;
  setHover(c);
  if (ch) updateInfo();
 });
 cv.addEventListener('pointerleave', () => { setHover(null); updateInfo(); });
 cv.addEventListener('contextmenu', e => { e.preventDefault(); cancelMode(); });
}

/* ---------- старт ---------- */
export async function start() {
 if (started) return;
 started = true;
 const wrap = document.getElementById('boardWrap');
 const cv = document.createElement('canvas');
 cv.id = 'cv3';
 wrap.insertBefore(cv, wrap.firstChild);
 document.body.classList.add('eng3d');       /* 2D-оверлей скрываем */
 app = new PIXI.Application();
 await app.init({ width: VW, height: VH, background: 0x0b1220, antialias: true, canvas: cv, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true });
 buildScene();
 bindInput();
 app.ticker.add(tick);
}
