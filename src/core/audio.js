/* Звуки на WebAudio: без единого файла-ресурса. */
import {muted} from './state.js';
/* ===== ЗВУК ===== */
let AC=null;
export function sound(kind){
 if(muted)return;
 try{
  AC=AC||new(window.AudioContext||window.webkitAudioContext)();
  if(AC.state==='suspended')AC.resume();
  const o=AC.createOscillator(),g=AC.createGain();o.connect(g);g.connect(AC.destination);
  const t=AC.currentTime;
  const M={select:[700,.05,'sine'],move:[300,.07,'triangle'],hit:[200,.13,'square'],kill:[140,.28,'sawtooth'],
   coin:[950,.1,'triangle'],error:[130,.15,'square'],turn:[520,.18,'sine'],win:[523,.55,'triangle'],lose:[220,.55,'sawtooth'],upg:[440,.3,'triangle']};
  const[c0,dur,type]=M[kind]||[440,.1,'sine'];
  o.type=type;o.frequency.setValueAtTime(c0,t);
  if(kind==='hit')o.frequency.exponentialRampToValueAtTime(70,t+dur);
  if(kind==='coin')o.frequency.exponentialRampToValueAtTime(1500,t+dur);
  if(kind==='upg')o.frequency.exponentialRampToValueAtTime(1320,t+dur);
  if(kind==='win'){o.frequency.setValueAtTime(523,t);o.frequency.setValueAtTime(659,t+.16);o.frequency.setValueAtTime(784,t+.32);}
  if(kind==='lose'){o.frequency.setValueAtTime(220,t);o.frequency.setValueAtTime(150,t+.24);}
  g.gain.setValueAtTime(.09,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.start(t);o.stop(t+dur+.03);
 }catch(e){}
}
