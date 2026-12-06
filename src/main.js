/* Точка входа: выбираем движок и поднимаем интерфейс.
   Движки: three — 3D на Three.js, pixi — 2D на PixiJS (WebGL), canvas — 2D на canvas. */
import {muted,engine} from './core/state.js';
import {$} from './core/util.js';
import {buildShop,buildBShop,showMenu,bindHotkeys} from './core/ui.js';
import * as rules from './core/rules.js';
import * as map from './core/map.js';
import * as state from './core/state.js';
import * as ui from './core/ui.js';
import * as engine2d from './engines/engine2d.js';
import * as engine3d from './engines/engine3d.js';
import * as enginePixi from './engines/enginePixi.js';

const ENGINES = {three: engine3d, canvas: engine2d, pixi: enginePixi};

function readStore(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
export function saveEngine(k) {
 try { localStorage.setItem('mw_engine', k); } catch (e) {}
}

const params = new URLSearchParams(location.search);
let choice = params.get('engine') || readStore('mw_engine') || 'three';
if (!ENGINES[choice]) choice = 'three';
let active = ENGINES[choice];
if (active.available && !active.available()) {
 /* выбранный движок не поддерживается — мягкий откат */
 active = choice === 'canvas' ? engine3d : engine2d;
 choice = active === engine3d ? 'three' : 'canvas';
}

/* движок сообщает правилам, когда нужно перерисовать поле */
engine.terrain = active.rebuild || (() => {});

buildShop();
buildBShop();
bindHotkeys();
$('sndBtn').textContent = muted ? '🔇' : '🔊';
if (muted) $('sndBtn').classList.add('off');
showMenu();
active.start();

/* отладочный доступ к модулям (используется в тестах) */
window.MW = {rules, map, state, ui, engine: active, engineKey: choice};
