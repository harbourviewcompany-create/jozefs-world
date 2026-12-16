/* Block World premium mobile interaction layer.
   Enhances real game controls; intentionally leaves physics and session ownership in BlockWorld2D. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const menu=$('menu-toggle'),content=$('toolbar-extra'),pad=$('movement-pad'),knob=$('pad-knob');
if(!menu||!content||!pad||!knob)return;
// Consolidate the formerly floating WORLD MENU into the main HUD menu.
// Keep the original action buttons and their handlers, rather than cloning them.
// Keep optional panels in the menu rather than covering the joystick or inventory.
for(const id of ['bw-adventure','bw-cloud-panel']){
 const panel=$(id);
 if(panel){content.appendChild(panel);panel.classList.add('bw-menu-panel');panel.open=false;}
}
function consolidateLegacyMenu(){
 const actions=$('bw-actions');
 if(actions&&actions.parentElement!==content){content.appendChild(actions);actions.classList.remove('closed');}
 const toggle=$('bw-menu-toggle');
 if(toggle){toggle.hidden=true;toggle.setAttribute('aria-hidden','true');toggle.style.display='none';}
}
consolidateLegacyMenu();
const worldToggle=$('bw-menu-toggle');
// The original world engine creates some HUD elements after this script executes.
if(typeof MutationObserver==='function'){
 const legacyObserver=new MutationObserver(()=>{if($('bw-actions')&&$('bw-menu-toggle')){consolidateLegacyMenu();legacyObserver.disconnect();}});
 // Engine normally creates the menu before this deferred script; avoid observing every HUD update.
 if(!$('bw-actions')||!$('bw-menu-toggle'))legacyObserver.observe(document.body,{childList:true,subtree:true});
}
// Graphics preset is entirely client-side and doesn't touch player/world saves.
const QUALKEY='jozefs-block-visual-quality-v1';
const mobileWebKit=/AppleWebKit/.test(navigator.userAgent||'')&&!/Chrome|Chromium|Edg/.test(navigator.userAgent||'')&&(window.innerWidth||800)<=500;
let qualityPref='auto',qualityFrames=0,qualityStart=0,qualityResolved=mobileWebKit;
try{const stored=localStorage.getItem(QUALKEY);if(['auto','cinematic','balanced'].includes(stored))qualityPref=stored;}catch(_){}
const reduceMotion=!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
const qualityButton=document.createElement('button');
qualityButton.type='button';qualityButton.id='bw-quality';qualityButton.className='bw-quality';
function effectiveQuality(){return qualityPref==='auto'?(reduceMotion||qualityResolved?'balanced':'cinematic'):qualityPref;}
function applyQuality(){
 const level=effectiveQuality();
 window.BlockWorldArt?.setQuality?.(level);
 window.BlockWorld2D?.setRenderQuality?.(level);
 qualityButton.textContent='GRAPHICS · '+qualityPref.toUpperCase()+(qualityPref==='auto'?' ('+level+')':'');
 document.body.classList?.toggle?.('bw-balanced',level==='balanced');
}
qualityButton.addEventListener('click',()=>{
 qualityPref=qualityPref==='auto'?'cinematic':qualityPref==='cinematic'?'balanced':'auto';
 qualityFrames=0;qualityStart=0;qualityResolved=mobileWebKit;
 try{localStorage.setItem(QUALKEY,qualityPref);}catch(_){}
 applyQuality();
});
content.appendChild(qualityButton);
applyQuality();
function sampleFrame(now){
 if(qualityPref!=='auto'||qualityResolved||reduceMotion)return;
 if(!qualityStart){qualityStart=now;return;}
 qualityFrames++;
 if(now-qualityStart<2000)return;
 const fps=qualityFrames*1000/(now-qualityStart);
 // Two seconds of sustained slow rendering triggers a lower backing-buffer cost.
 if(fps<37){qualityResolved=true;applyQuality();}
 else{qualityStart=now;qualityFrames=0;}
}

document.addEventListener('visibilitychange',()=>{qualityStart=0;qualityFrames=0;});
const mission=$('bw-mission');
if(mission){
 mission.classList.add('compact');mission.setAttribute('role','button');
 mission.setAttribute('tabindex','0');mission.setAttribute('aria-label','Show mission details');
 mission.setAttribute('aria-expanded','false');
 const toggleMission=()=>{
  const open=mission.classList.toggle('expanded');
  mission.setAttribute('aria-expanded',String(open));
  mission.setAttribute('aria-label',open?'Hide mission details':'Show mission details');
 };
 mission.addEventListener('click',toggleMission);
 mission.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleMission();}});
}
function openMenu(open){
 content.hidden=!open;
 menu.setAttribute('aria-expanded',String(open));
 menu.textContent=open?'✕ CLOSE':'☰ MENU';
 document.body.classList.toggle('bw-mobile-menu-open',open);
 if(open){
  for(const id of ['bw-actions','bw-adventure','bw-cloud-panel']){const panel=$(id);if(panel?.tagName==='DETAILS')panel.open=false;}
  mission?.classList.remove('expanded');mission?.setAttribute('aria-expanded','false');
  release();
 }
}
menu.addEventListener('click',()=>openMenu(content.hidden));
document.addEventListener('keydown',e=>{if(e.code==='Escape')openMenu(false);});
const exitLinks=content.querySelectorAll?.('a')||[];
for(const a of exitLinks)a.addEventListener('click',()=>openMenu(false));
for(const b of content.querySelectorAll?.('button')||[])if(b!==menu)b.addEventListener('click',()=>{if(b!==worldToggle && b!==qualityButton && !b.closest('details'))openMenu(false);});
content.addEventListener('toggle',e=>{if(e.target?.tagName!=='DETAILS'||!e.target.open)return;for(const other of content.querySelectorAll('details[open]'))if(other!==e.target&&!other.contains(e.target)&&!e.target.contains(other))other.open=false;},true);
let pointer=null;
function move(e){
 const rect=pad.getBoundingClientRect(),middle=rect.left+rect.width/2;
 const dx=(e.clientX-middle)/(rect.width*.35);
 const value=Math.max(-1,Math.min(1,dx));
 window.BlockWorld2D?.setStick?.(value);
 knob.style.transform='translateX('+(value*rect.width*.24)+'px)';
}
pad.addEventListener('pointerdown',e=>{
 if(pointer!==null)return;
 pointer=e.pointerId;
 pad.setPointerCapture?.(pointer);
 move(e);
});
pad.addEventListener('pointermove',e=>{if(e.pointerId===pointer)move(e);});
function release(e){
 if(e&&pointer!==null&&e.pointerId!==pointer)return;
 pointer=null;window.BlockWorld2D?.setStick?.(0);knob.style.transform='';
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])pad.addEventListener(name,release);
window.addEventListener('blur',()=>release());
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
// Support touchscreen users whose first contact lands on the translucent directional
// control, and desktop keyboard users who expect left/right arrows.
pad.addEventListener('dblclick',e=>e.preventDefault());
window.BlockWorldVisuals=Object.freeze({version:'2026.10.2',menuOpen:()=>!content.hidden,missionExpanded:()=>!!mission?.classList.contains('expanded'),graphics:()=>effectiveQuality(),onFrame:sampleFrame});
})();
