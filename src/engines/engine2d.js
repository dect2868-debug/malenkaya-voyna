/* 2D-движок: отрисовка на canvas с перспективой клеток. */
import {CELL,COLS,ROWS,W,H,SIDES,BUILDS,TYPES,MAPS,MAXLVL} from '../core/data.js';
import {S,hover,popups,prunePopups,setHover} from '../core/state.js';
import {inB,rr,shadeC,$,hash} from '../core/util.js';
import {texTile} from '../core/textures.js';
import {spawnTiles,canBuildAt} from '../core/map.js';
import {handleClick,cancelMode,actionTargets} from '../core/rules.js';
import {updateInfo} from '../core/ui.js';
import {tickTowers,enemyPos,TOWERS} from '../core/towers.js';
const cv=$('cv'),CTX=cv.getContext('2d');
const terrainCv=document.createElement('canvas');terrainCv.width=W;terrainCv.height=H;
/* ===== 3D-ПЕРСПЕКТИВА: камера смотрит на поле с наклоном ===== */
export const KTOP=.74,KBOT=1;                       /* масштаб дальнего (верх) и близкого (низ) края */
const kAt=ry=>KTOP+(KBOT-KTOP)*ry/ROWS;      /* масштаб на глубине ry (0..ROWS) */
const HSUM=CELL*(KTOP*ROWS+(KBOT-KTOP)*ROWS/2);
const Y0=(H-HSUM)/2;                         /* поле отцентрировано по вертикали */
const syAt=ry=>Y0+CELL*(KTOP*ry+(KBOT-KTOP)*ry*ry/(2*ROWS));   /* мир → экран: Y */
export function ryAt(sy){                           /* экран → мир: глубина (точное решение квадратного) */
 const a=CELL*(KBOT-KTOP)/(2*ROWS),b=CELL*KTOP,c=Y0-sy;
 return(-b+Math.sqrt(Math.max(0,b*b-4*a*c)))/(2*a);
}
export function w2s(wx,wy){                         /* мировая точка (пиксели 0..768/0..512) → экран + масштаб */
 const ry=wy/CELL,k=kAt(ry);
 return{x:(wx-W/2)*k+W/2,y:syAt(ry),k};
}
export function s2w(sx,sy){                         /* экранные координаты → мировые */
 const ry=ryAt(sy),k=kAt(ry);
 return{x:(sx-W/2)/k+W/2,y:ry*CELL};
}
export function tileQuad(x,y){                      /* точная трапеция клетки */
 const yt=syAt(y),yb=syAt(y+1),kt=kAt(y),kb=kAt(y+1);
 const wt=CELL*kt,wb=CELL*kb;
 const xt=(W-COLS*wt)/2+x*wt,xb=(W-COLS*wb)/2+x*wb;
 return{yt,yb,wt,wb,xt,xb};
}
export function tileT(c,x,y){                       /* аффин клетки: равномерный масштаб, без наклона объектов */
 const q=tileQuad(x,y),a=(q.wt+q.wb)/2/CELL,d=(q.yb-q.yt)/CELL;
 const cx=(q.xt+q.wt/2+q.xb+q.wb/2)/2;
 c.transform(a,0,0,d,cx-a*CELL/2,q.yt);
}
export function quadPath(c,x,y){
 const q=tileQuad(x,y);
 c.beginPath();c.moveTo(q.xt,q.yt);c.lineTo(q.xt+q.wt,q.yt);
 c.lineTo(q.xb+q.wb,q.yb);c.lineTo(q.xb,q.yb);c.closePath();
}
export function drawTerrain(){
 const c=terrainCv.getContext('2d');
 c.clearRect(0,0,W,H);
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  const t=S.map[y][x];
  const h=[hash(x,y),hash(x+41,y+13),hash(x*5+3,y*7+29),hash(x*11+7,y*3+5)];
  c.save();quadPath(c,x,y);c.clip();tileT(c,x,y);
  texTile(c,x,y,t,h);
  c.restore();
 }
 /* воздушная перспектива: дальние ряды уходят в лёгкую дымку */
 const ag=c.createLinearGradient(0,Y0,0,Y0+HSUM);
 ag.addColorStop(0,'rgba(170,205,255,.22)');
 ag.addColorStop(.5,'rgba(170,205,255,0)');
 c.fillStyle=ag;c.fillRect(0,Y0,W,HSUM);
 /* сетка клеток по трапециям */
 c.strokeStyle='rgba(0,0,0,.08)';c.lineWidth=1;
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){quadPath(c,x,y);c.stroke();}
}
/* движущиеся блики на воде (рисуются каждый кадр) */
export function drawWaterFx(){
 if(!S||!S.map)return;
 const t=performance.now()/1000;
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  if(S.map[y][x].t!=='water')continue;
  const h1=hash(x,y),h2=hash(x+9,y+31);
  CTX.save();quadPath(CTX,x,y);CTX.clip();tileT(CTX,x,y);
  const ox=Math.sin(t*1.1+h1*7)*7;
  CTX.fillStyle='rgba(226,240,255,.40)';
  CTX.beginPath();CTX.ellipse(18+ox,16+h1*22,9,2.6,0,0,7);CTX.fill();
  CTX.fillStyle='rgba(255,255,255,.32)';
  CTX.beginPath();CTX.ellipse(46-ox*.7,42+h2*12,7,2.2,0,0,7);CTX.fill();
  CTX.fillStyle='rgba(147,197,253,.35)';
  CTX.beginPath();CTX.ellipse(32+ox*.5,30+h2*20,5,1.8,0,0,7);CTX.fill();
  CTX.restore();
 }
}
/* ===== ОБЪЕКТЫ ПОЛЯ: стоят вертикально, масштаб по глубине ===== */
export function drawFeatures(){
 const c=CTX;
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  const t=S.map[y][x];
  if(t.t!=='forest'&&t.t!=='mountain'&&t.t!=='village'&&t.t!=='hq')continue;
  const h1=hash(x,y),h2=hash(x+41,y+13),h3=hash(x*5+3,y*7+29),h4=hash(x*11+7,y*3+5);
  c.save();tileT(c,x,y);
  const px=0,py=0;
  if(t.t==='forest'){
   c.fillStyle='rgba(0,0,0,.18)';c.fillRect(px,py,CELL,CELL);
   c.fillStyle='rgba(0,0,0,.22)';
   c.beginPath();c.ellipse(px+32,py+54,27,8,0,0,7);c.fill();
   const trees=[[20+(h1*8-4),38+(h2*6-3),11],[44+(h3*6-3),44+(h4*4-2),9],[33+(h2*6-3),24+(h1*5-2),10]];
   for(const[tx0,ty0,r]of trees){
    const tx=px+tx0,ty=py+ty0;
    c.fillStyle='#6b4423';
    c.beginPath();c.moveTo(tx-3,ty+r*.7);c.lineTo(tx-2,ty-r*.2);c.lineTo(tx+2,ty-r*.2);c.lineTo(tx+3,ty+r*.7);c.closePath();c.fill();
    c.fillStyle='#1c5f31';
    c.beginPath();c.arc(tx-r*.55,ty-r*.35,r*.62,0,7);c.arc(tx+r*.55,ty-r*.35,r*.62,0,7);c.arc(tx,ty-r*.85,r*.7,0,7);c.fill();
    c.fillStyle='#2c8a45';
    c.beginPath();c.arc(tx-r*.3,ty-r*.65,r*.5,0,7);c.arc(tx+r*.4,ty-r*.5,r*.45,0,7);c.fill();
    c.fillStyle='rgba(174,255,200,.35)';
    c.beginPath();c.arc(tx-r*.25,ty-r*.95,r*.28,0,7);c.fill();
   }
  }else if(t.t==='mountain'){
   c.fillStyle='rgba(0,0,0,.16)';c.fillRect(px,py,CELL,CELL);
   c.fillStyle='rgba(0,0,0,.25)';
   c.beginPath();c.ellipse(px+32,py+55,26,7,0,0,7);c.fill();
   const mx=px+26+(h1*8-4),my=py+8;
   const mg=c.createLinearGradient(px,py+8,px,py+58);
   mg.addColorStop(0,'#aeb6c0');mg.addColorStop(.5,'#8b95a1');mg.addColorStop(1,'#5f6874');
   c.fillStyle=mg;
   c.beginPath();c.moveTo(px+5,py+58);c.lineTo(mx,my);c.lineTo(px+40+(h2*6-3),py+30);c.lineTo(px+59,py+58);c.closePath();c.fill();
   c.fillStyle='rgba(0,0,0,.25)';
   c.beginPath();c.moveTo(mx,my);c.lineTo(px+40+(h2*6-3),py+30);c.lineTo(px+59,py+58);c.lineTo(px+40,py+58);c.closePath();c.fill();
   c.fillStyle='#f1f5f9';
   c.beginPath();c.moveTo(mx,my);c.lineTo(mx+9,my+17);c.lineTo(mx+4,my+14);c.lineTo(mx-1,py+19);c.lineTo(mx-6,py+15);c.closePath();c.fill();
   c.fillStyle='#4b5563';
   c.beginPath();c.ellipse(px+13,py+56,5,3,0,0,7);c.ellipse(px+50,py+57,4,2.4,0,0,7);c.fill();
  }else if(t.t==='village'){
   c.fillStyle='rgba(0,0,0,.12)';c.fillRect(px,py,CELL,CELL);
   c.fillStyle='rgba(0,0,0,.2)';
   c.beginPath();c.ellipse(px+32,py+54,25,7,0,0,7);c.fill();
   c.fillStyle='rgba(214,195,154,.45)';
   c.beginPath();c.ellipse(px+32,py+52,24,7,0,0,7);c.fill();
   c.fillStyle='rgba(0,0,0,.25)';
   c.beginPath();c.ellipse(px+28,py+52,17,5,0,0,7);c.fill();
   const hx=px+13,hy=py+30,hw=30,hh=20;
   const wg=c.createLinearGradient(px,hy,px,hy+hh);
   wg.addColorStop(0,'#f2e7c6');wg.addColorStop(1,'#d9c9a0');
   c.fillStyle=wg;c.fillRect(hx,hy,hw,hh);
   c.strokeStyle='rgba(90,70,40,.5)';c.lineWidth=1;c.strokeRect(hx+.5,hy+.5,hw-1,hh-1);
   c.fillStyle='#b5472f';
   c.beginPath();c.moveTo(hx-5,hy+1);c.lineTo(hx+hw/2,hy-14);c.lineTo(hx+hw+5,hy+1);c.closePath();c.fill();
   c.fillStyle='rgba(0,0,0,.2)';
   c.beginPath();c.moveTo(hx+hw/2,hy-14);c.lineTo(hx+hw+5,hy+1);c.lineTo(hx+hw/2,hy+1);c.closePath();c.fill();
   c.fillStyle='#7c4a1e';c.fillRect(hx+13,hy+9,7,11);
   c.fillStyle='#7dd3fc';c.fillRect(hx+4,hy+6,6,6);
   c.strokeStyle='rgba(0,0,0,.3)';c.strokeRect(hx+4.5,hy+6.5,5,5);
   c.fillStyle='#8b5a2b';c.fillRect(hx+23,hy-10,4,9);
   c.fillStyle='rgba(255,255,255,.35)';
   c.beginPath();c.arc(hx+25,hy-14,3,0,7);c.arc(hx+28,hy-19,2.4,0,7);c.fill();
   c.fillStyle='#a9713f';c.fillRect(px+46,py+38,13,12);
   c.fillStyle='#7c4a1e';
   c.beginPath();c.moveTo(px+44,py+38);c.lineTo(px+52.5,py+31);c.lineTo(px+61,py+38);c.closePath();c.fill();
   c.strokeStyle='#374151';c.lineWidth=2;
   c.beginPath();c.moveTo(px+8,py+34);c.lineTo(px+8,py+12);c.stroke();
   c.fillStyle=t.owner==null?'#9ca3af':SIDES[t.owner].color;
   c.beginPath();c.moveTo(px+9,py+13);c.lineTo(px+21,py+17);c.lineTo(px+9,py+21);c.closePath();c.fill();
   if(t.owner!=null){c.fillStyle='#fbbf24';c.font='bold 10px Segoe UI';c.textAlign='right';c.fillText('+2',px+61,py+62);c.textAlign='left';}
  }else{
   c.fillStyle='rgba(0,0,0,.14)';c.fillRect(px,py,CELL,CELL);
   c.fillStyle='rgba(0,0,0,.28)';
   c.beginPath();c.ellipse(px+32,py+57,27,6,0,0,7);c.fill();
   const sg=c.createLinearGradient(px,py+20,px,py+56);
   sg.addColorStop(0,'#c8d0da');sg.addColorStop(1,'#828d9a');
   c.fillStyle=sg;c.fillRect(px+12,py+26,40,29);
   c.fillStyle='#b3bdc9';
   for(let i=0;i<4;i++)c.fillRect(px+12+i*11,py+20,7,7);
   const tg=c.createLinearGradient(px,py+14,px,py+56);
   tg.addColorStop(0,'#b9c3cf');tg.addColorStop(1,'#79848f');
   c.fillStyle=tg;
   c.fillRect(px+5,py+22,11,33);c.fillRect(px+48,py+22,11,33);
   c.fillStyle='#a9b4c1';
   c.fillRect(px+4,py+16,13,7);c.fillRect(px+47,py+16,13,7);
   c.fillStyle='#c8d0da';
   c.fillRect(px+4,py+13,4,5);c.fillRect(px+13,py+13,4,5);
   c.fillRect(px+47,py+13,4,5);c.fillRect(px+56,py+13,4,5);
   c.fillStyle='#39414d';
   c.beginPath();c.moveTo(px+25,py+55);c.lineTo(px+25,py+44);c.arc(px+32,py+44,7,Math.PI,0);c.lineTo(px+39,py+55);c.closePath();c.fill();
   c.fillStyle='#2b3442';
   c.fillRect(px+16,py+32,5,7);c.fillRect(px+43,py+32,5,7);
   c.fillStyle='rgba(255,220,120,.9)';
   c.beginPath();c.arc(px+22,py+47,2,0,7);c.arc(px+42,py+47,2,0,7);c.fill();
   c.strokeStyle='#374151';c.lineWidth=2;
   c.beginPath();c.moveTo(px+32,py+13);c.lineTo(px+32,py+3);c.stroke();
   c.fillStyle=SIDES[t.owner].color;
   c.beginPath();c.moveTo(px+33,py+4);c.lineTo(px+49,py+8);c.lineTo(px+33,py+12);c.closePath();c.fill();
   c.fillStyle='#fbbf24';c.font='bold 10px Segoe UI';c.textAlign='right';
   c.fillText('+5',px+61,py+62);c.textAlign='left';
  }
  c.restore();
 }
}
export function drawHqBar(h){
 if(h.hp<=0)return;
 const w=46;
 CTX.save();
 const p=w2s(h.x*CELL,h.y*CELL);
 CTX.translate(p.x,p.y);CTX.scale(p.k,p.k);
 const bx=(CELL-w)/2,by=3;
 CTX.fillStyle='rgba(0,0,0,.7)';CTX.fillRect(bx-1,by-1,w+2,9);
 const r=Math.max(0,h.hp/h.maxHp);
 CTX.fillStyle=r>.6?'#22c55e':r>.3?'#eab308':'#ef4444';
 CTX.fillRect(bx,by,w*r,7);
 CTX.restore();
}
export function drawBarrs(){
 const c=CTX;
 for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
  const t=S.map[y][x];
  if(t.t!=='barricade')continue;
  const px=0,py=0;
  c.save();tileT(c,x,y);
  c.fillStyle='rgba(0,0,0,.28)';
  c.beginPath();c.ellipse(px+32,py+54,25,7,0,0,7);c.fill();
  const wg=c.createLinearGradient(px,py+26,px,py+52);
  wg.addColorStop(0,'#a9713f');wg.addColorStop(1,'#6f451f');
  c.fillStyle=wg;
  rr(c,px+4,py+27,56,9,4);c.fill();
  rr(c,px+4,py+43,56,9,4);c.fill();
  for(let i=0;i<4;i++){
   const bx=px+7+i*13;
   const pg=c.createLinearGradient(bx,py+14,bx+11,py+56);
   pg.addColorStop(0,'#c99a5f');pg.addColorStop(1,'#9a6a38');
   c.fillStyle=pg;
   rr(c,bx,py+14+(i%2?3:0),11,42-(i%2?3:0),3);c.fill();
   c.strokeStyle='rgba(70,40,15,.55)';c.lineWidth=1;
   c.beginPath();c.moveTo(bx+2.5,py+19);c.lineTo(bx+2.5,py+51);c.stroke();
   c.fillStyle='#3f3f46';
   c.beginPath();c.arc(bx+5.5,py+31,1.6,0,7);c.fill();
  }
  const w=44,bx=px+10,by=py+4;
  c.fillStyle='rgba(0,0,0,.7)';c.fillRect(bx-1,by-1,w+2,8);
  const r=Math.max(0,t.hp/t.maxHp);
  c.fillStyle=r>.6?'#22c55e':r>.3?'#eab308':'#ef4444';
  c.fillRect(bx,by,w*r,6);
  c.restore();
 }
}
export function drawBuilds(){
 const c=CTX;
 for(const b of S.builds){
  const px=0,py=0;
  c.save();tileT(c,b.x,b.y);
  c.globalAlpha=b.fade===undefined?1:b.fade;
  c.fillStyle='rgba(0,0,0,.3)';
  c.beginPath();c.ellipse(px+32,py+55,24,7,0,0,7);c.fill();
  if(b.bType==='farm'){
   const sg=c.createLinearGradient(px,py+12,px,py+56);
   sg.addColorStop(0,'#7a5230');sg.addColorStop(1,'#5a3b20');
   rr(c,px+5,py+13,54,41,6);c.fillStyle=sg;c.fill();
   c.strokeStyle='rgba(35,20,8,.6)';c.lineWidth=2;
   for(let i=0;i<4;i++){
    const ry=py+21+i*9;
    c.beginPath();c.moveTo(px+9,ry);c.lineTo(px+55,ry);c.stroke();
    for(let k=0;k<5;k++){
     const rx=px+12+k*10+(i%2?4:0);
     c.strokeStyle='#7ed957';c.lineWidth=2;
     c.beginPath();c.moveTo(rx,ry);c.lineTo(rx-2,ry-5);c.moveTo(rx,ry);c.lineTo(rx+2,ry-5);c.stroke();
    }
   }
   c.fillStyle='#fbbf24';
   for(let k=0;k<4;k++){c.beginPath();c.ellipse(px+14+k*12,py+17,2,3.4,0,0,7);c.fill();}
   c.strokeStyle='#374151';c.lineWidth=2;
   c.beginPath();c.moveTo(px+54,py+11);c.lineTo(px+54,py+2);c.stroke();
   c.fillStyle=SIDES[b.side].color;
   c.beginPath();c.moveTo(px+55,py+3);c.lineTo(px+63,py+5.5);c.lineTo(px+55,py+8);c.closePath();c.fill();
  }else if(b.bType==='wall'){
   const sg=c.createLinearGradient(px,py+16,px,py+54);
   sg.addColorStop(0,'#b8c0ca');sg.addColorStop(1,'#7d8792');
   rr(c,px+4,py+18,56,36,4);c.fillStyle=sg;c.fill();
   c.strokeStyle='rgba(60,70,80,.55)';c.lineWidth=1;
   const rows=[18,30,42];
   for(let i=0;i<3;i++){
    const y0=py+rows[i];
    c.beginPath();c.moveTo(px+5,y0+.5);c.lineTo(px+59,y0+.5);c.stroke();
    const off=i%2?11:24;
    for(let vx=px+off;vx<px+58;vx+=17){c.beginPath();c.moveTo(vx+.5,y0);c.lineTo(vx+.5,y0+12);c.stroke();}
   }
   c.beginPath();c.moveTo(px+5,py+54.5);c.lineTo(px+59,py+54.5);c.stroke();
   c.fillStyle='#aab4bf';
   for(let i=0;i<4;i++)c.fillRect(px+6+i*14,py+10,10,9);
   c.fillStyle=SIDES[b.side].color;
   c.beginPath();c.moveTo(px+26,py+25);c.lineTo(px+38,py+25);c.lineTo(px+38,py+39);
   c.lineTo(px+32,py+34);c.lineTo(px+26,py+39);c.closePath();c.fill();
  }else if(b.bType==='sawmill'){
   /* лесопилка: сарай, пила и брёвна */
   const sg=c.createLinearGradient(px,py+14,px,py+54);
   sg.addColorStop(0,'#9a6a38');sg.addColorStop(1,'#6b4423');
   rr(c,px+8,py+16,46,38,4);c.fillStyle=sg;c.fill();
   c.fillStyle='#5a3b20';
   c.beginPath();c.moveTo(px+4,py+16);c.lineTo(px+31,py+2);c.lineTo(px+58,py+16);c.closePath();c.fill();
   c.fillStyle='#c0cad6';
   c.beginPath();c.arc(px+34,py+34,8,0,7);c.fill();
   c.strokeStyle='#6b7280';c.lineWidth=1.4;
   for(let i=0;i<5;i++){const a=i*Math.PI/5;c.beginPath();c.moveTo(px+34,py+34);c.lineTo(px+34+Math.cos(a)*8,py+34+Math.sin(a)*8);c.stroke();}
   c.fillStyle='#7c4a1e';
   for(let i=0;i<3;i++){rr(c,px+6+i*7,py+48,11,7,3);c.fill();}
   c.fillStyle=SIDES[b.side].color;
   c.beginPath();c.moveTo(px+31,py+2);c.lineTo(px+43,py+4.5);c.lineTo(px+31,py+7);c.closePath();c.fill();
  }else if(b.bType==='arsenal'){
   /* арсенал: стальной ангар, ящики и пушка */
   const sg=c.createLinearGradient(px,py+14,px,py+56);
   sg.addColorStop(0,'#9aa3ae');sg.addColorStop(1,'#5f6874');
   rr(c,px+8,py+18,48,38,4);c.fillStyle=sg;c.fill();
   c.fillStyle='#7d8691';
   c.beginPath();c.moveTo(px+4,py+18);c.lineTo(px+32,py+6);c.lineTo(px+60,py+18);c.closePath();c.fill();
   c.fillStyle='#39414d';
   rr(c,px+24,py+34,16,22,3);c.fill();
   c.fillStyle='rgba(255,255,255,.14)';
   rr(c,px+26,py+36,5,16,2);c.fill();
   c.fillStyle='#7c4a1e';
   rr(c,px+10,py+46,12,10,2);c.fill();
   c.fillStyle='#4b5563';
   c.beginPath();c.arc(px+14,py+46,4,0,7);c.fill();
   c.strokeStyle='#2b3442';c.lineWidth=3;
   c.beginPath();c.moveTo(px+44,py+50);c.lineTo(px+54,py+28);c.stroke();
   c.fillStyle='#1f2937';
   c.beginPath();c.ellipse(px+44,py+50,5,3,0,0,7);c.fill();
  }else if(b.bType==='warehouse'){
   /* склад: штабель, ящики и кран */
   const sg=c.createLinearGradient(px,py+14,px,py+56);
   sg.addColorStop(0,'#a9713f');sg.addColorStop(1,'#6b4423');
   rr(c,px+6,py+16,52,40,4);c.fillStyle=sg;c.fill();
   c.fillStyle='#5d452c';
   c.beginPath();c.moveTo(px+3,py+16);c.lineTo(px+32,py+3);c.lineTo(px+61,py+16);c.closePath();c.fill();
   c.fillStyle='#c9a227';
   rr(c,px+12,py+30,14,12,2);c.fill();
   c.fillStyle='#8b5a2b';
   rr(c,px+32,py+34,13,11,2);c.fill();
   c.strokeStyle='#4b5563';c.lineWidth=2;
   c.beginPath();c.moveTo(px+14,py+16);c.lineTo(px+14,py+4);c.lineTo(px+26,py+4);c.stroke();
   c.fillStyle='#9ca3af';
   rr(c,px+23,py+6,5,5,1);c.fill();
  }else if(b.bType==='mine'){
   /* рудник: штрек, вагонетка и рельсы */
   c.fillStyle='#5f6874';
   rr(c,px+8,py+18,40,38,4);c.fill();
   c.fillStyle='#111827';
   rr(c,px+18,py+28,20,20,3);c.fill();
   c.strokeStyle='#9ca3af';c.lineWidth=1.6;
   c.beginPath();c.moveTo(px+14,py+56);c.lineTo(px+56,py+56);c.stroke();
   c.beginPath();c.moveTo(px+14,py+60);c.lineTo(px+56,py+60);c.stroke();
   c.fillStyle='#7c4a1e';
   rr(c,px+30,py+40,16,12,2);c.fill();
   c.fillStyle='#fbbf24';
   c.beginPath();c.arc(px+38,py+38,4,0,7);c.fill();
   c.fillStyle='#4b5563';
   c.beginPath();c.arc(px+34,py+52,3,0,7);c.arc(px+42,py+52,3,0,7);c.fill();
  }else{
   const sg=c.createLinearGradient(px,py+14,px,py+56);
   sg.addColorStop(0,'#c2cad4');sg.addColorStop(1,'#7f8994');
   rr(c,px+15,py+16,34,40,4);c.fillStyle=sg;c.fill();
   c.fillStyle='#aab4bf';
   for(let i=0;i<3;i++)c.fillRect(px+13+i*13,py+9,10,9);
   c.fillStyle='#2b3442';
   rr(c,px+28,py+26,8,13,4);c.fill();
   c.fillStyle='rgba(255,255,255,.12)';
   rr(c,px+29,py+27,3,8,2);c.fill();
   c.strokeStyle='rgba(60,70,80,.45)';c.lineWidth=1;
   c.beginPath();c.moveTo(px+16,py+35);c.lineTo(px+48,py+35);c.moveTo(px+16,py+46);c.lineTo(px+48,py+46);c.stroke();
   c.strokeStyle='#374151';c.lineWidth=2;
   c.beginPath();c.moveTo(px+32,py+9);c.lineTo(px+32,py+1);c.stroke();
   c.fillStyle=SIDES[b.side].color;
   c.beginPath();c.moveTo(px+33,py+2);c.lineTo(px+47,py+5);c.lineTo(px+33,py+8);c.closePath();c.fill();
  }
  const w=42,bx=px+11,by=py+CELL-8;
  c.fillStyle='rgba(0,0,0,.7)';c.fillRect(bx-1,by-1,w+2,8);
  const r=Math.max(0,b.hp/b.maxHp);
  c.fillStyle=r>.6?'#22c55e':r>.3?'#eab308':'#ef4444';
  c.fillRect(bx,by,w*r,6);
  if(b.lvl>1){
   c.fillStyle='rgba(0,0,0,.55)';c.beginPath();c.arc(px+13,py+13,9,0,7);c.fill();
   c.fillStyle=b.lvl>=MAXLVL?'#f59e0b':'#fbbf24';c.beginPath();c.arc(px+13,py+13,8,0,7);c.fill();
   c.fillStyle='#1f2937';c.font='bold 12px Segoe UI';c.textAlign='center';c.textBaseline='middle';
   c.fillText(b.lvl,px+13,py+13.5);
   c.textBaseline='alphabetic';
  }
  if(b===S.selB){
   c.strokeStyle='rgba(255,255,255,.95)';c.lineWidth=3;
   rr(c,px+3,py+3,58,58,8);c.stroke();
  }
  c.globalAlpha=1;
  c.restore();
 }
}
/* ===== МОДЕЛЬКИ ЮНИТОВ: объёмные персонажи с бликами и тенями ===== */
export function drawUnit(u){
 const p=w2s(u.px+CELL/2+(u.ox||0),u.py+CELL/2+(u.oy||0));
 CTX.save();
 CTX.translate(p.x,p.y);CTX.scale(p.k,p.k);
 CTX.globalAlpha=(u.acted?.5:1)*(u.fade===undefined?1:u.fade);
 const sd=SIDES[u.side],col=sd.color,lt=sd.light;
 const dark=shadeC(col,.72);
 const t=performance.now();
 const bob=u.dead?0:Math.sin(t/420+u.id*1.7)*1.3;   /* лёгкое «дыхание» */
 /* --- тень на земле: мягкая + ядро, чуть смещена вправо --- */
 CTX.fillStyle='rgba(0,0,0,.20)';
 CTX.beginPath();CTX.ellipse(4,23,16,5.5,0,0,7);CTX.fill();
 CTX.fillStyle='rgba(0,0,0,.38)';
 CTX.beginPath();CTX.ellipse(0,23,13,4.5,0,0,7);CTX.fill();
 CTX.save();
 CTX.translate(0,bob);
 const hy=-11;                                   /* центр головы */
 const type=u.type;
 /* ===== тело ===== */
 if(type==='warrior'||type==='archer'||type==='knight'){
  /* ноги + сапоги */
  CTX.fillStyle='#273142';
  rr(CTX,-7.5,7,5.5,14,2.5);CTX.fill();
  rr(CTX,2,7,5.5,14,2.5);CTX.fill();
  CTX.fillStyle='#161d2a';
  rr(CTX,-9,18,7.5,6,2);CTX.fill();
  rr(CTX,1.5,18,7.5,6,2);CTX.fill();
  /* корпус: свет слева-сверху, тень справа */
  const tg=CTX.createLinearGradient(-11,-5,11,16);
  tg.addColorStop(0,lt);tg.addColorStop(.5,col);tg.addColorStop(1,dark);
  CTX.fillStyle=tg;
  rr(CTX,-11,-5,22,21,7);CTX.fill();
  CTX.save();rr(CTX,-11,-5,22,21,7);CTX.clip();
  CTX.fillStyle='rgba(0,0,0,.15)';CTX.fillRect(4,-5,9,21);
  CTX.fillStyle='rgba(255,255,255,.20)';CTX.fillRect(-11,-5,5,21);
  CTX.restore();
  /* ремень */
  CTX.fillStyle='#3b2b17';CTX.fillRect(-11,9,22,3.5);
  CTX.fillStyle='#f0b429';CTX.fillRect(-2,9,4.5,3.5);
  /* руки */
  const ag=CTX.createLinearGradient(0,-3,0,12);
  ag.addColorStop(0,lt);ag.addColorStop(1,dark);
  CTX.fillStyle=ag;
  rr(CTX,-15.5,-3,5,14,2.5);CTX.fill();
  rr(CTX,10.5,-3,5,14,2.5);CTX.fill();
 }else{
  /* мантия/роба: колокол с объёмом */
  const robe=()=>{
   CTX.beginPath();
   CTX.moveTo(-9,hy+7);CTX.lineTo(9,hy+7);
   CTX.quadraticCurveTo(12,17,13.5,24);CTX.lineTo(-13.5,24);
   CTX.quadraticCurveTo(-12,17,-9,hy+7);CTX.closePath();
  };
  const rg=CTX.createLinearGradient(-12,hy+6,12,24);
  if(type==='healer'){rg.addColorStop(0,'#ffffff');rg.addColorStop(.6,'#e8edf4');rg.addColorStop(1,'#a9b4c2');}
  else{rg.addColorStop(0,lt);rg.addColorStop(.5,col);rg.addColorStop(1,dark);}
  CTX.fillStyle=rg;robe();CTX.fill();
  CTX.save();robe();CTX.clip();
  CTX.fillStyle='rgba(0,0,0,.14)';CTX.fillRect(3,hy+7,11,20);
  CTX.fillStyle='rgba(255,255,255,.18)';CTX.fillRect(-14,hy+7,5,20);
  CTX.restore();
  /* пояс */
  CTX.fillStyle=type==='healer'?col:shadeC(col,.6);
  CTX.fillRect(-10,13,20,3.5);
  /* рукава */
  const sg2=CTX.createLinearGradient(0,hy+6,0,18);
  if(type==='healer'){sg2.addColorStop(0,'#ffffff');sg2.addColorStop(1,'#a9b4c2');}
  else{sg2.addColorStop(0,lt);sg2.addColorStop(1,dark);}
  CTX.fillStyle=sg2;
  rr(CTX,-14,hy+7,5,12,2.5);CTX.fill();
  rr(CTX,9,hy+7,5,12,2.5);CTX.fill();
 }
 /* ===== голова ===== */
 if(type==='knight'){
  /* стальной шлем */
  const mg=CTX.createLinearGradient(-10,hy-11,10,hy+10);
  mg.addColorStop(0,'#eef2f7');mg.addColorStop(.55,'#c3ccd8');mg.addColorStop(1,'#8d99a8');
  CTX.fillStyle=mg;
  CTX.beginPath();CTX.arc(0,hy,10.5,0,7);CTX.fill();
  CTX.fillStyle='rgba(0,0,0,.22)';
  CTX.beginPath();CTX.arc(0,hy,10.5,.2*Math.PI,.8*Math.PI);CTX.fill();
  /* забрало */
  CTX.fillStyle='#111827';rr(CTX,-8.5,hy-3.5,17,5.5,2);CTX.fill();
  CTX.fillStyle='rgba(255,255,255,.5)';CTX.fillRect(-8.5,hy-3.5,17,1.2);
  /* светящиеся глаза */
  CTX.fillStyle=u.side===0?'#7dd3fc':'#fca5a5';
  CTX.fillRect(-5.5,hy-1.4,3.4,1.7);CTX.fillRect(2.1,hy-1.4,3.4,1.7);
  /* плюмаж */
  CTX.fillStyle=col;
  for(let i=0;i<4;i++){CTX.beginPath();CTX.arc(1+i*2.4,hy-10.6+i*1.4,3.6-i*.55,0,7);CTX.fill();}
  /* наплечники */
  const pm=CTX.createLinearGradient(-14,-4,-8,4);
  pm.addColorStop(0,'#e8eef5');pm.addColorStop(1,'#94a3b8');
  CTX.fillStyle=pm;
  CTX.beginPath();CTX.arc(-13,hy+9,5,0,7);CTX.arc(13,hy+9,5,0,7);CTX.fill();
 }else if(type==='mage'){
  /* лицо */
  const fg=CTX.createRadialGradient(-3.5,hy-4,1.5,0,hy,10.5);
  fg.addColorStop(0,'#ffe9d2');fg.addColorStop(.55,'#f6c9a0');fg.addColorStop(1,'#c99770');
  CTX.fillStyle=fg;
  CTX.beginPath();CTX.arc(0,hy,10,0,7);CTX.fill();
  /* борода */
  CTX.fillStyle='#f1f5f9';
  CTX.beginPath();CTX.moveTo(-7,hy+2);CTX.lineTo(7,hy+2);CTX.lineTo(0,hy+14);CTX.closePath();CTX.fill();
  /* глаза */
  CTX.fillStyle='#26313f';
  CTX.beginPath();CTX.arc(-3.4,hy-2,1.5,0,7);CTX.arc(3.4,hy-2,1.5,0,7);CTX.fill();
  /* волшебный колпак */
  const hgm=CTX.createLinearGradient(0,hy-30,0,hy-8);
  hgm.addColorStop(0,lt);hgm.addColorStop(1,dark);
  CTX.fillStyle=hgm;
  CTX.beginPath();
  CTX.moveTo(-11,hy-8);CTX.quadraticCurveTo(-6,hy-31,7,hy-32);
  CTX.quadraticCurveTo(3,hy-22,11,hy-8);CTX.closePath();CTX.fill();
  CTX.fillStyle=dark;
  CTX.beginPath();CTX.ellipse(0,hy-8,14.5,4,0,0,7);CTX.fill();
  CTX.fillStyle='#fbbf24';CTX.fillRect(-10,hy-11,20,2.6);
 }else if(type==='healer'){
  /* капюшон в цвет команды */
  const hg2=CTX.createLinearGradient(-11,hy-12,11,hy+11);
  hg2.addColorStop(0,lt);hg2.addColorStop(1,dark);
  CTX.fillStyle=hg2;
  CTX.beginPath();CTX.arc(0,hy,11.5,0,7);CTX.fill();
  /* лицо */
  const fg=CTX.createRadialGradient(-3,hy-3,1.5,0,hy+1,9);
  fg.addColorStop(0,'#ffe9d2');fg.addColorStop(.6,'#f6c9a0');fg.addColorStop(1,'#c99770');
  CTX.fillStyle=fg;
  CTX.beginPath();CTX.arc(0,hy+1,8.5,0,7);CTX.fill();
  /* глаза */
  CTX.fillStyle='#26313f';
  CTX.beginPath();CTX.arc(-3,hy,1.4,0,7);CTX.arc(3,hy,1.4,0,7);CTX.fill();
  /* крест на груди */
  CTX.fillStyle='#22c55e';
  CTX.fillRect(-1.7,hy+9,3.4,11);CTX.fillRect(-5.2,hy+12.5,10.4,3.4);
 }else{
  /* warrior / archer: лицо + шлем-капюшон */
  const fg=CTX.createRadialGradient(-3.5,hy-4,1.5,0,hy,10.5);
  fg.addColorStop(0,'#ffe9d2');fg.addColorStop(.55,'#f6c9a0');fg.addColorStop(1,'#c99770');
  CTX.fillStyle=fg;
  CTX.beginPath();CTX.arc(0,hy,10,0,7);CTX.fill();
  /* верх шлема/капюшона в цвет команды */
  CTX.fillStyle=shadeC(col,.9);
  CTX.beginPath();CTX.arc(0,hy,10.2,Math.PI*1.02,Math.PI*1.98);CTX.closePath();CTX.fill();
  CTX.strokeStyle='rgba(255,255,255,.35)';CTX.lineWidth=1.6;
  CTX.beginPath();CTX.arc(-2,hy-3,5,Math.PI*1.1,Math.PI*1.7);CTX.stroke();
  /* глаза */
  CTX.fillStyle='#26313f';
  CTX.beginPath();CTX.arc(-3.4,hy-.5,1.5,0,7);CTX.arc(3.4,hy-.5,1.5,0,7);CTX.fill();
 }
 /* ===== оружие и снаряжение ===== */
 if(type==='warrior'){
  /* щит слева */
  CTX.save();CTX.translate(-15.5,5);
  const sg=CTX.createLinearGradient(-7,0,7,0);
  sg.addColorStop(0,lt);sg.addColorStop(1,dark);
  CTX.fillStyle=sg;
  CTX.beginPath();CTX.ellipse(0,0,6.5,9.5,0,0,7);CTX.fill();
  CTX.strokeStyle='rgba(0,0,0,.35)';CTX.lineWidth=1.5;CTX.stroke();
  CTX.fillStyle='rgba(255,255,255,.30)';CTX.beginPath();CTX.ellipse(-2,-3,2.4,3.6,0,0,7);CTX.fill();
  CTX.fillStyle='#d7dee8';CTX.beginPath();CTX.arc(0,0,2.4,0,7);CTX.fill();
  CTX.restore();
  /* меч справа */
  CTX.save();CTX.translate(14.5,8);CTX.rotate(-.3);
  CTX.fillStyle='#8a5a2b';rr(CTX,-1.5,3,3,9,1.5);CTX.fill();
  CTX.fillStyle='#f0b429';CTX.fillRect(-5,-.5,10,3.2);
  const bl=CTX.createLinearGradient(-2.5,0,2.5,0);
  bl.addColorStop(0,'#e8edf3');bl.addColorStop(.5,'#b9c2ce');bl.addColorStop(1,'#8d97a5');
  CTX.fillStyle=bl;rr(CTX,-2.5,-19,5,18,2);CTX.fill();
  CTX.fillStyle='rgba(255,255,255,.75)';CTX.fillRect(-.9,-18,1.3,16);
  CTX.restore();
 }else if(type==='archer'){
  /* колчан за спиной */
  CTX.save();CTX.rotate(.35);
  CTX.fillStyle='#7c4a1e';rr(CTX,-19,hy-2,6,16,2);CTX.fill();
  CTX.fillStyle='#a9713f';CTX.fillRect(-18.5,hy-1,5,4);
  CTX.fillStyle='#dbe4ee';
  CTX.beginPath();CTX.moveTo(-17,hy-4);CTX.lineTo(-15.5,hy-8);CTX.lineTo(-14,hy-4);CTX.closePath();CTX.fill();
  CTX.beginPath();CTX.moveTo(-14.5,hy-3);CTX.lineTo(-13,hy-7);CTX.lineTo(-11.5,hy-3);CTX.closePath();CTX.fill();
  CTX.restore();
  /* лук справа */
  CTX.strokeStyle='#8a5a2b';CTX.lineWidth=2.6;
  CTX.beginPath();CTX.arc(13,7,13,-1.15,1.15);CTX.stroke();
  CTX.strokeStyle='rgba(255,255,255,.8)';CTX.lineWidth=1;
  CTX.beginPath();
  CTX.moveTo(13+Math.cos(-1.15)*13,7+Math.sin(-1.15)*13);
  CTX.lineTo(13+Math.cos(1.15)*13,7+Math.sin(1.15)*13);
  CTX.stroke();
  /* стрела на тетиве */
  CTX.strokeStyle='#c9a227';CTX.lineWidth=1.6;
  CTX.beginPath();CTX.moveTo(9,-4);CTX.lineTo(21,7);CTX.stroke();
  CTX.fillStyle='#dbe4ee';
  CTX.beginPath();CTX.moveTo(21,7);CTX.lineTo(17.5,6);CTX.lineTo(20,3.5);CTX.closePath();CTX.fill();
 }else if(type==='knight'){
  /* копьё справа */
  CTX.strokeStyle='#8a5a2b';CTX.lineWidth=3;
  CTX.beginPath();CTX.moveTo(12,19);CTX.lineTo(19,-7);CTX.stroke();
  CTX.fillStyle='#dbe4ee';
  CTX.beginPath();CTX.moveTo(18.5,-6);CTX.lineTo(23,-15);CTX.lineTo(15.5,-12);CTX.closePath();CTX.fill();
 }else if(type==='healer'){
  /* посох с зелёным кристаллом */
  CTX.strokeStyle='#8a5a2b';CTX.lineWidth=2.8;
  CTX.beginPath();CTX.moveTo(13,18);CTX.lineTo(16,-4);CTX.stroke();
  const orb=CTX.createRadialGradient(16,-7,1,16,-5,7);
  orb.addColorStop(0,'#eafff2');orb.addColorStop(.45,'#4ade80');orb.addColorStop(1,'#15803d');
  CTX.fillStyle='rgba(74,222,128,.30)';CTX.beginPath();CTX.arc(16,-5,9,0,7);CTX.fill();
  CTX.fillStyle=orb;CTX.beginPath();CTX.arc(16,-5,5.5,0,7);CTX.fill();
 }else if(type==='ballista'){
  /* баллиста: станок, лук и болт */
  CTX.fillStyle='#7c4a1e';
  rr(CTX,-13,8,26,9,3);CTX.fill();
  CTX.fillStyle='#8a5a2b';
  CTX.fillRect(-2,-12,4,22);
  CTX.strokeStyle='#9a6a38';CTX.lineWidth=3;
  CTX.beginPath();CTX.moveTo(-12,-8);CTX.quadraticCurveTo(0,-22,12,-8);CTX.stroke();
  CTX.strokeStyle='rgba(255,255,255,.7)';CTX.lineWidth=1;
  CTX.beginPath();CTX.moveTo(-12,-8);CTX.lineTo(12,-8);CTX.stroke();
  CTX.strokeStyle='#d7dee8';CTX.lineWidth=2.4;
  CTX.beginPath();CTX.moveTo(0,-14);CTX.lineTo(0,6);CTX.stroke();
  CTX.fillStyle='#e8edf3';
  CTX.beginPath();CTX.moveTo(0,8);CTX.lineTo(-3,3);CTX.lineTo(3,3);CTX.closePath();CTX.fill();
 }else{ /* mage: посох с огненным шаром */
  CTX.strokeStyle='#7c4a1e';CTX.lineWidth=2.8;
  CTX.beginPath();CTX.moveTo(13,19);CTX.lineTo(17,-5);CTX.stroke();
  const orb=CTX.createRadialGradient(17,-8,1,17,-6,7);
  orb.addColorStop(0,'#fff7d6');orb.addColorStop(.45,'#fbbf24');orb.addColorStop(1,'#ef4444');
  CTX.fillStyle='rgba(239,68,68,.30)';CTX.beginPath();CTX.arc(17,-6,9,0,7);CTX.fill();
  CTX.fillStyle=orb;CTX.beginPath();CTX.arc(17,-6,5.5,0,7);CTX.fill();
 }
 CTX.restore(); /* конец «дыхания» */
 /* --- полоса HP --- */
 const w=40,bx=-w/2,by=CELL/2-7;
 CTX.fillStyle='rgba(0,0,0,.65)';CTX.fillRect(bx-1,by-1,w+2,8);
 const r=Math.max(0,u.hp/u.maxHp);
 CTX.fillStyle=r>.6?'#22c55e':r>.3?'#eab308':'#ef4444';
 CTX.fillRect(bx,by,w*r,6);
 /* уровень */
 if(u.lvl>1){
  CTX.fillStyle='rgba(0,0,0,.55)';CTX.beginPath();CTX.arc(-21,-21,9,0,7);CTX.fill();
  CTX.fillStyle=u.lvl>=MAXLVL?'#f59e0b':'#fbbf24';CTX.beginPath();CTX.arc(-21,-21,8,0,7);CTX.fill();
  CTX.fillStyle='#1f2937';CTX.font='bold 12px Segoe UI';CTX.textAlign='center';CTX.textBaseline='middle';
  CTX.fillText(u.lvl,-21,-20.5);
  CTX.textBaseline='alphabetic';
  /* золотая аура прокачанного бойца */
  CTX.strokeStyle='rgba(251,191,36,.9)';CTX.lineWidth=2;
  CTX.beginPath();CTX.ellipse(0,CELL/2-4,18,6.5,0,0,7);CTX.stroke();
  if(u.lvl>=MAXLVL){
   CTX.fillStyle='#fbbf24';
   CTX.beginPath();CTX.moveTo(0,-24);CTX.lineTo(-5,-31);CTX.lineTo(5,-31);CTX.closePath();CTX.fill();
  }
 }
 /* выделение: кольцо на земле + стрелка сверху */
 if(u===S.sel){
  const pu=1+Math.sin(t/180)*.08;
  CTX.strokeStyle='#ffffff';CTX.lineWidth=2.5;
  CTX.beginPath();CTX.ellipse(0,23,17*pu,6.5*pu,0,0,7);CTX.stroke();
  const ay=-46+Math.sin(t/200)*2;
  CTX.fillStyle='#ffffff';
  CTX.beginPath();CTX.moveTo(0,ay+7);CTX.lineTo(-6,ay);CTX.lineTo(6,ay);CTX.closePath();CTX.fill();
 }
 if(u.acted&&u.side===0&&!u.dead){
  CTX.fillStyle='rgba(255,255,255,.9)';CTX.font='bold 13px Segoe UI';
  CTX.textAlign='center';CTX.fillText('✓',20,-16);
 }
 CTX.restore();
}
export function drawOverlays(){
 if(S.winner!=null||S.busy||S.turn!==0)return;
 const c=CTX;
 if(S.spawn){
  for(const t of spawnTiles(0)){
   c.fillStyle='rgba(59,130,246,.35)';quadPath(c,t.x,t.y);c.fill();
   c.strokeStyle='rgba(147,197,253,.9)';c.lineWidth=2;c.setLineDash([6,4]);
   quadPath(c,t.x,t.y);c.stroke();c.setLineDash([]);
  }
  return;
 }
 if(S.build){
  for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++){
   if(!canBuildAt(x,y))continue;
   c.fillStyle='rgba(34,197,94,.32)';quadPath(c,x,y);c.fill();
   c.strokeStyle='rgba(134,239,172,.9)';c.lineWidth=2;c.setLineDash([6,4]);
   quadPath(c,x,y);c.stroke();c.setLineDash([]);
  }
  return;
 }
 const sel=S.sel;
 if(!sel||sel.acted||sel.dead)return;
 if(!sel.moved&&S.reach){
  for(const k of S.reach.keys()){
   const p=k.split(','),x=+p[0],y=+p[1];
   if(x===sel.x&&y===sel.y)continue;
   c.fillStyle='rgba(255,255,255,.16)';quadPath(c,x,y);c.fill();
   c.strokeStyle='rgba(255,255,255,.35)';c.lineWidth=1;quadPath(c,x,y);c.stroke();
  }
 }
 for(const t of actionTargets(sel,sel.x,sel.y)){
  c.fillStyle=t.side===0?'rgba(52,211,153,.42)':'rgba(239,68,68,.45)';
  quadPath(c,t.x,t.y);c.fill();
 }
}
/* ===== ГЛАВНЫЙ ЦИКЛ ===== */
export function draw(){
 requestAnimationFrame(draw);
 if(!S)return;
 CTX.clearRect(0,0,W,H);
 CTX.drawImage(terrainCv,0,0);
 drawWaterFx();
 drawOverlays();
 if(S&&S.mode==='towers'){
  const now=performance.now();
  const dt=Math.min(.05,(now-(draw._lt||now))/1000);draw._lt=now;
  tickTowers(dt);
  for(const tw of S.towers){
   const q=tileQuad(tw.x,tw.y),wx=q.xt+q.wt/2,wy=q.yt+q.yb/2;
   CTX.fillStyle='#4b5563';CTX.beginPath();CTX.ellipse(wx,wy,20,8,0,0,7);CTX.fill();
   CTX.fillStyle='#7c8794';CTX.fillRect(wx-9,wy-30,18,26);
   CTX.fillStyle='#1f2937';CTX.fillRect(wx-3,wy-32,6,20);
   CTX.fillStyle='#fbbf24';CTX.beginPath();CTX.ellipse(wx,wy-4,20,7,0,0,7);CTX.stroke();
  }
  if(S.wave) for(const e of S.wave.enemies){
   const p=enemyPos(e),q=tileQuad(p.x,p.y),wx=q.xt+q.wt/2,wy=q.yt+q.yb/2;
   CTX.fillStyle='#'+e.color.toString(16).padStart(6,'0');
   CTX.beginPath();CTX.arc(wx,wy-14,11,0,7);CTX.fill();
   CTX.fillStyle='rgba(0,0,0,.6)';CTX.fillRect(wx-15,wy-30,30,5);
   CTX.fillStyle=e.hp/e.maxHp>.5?'#22c55e':'#ef4444';
   CTX.fillRect(wx-15,wy-30,30*Math.max(0,e.hp/e.maxHp),5);
  }
 }
 drawFeatures();
 drawHqBar(S.hq[0]);drawHqBar(S.hq[1]);
 drawBarrs();
 drawBuilds();
 const list=S.units.slice().sort((a,b)=>a.py-b.py);
 for(const u of list)drawUnit(u);
 const now=performance.now();
 prunePopups(now);
 for(const p of popups){
  const k=(now-p.t0)/p.dur;
  const pp=w2s(p.x*CELL+32,p.y*CELL+16);
  CTX.globalAlpha=1-k;
  CTX.font='bold 17px Segoe UI';CTX.textAlign='center';
  CTX.fillStyle='#000';CTX.fillText(p.text,pp.x+1,pp.y+1-k*26);
  CTX.fillStyle=p.color;CTX.fillText(p.text,pp.x,pp.y-k*26);
  CTX.globalAlpha=1;
 }
 if(hover&&inB(hover.x,hover.y)&&S.winner==null){
  CTX.strokeStyle='rgba(255,255,255,.75)';CTX.lineWidth=2;
  quadPath(CTX,hover.x,hover.y);CTX.stroke();
 }
 /* виньетка: края сцены уходят в тень — глубина кадра */
 const vg=CTX.createRadialGradient(W/2,H/2,H*.34,W/2,H/2,H*.85);
 vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(4,8,18,.42)');
 CTX.fillStyle=vg;CTX.fillRect(0,0,W,H);
}
export function cellXY(e){
 const r=cv.getBoundingClientRect();
 const sx=(e.clientX-r.left)*W/r.width,sy=(e.clientY-r.top)*H/r.height;
 const w=s2w(sx,sy);
 return{x:Math.floor(w.x/CELL),y:Math.floor(w.y/CELL)};
}
export function tapCell(e){
 if(e.pointerType==='mouse'&&e.button!==0)return;
 const c=cellXY(e);
 if(!inB(c.x,c.y))return;
 setHover(c);
 handleClick(c.x,c.y);
 updateInfo();
}
cv.addEventListener('pointerdown',tapCell);
cv.addEventListener('mousemove',e=>{
 const c=cellXY(e);
 if(!inB(c.x,c.y)){if(hover){setHover(null);updateInfo();}return;}
 const changed=!hover||hover.x!==c.x||hover.y!==c.y;
 setHover(c);
 if(changed)updateInfo();
});
cv.addEventListener('mouseleave',()=>{setHover(null);updateInfo();});
cv.addEventListener('contextmenu',e=>{e.preventDefault();cancelMode();});
/* предотвращаем зум двойным тапом и выделение текста при долгом тапе */
['gesturestart','gesturechange'].forEach(ev=>document.addEventListener(ev,e=>e.preventDefault()));
export function start(){ draw(); }
/* перерисовка поля — движок сообщает правилам, когда нужно обновить карту */
export function rebuild(){ drawTerrain(); }
