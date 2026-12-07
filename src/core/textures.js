/* Материалы ландшафта: трава, песок, камень, земля, брусчатка, вода. */
import {CELL,COLS,ROWS} from './data.js';
import {S} from './state.js';
import {hash,rr} from './util.js';
/* ===== МАТЕРИАЛЫ ЛАНДШАФТА: у каждой карты свой грунт ===== */
export const MAT={
 classic:{deco:'grass',ground:[['#57914a','#4c8141'],['#508a45','#467a3e'],['#5c9751','#508646']]},
 river:{deco:'grass',ground:[['#4d8f57','#3f7a4a'],['#498a5c','#3d754b'],['#52915f','#447f4f']]},
 islands:{deco:'sand',ground:[['#cdb98a','#bda878'],['#c7b283','#b6a071'],['#d2be90','#c2ad7e']]},
 village:{deco:'grass',ground:[['#5d9a4e','#4f8644'],['#589351','#4b8046'],['#649f55','#548b49']]},
 valley:{deco:'grass',ground:[['#4e8a56','#437848'],['#4a8552','#3f7344'],['#548f5b','#487d4e']]},
 labyrinth:{deco:'dry',ground:[['#8f8a80','#7c776e'],['#89847a','#767168'],['#959087','#817c73']]},
 arena:{deco:'dry',ground:[['#9d8757','#8a744b'],['#978154','#846f47'],['#a38d5d','#8f7a52']]},
 artillery:{deco:'ash',ground:[['#8d8477','#7a7266'],['#878075','#746d63'],['#948b7d','#817869']]}};
export function texSpeck(c,x,y,n){                    /* мелкая крапинка грунта */
 for(let i=0;i<n;i++){
  const sx=3+hash(x*13+i*5,y*29+i)*(CELL-6),sy=4+hash(x*7+i*3,y*11+i*5)*(CELL-8);
  c.fillStyle=i%3?'rgba(0,0,0,.10)':'rgba(255,255,255,.10)';
  c.beginPath();c.arc(sx,sy,i%2?1.3:.9,0,7);c.fill();
 }
}
export function texPebble(c,sx,sy,r){                 /* камешек с бликом */
 c.fillStyle='rgba(0,0,0,.2)';c.beginPath();c.ellipse(sx,sy+2.5,r,r*.5,0,0,7);c.fill();
 c.fillStyle='#9ca3af';c.beginPath();c.ellipse(sx,sy,r,r*.72,0,0,7);c.fill();
 c.fillStyle='#d1d5db';c.beginPath();c.ellipse(sx-r*.3,sy-r*.25,r*.4,r*.3,0,0,7);c.fill();
}
export function texBase(c,x,y,h){                     /* базовый грунт материала */
 const M=MAT[S.mapId]||MAT.classic;
 const pal=M.ground[Math.floor(h[0]*3)%3];
 const g=c.createLinearGradient(0,0,CELL,CELL);
 g.addColorStop(0,pal[0]);g.addColorStop(1,pal[1]);
 c.fillStyle=g;c.fillRect(0,0,CELL,CELL);
 c.fillStyle=M.deco==='sand'?'rgba(255,247,208,.30)':M.deco==='dry'?'rgba(70,55,30,.15)':'rgba(255,255,255,.055)';
 c.beginPath();c.ellipse(14+h[1]*34,12+h[2]*32,15,9,h[1]*3,0,7);c.fill();
 c.fillStyle=M.deco==='sand'?'rgba(146,120,70,.18)':M.deco==='dry'?'rgba(214,193,133,.14)':'rgba(18,55,26,.15)';
 c.beginPath();c.ellipse(42+h[2]*14,42+h[3]*12,17,10,h[2]*2,0,7);c.fill();
 if ((x + y) % 2 === 0) { c.fillStyle = 'rgba(255,255,255,.055)'; c.fillRect(0, 0, CELL, CELL); }
 texSpeck(c,x,y,14);
}
export function texDeco(c,x,y,h){                     /* украшения по материалу */
 const M=MAT[S.mapId]||MAT.classic;
 if(M.deco==='grass'){
  c.strokeStyle='rgba(23,68,31,.32)';c.lineWidth=1;
  for(let i=0;i<10;i++){
   const gx=4+hash(x*13+i*5,y*29+i)*(CELL-8),gy=10+hash(x*7+i*3,y*11+i*5)*(CELL-14);
   c.beginPath();c.moveTo(gx,gy);c.lineTo(gx+(i%2?2.5:-2.5),gy-5);c.stroke();
  }
  if(h[2]>.66){                               /* цветок */
   const fx=12+h[0]*38,fy=14+h[1]*34;
   c.fillStyle='#f8fafc';
   for(let p=0;p<4;p++){const a=p*Math.PI/2;c.beginPath();c.ellipse(fx+Math.cos(a)*3.5,fy+Math.sin(a)*3.5,2.6,2.6,0,0,7);c.fill();}
   c.fillStyle=h[3]>.5?'#fbbf24':'#f472b6';c.beginPath();c.arc(fx,fy,2.2,0,7);c.fill();
  }else if(h[2]>.44)texPebble(c,14+h[0]*34,30+h[1]*22,5);
 }else if(M.deco==='sand'){
  c.strokeStyle='rgba(146,120,66,.28)';c.lineWidth=1.4;      /* рябь дюн */
  for(let i=0;i<3;i++){
   const wy=14+i*16+(h[1]*6-3);
   c.beginPath();c.moveTo(4,wy);c.quadraticCurveTo(18,wy-5,32,wy);c.quadraticCurveTo(46,wy+5,60,wy);c.stroke();
  }
  if(h[2]>.6){                                /* ракушка */
   const sx=14+h[0]*34,sy=32+h[1]*20;
   c.fillStyle='#fff7e6';c.beginPath();c.arc(sx,sy,4.5,Math.PI,0);c.closePath();c.fill();
   c.strokeStyle='rgba(180,150,100,.6)';c.lineWidth=.8;
   for(let k=-2;k<=2;k++){c.beginPath();c.moveTo(sx,sy);c.lineTo(sx+k*1.8,sy-4.2);c.stroke();}
  }else texPebble(c,16+h[0]*30,34+h[1]*18,4);
 }else if(M.deco==='ash'){                    /* артиллерийское поле: воронки и пепел */
  if(h[2]>.58){                               /* воронка от снаряда — не на каждой клетке */
   c.fillStyle='rgba(30,28,26,.22)';
   c.beginPath();c.ellipse(20+h[1]*26,22+h[2]*24,13,9,h[0]*3,0,7);c.fill();
   c.fillStyle='rgba(215,205,190,.16)';
   c.beginPath();c.ellipse(19+h[1]*26,20+h[2]*24,10,6.5,h[0]*3,0,7);c.fill();
   c.strokeStyle='rgba(45,42,38,.35)';c.lineWidth=1;
   c.beginPath();c.ellipse(20+h[1]*26,22+h[2]*24,13,9,h[0]*3,0,7);c.stroke();
  }
  c.strokeStyle='rgba(60,56,50,.45)';c.lineWidth=1.2;
  for(let i=0;i<4;i++){
   const sx=6+hash(x*19+i*6,y*23+i*3)*(CELL-12),sy=8+hash(x*7+i*9,y*11+i*7)*(CELL-16);
   c.beginPath();c.moveTo(sx,sy);c.lineTo(sx+4+(i%3),sy+2);c.stroke();
  }
  c.fillStyle='rgba(90,84,76,.45)';
  for(let i=0;i<2;i++){
   const sx=8+hash(x*23+i*5,y*13+i*4)*(CELL-16),sy=10+hash(x*11+i*7,y*17+i)*(CELL-18);
   c.save();c.translate(sx,sy);c.rotate(h[0]*6);
   c.fillRect(-3,-1.5,6,3);c.restore();
  }
  if(h[2]>.4)texPebble(c,18+h[0]*30,34+h[1]*18,4.2);
 }else{                                       /* сухая земля арены */
  c.strokeStyle='rgba(122,101,52,.42)';c.lineWidth=1;
  for(let i=0;i<8;i++){
   const gx=5+hash(x*17+i*7,y*23+i)*(CELL-10),gy=12+hash(x*5+i*3,y*19+i*5)*(CELL-16);
   c.beginPath();c.moveTo(gx,gy);c.lineTo(gx+(i%2?3:-3),gy-4.5);c.stroke();
  }
  if(h[2]>.52){                               /* трещина */
   const cx0=10+h[0]*40,cy0=8+h[1]*20;
   c.strokeStyle='rgba(60,45,22,.4)';c.lineWidth=1.2;
   c.beginPath();c.moveTo(cx0,cy0);c.lineTo(cx0+8,cy0+12);c.lineTo(cx0+4,cy0+24);c.lineTo(cx0+13,cy0+34);c.stroke();
  }else texPebble(c,15+h[0]*32,32+h[1]*20,4.4);
 }
}
export function texWater(c,x,y,h){                    /* река: волны + пена у берега */
 const g=c.createLinearGradient(0,0,CELL,CELL);
 g.addColorStop(0,'#3b82f6');g.addColorStop(.5,'#2563eb');g.addColorStop(1,'#1e40af');
 c.fillStyle=g;c.fillRect(0,0,CELL,CELL);
 c.fillStyle='rgba(15,50,150,.28)';
 c.beginPath();c.ellipse(28+h[0]*20,46,22,9,h[0]*2,0,7);c.fill();
 c.strokeStyle='rgba(191,219,254,.5)';c.lineWidth=2;
 for(let i=0;i<3;i++){
  const wy=14+i*16+(h[1]*6-3);
  c.beginPath();c.moveTo(4,wy);
  c.quadraticCurveTo(13,wy-5,22,wy);
  c.quadraticCurveTo(31,wy+5,40,wy);
  c.quadraticCurveTo(49,wy-4,60,wy);
  c.stroke();
 }
 c.fillStyle='rgba(255,255,255,.35)';
 c.beginPath();c.ellipse(16+h[2]*28,12+h[3]*34,6,2.4,h[2]*2,0,7);c.fill();
 const nb=(dx,dy)=>{const nx=x+dx,ny=y+dy;return nx<0||ny<0||nx>=COLS||ny>=ROWS||S.map[ny][nx].t!=='water';};
 c.strokeStyle='rgba(226,240,255,.55)';c.lineWidth=3;
 if(nb(0,-1)){c.beginPath();c.moveTo(0,1.5);c.lineTo(CELL,1.5);c.stroke();}
 if(nb(0,1)){c.beginPath();c.moveTo(0,CELL-1.5);c.lineTo(CELL,CELL-1.5);c.stroke();}
 if(nb(-1,0)){c.beginPath();c.moveTo(1.5,0);c.lineTo(1.5,CELL);c.stroke();}
 if(nb(1,0)){c.beginPath();c.moveTo(CELL-1.5,0);c.lineTo(CELL-1.5,CELL);c.stroke();}
}
export function texTile(c,x,y,t,h){                   /* материал клетки */
 if(t.t==='water'){texWater(c,x,y,h);return;}
 if(t.t==='mountain'){                         /* камень */
  const g=c.createLinearGradient(0,0,CELL,CELL);
  g.addColorStop(0,'#9aa3ae');g.addColorStop(1,'#767f8b');
  c.fillStyle=g;c.fillRect(0,0,CELL,CELL);
  c.fillStyle='rgba(0,0,0,.14)';c.beginPath();c.ellipse(44,46,18,11,1,0,7);c.fill();
  texSpeck(c,x,y,16);
  c.strokeStyle='rgba(50,56,66,.45)';c.lineWidth=1.2;
  const kx=8+h[0]*40,ky=6+h[1]*24;
  c.beginPath();c.moveTo(kx,ky);c.lineTo(kx+10,ky+14);c.lineTo(kx+5,ky+30);c.lineTo(kx+14,ky+44);c.stroke();
  return;
 }
 if(t.t==='forest'){                           /* лесная подстилка: хвоя и листья */
  const g=c.createLinearGradient(0,0,CELL,CELL);
  g.addColorStop(0,'#425c31');g.addColorStop(1,'#33492a');
  c.fillStyle=g;c.fillRect(0,0,CELL,CELL);
  c.fillStyle='rgba(0,0,0,.16)';c.beginPath();c.ellipse(30,34,24,16,h[0]*3,0,7);c.fill();
  for(let i=0;i<12;i++){
   const lx=5+hash(x*11+i*5,y*29+i)*(CELL-10),ly=8+hash(x*7+i*3,y*13+i*5)*(CELL-14);
   c.fillStyle=i%3===0?'rgba(166,120,60,.5)':'rgba(30,50,25,.55)';
   c.beginPath();c.ellipse(lx,ly,3,1.4,h[1]*6,0,7);c.fill();
  }
  c.fillStyle='rgba(110,180,110,.16)';
  c.beginPath();c.ellipse(18+h[2]*28,42+h[3]*12,12,7,h[2]*3,0,7);c.fill();
  return;
 }
 if(t.t==='village'||t.t==='barricade'){       /* утоптанная земля с колеёй */
  const g=c.createLinearGradient(0,0,CELL,CELL);
  g.addColorStop(0,'#947c58');g.addColorStop(1,'#7c6748');
  c.fillStyle=g;c.fillRect(0,0,CELL,CELL);
  texSpeck(c,x,y,14);
  c.strokeStyle='rgba(70,55,35,.28)';c.lineWidth=6;
  c.beginPath();c.moveTo(-4,20+h[0]*24);
  c.bezierCurveTo(20,14+h[1]*28,44,30+h[2]*20,68,20+h[3]*24);c.stroke();
  c.strokeStyle='rgba(70,105,50,.55)';c.lineWidth=1;
  for(let i=0;i<6;i++){
   const gx=3+hash(x*13+i*9,y*29+i*2)*(CELL-6),gy=4+hash(x*7+i*5,y*11+i)*(CELL-8);
   c.beginPath();c.moveTo(gx,gy);c.lineTo(gx+(i%2?2:-2),gy-4);c.stroke();
  }
  return;
 }
 if(t.t==='hq'){                               /* брусчатка двора штаба */
  c.fillStyle='#5f6672';c.fillRect(0,0,CELL,CELL);
  for(let row=0;row<4;row++)for(let col=0;col<5;col++){
   const off=row%2?7:0,sx=col*15+off-7,sy=row*16+1;
   const v=hash(x*5+col,y*7+row);
   c.fillStyle='rgb('+(148+v*40|0)+','+(153+v*40|0)+','+(163+v*40|0)+')';
   rr(c,sx,sy,13.5,14,3);c.fill();
   c.fillStyle='rgba(255,255,255,.22)';c.fillRect(sx+1,sy+1,11.5,2);
   c.fillStyle='rgba(0,0,0,.20)';c.fillRect(sx+1,sy+11,11.5,2);
  }
  return;
 }
 texBase(c,x,y,h);                            /* равнина — материал карты */
 texDeco(c,x,y,h);
}
