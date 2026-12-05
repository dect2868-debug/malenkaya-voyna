/* Карта: генерация, проходимость, точки найма и захват деревень. */
import {COLS,ROWS,HQ_HP,MAPS,CELL,TYPES,DIRS,SIDES} from './data.js';
import {buildMap,validateMap} from './maps.js';
export {buildMap,validateMap};
import {S,nextId,engine} from './state.js';
import {inB,cheb} from './util.js';
export function unitAt(x,y){return S.units.find(u=>!u.dead&&u.x===x&&u.y===y)||null;}
export function tile(x,y){return S.map[y][x];}
export function buildAt(x,y){return S.builds.find(b=>b.x===x&&b.y===y)||null;}
export function canBuildAt(x,y){
 if(!inB(x,y))return false;
 const t=tile(x,y);
 return t.t==='plain'&&!unitAt(x,y)&&!buildAt(x,y)&&cheb(x,y,S.hq[0].x,S.hq[0].y)<=5;
}
export function barrTarget(x,y,side){
 const t=tile(x,y);
 return{isBarr:true,x,y,side,maxHp:t.maxHp,
  get hp(){return tile(this.x,this.y).hp;},
  set hp(v){tile(this.x,this.y).hp=v;}};
}
/* ===== СОСТОЯНИЕ ===== */
export function findHq(side){for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){const t=S.map[y][x];if(t.t==='hq'&&t.owner===side)return{x,y};}return null;}
export function spawnUnit(type,side,x,y){
 const d=TYPES[type];
 const u={type,side,x,y,px:x*CELL,py:y*CELL,ox:0,oy:0,hp:d.hp,maxHp:d.hp,lvl:1,atk:d.atk,heal:d.heal||0,move:d.move,moved:false,acted:false,dead:false,id:nextId()};
 S.units.push(u);return u;
}
export function spawnTiles(side){
 const h=S.hq[side],out=[],alt=[];
 for(const[dx,dy]of DIRS){const x=h.x+dx,y=h.y+dy;
  if(!inB(x,y))continue;
  const t=tile(x,y).t;
  if(t==='mountain'||t==='water'||t==='hq'||t==='barricade')continue;
  if(unitAt(x,y)||buildAt(x,y))continue;
  if(t==='forest')alt.push({x,y});          /* в лесу — только если больше некуда */
  else out.push({x,y});}
 out.sort((a,b)=>(tile(a.x,a.y).t==='village'?1:0)-(tile(b.x,b.y).t==='village'?1:0));
 return out.length?out:alt;
}
