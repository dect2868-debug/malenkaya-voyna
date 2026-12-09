/* Интерфейс: HUD, карточки, магазин, меню, горячие клавиши. */
import {BUILDS,COLS,DIFF,MAPS,MODE_INFO,MODE_NAME,ROWS,TYPES,TNAME,SIDES,DEF,MAXLVL,DEF_TURNS,LEVELS} from './data.js';
import {S,buildBtns,muted,setHover,setMuted,shopBtns,hover,addPopup,loadProgress} from './state.js';
import {$,cheb,inB,key,nm} from './util.js';
import {spawnTiles,tile,unitAt,buildAt,canBuildAt} from './map.js';
import {sound} from './audio.js';
import {TOWERS,towerStats,towerUpgradeCost,towerMaxLvl,WAVES} from './towers.js';
import {buy,buildMode,cancelMode,endTurn,newGame,playerUpgrade,playerUpgradeTower,select,handleClick,upgCost,canPlayerUpgrade,countVillages,log,actionTargets,dmgRange,income,upgMult,levelGoalText} from './rules.js';
export let selMap='classic',selMode='classic',selTab='levels';
/* ===== ВКЛАДКИ МЕНЮ И КАМПАНИЯ УРОВНЕЙ ===== */
export function applyTab(){
 const lv=$('mLevels'),fr=$('mFree'),inf=$('mInfo');
 if(lv)lv.hidden=selTab!=='levels';
 if(fr)fr.hidden=selTab!=='free';
 if(inf)inf.hidden=selTab!=='info';
 document.querySelectorAll('.tabBtn').forEach(x=>x.classList.toggle('active',x.dataset.tab===selTab));
 if(selTab==='levels')renderLevels();
 if(selTab==='info')renderInfo();
}

/* ===== СПРАВКА: вся информация по игре (генерируется из данных) ===== */
const BUILD_INFO={
 farm:'+4 золота за уровень каждый ход',
 wall:'непроходимая преграда с HP 120',
 tower:'стреляет в радиусе 2, +1 золота за уровень',
 market:'+(2 + ваши деревни) золота за уровень',
 sawmill:'+2 золота за каждую вашу деревню за уровень',
 warehouse:'+1 золото за каждого вашего юнита за уровень',
 mine:'+5 золота за уровень каждый ход',
 arsenal:'+7 к атаке всех ваших юнитов за уровень'
};
const UNIT_SPEC={
 warrior:'ближний бой, дёшево и надёжно',
 archer:'стреляет с 2 клеток',
 knight:'быстрый и сильный, но дорогой',
 healer:'лечит союзников рядом',
 mage:'огненный шар по площади',
 ballista:'бьёт с 3 клеток по площади'
};
export function renderInfo(){
 const box=$('mInfo');
 if(!box)return;
 const unitRows=Object.entries(TYPES).map(([k,u])=>
  '<tr><td class="ic">'+u.icon+'</td><td><b>'+u.name+'</b><span>'+u.desc+'</span></td>'+
  '<td class="n">'+u.cost+'</td><td class="n">'+u.hp+'</td><td class="n">'+u.atk+'</td>'+
  '<td class="n">'+u.range+'</td><td class="n">'+u.move+'</td><td>'+(UNIT_SPEC[k]||'')+'</td></tr>').join('');
 const buildRows=Object.entries(BUILDS).map(([k,b])=>
  '<tr><td class="ic">'+b.icon+'</td><td><b>'+b.name+'</b><span>'+b.desc+'</span></td>'+
  '<td class="n">'+b.cost+'</td><td class="n">'+b.hp+'</td><td>'+(BUILD_INFO[k]||'')+'</td></tr>').join('');
 const mapCards=Object.entries(MAPS).map(([k,m])=>
  '<div class="icard"><b>'+m.icon+' '+m.name+'</b><span>'+m.desc+'</span></div>').join('');
 const diffCards=Object.entries(DIFF).map(([k,d])=>
  '<div class="icard"><b>'+d.name+'</b><span>'+d.desc+'</span></div>').join('');
 box.innerHTML=
  '<section><h4><span>🎯</span>Цель и победа</h4>'+
  '<p>В обычной кампании нужно <b>разрушить штаб врага</b> (200 HP). В режиме <b>«Оборона деревни»</b> выдержите 10 ходов и не дайте врагу захватить все деревни.</p>'+
  '<ul><li>У каждого уровня кампании своя цель: штаб врага, выстоять N ходов, построить N построек, накопить N золота или выставить N юнитов.</li>'+
  '<li>За цель дают <b>звёзды</b>: 3 — быстро и без потерь, 2 — обычно, 1 — с трудом.</li>'+
  '<li>Прогресс кампании сохраняется в браузере, следующий уровень открывается после предыдущего.</li>'+
  '<li>Юниты и постройки улучшаются до <b>ур. 3</b>: +35% атаки и HP за уровень, цена = базовая × 0.7 × уровень. ИИ тоже улучшает и строит.</li></ul></section>'+
  '<section><h4><span>⌨️</span>Управление</h4><ul>'+
  '<li><span class="kbd">1</span>…<span class="kbd">6</span> — нанять юнита</li>'+
  '<li><span class="kbd">F</span> <span class="kbd">W</span> <span class="kbd">T</span> <span class="kbd">M</span> — ферма, стена, башня, рынок</li>'+
  '<li><span class="kbd">S</span> <span class="kbd">A</span> <span class="kbd">D</span> <span class="kbd">R</span> — лесопилка, арсенал, склад, рудник</li>'+
  '<li><span class="kbd">E</span> — завершить ход · <span class="kbd">Esc</span> / ПКМ — отмена</li>'+
  '<li>Клик или тап — выбор, движение, атака, захват деревни</li>'+
  '<li>В 3D камера двигается: <b>протяжка ЛКМ</b> (или одним пальцем) — сдвиг, <b>ПКМ + протяжка</b> — поворот, <b>колесо</b> / щипок двумя пальцами — зум</li>'+
  '<li><span class="kbd">Стрелки</span> — сдвиг камеры · <span class="kbd">C</span> — сброс вида · <span class="kbd">V</span> — вид от первого лица</li>'+
  '<li>На телефоне: нижняя панель с кнопкой «Ход» и ✕ для отмены</li></ul></section>'+
  '<section><h4><span>🧑‍⚔️</span>Юниты</h4><table><tr><th></th><th>Юнит</th><th>Цена</th><th>HP</th><th>Атака</th><th>Дальн.</th><th>Шаг</th><th>Особенность</th></tr>'+unitRows+'</table></section>'+
  '<section><h4><span>🏗</span>Постройки</h4><table><tr><th></th><th>Постройка</th><th>Цена</th><th>HP</th><th>Эффект</th></tr>'+buildRows+'</table></section>'+
  '<section><h4><span>🗺</span>Карты ('+Object.keys(MAPS).length+')</h4><div class="cards">'+mapCards+'</div></section>'+
  '<section><h4><span>🎚</span>Сложности</h4><div class="cards">'+diffCards+'</div></section>'+
  '<section><h4><span>🌍</span>Местность и движение</h4><ul>'+
  '<li><b>Лес</b> — +30% защиты, вход стоит 2 очка движения</li>'+
  '<li><b>Горы</b> и <b>река</b> — непроходимы, на реке есть мосты</li>'+
  '<li><b>Деревни</b> — +2 золота владельцу, захватываются простым входом</li>'+
  '<li><b>Баррикады</b> — разрушаемые преграды с 60 HP</li>'+
  '<li>Шаг ограничен: по прямой — 1 очко, <b>по диагонали — 2</b>, лес — 2. Никто не пронесётся через всю карту</li></ul></section>'+
  '<section><h4><span>💰</span>Экономика</h4><ul>'+
  '<li>Базовый доход — <b>5 золота</b> за ход, захваченная деревня добавляет ещё 2</li>'+
  '<li>Улучшайте фермы и рынки: каждый уровень добавляет золото каждый ход</li>'+
  '<li>Лесопилка растёт от захваченных деревень, склад — от числа ваших юнитов, рудник даёт стабильные 5 золота</li>'+
  '<li>Арсенал даёт всем вашим бойцам <b>+7 к атаке</b> за уровень</li>'+
  '<li>Башни не только бьют по врагам, но и приносят золото</li></ul></section>'+
  '<section><h4><span>🎨</span>Движки и атмосфера</h4><ul>'+
  '<li><b>Three.js 3D</b> — объёмная сцена, свет, мягкие тени, небо и пыль в воздухе</li>'+
  '<li><b>PixiJS 2D</b> — быстрый WebGL-рендер с погодой и цветокоррекцией</li>'+
  '<li><b>Canvas 2D</b> — самый лёгкий вариант для слабых устройств</li>'+
  '<li>Движок переключается в меню и запоминается в браузере</li>'+
  '<li>Атмосфера меняется от карты к карте: цвет тумана и света, погода (листья, дождь, пыль, угольки, ветер, дым, светлячки) и тонировка</li>'+
  '</ul></section>';
}
/* ===== ПЕРЕКЛЮЧАТЕЛЬ ДВИЖКА ===== */
const ENGINE_LIST=[
 {key:'three',icon:'🧊',name:'Three.js 3D',hint:'объёмная сцена, тени, свет'},
 {key:'pixi',icon:'🎨',name:'PixiJS 2D',hint:'WebGL 2D с погодой и цветокоррекцией'},
 {key:'canvas',icon:'🖌',name:'Canvas 2D',hint:'лёгкий запасной вариант'}
];
export function renderEngineSwitch(){
 const foot=$('mFoot');
 if(!foot||document.getElementById('mEngines'))return;
 let cur='three';
 try{cur=localStorage.getItem('mw_engine')||'three';}catch(e){}
 const box=document.createElement('div');
 box.id='mEngines';
 box.style.cssText='display:flex;gap:6px;margin:10px 0 2px;flex-wrap:wrap';
 for(const e of ENGINE_LIST){
  const b=document.createElement('button');
  b.className='engBtn'+(cur===e.key?' active':'');
  b.title=e.hint;
  b.innerHTML='<em>'+e.icon+'</em><b>'+e.name+'</b>';
  b.addEventListener('click',()=>{
   try{localStorage.setItem('mw_engine',e.key);}catch(err){}
   location.search='?engine='+e.key;
  });
  box.appendChild(b);
 }
 foot.parentNode.insertBefore(box,foot);
}
export function updateMenuStats(){ const prog=loadProgress();
 const done=LEVELS.filter(l=>prog[l.id]&&prog[l.id].done).length;
 const stars=LEVELS.reduce((n,l)=>n+(prog[l.id]?prog[l.id].stars:0),0);
 const a=$('mStatLevels'),b=$('mStatStars'),c=$('mStatMaps');
 if(a)a.textContent=done+'/'+LEVELS.length;
 if(b)b.textContent=stars+'/'+(LEVELS.length*3);
 if(c)c.textContent=Object.keys(MAPS).length;
}
function goalShort(g){
 if(g.type==='build')return 'постройки '+g.n;
 if(g.type==='gold')return 'золота '+g.n;
 if(g.type==='units')return 'юнитов '+g.n;
 if(g.type==='survive')return 'ходов '+g.n;
 return 'штаб врага';
}
function goalIcon(g){
 return g.type==='build'?'🏗':g.type==='gold'?'💰':g.type==='units'?'⚔':g.type==='survive'?'🛡':'🎯';
}
export function renderLevels(){
 const box=$('mLevels');
 if(!box)return;
 const prog=loadProgress();
 updateMenuStats();
 box.innerHTML='';
 for(const L of LEVELS){
  const prev=L.id>1?prog[L.id-1]:null;
  const locked=L.id>1&&!(prev&&prev.done);
  const p=prog[L.id];
  const b=document.createElement('button');
  b.className='lvlBtn'+(p&&p.done?' done':'')+(locked?' locked':'');
  b.disabled=locked;
  b.innerHTML='<em>'+(locked?'🔒':L.id)+'</em><b>'+L.name+'</b>'+
   '<span class="lvlMap">'+MAPS[L.map].icon+' '+MAPS[L.map].name+'</span>'+
   '<span class="lvlChips"><i class="chip d-'+L.diff+'">'+DIFF[L.diff].name+'</i>'+
   '<i class="chip goal">'+goalIcon(L.goal)+' '+goalShort(L.goal)+'</i></span>'+
   '<i class="stars">'+((p&&p.stars)?'★'.repeat(p.stars)+'☆'.repeat(3-p.stars):(locked?'':'☆☆☆'))+'</i>';
  b.addEventListener('click',()=>{
   $('menu').hidden=true;
   newGame(L.diff,L.map,'classic',L);
  });
  box.appendChild(b);
 }
}
export function applyModeUI(){
 document.querySelectorAll('.modeBtn').forEach(x=>x.classList.toggle('active',x.dataset.mode===selMode));
 const fixed=selMode!=='classic';
 $('mMapLbl').hidden=fixed;$('mMap').hidden=fixed;
 const info=$('mModeInfo');
 if(info){info.hidden=!fixed;if(fixed)info.innerHTML=MODE_INFO[selMode]||'';}
 const g=$('mGoalTxt');
 if(g)g.textContent=selMode==='defense'?'выстоять '+DEF_TURNS+' ходов и удержать деревни'
  :selMode==='skirmish'?'разрушить штаб врага на арене':'разрушить штаб противника (200 HP)';
}
/* ===== МЕНЮ ===== */
export function showMenu(){
 $('menu').hidden=false;
 const r=$('mResume');
 r.hidden=!S;
 if(S&&MAPS[S.mapId]){
  selMap=S.mapId;
  document.querySelectorAll('.mapBtn').forEach(x=>x.classList.toggle('active',x.dataset.m===selMap));
 }
 if(S&&S.mode)selMode=S.mode;
 applyModeUI();
 applyTab();
 renderEngineSwitch();
 if(S)r.textContent='Продолжить — ход '+S.turnNo+' ('+(DIFF[S.diff]?DIFF[S.diff].name:'')+' · '+(MAPS[S.mapId]?MAPS[S.mapId].name:'')+' · '+(MODE_NAME[S.mode]||'')+')';
}
/* ===== HUD ===== */
export function renderLog(){
 const el=$('log');
 el.innerHTML=S.log.slice(-14).map(e=>'<div style="color:'+e.c+'"><i style="background:'+e.c+'"></i>'+e.t+'</div>').join('');
 el.scrollTop=el.scrollHeight;
}
export function updateHUD(){
 if(!S)return;
 const tt=$('turnText'),ts=$('turnSub');
 if(S.winner!=null){
  tt.textContent=S.winner===0?'🏆 ПОБЕДА!':'💀 Поражение...';
  tt.style.color=S.winner===0?'#86efac':'#fca5a5';
  ts.textContent=S.winner===0?'победа':'поражение';
 }else{
  tt.textContent='Ход '+S.turnNo;
  tt.style.color=S.turn===0?'#93c5fd':'#fca5a5';
  ts.textContent=S.turn===0?'ваш ход':'ход противника…';
  if(S.mode==='defense')ts.textContent=(S.turn===0?'🛡 оборона · ':'волна · ')+Math.min(S.turnNo,DEF_TURNS)+'/'+DEF_TURNS;
 }
 $('goldText').textContent=S.gold[0];
 $('goldInc').textContent='+'+income(0)+' за ход';
 const bs=$('brandSub');
 if(bs&&MAPS[S.mapId])bs.textContent=(S.level?'🎯 Уровень '+S.level.id+' · '+levelGoalText():S.mode==='defense'?'🛡 Оборона деревни: ход '+Math.min(S.turnNo,DEF_TURNS)+'/'+DEF_TURNS:MAPS[S.mapId].icon+' '+MAPS[S.mapId].name+' · '+MAPS[S.mapId].desc);
 const h0=S.hq[0],h1=S.hq[1];
 const p0=Math.max(0,h0.hp/h0.maxHp*100),p1=Math.max(0,h1.hp/h1.maxHp*100);
 $('baseText').textContent=Math.max(0,h0.hp)+'/'+h0.maxHp;
 $('baseBar').style.width=p0+'%';
 $('baseBar').style.background=p0>60?'#22c55e':p0>30?'#eab308':'#ef4444';
 $('foeText').textContent=Math.max(0,h1.hp)+'/'+h1.maxHp;
 $('foeBar').style.width=p1+'%';
 $('foeBar').style.background=p1>60?'#ef4444':p1>30?'#f97316':'#fbbf24';
 for(const type in shopBtns){
  const btn=shopBtns[type],cost=TYPES[type].cost;
  btn.classList.toggle('active',S.spawn===type);
  btn.disabled=S.busy||S.turn!==0||S.winner!=null||(S.gold[0]<cost&&S.spawn!==type);
  btn.querySelector('.cost').classList.toggle('lack',S.gold[0]<cost);
 }
 for(const type in buildBtns){
  const btn=buildBtns[type],cost=BUILDS[type].cost;
  btn.classList.toggle('active',S.build===type);
  btn.disabled=S.busy||S.turn!==0||S.winner!=null||(S.gold[0]<cost&&S.build!==type);
  btn.querySelector('.cost').classList.toggle('lack',S.gold[0]<cost);
 }
 $('endBtn').disabled=S.busy||S.turn!==0||S.winner!=null;
 $('endBtn').textContent=S.turn===0?'Завершить ход ➜':'Ход противника…';
 const me=$('mEnd');
 if(me){me.disabled=$('endBtn').disabled;me.textContent=$('endBtn').textContent;}
  renderLog();
  updateInfo();
  renderWavePanel();
  if(S&&S.mode==='towers'){
   const sl=$('shopLbl'),bl=$('bShopLbl'),eb=$('endBtn');
   if(sl)sl.textContent='Построить башню';
   if(bl)bl.textContent='Башни стоят сами и стреляют · F W T M S A D R';
   if(eb)eb.textContent=S.wave&&S.wave.active?'Волна идёт…':'▶ Волна '+(S.wave?Math.min(S.wave.n+1,WAVES):1);
  }else{
   const sl=$('shopLbl'),bl=$('bShopLbl'),eb=$('endBtn');
   if(sl)sl.textContent='Нанять юнита';
   if(bl)bl.textContent='Постройки';
   if(eb)eb.textContent=S&&S.turn===0?'Завершить ход ➜':'Ход противника…';
  }
}
export function card(u,isSel){
 const d=TYPES[u.type],mine=u.side===0;
 let status;
 if(isSel)status=u.acted?'Юнит уже сходил в этом ходу.':'Клик — движение, клик по врагу — атака. Ещё клик по юниту — пропустить. ПКМ или Esc — отмена.';
 else status=u.acted?'Уже сходил в этом ходу.':d.desc;
 const stars='★'.repeat(u.lvl)+'☆'.repeat(MAXLVL-u.lvl);
 const r=Math.max(0,u.hp/u.maxHp);
 const bar=r>.6?'#22c55e':r>.3?'#eab308':'#ef4444';
 let up='';
 if(mine){
  if(u.lvl>=MAXLVL)up='<div class="upgRow"><button class="upgBtn" disabled>⭐ Улучшен до максимума</button></div>';
  else{
   const c=upgCost(u),ok=canPlayerUpgrade(u);
   const na=Math.round(d.atk*upgMult(u.lvl+1))-u.atk;
   const nh=Math.round(d.hp*upgMult(u.lvl+1))-u.maxHp;
   up='<div class="upgRow"><button class="upgBtn" id="upgBtn" data-uid="'+u.id+'"'+(ok?'':' disabled')+
    ' title="Атака +'+na+' · HP +'+nh+'">⬆ Улучшить до ур. '+(u.lvl+1)+' — <b>'+c+'</b> 💰</button></div>'+
    '<div class="upgHint">+35% атаки и HP за уровень (макс. ур. '+MAXLVL+'), как прокачка башен в Tower Defense</div>';
  }
 }
 const def=Math.round(DEF[tile(u.x,u.y).t]*100);
 return '<div class="ucard '+(mine?'mine':'foe')+'">'+
  '<div class="uhead"><span class="uic">'+d.icon+'</span>'+
   '<div class="ut"><b>'+nm(u)+'</b><span class="usub">'+SIDES[u.side].name+' · <i class="stars">'+stars+'</i> Ур. '+u.lvl+'/'+MAXLVL+'</span></div>'+
   '<span class="utag">'+(mine?'ВАШ':'ВРАГ')+'</span></div>'+
  '<div class="hp"><i style="width:'+(r*100)+'%;background:'+bar+'"></i><span>'+Math.max(0,Math.round(u.hp))+' / '+u.maxHp+' HP</span></div>'+
  '<div class="stats">'+
   '<div><label>Атака</label><b>'+u.atk+'</b></div>'+
   '<div><label>Дальн.</label><b>'+d.range+'</b></div>'+
   '<div><label>Шаг</label><b>'+d.move+'</b></div>'+
   '<div><label>'+(d.heal?'Лечит':'Оборона')+'</label><b>'+(d.heal?u.heal:def+'%')+'</b></div>'+
  '</div>'+up+
  '<div class="ustatus">'+status+'</div></div>';
}
/* ===== ПОСТРОЙКИ: карточка и улучшение ===== */
export function bupgCost(b){return Math.round(BUILDS[b.bType].cost*.7*b.lvl);}
export function bEffect(b){
 if(b.bType==='farm')return'+'+(3*b.lvl)+' золота/ход';
 if(b.bType==='tower')return'урон '+(12+6*b.lvl);
 if(b.bType==='market')return'+'+((2+countVillages(b.side))*b.lvl)+' золота/ход';
 if(b.bType==='sawmill')return'+'+(2*countVillages(b.side)*b.lvl)+' золота/ход';
 if(b.bType==='warehouse')return'+'+(b.lvl)+' золота/юнит/ход';
 if(b.bType==='mine')return'+'+(5*b.lvl)+' золота/ход';
 if(b.bType==='arsenal')return'+'+(7*b.lvl)+' к атаке';
 return'непроходима';
}
export function bHint(b){
 if(b.bType==='farm')return'Доход +4 золота за уровень (макс. ур. '+MAXLVL+')';
 if(b.bType==='tower')return'Урон +6 за уровень, +35% HP (макс. ур. '+MAXLVL+')';
 if(b.bType==='market')return'Доход +(2 + ваши деревни) за уровень (сейчас +'+((2+countVillages(b.side))*b.lvl)+'/ход)';
 if(b.bType==='sawmill')return'Доход +2 золота за каждую вашу деревню за уровень';
 if(b.bType==='warehouse')return'Доход +1 золото за каждого вашего юнита за уровень';
 if(b.bType==='mine')return'Доход +5 золота за уровень каждый ход';
 if(b.bType==='arsenal')return'+7 к атаке всех ваших юнитов за уровень';
 return'+35% HP за уровень (макс. ур. '+MAXLVL+')';
}
export function canPlayerUpgradeB(b){
 return !!b&&b.side===0&&S&&S.turn===0&&!S.busy&&S.winner==null&&b.lvl<MAXLVL&&S.gold[0]>=bupgCost(b);
}
export function playerUpgradeB(b){
 if(!canPlayerUpgradeB(b)){
  if(S&&b&&b.side===0&&S.turn===0&&!S.busy&&b.lvl<MAXLVL&&S.gold[0]<bupgCost(b)){
   sound('error');const g=$('goldText');g.classList.add('flash');setTimeout(()=>g.classList.remove('flash'),400);
  }
  return;
 }
 const c=bupgCost(b),old=b.maxHp;
 S.gold[0]-=c;b.lvl++;
 b.maxHp=Math.round(BUILDS[b.bType].hp*upgMult(b.lvl));
 b.hp=Math.min(b.maxHp,b.hp+(b.maxHp-old));
 sound('upg');
 if(S.stats)S.stats.upg++;
 addPopup(b.x,b.y,'★ Ур. '+b.lvl,'#fbbf24');
 log(`${BUILDS[b.bType].name} улучшена до ур. ${b.lvl} (−${c} 💰)`,'#fde68a');
 updateHUD();
}
export function bcard(b,isSel){
 const d=BUILDS[b.bType],mine=b.side===0;
 const stars='★'.repeat(b.lvl)+'☆'.repeat(MAXLVL-b.lvl);
 const r=Math.max(0,b.hp/b.maxHp);
 const bar=r>.6?'#22c55e':r>.3?'#eab308':'#ef4444';
 let up='';
 if(mine){
  if(b.lvl>=MAXLVL)up='<div class="upgRow"><button class="upgBtn" disabled>⭐ Улучшена до максимума</button></div>';
  else{
   const c=bupgCost(b),ok=canPlayerUpgradeB(b);
   up='<div class="upgRow"><button class="upgBtn" id="upgBBtn" data-bid="'+b.id+'"'+(ok?'':' disabled')+
    ' title="'+bHint(b)+'">⬆ Улучшить до ур. '+(b.lvl+1)+' — <b>'+c+'</b> 💰</button></div>'+
    '<div class="upgHint">'+bHint(b)+'</div>';
  }
 }
 const status=isSel?'Стройте на равнине в зоне вашего штаба (5 клеток). ПКМ или Esc — отмена.':d.desc;
 return '<div class="ucard '+(mine?'mine':'foe')+'">'+
  '<div class="uhead"><span class="uic">'+d.icon+'</span>'+
   '<div class="ut"><b>'+d.name+'</b><span class="usub">'+SIDES[b.side].name+' · <i class="stars">'+stars+'</i> Ур. '+b.lvl+'/'+MAXLVL+'</span></div>'+
   '<span class="utag">'+(mine?'ВАША':'ВРАГ')+'</span></div>'+
  '<div class="hp"><i style="width:'+(r*100)+'%;background:'+bar+'"></i><span>'+Math.max(0,Math.round(b.hp))+' / '+b.maxHp+' HP</span></div>'+
  '<div class="stats">'+
   '<div><label>Уровень</label><b>'+b.lvl+'/'+MAXLVL+'</b></div>'+
   '<div><label>Эффект</label><b style="font-size:12px">'+bEffect(b)+'</b></div>'+
   '<div><label>Оборона</label><b>'+Math.round(DEF.building*100)+'%</b></div>'+
   '<div><label>Улучш.</label><b>'+bupgCost(b)+'</b></div>'+
  '</div>'+up+
  '<div class="ustatus">'+status+'</div></div>';
}
export function updateInfo(){
 if(!S)return;
 if(hover&&!inB(hover.x,hover.y))setHover(null);
 const el=$('info'),lbl=$('infoLbl');
 const sel=S.sel,selB=S.selB,h=hover;
 const hu=h?unitAt(h.x,h.y):null;
 const hb=h?buildAt(h.x,h.y):null;
 const ht=h?tile(h.x,h.y):null;
 let html='',head='Подсказки';
 if(sel&&!sel.dead){
  head='Выбранный юнит';
  html+=card(sel,true);
  if(h&&ht&&!sel.acted&&!(h.x===sel.x&&h.y===sel.y)){
   const tgt=actionTargets(sel,sel.x,sel.y).find(t=>t.x===h.x&&t.y===h.y);
   if(tgt&&tgt.side!==sel.side){
    const r=dmgRange(sel,tgt);
    const dist=cheb(sel.x,sel.y,tgt.x,tgt.y);
    let s='По '+nm(tgt)+': ~'+r[0]+'–'+r[1]+' урона';
    if(tgt.isHQ)s+=', ответа не будет';
    else if(tgt.isBarr||tgt.bType)s+=', ответа не будет';
    else if(TYPES[tgt.type]&&TYPES[tgt.type].range>=dist){const cr=dmgRange(tgt,sel);s+=', в ответ ~'+cr[0]+'–'+cr[1];}
    else s+=', в ответа не будет';
    html+='<div class="pred">'+s+'</div>';
   }else if(tgt&&sel.type==='healer'){
    html+='<div class="pred heal">Лечение: +'+Math.min(sel.heal,tgt.maxHp-tgt.hp)+'</div>';
   }
  }
 }else if(selB&&!selB.dead){
  head='Постройка';
  html+=bcard(selB,true);
 }else if(hu){
  head='Юнит на клетке';
  html+=card(hu,false);
 }else if(hb){
  head='Постройка';
  html+=bcard(hb,false);
  }else if(S.selT){
   const tw=S.selT,ts=towerStats(tw),max=tw.lvl>=towerMaxLvl(),cst=towerUpgradeCost(tw);
   head='Башня';
   html='<div class="ucard mine"><div class="uhead"><span class="uic">'+TOWERS[tw.type].icon+'</span>'+
    '<div class="ut"><b>'+TOWERS[tw.type].name+' СѓСЂ. '+tw.lvl+'/'+towerMaxLvl()+'</b><span class="usub">'+TOWERS[tw.type].desc+'</span></div></div>'+
    '<div class="stats"><div><label> ! U </label><b>'+ts.damage+'</b></div>'+
    '<div><label>Дальн.</label><b>'+ts.range.toFixed(1)+'</b></div>'+
    '<div><label>Скорость</label><b>'+ts.rate.toFixed(2)+'</b></div>'+
    '<div><label>Уровень</label><b>'+tw.lvl+'</b></div></div>'+
    (max?'<div class="upgRow"><button class="upgBtn" disabled>⭐ Максимальный уровень</button></div>':
    '<div class="upgRow"><button class="upgBtn" id="upgTbtn" data-tid="'+tw.id+'"'+(S.gold[0]<cst?' disabled':'')+'>⬆ Улучшить до ур. '+(tw.lvl+1)+' — <b>'+cst+'</b> 💰</button></div>')+
    '</div>';
  }else if(ht){
  head='Клетка';
  const ico={plain:'🌾',forest:'🌲',mountain:'⛰️',water:'🌊',village:'🏘️',hq:'🏰',barricade:'🚧'};
  const name=TNAME[ht.t].replace(/\s*\(.*\)/,'');
  let desc='';
  if(ht.t==='village')desc='Даёт +2 золота владельцу ('+(ht.owner==null?'никто':SIDES[ht.owner].name)+'). Захват: просто встаньте на клетку.';
  else if(ht.t==='hq')desc='HP: '+Math.max(0,ht.hp)+'/'+ht.maxHp+'. Разрушьте его ради победы! Даёт +5 золота.';
  else if(ht.t==='barricade')desc='HP: '+Math.max(0,ht.hp)+'/'+ht.maxHp+'. Преграда: через неё нельзя пройти, но её можно разрушить атакой.';
  else if(ht.t==='mountain')desc='Сюда нельзя войти — непроходимая преграда.';
  else if(ht.t==='water')desc='Непроходимая вода. Переходите по мостам — светлым клеткам над рекой — или ищите обход.';
  else if(ht.t==='forest')desc='Оборона юнита здесь +30%, но вход стоит 2 очка движения.';
  else desc='Открытая местность: защита не даётся, движение стоит 1 очко.';
  html='<div class="tcard"><div class="uhead"><span class="uic">'+ico[ht.t]+'</span>'+
   '<div class="ut"><b>'+name+'</b><span class="usub">'+TNAME[ht.t]+'</span></div></div>'+
   '<div class="ustatus">'+desc+'</div></div>';
 }else{
  head='Подсказки';
  html='<div class="tips">'+
   '<div class="tipRow"><b>1–6</b><span>нанять юнита из панели снизу</span></div>'+
   '<div class="tipRow"><b>F W T M</b><span>ферма, стена, башня, рынок</span></div>'+
   '<div class="tipRow"><b>S A D R</b><span>лесопилка, арсенал, склад, рудник</span></div>'+
   '<div class="tipRow"><b>Клик</b><span>выбор, движение, атака</span></div>'+
   '<div class="tipRow"><b>ПКМ / Esc</b><span>отмена действия</span></div>'+
   '<div class="tipRow"><b>Улучшить</b><span>выделите юнита или постройку — ур. 3</span></div>'+
   '<div class="tipRow"><b>Цель</b><span>разрушить штаб противника</span></div>'+
   '</div>';
 }
 lbl.textContent=head;
 el.innerHTML=html;
 syncCancelBtn();
}
export function syncCancelBtn(){
 const b=$('cancelBtn'),mc=$('mCancel');
 if(!b)return;
 const on=!!(S&&!S.busy&&S.turn===0&&S.winner==null&&(S.spawn||S.build||S.sel||S.selB));
 b.hidden=!on;
 if(mc){mc.disabled=!on;}
}
/* ===== UI ===== */
export function buildShop(){
 const wrap=$('shop');
 if(S&&S.mode==='towers'){buildTowerShop();return;}
 let i=0;
 for(const type in TYPES){
  const d=TYPES[type];
  const b=document.createElement('button');
  b.type='button';b.className='sCard tt-'+type;
  b.innerHTML='<span class="sIc">'+d.icon+'</span>'+
   '<span class="sBody"><span class="sTop"><i class="sKey">'+(i+1)+'</i><span class="sNm">'+d.name+'</span></span>'+
   '<span class="sSt">⚔'+d.atk+' · ❤'+d.hp+' · ⇄'+d.move+(d.range>1?' · 🎯'+d.range:'')+(d.heal?' · 💚'+d.heal:'')+(d.splash?' · 💥площадь':'')+'</span></span>'+
   '<span class="cost sCost">'+d.cost+' 💰</span>';
  b.title=d.desc+'  (Атака '+d.atk+', HP '+d.hp+', Шаг '+d.move+', дальность '+d.range+(d.heal?', лечение '+d.heal:'')+(d.splash?', урон по площади':'')+')';
  b.addEventListener('click',()=>buy(type));
  wrap.appendChild(b);shopBtns[type]=b;
  i++;
 }
}
const BUILD_KEY={farm:'F',wall:'W',tower:'T',market:'M',sawmill:'S',arsenal:'A',warehouse:'D',mine:'R'};
function bStatLine(type){
 if(type==='farm')return'+3 💰/ур.';
 if(type==='tower')return'12+6 ур./ход';
 if(type==='market')return'+(2+деревни) 💰/ур.';
 if(type==='sawmill')return'+2/деревня/ур.';
 if(type==='warehouse')return'+1/юнит/ур.';
 if(type==='mine')return'+5 💰/ур.';
 if(type==='arsenal')return'+7 атаки/ур.';
 return'❤'+BUILDS[type].hp+' · непрох.';
}
export function buildBShop(){
 const wrap=$('bShop');
 for(const type in BUILDS){
  const d=BUILDS[type];
  const b=document.createElement('button');
  b.type='button';b.className='sCard tt-'+type;
  b.innerHTML='<span class="sIc">'+d.icon+'</span>'+
   '<span class="sBody"><span class="sTop"><i class="sKey">'+(BUILD_KEY[type]||'')+'</i><span class="sNm">'+d.name+'</span></span>'+
   '<span class="sSt">'+bStatLine(type)+'</span></span>'+
   '<span class="cost sCost">'+d.cost+' 💰</span>';
  b.title=d.desc+'  ('+bStatLine(type)+')';
  b.addEventListener('click',()=>buildMode(type));
  wrap.appendChild(b);buildBtns[type]=b;
 }
}
/* ===== РЕЖИМ ОБОРОНЫ: магазин башен и панель волн ===== */
export function buildTowerShop(){
 const wrap=$('shop');
 wrap.innerHTML='';
 for(const key in TOWERS){
  const d=TOWERS[key];
  const b=document.createElement('button');
  b.type='button';b.className='sCard tt-'+key;
  b.innerHTML='<span class="sIc">'+d.icon+'</span>'+
   '<span class="sBody"><span class="sTop"><i class="sKey">'+d.cost+'</i><span class="sNm">'+d.name+'</span></span>'+
   '<span class="sSt">урон '+d.damage+' · дальн. '+d.range+(d.splash?' · площадь':'')+(d.slow?' · замедл.':'')+(d.stun?' · оглуш.':'')+'</span></span>'+
   '<span class="cost sCost">'+d.cost+' 💰</span>';
  b.title=d.name+' — '+d.desc+'  (урон '+d.damage+', дальность '+d.range+')';
  b.addEventListener('click',()=>buy('T:'+key));
  wrap.appendChild(b);
 }
}
export function renderWavePanel(){
 const box=$('waveBox');
 if(!box)return;
 const on=!!(S&&S.mode==='towers');
 box.hidden=!on;
 if(!on||!S||!S.wave)return;
 const w=S.wave;
 let h='<div class="wrow"><b>Волна '+(w.active?w.n:Math.min(w.n+1,WAVES))+'/'+WAVES+'</b>'+
  (w.active?'<span class="wl">идёт бой</span>':'<span class="wl">стройте башни</span>')+'</div>';
 h+='<div class="wrow">Врагов: '+w.enemies.length+' · Штаб: '+Math.max(0,Math.round(S.hq[0].hp))+' HP</div>';
 if(!S.towers.length)h+='<div class="whint">Покупайте башни и ставьте их рядом с путём. Нажмите «Волна», чтобы начать.</div>';
 for(const t of S.towers){
  const st=towerStats(t),cost=towerUpgradeCost(t),max=t.lvl>=towerMaxLvl();
  h+='<div class="wt"><span>'+TOWERS[t.type].icon+' '+TOWERS[t.type].name+' <i>ур.'+t.lvl+'</i> · '+st.damage+' урона</span>'+
   (max?'<span class="wmax">MAX</span>':'<button class="wtUp" data-tid="'+t.id+'"'+(S.gold[0]<cost?' disabled':'')+'>⬆ '+cost+'</button>')+'</div>';
 }
 const info=$('waveInfo');
 info.innerHTML=h;
 info.querySelectorAll('.wtUp').forEach(b=>b.addEventListener('click',e=>{
  e.stopPropagation();
  const t=S.towers.find(x=>x.id==b.dataset.tid);
  if(t)playerUpgradeTower(t);
 }));
}
export function bindHotkeys(){
 document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){cancelMode();return;}
 if(!S||S.busy||S.turn!==0||S.winner!=null||!$('menu').hidden)return;
 const BUILD_KEYS={f:'farm',w:'wall',t:'tower',m:'market',s:'sawmill',a:'arsenal',d:'warehouse',r:'mine'};
 if(e.key>='1'&&e.key<=String(Object.keys(TYPES).length)){
  const t=Object.keys(TYPES)[+e.key-1];
  if(t){buy(t);e.preventDefault();}
 }else if(BUILD_KEYS[e.key.toLowerCase()]){
  buildMode(BUILD_KEYS[e.key.toLowerCase()]);e.preventDefault();
 }else if(e.key==='e'||e.key==='E'){
  endTurn();e.preventDefault();
 }
});
}
$('info').addEventListener('click',e=>{
 const b=e.target.closest?e.target.closest('#upgBtn'):null;
 if(b&&!b.disabled&&S){
  const u=S.units.find(x=>x.id===+b.dataset.uid);
  if(u){playerUpgrade(u);return;}
 }
 const tb=e.target.closest?e.target.closest('#upgTbtn'):null;
 if(tb&&!tb.disabled&&S){
  const t=S.towers.find(x=>x.id==tb.dataset.tid);
  if(t){playerUpgradeTower(t);return;}
 }
 const bb=e.target.closest?e.target.closest('#upgBBtn'):null;
 if(bb&&!bb.disabled&&S){
  const bld=S.builds.find(x=>x.id===+bb.dataset.bid);
  if(bld)playerUpgradeB(bld);
 }
});
$('endBtn').addEventListener('click',endTurn);
$('mEnd').addEventListener('click',endTurn);
$('mCancel').addEventListener('click',cancelMode);
$('cancelBtn').addEventListener('click',cancelMode);
$('resetBtn').addEventListener('click',()=>{if(S)newGame(S.diff,S.mapId,S.mode,S.level);});
$('menuBtn').addEventListener('click',showMenu);
 $('camRstBtn').addEventListener('click',()=>{
  if(window.MW3D&&window.MW3D.reset){window.MW3D.reset();sound('select');}
 });
  $('camBtn').addEventListener('click',()=>{
  if(window.MW3D&&window.MW3D.toggleCam){window.MW3D.toggleCam();sound('select');}
 });
 $('sndBtn').addEventListener('click',()=>{
 setMuted(!muted);
 try{localStorage.setItem('mw_muted',muted?'1':'0');}catch(e){}
 const b=$('sndBtn');b.textContent=muted?'🔇':'🔊';b.classList.toggle('off',muted);
 if(!muted)sound('coin');
});
$('againBtn').addEventListener('click',()=>newGame(S&&S.diff,S&&S.mapId,S&&S.mode,S&&S.level));
document.querySelectorAll('.tabBtn').forEach(b=>b.addEventListener('click',()=>{
 selTab=b.dataset.tab;
 applyTab();
 sound('select');
}));
document.querySelectorAll('.modeBtn').forEach(b=>b.addEventListener('click',()=>{
 selMode=b.dataset.mode;
 applyModeUI();
 sound('select');
}));
document.querySelectorAll('.mapBtn').forEach(b=>b.addEventListener('click',()=>{
 selMap=b.dataset.m;
 document.querySelectorAll('.mapBtn').forEach(x=>x.classList.toggle('active',x===b));
 sound('select');
}));
document.querySelectorAll('.dBtn').forEach(b=>b.addEventListener('click',()=>{
 $('menu').hidden=true;
 newGame(b.dataset.d,selMode==='classic'?selMap:null,selMode);
}));
$('mResume').addEventListener('click',()=>{$('menu').hidden=true;});
