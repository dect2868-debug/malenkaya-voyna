/* Карты: генерация поля и проверка корректности. Модуль чистый — без DOM,
   поэтому карты можно проверять в тестах (node --test). */
import {MAPS,COLS,ROWS,DIRS,HQ_HP} from './data.js';

export function buildMap(mapId){
 const rows=(MAPS[mapId]||MAPS.classic).rows;
 const m=[];
 for(let y=0;y<ROWS;y++){const row=[];
  for(let x=0;x<COLS;x++){const ch=rows[y][x];let t='plain',owner=null;
   if(ch==='F')t='forest';else if(ch==='M')t='mountain';else if(ch==='V')t='village';
   else if(ch==='X')t='barricade';else if(ch==='W')t='water';
   else if(ch==='B'){t='hq';owner=0;}else if(ch==='H'){t='hq';owner=1;}
   row.push({t,owner,hp:t==='hq'?HQ_HP:t==='barricade'?60:0,maxHp:t==='hq'?HQ_HP:t==='barricade'?60:0});}
  m.push(row);}
 return m;
}

/* Проверка карты: ошибки (ломают игру) и предупреждения (вкусняшки). */
export function validateMap(mapId){
 const errors=[],warns=[];
 const def=MAPS[mapId];
 if(!def)return {ok:false,errors:['нет карты '+mapId],warns};
 def.rows.forEach((r,i)=>{if(r.length!==COLS)errors.push(`строка ${i}: ${r.length} символов вместо ${COLS}`);});
 if(def.rows.length!==ROWS)errors.push(`строк ${def.rows.length} вместо ${ROWS}`);
 const map=buildMap(mapId);
 const hq=[null,null];
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  const t=map[y][x];
  if(t.t==='hq'){
   if(hq[t.owner]!==null)errors.push(`два штаба стороны ${t.owner}`);
   hq[t.owner]={x,y};
  }
 }
 if(!hq[0])errors.push('нет штаба игрока');
 if(!hq[1])errors.push('нет штаба противника');
 if(errors.length)return {ok:false,errors,warns};
 const walk=(x,y)=>{
  if(x<0||y<0||x>=COLS||y>=ROWS)return false;
  const t=map[y][x].t;
  return t!=='mountain'&&t!=='water'&&t!=='barricade';
 };
 const bfs=from=>{
  const seen=new Set([from.x+','+from.y]),q=[[from.x,from.y]];
  while(q.length){
   const [x,y]=q.shift();
   for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){
    const nx=x+dx,ny=y+dy,k=nx+','+ny;
    if(seen.has(k)||!walk(nx,ny))continue;
    seen.add(k);q.push([nx,ny]);
   }
  }
  return seen;
 };
 const reach=bfs(hq[0]);
 if(!reach.has(hq[1].x+','+hq[1].y))errors.push('штабы не соединены проходимым путём');
 for(const side of[0,1]){
  const h=hq[side];let n=0;
  for(const[dx,dy]of DIRS){
   const x=h.x+dx,y=h.y+dy;
   if(!walk(x,y))continue;
   if(map[y][x].t==='forest')continue;
   n++;
  }
  if(n<2)errors.push(`у штаба стороны ${side} мало точек найма (${n})`);
  else if(n<3)warns.push(`у штаба стороны ${side} всего ${n} точки найма`);
 }
 for(const side of[0,1]){
  const h=hq[side];
  for(const[dx,dy]of DIRS){
   const x=h.x+dx,y=h.y+dy;
   if(x<0||y<0||x>=COLS||y>=ROWS)continue;
   if(map[y][x].t==='forest')warns.push(`лес вплотную к штабу ${side}`);
  }
 }
 let vil=0,forest=0,water=0;
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  if(map[y][x].t==='village')vil++;
  if(map[y][x].t==='forest')forest++;
  if(map[y][x].t==='water')water++;
 }
 if(vil<3)errors.push(`деревень ${vil} — слишком мало для экономики`);
 if(vil>6)warns.push(`деревень ${vil} — рынок станет слишком сильным`);
 const dist=Math.max(Math.abs(hq[0].x-hq[1].x),Math.abs(hq[0].y-hq[1].y));
 if(dist<6)warns.push(`штабы слишком близко (${dist})`);
 return {ok:errors.length===0,errors,warns,villages:vil,forests:forest,water,dist};
}
