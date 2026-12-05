/* Состояние партии и общие счётчики. */
export let S=null;
export let UID=0;
export let popups=[];
export let hover=null;
export let muted=false;
export const shopBtns={};
export const buildBtns={};
export function setState(v){S=v;}
export function nextId(){return ++UID;}
export function resetIds(){UID=0;popups=[];hover=null;}
export function setHover(c){hover=c;}
export function prunePopups(now){popups=popups.filter(p=>now-p.t0<p.dur);}
export function setMuted(v){muted=v;}
export function addPopup(x,y,text,color){popups.push({x,y,text,color,t0:performance.now(),dur:950});}
/* крючки движка: правила просят перерисовать землю/кадр */
export const engine={terrain:()=>{},frame:()=>{}};
