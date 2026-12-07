/* Правила: движение, бой, экономика, ходы и ИИ. */
import {BUILDS,CELL,COLS,DIFF,DIRS,HQ_HP,MAXLVL,MAPS,PRIORITY,ROWS,SIDES,TYPES,DEF,DEF_TURNS} from './data.js';
import {S,addPopup,engine,nextId,resetIds,setState,loadProgress,saveProgress} from './state.js';
import {cheb,inB,key,nm,sleep,tween,$} from './util.js';
import {spawnTiles,unitAt,tile,buildAt,canBuildAt,barrTarget,buildMap,findHq,spawnUnit} from './map.js';
import {computeReach,pathTo,actionTargets} from './movement.js';
export {computeReach,pathTo,actionTargets};
import {sound} from './audio.js';
import {TOWERS,towerCost,towerUpgradeCost,towerMaxLvl,towerStats,startWave,buildPath,WAVES,tickTowers} from './towers.js';
import {renderLog,updateHUD,updateInfo,buildShop} from './ui.js';
export function unitCount(side){return S.units.filter(u=>u.side===side&&!u.dead).length;}
/* разбивка дохода по источникам — показываем игроку честные цифры */
export function incomeBreakdown(side){
 const b={base:5,villages:0,farms:0,markets:0,sawmills:0,warehouses:0,mines:0,towers:0};
 let vill=0;
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){const t=S.map[y][x];if(t.t==='village'&&t.owner===side){b.villages+=2;vill++;}}
 b.base+=b.villages;
 for(const bl of S.builds){
  if(bl.side!==side)continue;
  if(bl.bType==='farm')b.farms+=4*bl.lvl;
  else if(bl.bType==='market')b.markets+=(2+vill)*bl.lvl;
  else if(bl.bType==='sawmill')b.sawmills+=2*vill*bl.lvl;
  else if(bl.bType==='warehouse')b.warehouses+=unitCount(side)*bl.lvl;
  else if(bl.bType==='mine')b.mines+=5*bl.lvl;
  else if(bl.bType==='tower')b.towers+=bl.lvl;
 }
 return b;
}
export function income(side){
 const b=incomeBreakdown(side);
 return b.base+b.farms+b.markets+b.sawmills+b.warehouses+b.mines+b.towers;
}
export function atkBonus(side){let n=0;for(const b of S.builds)if(b.side===side&&b.bType==='arsenal')n+=7*b.lvl;return n;}
export function countVillages(side){let n=0;for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){const t=S.map[y][x];if(t.t==='village'&&t.owner===side)n++;}return n;}
export function tdef(t){return t.isHQ?DEF.hq:t.isBarr?DEF.barricade:t.bType?DEF.building:DEF[tile(t.x,t.y).t];}
/* ===== УЛУЧШЕНИЕ ЮНИТОВ (как прокачка башен в Tower Defense) ===== */
export const upgMult=l=>1+.35*(l-1);
export function upgCost(u){return Math.round(TYPES[u.type].cost*.7*u.lvl);}
export function levelUp(u){
 const c=upgCost(u),old=u.maxHp;
 S.gold[u.side]-=c;u.lvl++;
 const m=upgMult(u.lvl);
 u.atk=Math.round(TYPES[u.type].atk*m);
 u.maxHp=Math.round(TYPES[u.type].hp*m);
 if(u.heal)u.heal=Math.round(TYPES[u.type].heal*m);
 u.hp=Math.min(u.maxHp,u.hp+(u.maxHp-old));
 return c;
}
export function canUpgradeTower(t){
 return !!t&&!!S&&S.turn===0&&!S.busy&&S.winner==null&&t.lvl<towerMaxLvl()&&S.gold[0]>=towerUpgradeCost(t);
}
export function playerUpgradeTower(t){
 if(!canUpgradeTower(t)){sound('error');return;}
 S.gold[0]-=towerUpgradeCost(t);
 t.lvl++;
 log(`${TOWERS[t.type].name} улучшена до ур. ${t.lvl} (−${towerUpgradeCost(t)} 💰)`,'#fde68a');
 sound('upg');addPopup(t.x,t.y,'★ Ур. '+t.lvl,'#fbbf24');
 updateHUD();updateInfo();
}
export function canPlayerUpgrade(u){
 return !!u&&!u.dead&&u.side===0&&S&&S.turn===0&&!S.busy&&S.winner==null&&u.lvl<MAXLVL&&S.gold[0]>=upgCost(u);
}
export function playerUpgrade(u){
 if(!canPlayerUpgrade(u)){
  if(S&&u&&u.side===0&&S.turn===0&&!S.busy&&u.lvl<MAXLVL&&S.gold[0]<upgCost(u)){
   sound('error');const g=$('goldText');g.classList.add('flash');setTimeout(()=>g.classList.remove('flash'),400);
  }
  return;
 }
 const c=levelUp(u);
 sound('upg');
 if(S.stats)S.stats.upg++;
 addPopup(u.x,u.y,'★ Ур. '+u.lvl,'#fbbf24');
 log(`${nm(u)} улучшен до ур. ${u.lvl} (−${c} 💰)`,'#fde68a');
 updateHUD();
}

export function calcDamage(att,tgt,mult=1){
 const def=tdef(tgt);
 const v=.85+Math.random()*.3;
 const atk=att.atk+(att.side!=null?atkBonus(att.side):0);
 return Math.max(1,Math.round(atk*mult*v*(1-def)));
}
export function avgDmg(u,tgt){
 return u.atk*(1-tdef(tgt));
}
export function dmgRange(att,tgt){
 const def=tdef(tgt);
 const b=att.atk;
 return[Math.max(1,Math.round(b*.85*(1-def))),Math.max(1,Math.round(b*1.15*(1-def)))];
}
export function log(t,c){S.log.push({t,c:c||'#9ca3af'});if(S.log.length>60)S.log.shift();renderLog();}
export async function killEntity(e){
 if(e.isHQ){win(e.side===1?0:1);return;}
 if(e.isBarr){
  sound('kill');
  log('Баррикада разрушена — проход открыт','#fde68a');
  addPopup(e.x,e.y,'💥','#fbbf24');
  const t=tile(e.x,e.y);t.t='plain';t.hp=0;
  engine.terrain();
  return;
 }
 if(e.bType){
  sound('kill');
  const who=e.side===0?'ваша постройка':'постройка противника';
  log(`${nm(e)} (${who}) разрушена!`,e.side===0?'#fca5a5':'#86efac');
  addPopup(e.x,e.y,'💥','#fca5a5');
  e.dead=true;
  await tween(300,t=>{e.fade=1-t;});
  const i=S.builds.indexOf(e);if(i>=0)S.builds.splice(i,1);
  if(S.selB===e){S.selB=null;updateInfo();}
  return;
 }
 e.dead=true;sound('kill');
 if(e.side===1&&S.stats)S.stats.kills++;
 log(`${nm(e)} повержен!`,e.side===0?'#fca5a5':'#86efac');
 await tween(300,t=>{e.fade=1-t;e.grow=1+.25*t;});
 const i=S.units.indexOf(e);if(i>=0)S.units.splice(i,1);
 if(S.sel===e){S.sel=null;S.reach=null;}
}
export function capture(u){ const t=tile(u.x,u.y);
 if(t.t==='village'&&t.owner!==u.side){
  t.owner=u.side;engine.terrain();sound('coin');
  log(`${SIDES[u.side].name}: деревня захвачена`,u.side===0?'#93c5fd':'#fca5a5');
  updateHUD();
 }
}
export async function doAttack(att,tgt){
 const ang=Math.atan2(tgt.y-att.y,tgt.x-att.x);
 await tween(150,t=>{const k=Math.sin(t*Math.PI)*9;att.ox=Math.cos(ang)*k;att.oy=Math.sin(ang)*k;});
 att.ox=0;att.oy=0;
 const dmg=calcDamage(att,tgt);
 tgt.hp-=dmg;
 addPopup(tgt.x,tgt.y,'−'+dmg,'#ffffff');
 sound('hit');
 log(`${nm(att)} бьёт ${nm(tgt)}: ${dmg} урона`,att.side===0?'#bfdbfe':'#fecaca');
 await sleep(170);
 /* огненный взрыв мага: цель и все враги рядом */
 const sp=TYPES[att.type].splash;
 if(sp){
  const victims=S.units.filter(e=>!e.dead&&e.side!==att.side&&e!==tgt&&cheb(e.x,e.y,tgt.x,tgt.y)<=1);
  for(const e of victims){
   const sd=Math.max(1,Math.round(dmg*sp));
   e.hp-=sd;
   addPopup(e.x,e.y,'−'+sd,'#f0abfc');
   sound('hit');
   log(`${nm(att)} поджигает ${nm(e)}: ${sd} урона`,'#e9d5ff');
   await sleep(130);
   if(e.hp<=0)await killEntity(e);
  }
 }
 if(!tgt.isHQ&&!tgt.isBarr&&!tgt.bType&&!tgt.dead&&tgt.hp>0&&tgt.type&&TYPES[tgt.type].range>=cheb(att.x,att.y,tgt.x,tgt.y)){
  const cd=calcDamage(tgt,att,.8);
  att.hp-=cd;
  addPopup(att.x,att.y,'−'+cd,'#fecaca');
  log(`${nm(tgt)} отвечает: ${cd}`,'#9ca3af');
  await sleep(160);
 }
 if(tgt.hp<=0)await killEntity(tgt);
 if(att.hp<=0)await killEntity(att);
}
export async function doHeal(u,ally){
 const amt=Math.min(u.heal,ally.maxHp-ally.hp);
 ally.hp+=amt;
 addPopup(ally.x,ally.y,'+'+amt,'#86efac');
 sound('coin');
 log(`${nm(u)} лечит ${nm(ally)}: +${amt}`,'#86efac');
 await sleep(260);
}
export async function moveUnit(u,path){
 for(const st of path){
  const fx=u.x,fy=u.y;
  u.x=st.x;u.y=st.y;
  await tween(150,t=>{u.px=(fx+(st.x-fx)*t)*CELL;u.py=(fy+(st.y-fy)*t)*CELL;});
 }
 u.px=u.x*CELL;u.py=u.y*CELL;
 capture(u);
}
export function win(side,txt){
 S.winner=side;S.busy=false;
 sound(side===0?'win':'lose');
 $('overTitle').textContent=side===0?'🏆 ПОБЕДА!':'💀 ПОРАЖЕНИЕ';
 $('overTitle').style.color=side===0?'#86efac':'#fca5a5';
 const def=S&&S.mode==='defense'
  ?(side===0?'Выстояли — деревня спасена!':'Деревня пала...')
  :(side===0?'Штаб врага разрушен — вы выиграли!':'Ваш штаб уничтожен...');
 $('overText').textContent=(txt||def)+
  '  ·  Ходов: '+S.turnNo+' · Убито врагов: '+S.stats.kills+' · Построено: '+S.stats.built+' · Улучшено: '+S.stats.upg;
 $('over').hidden=false;
 updateHUD();
}
/* ===== ХОДЫ ===== */
export async function towerPhase(side){
 const towers=S.builds.filter(b=>b.side===side&&b.bType==='tower');
 for(const t of towers){
  if(S.winner!=null)return;
  const cands=S.units.filter(u=>u.side!==side&&!u.dead&&cheb(t.x,t.y,u.x,u.y)<=2);
  if(!cands.length)continue;
  cands.sort((a,b)=>a.hp-b.hp);
  const tgt=cands[0];
  const dmg=Math.max(1,Math.round((12+6*t.lvl)*(.85+Math.random()*.3)));
  tgt.hp-=dmg;
  addPopup(tgt.x,tgt.y,'−'+dmg,'#ffffff');
  sound('hit');
  log(`🗼 Башня бьёт ${nm(tgt)}: ${dmg} урона`,side===0?'#bfdbfe':'#fecaca');
  await sleep(230);
  if(tgt.hp<=0)await killEntity(tgt);
 }
}
export async function startTurn(side){
 const inc=income(side);
 const br=incomeBreakdown(side);
 S.gold[side]+=inc;
 if(side===1&&S.mode==='defense'){const bonus=30+6*S.turnNo;S.gold[1]+=bonus;log('Волна врага: +'+bonus+' золота','#fecaca');}
 for(const u of S.units){if(u.side===side){u.moved=false;u.acted=false;}}
 log(`— ${SIDES[side].name}: +${inc} золота`,'#6b7280');
 /* честно показываем, сколько принесли фермы и прочие источники */
 if(br.farms>0)log(`   🌾 Фермы принесли +${br.farms} золота`,'#86efac');
 if(br.villages>0)log(`   🏘 Деревни: +${br.villages}`,'#fde68a');
 if(br.markets+br.sawmills+br.warehouses+br.mines+br.towers>0)
  log(`   🏪 Прочие источники: +${br.markets+br.sawmills+br.warehouses+br.mines+br.towers}`,'#93c5fd');
 addPopup(S.hq[side].x,S.hq[side].y,'+'+inc+' 💰','#fbbf24');
 updateHUD();
 await towerPhase(side);
}
export async function endTurn(){
 if(!S||S.busy||S.turn!==0||S.winner!=null)return;
 if(S.mode==='towers'){                       /* режим обороны: запускаем следующую волну */
  S.busy=true;S.spawn=null;S.build=null;updateHUD();
  const started=startWave();
  if(started){log(`Волна ${S.wave.n} — враги идут!`,'#fecaca');sound('turn');}
  S.busy=false;updateHUD();updateInfo();
  return;
 }
 S.busy=true;S.spawn=null;S.build=null;S.sel=null;S.selB=null;S.reach=null;S.turn=1;updateHUD();
 await sleep(350);
 await aiTurn();
 if(S.winner!=null)return;
 S.turn=0;S.turnNo++;
 if(S.level&&levelGoalMet()){
  const st=levelStars();
  saveProgress(Object.assign(loadProgress(),{[S.level.id]:{stars:st,done:true}}));
  win(0,'Цель уровня выполнена! ★'+st);
  return;
 }
 if(S.mode==='defense'){
  if(villagesFallen()){win(1,'Все деревни захвачены врагом!');return;}
  if(S.turnNo>DEF_TURNS){win(0,'Выстояли '+DEF_TURNS+' ходов — деревня спасена!');return;}
 }
 await startTurn(0);
 S.busy=false;
 sound('turn');updateHUD();updateInfo();
}
export function levelGoalMet(){
 const L=S.level;
 if(!L||!L.goal)return false;
 const g=L.goal;
 if(g.type==='build')return S.builds.length>=g.n;
 if(g.type==='gold')return S.gold[0]>=g.n;
 if(g.type==='units')return unitCount(0)>=g.n;
 if(g.type==='survive')return S.turnNo>g.n;
 return false;
}
export function levelGoalText(){
 const L=S.level;
 if(!L||!L.goal)return '';
 const g=L.goal;
 if(g.type==='build')return 'Постройте '+g.n+' построек';
 if(g.type==='gold')return 'Накопите '+g.n+' золота';
 if(g.type==='units')return 'Выставите '+g.n+' юнитов';
 if(g.type==='survive')return 'Выдержите '+g.n+' ходов';
 return 'Разрушьте вражеский штаб';
}
export function levelStars(){
 const L=S.level;
 if(!L)return 0;
 const par=L.par||16,hp=S.hq[0].hp/S.hq[0].maxHp;
 if(S.turnNo<=par&&hp>=.6)return 3;
 if(S.turnNo<=par*1.5||hp>=.4)return 2;
 return 1;
}
export async function newGame(diff,map,mode,level){
 if(!DIFF[diff])diff=(S&&S.diff)||'normal';
 if(mode!=='classic'&&mode!=='defense'&&mode!=='skirmish'&&mode!=='towers')mode=(S&&S.mode)||'classic';
 if(mode==='defense')map='village';
 else if(mode==='skirmish')map='arena';
 else if(!MAPS[map])map=(S&&S.mapId)||'classic';
 resetIds();
 setState({map:buildMap(map),mapId:map,mode:mode,level:level||null,units:[],builds:[],towers:[],wave:{n:0,active:false,enemies:[],path:null},gold:[120,DIFF[diff].aiGold],turn:0,turnNo:1,diff,
  sel:null,selB:null,spawn:null,build:null,reach:null,winner:null,log:[],busy:false,hq:null,
  stats:{kills:0,built:0,upg:0}});
 const h0=findHq(0),h1=findHq(1);
 S.hq=[{isHQ:true,side:0,hp:HQ_HP,maxHp:HQ_HP,...h0},{isHQ:true,side:1,hp:HQ_HP,maxHp:HQ_HP,...h1}];
 if(mode==='towers'){
  S.wave={n:0,active:false,enemies:[],path:buildPath()};
  buildShop();
  log('🗼 Оборона башен: покупайте башни и запускайте волны.','#86efac');
  log('Враг идёт по пути к вашему штабу — не пропустите его!','#93c5fd');
 }
 const s0=spawnTiles(0),s1=spawnTiles(1);
 if(s0[0])spawnUnit('warrior',0,s0[0].x,s0[0].y);
 if(s0[1])spawnUnit('archer',0,s0[1].x,s0[1].y);
 if(s1[0])spawnUnit('warrior',1,s1[0].x,s1[0].y);
 if(s1[1])spawnUnit('archer',1,s1[1].x,s1[1].y);
 if(DIFF[diff].extra){const t=spawnTiles(1)[0];if(t)spawnUnit('warrior',1,t.x,t.y);}
 if(DIFF[diff].legend){
  const t2=spawnTiles(1).filter(t=>!unitAt(t.x,t.y));
  if(t2[0])spawnUnit('archer',1,t2[0].x,t2[0].y);
  if(t2[1])spawnUnit('knight',1,t2[1].x,t2[1].y);
 }
 if(mode==='skirmish'){S.gold[1]+=60;log('Быстрый бой: враг получает +60 золота','#fecaca');}
 engine.terrain();
 $('over').hidden=true;
 await startTurn(0);
 if(mode==='defense'){
  log('🛡 Оборона деревни: выстоять '+DEF_TURNS+' ходов.','#86efac');
  log('Враг идёт волнами — удержите деревни и штаб!','#fecaca');
 }else{
  log('Цель: разрушить штаб противника (200 HP).','#fbbf24');
  log('Найм — клавиши 1–6, постройки — F W T M S A D R. Баррикады и стены ломаются ударами.','#93c5fd');
 }
 updateHUD();updateInfo();
}
export function villagesFallen(){
 let v=0,c=0;
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){const t=S.map[y][x];if(t.t==='village'){v++;if(t.owner===1)c++;}}
 return v>0&&c===v;
}
/* ===== ИГРОК ===== */
export function deselect(){S.sel=null;S.reach=null;S.selB=null;}
export function select(u){
 S.sel=u;S.selB=null;
 S.reach=u.moved?new Map():computeReach(u);
 sound('select');updateInfo();
}
export function buy(type){
 if(!S||S.busy||S.turn!==0||S.winner!=null)return;
 if(S.spawn===type){S.spawn=null;updateHUD();return;}
 const isT=type.charAt(0)==='T'&&type.charAt(1)===':';
 const cost=isT?towerCost(type.slice(2)):TYPES[type].cost;
 if(S.gold[0]<cost){
  sound('error');
  const g=$('goldText');g.classList.add('flash');setTimeout(()=>g.classList.remove('flash'),400);
  return;
 }
 S.spawn=type;S.build=null;deselect();sound('select');updateHUD();updateInfo();
}
export function buildMode(type){
 if(!S||S.busy||S.turn!==0||S.winner!=null)return;
 if(S.build===type){S.build=null;updateHUD();return;}
 if(S.gold[0]<BUILDS[type].cost){
  sound('error');
  const g=$('goldText');g.classList.add('flash');setTimeout(()=>g.classList.remove('flash'),400);
  return;
 }
 S.build=type;S.spawn=null;deselect();sound('select');updateHUD();updateInfo();
}
export function cancelMode(){
 if(!S||S.busy)return;
 if(S.spawn)S.spawn=null;
 else if(S.build)S.build=null;
 else if(S.selB)S.selB=null;
 else if(S.sel)deselect();
 updateHUD();
}
export async function playerMove(u,x,y){
 S.busy=true;updateHUD();
 const path=pathTo(S.reach,x,y);
 await moveUnit(u,path);
 u.moved=true;
 if(!S.units.includes(u)){S.busy=false;updateHUD();return;}
 const opts=actionTargets(u,u.x,u.y);
 if(!opts.length){u.acted=true;log(`${nm(u)}: целей нет`,'#6b7280');deselect();}
 else{S.sel=u;S.reach=new Map();}
 S.busy=false;sound('move');updateHUD();updateInfo();
}
export async function playerAttack(att,tgt){
 S.busy=true;updateHUD();
 await doAttack(att,tgt);
 if(S.sel===att||S.sel===tgt)deselect();
 att.acted=true;att.moved=true;
 S.busy=false;updateHUD();updateInfo();
}
export async function playerHeal(u,ally){
 S.busy=true;updateHUD();
 await doHeal(u,ally);
 if(S.sel===u)deselect();
 u.acted=true;u.moved=true;
 S.busy=false;updateHUD();updateInfo();
}
export function handleClick(x,y){
 if(!S||S.busy||S.turn!==0||S.winner!=null||!inB(x,y))return;
 const u=unitAt(x,y);
 if(S.mode==='towers'){
  const tw=S.towers.find(t=>t.x===x&&t.y===y);
  if(tw){S.selT=tw;S.sel=null;S.selB=null;S.reach=null;updateInfo();updateHUD();return;}
  if(S.spawn&&S.spawn.charAt(0)==='T'&&S.spawn.charAt(1)===':'){
   const tk=S.spawn.slice(2),d=TOWERS[tk];
   const free=canBuildAt(x,y)&&!S.towers.some(t=>t.x===x&&t.y===y);
   if(free&&S.gold[0]>=d.cost){
    S.gold[0]-=d.cost;
    S.towers.push({id:nextId(),type:tk,x,y,lvl:1,cd:0});
    if(S.stats)S.stats.built++;
    log('Построена башня '+d.name,'#bfdbfe');
    sound('coin');addPopup(x,y,'✔','#86efac');
    S.spawn=null;updateHUD();updateInfo();
   }else{sound('error');S.spawn=null;updateHUD();}
   return;
  }
 }
 if(S.spawn){
  if(S.spawn.charAt(0)==='T'&&S.spawn.charAt(1)===':'){                    /* установка башни */
   const tk=S.spawn.slice(2),d=TOWERS[tk];
   const free=canBuildAt(x,y)&&!S.towers.some(t=>t.x===x&&t.y===y);
   if(free&&S.gold[0]>=d.cost){
    S.gold[0]-=d.cost;
    S.towers.push({id:nextId(),type:tk,x,y,lvl:1,cd:0});
    if(S.stats)S.stats.built++;
    log(`Построена башня ${d.name}`,'#bfdbfe');
    sound('coin');addPopup(x,y,'✔','#86efac');
    S.spawn=null;updateHUD();updateInfo();
   }else{sound('error');S.spawn=null;updateHUD();}
   return;
  }
  const ok=spawnTiles(0).some(t=>t.x===x&&t.y===y);
  if(ok&&S.gold[0]>=TYPES[S.spawn].cost){
   const d=TYPES[S.spawn];
   S.gold[0]-=d.cost;
   spawnUnit(S.spawn,0,x,y);
   log(`Нанят ${d.name}`,'#bfdbfe');sound('coin');
   S.spawn=null;updateHUD();updateInfo();
  }else{sound('error');S.spawn=null;updateHUD();}
  return;
 }
 if(S.build){
  const d=BUILDS[S.build];
  if(canBuildAt(x,y)&&S.gold[0]>=d.cost){
   S.gold[0]-=d.cost;
   const b={bType:S.build,side:0,x,y,hp:d.hp,maxHp:d.hp,lvl:1,fade:1,id:nextId()};
   S.builds.push(b);
   if(S.stats)S.stats.built++;
   log(`Построена ${d.name}`,'#bfdbfe');
   sound('coin');addPopup(x,y,'✔','#86efac');
   S.build=null;updateHUD();updateInfo();
  }else{
   sound('error');
   if(S.gold[0]<d.cost){const g=$('goldText');g.classList.add('flash');setTimeout(()=>g.classList.remove('flash'),400);}
   S.build=null;updateHUD();
  }
  return;
 }
 const sel=S.sel;
 if(sel&&!sel.dead&&!sel.acted){
  const tgt=actionTargets(sel,sel.x,sel.y).find(t=>t.x===x&&t.y===y);
  if(tgt){
   if(tgt.side!==sel.side){playerAttack(sel,tgt);return;}
   if(sel.type==='healer'){playerHeal(sel,tgt);return;}
  }
  if(!sel.moved&&!(x===sel.x&&y===sel.y)&&S.reach&&S.reach.has(key(x,y))){
   playerMove(sel,x,y);return;
  }
  if(u===sel){sel.acted=true;sel.moved=true;log(`${nm(sel)} ждёт`,'#6b7280');deselect();sound('select');updateHUD();updateInfo();return;}
  if(u&&u.side===0&&!u.acted){select(u);return;}
  const bb=buildAt(x,y);
  if(bb){S.sel=null;S.reach=null;S.selB=bb;sound('select');updateInfo();return;}
  deselect();updateInfo();return;
 }
 if(u&&u.side===0&&!u.acted){select(u);return;}
 const bb2=buildAt(x,y);
 if(bb2){S.sel=null;S.reach=null;S.selB=bb2;sound('select');updateInfo();return;}
 deselect();updateInfo();
}
/* ===== ИИ ===== */
export function aiBestAction(u){
 const d=TYPES[u.type];
 const reach=computeReach(u);
 let best=null;
 const barrs=[];
 for(let yy=0;yy<ROWS;yy++)for(let xx=0;xx<COLS;xx++){
  const t=S.map[yy][xx];
  if(t.t==='barricade'&&t.hp>0)barrs.push({xx,yy,t});
 }
 for(const k of reach.keys()){
  const p=k.split(','),tx=+p[0],ty=+p[1];
  const stand=DEF[tile(tx,ty).t]*12;
  if(d.heal){
   for(const a of S.units){
    if(a.dead||a.side!==u.side||a===u||a.hp>=a.maxHp)continue;
    if(cheb(tx,ty,a.x,a.y)<=2){
     const sc=Math.min(u.heal,a.maxHp-a.hp)*12+20+stand;
     if(!best||sc>best.sc)best={sc,tx,ty,heal:a};
    }
   }
  }
  for(const e of S.units){
   if(e.dead||e.side===u.side)continue;
   if(cheb(tx,ty,e.x,e.y)>d.range)continue;
   const exp=avgDmg(u,e);
   let sc=Math.min(exp,e.hp)*10;
   if(exp>=e.hp)sc+=70;
   sc=sc*PRIORITY[e.type]+stand;
   /* фокус-огонь: все бьют самого слабого бойца игрока */
   if(S.aiFocus&&e.id===S.aiFocus.id)sc+=60;
   if(!best||sc>best.sc)best={sc,tx,ty,target:e};
  }
  const hq=S.hq[1-u.side];
  if(hq&&hq.hp>0&&cheb(tx,ty,hq.x,hq.y)<=d.range){
   const exp=avgDmg(u,hq);
   let sc=Math.min(exp,hq.hp)*9+(exp>=hq.hp?500:0)+stand;
   if(!best||sc>best.sc)best={sc,tx,ty,target:hq};
  }
  for(const b of S.builds){
   if(b.side===u.side||cheb(tx,ty,b.x,b.y)>d.range)continue;
   const exp=avgDmg(u,b);
   let sc=Math.min(exp,b.hp)*6+(exp>=b.hp?35:0)+stand;
   /* приоритет экономики игрока: фермы, рынки, рудники, лесопилки */
   if(b.bType==='farm'||b.bType==='market'||b.bType==='mine'||b.bType==='sawmill')sc*=1.45;
   if(b.bType==='tower'||b.bType==='arsenal')sc*=1.15;
   if(!best||sc>best.sc)best={sc,tx,ty,target:b};
  }
  for(const br of barrs){
   if(cheb(tx,ty,br.xx,br.yy)>d.range)continue;
   const exp=avgDmg(u,{isBarr:true,x:br.xx,y:br.yy});
   let sc=Math.min(exp,br.t.hp)*4+(exp>=br.t.hp?25:0)+stand;
   if(!best||sc>best.sc)best={sc,tx,ty,target:barrTarget(br.xx,br.yy,1-u.side)};
  }
 }
 return best;
}
export function aiGoal(u){
 const myHq=S.hq[u.side],enemyHq=S.hq[1-u.side];
 const enemies=S.units.filter(e=>e.side!==u.side&&!e.dead);
 /* раненый отступает к своему штабу, если враг рядом */
 if(u.hp/u.maxHp<.32&&enemies.length){
  const near=nearest(u,enemies);
  if(cheb(u.x,u.y,near.x,near.y)<=3)return{x:myHq.x,y:myHq.y};
 }
 if(u.type==='healer'){
  const mates=S.units.filter(m=>m.side===u.side&&m!==u&&!m.dead&&m.type!=='healer');
  if(mates.length)return nearest(u,mates);
 }
 if(enemies.length){
  /* сначала защищаем свой штаб */
  const defenders=enemies.filter(e=>cheb(e.x,e.y,myHq.x,myHq.y)<=5);
  if(defenders.length)return nearest(u,defenders);
  const target=nearest(u,enemies);
  /* если враг далеко — идём к его штабу, а не бегаем по карте */
  if(cheb(u.x,u.y,target.x,target.y)>9)return{x:enemyHq.x,y:enemyHq.y};
  return {x:target.x,y:target.y};
 }
 return{x:enemyHq.x,y:enemyHq.y};
}
export function nearest(u,list){
 let b=list[0],bd=1e9;
 for(const e of list){const dd=cheb(u.x,u.y,e.x,e.y);if(dd<bd){bd=dd;b=e;}}
 return{x:b.x,y:b.y};
}
export function bestApproach(reach,goal){
 let best=null;
 for(const k of reach.keys()){
  const p=k.split(','),x=+p[0],y=+p[1];
  const node=reach.get(k);
  const sc=cheb(x,y,goal.x,goal.y)*100-DEF[tile(x,y).t]*20-node.c;
  if(!best||sc>best.sc)best={x,y,sc};
 }
 return best;
}
export async function aiBuy(){
 let bought=0;
 const limit=(DIFF[S.diff]||DIFF.normal).aiBuy+(S.mode==='defense'?1:0);
 while(bought<limit){
  const my=S.units.filter(u=>u.side===1);
  if(my.length>=(S.mode==='defense'?12:9))break;
  const g=S.gold[1],cnt=t=>my.filter(u=>u.type===t).length;
  let type=null;
  if(cnt('knight')<1&&g>=130)type='knight';
  else if(cnt('healer')<1&&my.length>=3&&g>=70)type='healer';
  else if(cnt('mage')<2&&g>=95)type='mage';
  else if(cnt('ballista')<1&&g>=170&&my.length>=4)type='ballista';
  else if(cnt('archer')<3&&g>=80)type='archer';
  else if(g>=60)type='warrior';
  if(!type)break;
  const tiles=spawnTiles(1);
  if(!tiles.length)break;
  const t=tiles[Math.floor(Math.random()*tiles.length)];
  S.gold[1]-=TYPES[type].cost;
  spawnUnit(type,1,t.x,t.y);
  log(`Противник нанял ${TYPES[type].name}`,'#fecaca');
  sound('coin');updateHUD();bought++;
  await sleep(320);
 }
}
export async function aiAct(u){
 const act=aiBestAction(u);
 if(act){
  if(act.tx!==u.x||act.ty!==u.y){
   const reach=computeReach(u);
   await moveUnit(u,pathTo(reach,act.tx,act.ty));
   u.moved=true;
   await sleep(130);
  }
  if(act.heal)await doHeal(u,act.heal);
  else if(S.units.includes(act.target)||act.target.isHQ||act.target.bType||act.target.isBarr)await doAttack(u,act.target);
  u.acted=true;u.moved=true;
  return;
 }
 const reach=computeReach(u);
 const goal=aiGoal(u);
 const best=bestApproach(reach,goal);
 if(best&&(best.x!==u.x||best.y!==u.y)){
  await moveUnit(u,pathTo(reach,best.x,best.y));
  u.moved=true;
 }
 u.acted=true;
}
export async function aiUpgrade(){
 const n=(DIFF[S.diff]||DIFF.normal).aiUpg;
 for(let i=0;i<n;i++){
  const cands=S.units.filter(u=>u.side===1&&!u.dead&&u.lvl<MAXLVL&&S.gold[1]-upgCost(u)>=60);
  if(!cands.length)break;
  cands.sort((a,b)=>b.atk-a.atk||b.maxHp-a.maxHp);
  const u=cands[0],c=levelUp(u);
  log(`Противник улучшил ${nm(u)} до ур. ${u.lvl} (−${c})`,'#fecaca');
  sound('coin');addPopup(u.x,u.y,'★ Ур. '+u.lvl,'#fca5a5');updateHUD();
  await sleep(320);
 }
}
export async function aiBuild(){
 const has=t=>S.builds.some(b=>b.side===1&&b.bType===t);
 const tryBuild=type=>{
  const d=BUILDS[type];
  if(S.gold[1]<d.cost+50)return false;
  const h=S.hq[1],cands=[];
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
   const t=S.map[y][x];
   if(t.t!=='plain'||unitAt(x,y)||buildAt(x,y))continue;
   if(cheb(x,y,h.x,h.y)>4)continue;
   cands.push({x,y});
  }
  if(!cands.length)return false;
  const p=cands[Math.floor(Math.random()*cands.length)];
  S.gold[1]-=d.cost;
  S.builds.push({bType:type,side:1,x:p.x,y:p.y,hp:d.hp,maxHp:d.hp,lvl:1,fade:1,id:nextId()});
  log(`Противник строит ${d.name}`,'#fecaca');
  sound('coin');updateHUD();
  return true;
 };
 if(!has('farm'))tryBuild('farm');
 if(!has('tower'))tryBuild('tower');
 if(!has('market')&&S.gold[1]>=170)tryBuild('market');
 if(!has('wall')&&S.gold[1]>=140)tryBuild('wall');
 if(!has('arsenal')&&S.gold[1]>=240)tryBuild('arsenal');
 if(!has('sawmill')&&S.gold[1]>=180)tryBuild('sawmill');
}
export async function aiTurn(){
 await startTurn(1);updateHUD();
 /* фокус-огонь: выбираем самого слабого бойца игрока */
 const foes=S.units.filter(u=>u.side===0&&!u.dead).sort((a,b)=>a.hp-b.hp);
 S.aiFocus=foes[0]||null;
 await aiBuy();
 await aiUpgrade();
 await aiBuild();
 const list=S.units.filter(u=>u.side===1&&!u.dead);
 for(const u of list){
  if(S.winner!=null)return;
  if(u.dead||u.acted)continue;
  await sleep(430);
  await aiAct(u);
 }
 await sleep(260);
}
