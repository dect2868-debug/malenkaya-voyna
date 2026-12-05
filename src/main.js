/* Точка входа: выбираем движок и поднимаем интерфейс. */
import {S,muted,engine,resetIds} from './core/state.js';
import {$} from './core/util.js';
import {buildShop,buildBShop,showMenu,bindHotkeys} from './core/ui.js';
import * as rules from './core/rules.js';
import * as map from './core/map.js';
import * as state from './core/state.js';
import * as engine2d from './engines/engine2d.js';
import * as engine3d from './engines/engine3d.js';

const params=new URLSearchParams(location.search);
const want2d=params.get('engine')==='2d';
const use3d=!want2d&&engine3d.available();
const active=use3d?engine3d:engine2d;

/* движок сообщает правилам, когда нужно перерисовать землю */
engine.terrain=use3d?()=>engine3d.rebuild():()=>engine2d.drawTerrain();

buildShop();
buildBShop();
bindHotkeys();
$('sndBtn').textContent=muted?'🔇':'🔊';
if(muted)$('sndBtn').classList.add('off');
showMenu();
active.start();
/* отладочный доступ к модулям (используется в тестах) */
window.MW={rules,map,state,ui:null,engine:use3d?engine3d:engine2d};
if(!use3d&&!want2d){
 /* WebGL недоступен — предлагаем 2D (он уже активен) */
 const foot=$('mFoot');
 if(foot&&!document.getElementById('mEngineBtn')){
  const b=document.createElement('button');
  b.id='mEngineBtn';
  b.textContent='🖥 3D-движок недоступен (нет WebGL)';
  b.disabled=true;
  b.style.cssText='margin-top:8px;padding:8px 12px;border:1px solid #2d3d5f;border-radius:10px;background:#101a2c;color:#6b7280;font-family:inherit;font-weight:700;font-size:12px';
  foot.parentNode.insertBefore(b,foot);
 }
}
