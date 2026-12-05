/* Мелкие помощники: DOM, координаты, псевдослучайность, отрисовка фигур. */
import {BUILDS,TYPES,COLS,ROWS} from './data.js';
export const $=id=>document.getElementById(id);
export const key=(x,y)=>x+','+y;
export const cheb=(a,b,c,d)=>Math.max(Math.abs(a-c),Math.abs(b-d));
export const inB=(x,y)=>x>=0&&x<COLS&&y>=0&&y<ROWS;
export const nm=e=>e.isHQ?'Штаб':e.isBarr?'Баррикада':e.bType?BUILDS[e.bType].name:TYPES[e.type].name;
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function tween(ms,fn){
 return new Promise(res=>{
  const t0=performance.now();let done=false;
  const end=()=>{if(done)return;done=true;fn(1,1);res();};
  const tick=n=>{
   if(done)return;
   const t=Math.min(1,(n-t0)/ms);
   const e=t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2;
   fn(e,t);
   if(t<1)requestAnimationFrame(tick);else end();
  };
  requestAnimationFrame(tick);
  setTimeout(end,ms+120);
 });
}
export function hash(x,y){let n=x*374761393+y*668265263;n=(n^(n>>13))*1274126177;return((n^(n>>16))>>>0)/4294967295;}
export function rr(c,x,y,w,h,r){
 c.beginPath();
 c.moveTo(x+r,y);
 c.arcTo(x+w,y,x+w,y+h,r);
 c.arcTo(x+w,y+h,x,y+h,r);
 c.arcTo(x,y+h,x,y,r);
 c.arcTo(x,y,x+w,y,r);
 c.closePath();
}
export function shadeC(hex,f){const n=parseInt(hex.slice(1),16);
 return`rgb(${Math.min(255,(n>>16)*f)|0},${Math.min(255,(n>>8&255)*f)|0},${Math.min(255,(n&255)*f)|0})`;}
