/* ============================================================
   РЕЖИМ «ОБОРОНА БАШЕН» — по образцу Tower Defense Simulator:
   волны врагов идут по пути к штабу, башни стреляют сами,
   монеты капают за убийства, башни прокачиваются.
   ============================================================ */
import {COLS,ROWS,DIRS} from './data.js';
import {S,nextId,addPopup} from './state.js';
import {cheb,inB,key} from './util.js';
import {tile} from './map.js';
import {win} from './rules.js';

export const TOWERS={
 archer:{name:'Стрелок',icon:'🏹',cost:100,damage:14,range:2.3,rate:.75,desc:'Быстрые одиночные выстрелы'},
 slow:{name:'Замедлитель',icon:'🌀',cost:150,damage:7,range:2.5,rate:1.0,slow:.55,desc:'Замедляет врагов на 55%'},
 stun:{name:'Оглушатель',icon:'⚡',cost:190,damage:9,range:2.2,rate:1.3,stun:.9,desc:'Оглушает врагов на секунду'},
 splash:{name:'Артиллерия',icon:'💥',cost:240,damage:30,range:2.8,rate:1.7,splash:1.2,desc:'Взрыв по площади'},
 heavy:{name:'Бомбардир',icon:'🎯',cost:320,damage:70,range:3.6,rate:2.6,desc:'Мощный выстрел по дальней цели'}
};
export const FOES={
 scout:{name:'Разведчик',hp:42,speed:1.55,reward:9,color:0x6ee7b7},
 runner:{name:'Скоростник',hp:30,speed:2.35,reward:11,color:0xfcd34d},
 tank:{name:'Танк',hp:150,speed:.85,reward:24,color:0x94a3b8},
 boss:{name:'Босс',hp:620,speed:.65,reward:95,color:0xf87171}
};
export const WAVES=15;

/* ---------- характеристики башни с учётом уровня ---------- */
export function towerStats(t){
 const d=TOWERS[t.type],m=1+.45*(t.lvl-1);
 return {damage:Math.round(d.damage*m),range:d.range+.18*(t.lvl-1),rate:d.rate*(1-.06*(t.lvl-1))};
}
export function towerCost(type){return TOWERS[type].cost;}
export function towerUpgradeCost(t){return Math.round(TOWERS[t.type].cost*.75*t.lvl);}
export function towerMaxLvl(){return 5;}

/* ---------- путь врагов: от вражего штаба к нашему ---------- */
export function buildPath(){
 const a=S.hq[1],b=S.hq[0];
 const prev=new Map(),q=[[a.x,a.y]];
 prev.set(key(a.x,a.y),null);
 let found=false;
 while(q.length){
  const [x,y]=q.shift();
  if(x===b.x&&y===b.y){found=true;break;}
  for(const[dx,dy]of DIRS){
   const nx=x+dx,ny=y+dy,k=key(nx,ny);
   if(nx<0||ny<0||nx>=COLS||ny>=ROWS||prev.has(k))continue;
   const t=tile(nx,ny);
   const isTarget=(nx===b.x&&ny===b.y);
   if(!isTarget&&(t.t==='mountain'||t.t==='water'||t.t==='hq'||t.t==='barricade'))continue;
   prev.set(k,[x,y]);
   q.push([nx,ny]);
  }
 }
 if(!found)return null;
 const path=[];
 let cur=[b.x,b.y];
 while(cur){
  path.unshift({x:cur[0],y:cur[1]});
  const p=prev.get(key(cur[0],cur[1]));
  if(!p)break;
  cur=p;
 }
 return path;
}
export function pathLength(path){
 let len=0;
 for(let i=1;i<path.length;i++)len+=Math.hypot(path[i].x-path[i-1].x,path[i].y-path[i-1].y);
 return len;
}

/* ---------- волны ---------- */
export function waveComposition(n){
 const list=[];
 const count=3+Math.round(n*1.4);
 for(let i=0;i<count;i++){
  let type='scout';
  if(n>=2&&i%3===0)type='runner';
  if(n>=4&&i%5===0)type='tank';
  list.push(type);
 }
 if(n%5===0)list.push('boss');
 return list;
}
export function startWave(){
 if(!S.wave)S.wave={n:0,active:false,enemies:[],path:buildPath()};
 const w=S.wave;
 if(w.active||!w.path)return false;
 w.n++;
 w.active=true;
 w.enemies=[];
 const hpMul=1+(w.n-1)*.3;
 for(const type of waveComposition(w.n)){
  const d=FOES[type];
  w.enemies.push({
   id:nextId(),type,hp:Math.round(d.hp*hpMul),maxHp:Math.round(d.hp*hpMul),
   speed:d.speed,reward:d.reward,color:d.color,t:0,slow:0,stun:0
  });
 }
 return true;
}
export function waveDone(){return S.wave&&!S.wave.active&&S.wave.enemies.length===0;}

/* ---------- бой: движение врагов и автострельба башен ---------- */
export function tickTowers(dt){
 const w=S.wave;
 if(!w||!w.active)return;
 const len=pathLength(w.path);
 /* враги идут по пути */
 for(const e of w.enemies){
  if(e.hp<=0)continue;
  if(e.stun>0){e.stun-=dt;continue;}
  e.t+=e.speed*(e.slow>0?.45:1)*dt;
  if(e.t>=len){
   e.t=len;
   e.hp=0;
   const hq=S.hq[0];
   if(hq){
    hq.hp=Math.max(0,hq.hp-Math.round(8+e.maxHp*.12));
    addPopup(hq.x,hq.y,'-'+Math.round(8+e.maxHp*.12),'#ef4444');
   }
  }
 }
 /* башни стреляют */
 for(const t of S.towers){
  t.cd=(t.cd||0)-dt;
  if(t.cd>0)continue;
  const st=towerStats(t);
  let target=null,best=1e9;
  for(const e of w.enemies){
   if(e.hp<=0)continue;
   const d=Math.hypot(e.x-t.x,e.y-t.y);
   if(d<=st.range&&e.t<best){best=e.t;target=e;}
  }
  if(!target)continue;
  t.cd=st.rate;
  const d=TOWERS[t.type];
  if(d.splash){
   for(const e of w.enemies){
    if(e.hp<=0)continue;
    if(Math.hypot(e.x-target.x,e.y-target.y)<=d.splash){
     e.hp-=st.damage;
     if(d.slow)e.slow=Math.max(e.slow,d.slow);
     if(d.stun)e.stun=Math.max(e.stun,d.stun);
    }
   }
  }else{
   target.hp-=st.damage;
   if(d.slow)target.slow=Math.max(target.slow,d.slow);
   if(d.stun)target.stun=Math.max(target.stun,d.stun);
  }
  addPopup(target.x,target.y,'-'+st.damage,'#ffffff');
 }
 /* убор убитых + награды */
 for(let i=w.enemies.length-1;i>=0;i--){
  const e=w.enemies[i];
  if(e.hp>0)continue;
  S.gold[0]+=e.reward;
  addPopup(e.x,e.y,'+'+e.reward+' 💰','#fbbf24');
  w.enemies.splice(i,1);
 }
 /* волна зачищена? */
 if(w.enemies.length===0&&w.active){
  w.active=false;
  const bonus=40+w.n*12;
  S.gold[0]+=bonus;
  addPopup(S.hq[0].x,S.hq[0].y,'Волна '+w.n+' ✅','#86efac');
  if(w.n>=WAVES&&S.hq[0].hp>0){w.win=true;win(0,'Все '+WAVES+' волн отбиты — победа!');}
 }
 /* штаб разрушен? */
 if(S.hq[0].hp<=0&&!w.win)win(1,'Штаб пал — враг прорвался!');
}
export function enemyPos(e){
 const w=S.wave;
 if(!w||!w.path)return {x:0,y:0};
 let d=e.t,acc=0;
 for(let i=1;i<w.path.length;i++){
  const a=w.path[i-1],b=w.path[i],seg=Math.hypot(b.x-a.x,b.y-a.y);
  if(acc+seg>=d){
   const k=seg?(d-acc)/seg:0;
   return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k};
  }
  acc+=seg;
 }
 const last=w.path[w.path.length-1];
 return {x:last.x,y:last.y};
}
