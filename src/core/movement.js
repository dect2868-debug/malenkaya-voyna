/* Движение и выбор целей — чистая логика без DOM (её можно тестировать). */
import {COLS,ROWS,TYPES} from './data.js';
import {S} from './state.js';
import {cheb,key} from './util.js';
import {unitAt,tile,buildAt,barrTarget} from './map.js';

/* Зона хода: шаг по прямой = 1 очко, по диагонали = 2, лес = +1.
   Ограничение по u.move не даёт юнитам носиться по всей карте. */
export function computeReach(u){
 const dist=new Map(),start=key(u.x,u.y);
 dist.set(start,{c:0,prev:null});
 const pq=[{x:u.x,y:u.y,c:0}];
 while(pq.length){
  pq.sort((a,b)=>a.c-b.c);
  const cur=pq.shift(),ck=key(cur.x,cur.y);
  if(dist.has(ck)&&dist.get(ck).c<cur.c)continue;
  for(const[dx,dy]of[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]){
   const nx=cur.x+dx,ny=cur.y+dy;
   if(nx<0||ny<0||nx>=COLS||ny>=ROWS)continue;
   const t=tile(nx,ny);
   if(t.t==='mountain'||t.t==='water'||t.t==='hq'||t.t==='barricade')continue;
   if(buildAt(nx,ny))continue;
   const occ=unitAt(nx,ny);
   if(occ&&occ!==u)continue;
   const nc=cur.c+(dx&&dy?2:1)+(t.t==='forest'?1:0);
   if(nc>u.move)continue;
   const nk=key(nx,ny);
   if(!dist.has(nk)||nc<dist.get(nk).c){dist.set(nk,{c:nc,prev:ck});pq.push({x:nx,y:ny,c:nc});}
  }
 }
 return dist;
}

/* Путь до клетки по дереву предков (для анимации шагами). */
export function pathTo(reach,x,y){
 const path=[];let k=key(x,y);
 let guard=0;
 while(k&&guard++<500){
  const node=reach.get(k);
  if(!node||node.prev===null)break;
  const p=k.split(',');
  path.push({x:+p[0],y:+p[1]});
  k=node.prev;
 }
 return path.reverse();
}

/* Все, кого можно атаковать/лечить из клетки fx,fy. */
export function actionTargets(u,fx,fy){
 const d=TYPES[u.type],res=[];
 for(const e of S.units){
  if(e.dead||e===u)continue;
  if(e.side!==u.side&&cheb(fx,fy,e.x,e.y)<=d.range)res.push(e);
  else if(e.side===u.side&&d.heal&&e.hp<e.maxHp&&cheb(fx,fy,e.x,e.y)<=2)res.push(e);
 }
 const hq=S.hq[1-u.side];
 if(hq&&hq.hp>0&&cheb(fx,fy,hq.x,hq.y)<=d.range)res.push(hq);
 for(const b of S.builds){
  if(b.side!==u.side&&cheb(fx,fy,b.x,b.y)<=d.range)res.push(b);
 }
 for(let yy=0;yy<ROWS;yy++)for(let xx=0;xx<COLS;xx++){
  const t=S.map[yy][xx];
  if(t.t==='barricade'&&t.hp>0&&cheb(fx,fy,xx,yy)<=d.range)res.push(barrTarget(xx,yy,1-u.side));
 }
 return res;
}
