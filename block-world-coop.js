/* Daddy + Jozef two-phone co-op — reliable rewrite.
   Fixed family room for only the two of you. No invite link required.
   One public PeerJS broker + TURN. */
(()=>{
'use strict';
const g=window.BlockWorld2D,$=id=>document.getElementById(id);
if(!g||!$('coop-panel'))return;
const secureOnly=window.JWSecureOnly===true;

/* Fixed family room — only Daddy & Jozef. No invite link required. */
const FIXED_HOST_ID='jw2d-dadd1e70cef2a7e0b10c4a9d3e5f6781';
const ROOM=FIXED_HOST_ID;
const HOST_KEY='jw2d-family-host-v5';
const FAMILY_GUEST_KEY='jw2d-family-daddy-peer-v5';
const FAMILY_ROLE_KEY='jw2d-family-role-v4';
function savedHostId(){
  try{localStorage.setItem(HOST_KEY,FIXED_HOST_ID);localStorage.setItem(FAMILY_GUEST_KEY,FIXED_HOST_ID);}catch(_){}
  return FIXED_HOST_ID;
}
let hostId=FIXED_HOST_ID;
let invitedHost=FIXED_HOST_ID;
try{
  const m=location.hash.match(/(?:^#|&)coop=(jw2d-[a-f0-9]{32})(?:&|$)/i);
  if(!secureOnly&&m){localStorage.setItem(FAMILY_ROLE_KEY,'Jozef');}
  if(!secureOnly)localStorage.setItem(FAMILY_GUEST_KEY,FIXED_HOST_ID);
}catch(_){}
const TAB_KEY='jozefs-block-2d-guest-v2',RESUME_KEY='jozefs-block-2d-guest-resume-v1';
const MAX_TILE=62;
const WORLD_SIZES=new Set(['280x110','180x72']);
const MAX_WORLD_CELLS=40000;

let peer=null,conn=null,role='solo',ready=false,peerReady=false;
let hostGen=0,joinTimer=0,retryTimer=0,retryCount=0,hbTimer=0;
let lastPong=0,hbNonce=0,hbSent=0;
let lastInput={left:false,right:false,jump:false},remoteInputAt=0;
let inputAt=0,stateAt=0,snapshotAt=0,lastRealm=-1,editCount=0;
let lastActionAt=0,lastGiveAt=0,lastRegroupAt=[-15000,-15000],lastResync=0;
// Secure relay delivery is asynchronous; the guest must see the host's acknowledgement.
let hostStamp=0,guestStamp=0,handshakeAt=0,handshakeResyncAt=0;
let worldTransfer=null,worldTransferGeneration=0,lastWorldTransfer=null,worldRefreshQueued=false;
const handshakeCounts={started:0,coalesced:0,completed:0,failed:0,acknowledged:0,staleAck:0,refreshQueued:0};
const campKinds=['recruit','saw','sticks','cancel','upgrade','charcoal','auto-on','auto-off','recruit-gardener','garden-on','garden-off','recruit-logger','logger-on','logger-off'];
let campSequence=0,campReceiveStamp=0;const campReceipts=new Map();

const cfg=window.BLOCK_WORLD_NETWORK||{};
const ep=cfg.peerServer||{host:'0.peerjs.com',port:443,path:'/',secure:true};
const ice=Array.isArray(cfg.iceServers)&&cfg.iceServers.length?cfg.iceServers:[
 {urls:'stun:stun.l.google.com:19302'},
 {urls:'turn:openrelay.metered.ca:80',username:'openrelayproject',credential:'openrelayproject'},
 {urls:'turn:openrelay.metered.ca:443',username:'openrelayproject',credential:'openrelayproject'}
];
function opts(){return{host:ep.host,port:ep.port||443,path:ep.path||'/',secure:ep.secure!==false,debug:0,config:{iceServers:ice,iceTransportPolicy:'all'}}}

const myIndex=()=>localStorage.getItem(FAMILY_ROLE_KEY)==='Jozef'?1:0;
const otherIndex=()=>1-myIndex();
const otherName=()=>myIndex()===0?'Jozef':'Daddy';
const playerName=()=>myIndex()===0?'Daddy':'Jozef';
const connected=()=>!!conn?.open||(!!window.BlockWorldRelay?.connected?.()&&role!=='solo');
g.isHost=()=>role==='host'&&connected()&&ready;
g.isGuest=()=>role==='guest'||(window.JWSharedEntrypoint===true&&role!=='host');
g.connected=()=>role!=='solo'&&connected()&&ready;
g.remoteInput=lastInput;
g.requestLoggerMark=target=>{if(role==='guest'&&ready&&Number.isInteger(target?.x)&&Number.isInteger(target?.y))send({t:'logger-mark',target});};
g.requestCampWork=(kind,batches=1)=>{if(role==='guest'&&ready&&campKinds.includes(kind)&&Number.isSafeInteger(batches)&&batches>=1&&batches<=3)send({t:'camp-work',kind,batches,...(secureOnly?{stamp:guestStamp,seq:++campSequence}:{})});};
g.requestDepot=(item,direction,quantity=1)=>{if(role==='guest'&&ready&&Number.isInteger(item)&&['deposit','withdraw'].includes(direction)&&Number.isSafeInteger(quantity)&&quantity>=1&&quantity<=99)send({t:'depot',item,direction,quantity});};
g.requestCraft=r=>{if(role==='guest'&&ready&&Number.isInteger(r))send({t:'craft',recipe:r});};
g.requestAttack=()=>{if(role==='guest'&&ready)send({t:'attack'});};
g.requestAdventure=(kind,value)=>{if(role==='guest'&&ready&&['forage','treasure','guardian','equipment'].includes(kind))send({t:'adventure',kind,value});};
g.requestConstruction=(kind,blueprint)=>{if(role==='guest'&&ready&&(kind==='found'||kind==='stadium'||kind==='start'&&['cabin','bridge','tower'].includes(blueprint)))send({t:'construction',kind,blueprint});};
g.requestFootball=(kind,sequence,round,choice)=>{if(role==='guest'&&ready&&['start','choice'].includes(kind)&&Number.isSafeInteger(sequence)&&Number.isInteger(round))send({t:'football',kind,sequence,round,choice});};
g.requestAction=(kind,a,tile)=>{if(role!=='guest'||!ready||!a)return;send({t:'action',kind,x:a.x,y:a.y,tile,seq:++editCount});};
g.onBlockChanged=(x,y,id)=>{if(g.isHost())send({t:'edit',x,y,id});};

function loader(on){const el=$('jozef-loading');if(el)el.classList.toggle('show',!!on);}
function status(msg, keepLoader){
 const e=$('coop-status');
 if(e){e.textContent=msg;e.className=/fail|error|Could not|lost|timeout|not ready|offline/i.test(msg)?'err':/Waiting|Yay|here|in!|Connected|LIVE|joined|Ready/i.test(msg)?'ok':'';}
 const bar=$('coop-live');
 if(bar){
  const live=ready&&connected();
  bar.textContent=role==='host'?(live?'● LIVE TOGETHER · DADDY + JOZEF':'● DADDY · WAITING FOR JOZEF'):role==='guest'?(live?'● LIVE TOGETHER · JOZEF + DADDY':'● JOZEF · FINDING DADDY'):'● PLAYING SOLO';
  bar.className=live?'coop-live online':'coop-live';
 }
 // Keep the kid-friendly loader up until we are fully connected
 if(!keepLoader && !(role==='guest' && !ready)) loader(false);
 if(keepLoader) loader(true);
}
function show(){$('coop-panel').classList.add('open');}
function hide(){$('coop-panel').classList.remove('open');}
function send(v){try{if(conn?.open){conn.send(v);return true;}if(window.BlockWorldRelay?.connected?.())return window.BlockWorldRelay.send(v);}catch(_){}return false;}

function guestId(){
 try{
  const s=JSON.parse(sessionStorage.getItem(TAB_KEY)||'null');
  // Generate a fresh guest PeerJS ID on every reconnect to avoid stale ID collisions.
 }catch(_){}
 const b=new Uint8Array(8);crypto.getRandomValues(b);
 const id='jw2d-g-'+[...b].map(n=>n.toString(16).padStart(2,'0')).join('');
 try{sessionStorage.setItem(TAB_KEY,JSON.stringify({id,at:Date.now()}));}catch(_){}
 return id;
}

function validPlayer(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<100000&&Math.abs(p.y)<100000&&Number.isFinite(p.health)&&Number.isFinite(p.facing)&&p.inventory&&typeof p.inventory==='object'&&!Array.isArray(p.inventory);}
function validWorld(s){return s&&Number.isInteger(s.w)&&Number.isInteger(s.h)&&WORLD_SIZES.has(s.w+'x'+s.h)&&s.w*s.h<=MAX_WORLD_CELLS&&Array.isArray(s.world)&&s.world.length===s.h&&s.world.every(row=>Array.isArray(row)&&row.length===s.w&&row.every(id=>Number.isInteger(id)&&id>=0&&id<=MAX_TILE))&&Array.isArray(s.surface)&&s.surface.length===s.w&&s.surface.every(y=>Number.isInteger(y)&&y>=0&&y<s.h)&&Array.isArray(s.players)&&s.players.length===2&&s.players.every(validPlayer);}
function validState(s){return s&&Array.isArray(s.players)&&s.players.length===2&&s.players.every(validPlayer);}

function fullWorld({refresh=false}={}){
 if(secureOnly&&worldTransfer){
  if(refresh){if(!worldRefreshQueued)handshakeCounts.refreshQueued++;worldRefreshQueued=true;ready=false;}
  else handshakeCounts.coalesced++;
  return;
 }
 try{
  const w=g.getWorld();
  const stamp=secureOnly?(hostStamp=Math.max(Date.now(),hostStamp+1)):Date.now();
  lastRealm=w.realmIndex;snapshotAt=performance.now();
  if(!secureOnly){send({t:'world',w,stamp});return;}
  // Keep the acknowledgement stamp stable throughout an asynchronous chunk transfer.
  // Subsequent resync requests may retry after this transfer settles.
  ready=false;
  const generation=worldTransferGeneration,transfer={stamp};
  worldTransfer=transfer;handshakeCounts.started++;
  Promise.resolve(send({t:'world',w,stamp})).then(ok=>{
   if(generation!==worldTransferGeneration)return;
   lastWorldTransfer=ok===true?'sent':'failed';
   handshakeCounts[ok===true?'completed':'failed']++;
  },()=>{
   if(generation!==worldTransferGeneration)return;
   lastWorldTransfer='failed';handshakeCounts.failed++;
  }).finally(()=>{
   if(worldTransfer!==transfer||generation!==worldTransferGeneration)return;
   worldTransfer=null;
   if(worldRefreshQueued){worldRefreshQueued=false;if(role==='host'&&connected())fullWorld({refresh:true});}
  });
 }catch(_){if(secureOnly){worldTransfer=null;lastWorldTransfer='failed';handshakeCounts.failed++;}}
}

function guestReady(){
  ready=true;retryCount=0;clearTimeout(joinTimer);clearTimeout(retryTimer);
  loader(false);status('Connected as '+(myIndex()===0?'Daddy':'Jozef')+'!');
  if($('btn-switch'))$('btn-switch').style.display='none';
  ['reset','save'].forEach(id=>{if($(id))$(id).disabled=true;});
  if($('partner-tools'))$('partner-tools').hidden=false;hide();
}
function acknowledgeWorld(){handshakeAt=performance.now();send({t:'ready',stamp:guestStamp});}

function onMsg(m){
 if(!m||typeof m!=='object'||Array.isArray(m)||typeof m.t!=='string'||m.t.length>32)return;
 if(m.t==='heartbeat'){send({t:'heartbeat-ack',nonce:m.nonce});return;}
 if(m.t==='heartbeat-ack'){if(m.nonce===hbNonce)lastPong=performance.now();return;}
 if(m.t==='world'&&role==='guest'){
  if(!validWorld(m.w)){status('Bad world data. Try again.');return;}
  if(secureOnly){
   if(!Number.isSafeInteger(m.stamp)||m.stamp<=0||m.stamp<guestStamp)return;
   if(m.stamp===guestStamp){acknowledgeWorld();return;}
   ready=false;
  }
  try{if(g.useWorld(m.w)===false){status('World could not be restored. Retrying.');return;}}catch(_){status('World could not be restored. Retrying.');return;}
  g.role(myIndex());lastRealm=m.w.realmIndex;
  if(secureOnly){guestStamp=m.stamp;handshakeResyncAt=performance.now();status('Waiting for partner to confirm…',true);acknowledgeWorld();}
  else{send({t:'ready'});guestReady();}
  return;
 }
 if(m.t==='ready-ack'&&secureOnly&&role==='guest'){
  if(!ready&&guestStamp>0&&m.stamp===guestStamp)guestReady();
  return;
 }
 if(m.t==='ready'&&role==='host'){
  if(secureOnly&&(!hostStamp||m.stamp!==hostStamp||worldRefreshQueued)){handshakeCounts.staleAck++;return;}
  if(secureOnly)handshakeCounts.acknowledged++;
  ready=true;g.role(myIndex());status(otherName()+' joined your world!');
  if(secureOnly)send({t:'ready-ack',stamp:hostStamp});
  if($('btn-switch'))$('btn-switch').style.display='none';
  if($('partner-tools'))$('partner-tools').hidden=false;hide();
  return;
 }
 if(m.t==='mode-request'&&role==='host'&&['creative','survival'].includes(m.mode)){g.setMode?.(m.mode);send({t:'mode-changed',mode:m.mode});return;}
 if(m.t==='mode-changed'&&role==='guest'&&['creative','survival'].includes(m.mode)){g.useState?.({...g.getState(),creative:m.mode==='creative'});return;}
 if(m.t==='input'&&g.isHost()){remoteInputAt=performance.now();g.remoteInput={left:m.input?.left===true,right:m.input?.right===true,jump:m.input?.jump===true};return;}
 if(m.t==='action'&&g.isHost()){
  const now=performance.now();if(now-lastActionAt<80)return;lastActionAt=now;
  if(['mine','place'].includes(m.kind))g.action(otherIndex(),m.kind,{x:m.x,y:m.y},m.tile);
  return;
 }
 if(m.t==='adventure'&&g.isHost()){const now=performance.now();if(now-lastActionAt<300)return;lastActionAt=now;const ok=g.adventure?.(otherIndex(),m.kind,m.value);send({t:'feedback',msg:ok?'Adventure action completed':'Action unavailable · check location, supplies or cooldown'});return;}
 if(m.t==='attack'&&g.isHost()){const now=performance.now();if(now-lastActionAt<300)return;lastActionAt=now;g.attack(otherIndex());return;}
 if(m.t==='craft'&&g.isHost()){const now=performance.now();if(now-lastActionAt<80)return;lastActionAt=now;g.craftFor(otherIndex(),m.recipe);return;}
 if(m.t==='construction'&&g.isHost()){const now=performance.now();if(now-lastGiveAt<200)return;lastGiveAt=now;const ok=m.kind==='start'?g.startConstruction?.(m.blueprint,otherIndex()):m.kind==='found'?g.foundSettlement?.(otherIndex()):m.kind==='stadium'?g.planStadium?.(otherIndex()):false;send({t:'feedback',msg:ok?(m.kind==='found'?'FOREST CAMP ESTABLISHED':'Shared construction site marked'):'Construction unavailable · check location or finish the current project'});return;}
  // Football has a semantic replay guard (sequence, round and one choice per actor).
  // A shared 200ms inventory cooldown incorrectly dropped valid subsequent rounds.
  if(m.t==='football'&&g.isHost()){if(!['start','choice'].includes(m.kind)||!Number.isSafeInteger(m.sequence)||m.sequence<0||m.sequence>1000000||!Number.isInteger(m.round)||m.round<0||m.round>10||m.kind==='choice'&&(!Number.isInteger(m.choice)||m.choice<0||m.choice>2))return;const ok=g.footballAction?.(otherIndex(),m.kind,m.sequence,m.round,m.choice);send({t:'feedback',msg:ok?'Football action accepted':'Football action unavailable · check pitch, partner or round'});return;}
 if(m.t==='logger-mark'&&g.isHost()){const now=performance.now();if(now-lastGiveAt<200)return;lastGiveAt=now;send({t:'feedback',msg:g.markLogger?.(otherIndex(),m.target)?'Wood marked for Finn':'Wood designation unavailable'});return;}
 if(m.t==='camp-work'&&g.isHost()){
  if(!campKinds.includes(m.kind)||!Number.isSafeInteger(m.batches)||m.batches<1||m.batches>3)return;
  const now=performance.now();
  if(secureOnly){
   // Separate semantic commands from unrelated depot/construction throttling.
   if(m.stamp!==hostStamp||!Number.isSafeInteger(m.seq)||m.seq<1){send({t:'feedback',msg:'Camp command expired · try again after syncing'});return;}
   if(campReceiveStamp!==hostStamp){campReceiveStamp=hostStamp;campReceipts.clear();}
   const previous=campReceipts.get(m.kind);
   if(previous&&m.seq<=previous.seq)return;
   if(previous&&now-previous.at<200){campReceipts.set(m.kind,{seq:m.seq,at:previous.at});send({t:'feedback',msg:'Camp command too soon · try again'});return;}
   campReceipts.set(m.kind,{seq:m.seq,at:now});
  }else{if(now-lastGiveAt<200)return;lastGiveAt=now;}
  const ok=g.campWork?.(otherIndex(),m.kind,m.batches);send({t:'feedback',msg:ok?'Camp workshop order accepted':'Workshop or supplies unavailable'});return;
 }
 if(m.t==='depot'&&g.isHost()){const now=performance.now();if(now-lastGiveAt<200)return;lastGiveAt=now;const ok=g.depotTransfer?.(otherIndex(),m.item,m.direction,m.quantity);send({t:'feedback',msg:ok?'Camp supplies updated':'Camp unavailable or insufficient supplies'});return;}
 if(m.t==='give'&&g.isHost()){const now=performance.now();if(now-lastGiveAt<200)return;lastGiveAt=now;g.giveTo(otherIndex(),m.tile);return;}
 if(m.t==='regroup'&&g.isHost()){const now=performance.now();if(now-lastRegroupAt[otherIndex()]<15000)return;if(g.regroup(otherIndex()))lastRegroupAt[otherIndex()]=now;return;}
 if(m.t==='feedback'&&role==='guest'){g.setStatus(String(m.msg||'').slice(0,100));return;}
 if(m.t==='state'&&role==='guest'&&ready){
  if(!validState(m.s))return;
  if(m.s.realmIndex!==lastRealm){if(performance.now()-lastResync>1500){lastResync=performance.now();send({t:'resync'});}return;}
  g.useState(m.s);return;
 }
 if(m.t==='edit'&&role==='guest'&&ready){
  if([m.x,m.y,m.id].every(Number.isInteger)&&m.id>=0&&m.id<=MAX_TILE)g.useEdit(m.x,m.y,m.id);
  return;
 }
 if(m.t==='resync'&&role==='host')fullWorld();
}

function stopHb(){clearInterval(hbTimer);hbTimer=0;}
function startHb(){
 if(!conn?.open)return;
 stopHb();lastPong=performance.now();
 hbTimer=setInterval(()=>{
  if(!connected()||document.hidden)return;
  if(performance.now()-lastPong>20000){
   const c=conn;stopHb();try{c?.close();}catch(_){}
   if(conn===c)lost('Connection timed out');
   return;
  }
  hbSent=performance.now();send({t:'heartbeat',nonce:++hbNonce});
 },4000);
}

function lost(reason){
 stopHb();conn=null;ready=false;
 g.remoteInput={left:false,right:false,jump:false};
 if($('partner-tools'))$('partner-tools').hidden=true;
 if(role==='host'){
  status(reason+' · still waiting for Jozef');
  if($('coop-disconnect'))$('coop-disconnect').disabled=false;
 }else if(role==='guest'){
  status('Lost Daddy. Trying again…', true);
  scheduleGuestRetry();
 }
}

function attach(c){
 if(conn?.open){try{c.close();}catch(_){}return;}
 if(conn&&conn!==c)try{conn.close();}catch(_){}
 conn=c;
 c.on('open',()=>{
  if(conn!==c)return;
  startHb();retryCount=0;clearTimeout(retryTimer);clearTimeout(joinTimer);
  if($('coop-disconnect'))$('coop-disconnect').disabled=false;
  if(role==='host'){
   ready=false;remoteInputAt=performance.now();g.role(myIndex());status('Jozef is joining…');
   fullWorld();
   setTimeout(()=>{if(conn===c&&c.open&&role==='host')fullWorld();},400);
   setTimeout(()=>{if(conn===c&&c.open&&role==='host')fullWorld();},1200);
  }else{
   ready=false;g.role(myIndex());status('Almost there…', true);
  }
 });
 c.on('data',m=>{if(conn===c)onMsg(m);});
 c.on('close',()=>{if(conn===c)lost('Disconnected');});
 c.on('error',()=>{if(conn===c)lost('Connection failed');});
}

function destroyPeer(){
 stopHb();
 try{conn?.close();}catch(_){}
 try{peer?.destroy();}catch(_){}
 conn=null;peer=null;peerReady=false;
}

function leave(opts={}){
 const gen=++hostGen;
 try{sessionStorage.removeItem(RESUME_KEY);}catch(_){}
 clearTimeout(joinTimer);clearTimeout(retryTimer);clearTimeout(hbTimer);
 const wasGuest=role==='guest';
 destroyPeer();
 ready=false;role='solo';retryCount=0;lastRealm=-1;guestStamp=0;handshakeAt=0;handshakeResyncAt=0;
 worldTransferGeneration++;worldTransfer=null;lastWorldTransfer=null;worldRefreshQueued=false;
 g.remoteInput={left:false,right:false,jump:false};
 if($('coop-share'))$('coop-share').disabled=true;
 if($('coop-disconnect'))$('coop-disconnect').disabled=true;
 if($('btn-switch'))$('btn-switch').style.display='';
 ['reset','mode','save'].forEach(id=>{if($(id))$(id).disabled=false;});
 if($('partner-tools'))$('partner-tools').hidden=true;
 loader(false);
 status(opts.reason||'Solo play');
 if(wasGuest&&!opts.skipReload&&!secureOnly)location.reload();
 else if(!wasGuest)g.role(myIndex());
}

function startHost(){
 if(secureOnly){status('Secure world ownership is automatic.');return;}
 hostId=savedHostId();invitedHost=FIXED_HOST_ID;
 try{localStorage.setItem(FAMILY_ROLE_KEY,'Daddy');}catch(_){}
 if(!window.Peer&&!window.BlockWorldRelay?.connected?.()){status('Not ready yet. Refresh the page.');return;}
 leave({skipReload:true,reason:'Starting…'});
 const gen=++hostGen;
 role='host';ready=false;retryCount=0;
 if(window.BlockWorldRelay?.connected?.())setTimeout(relayOnline,0);
 try{g.saveHost();}catch(_){}
 g.role(myIndex());
 status('Starting…');
 if($('coop-disconnect'))$('coop-disconnect').disabled=false;

 function attempt(){
  if(gen!==hostGen||role!=='host')return;
  destroyPeer();
  status(retryCount?'Reclaiming room…':'Starting…');
  try{
   peer=new window.Peer(hostId,opts());
  }catch(e){status('Could not start. Try again.');return;}
  const p=peer;
  p.on('open',()=>{
   if(gen!==hostGen||peer!==p)return;
   peerReady=true;retryCount=0;
   if($('coop-code'))$('coop-code').value=hostId;
   if($('coop-share'))$('coop-share').disabled=false;
   status('Ready! Keep this open. Jozef taps the green PLAY TOGETHER button.');
   const hint=$('coop-hint');
   if(hint)hint.textContent='Jozef: open the same game and tap the big green button.';
  });
  p.on('connection',c=>{
   if(gen!==hostGen){try{c.close();}catch(_){}return;}
   if(conn?.open||ready){try{c.close();}catch(_){}return;}
   attach(c);
  });
  p.on('disconnected',()=>{
   if(gen!==hostGen||peer!==p)return;
   peerReady=false;
   try{p.reconnect();}catch(_){}
  });
  p.on('error',e=>{
   if(gen!==hostGen||peer!==p)return;
   if(connected())return;
   const type=e?.type||'';
   if(type==='unavailable-id'||type==='network'||type==='server-error'||type==='socket-error'||type==='socket-closed'){
    if(retryCount>=8){status('Could not start. Close other tabs of this game, wait 10s, try again.');show();return;}
    retryCount++;
    if(type==='unavailable-id'){status('Daddy’s room is already open on another tab. Close the other tab and try again.');show();return;}
    status('Connecting… ('+retryCount+'/8)');
    setTimeout(()=>{if(gen===hostGen&&role==='host'&&!peerReady)attempt();},1000+retryCount*400);
    return;
   }
   status('Could not start. Check internet and try again.');
   show();
  });
 }
 attempt();
}

function scheduleGuestRetry(){
 if(role!=='guest'||ready)return;
 clearTimeout(retryTimer);
 retryCount++;
 status('Still looking for Daddy. Retrying automatically ('+retryCount+')', true);
 retryTimer=setTimeout(()=>{if(role==='guest'&&!ready)join(true);},Math.min(15000,800+retryCount*500));
}

function join(isRetry){
 if(secureOnly){status('Secure world joining is automatic.');return;}
 invitedHost=FIXED_HOST_ID;
 try{localStorage.setItem(FAMILY_ROLE_KEY,'Jozef');localStorage.setItem(FAMILY_GUEST_KEY,FIXED_HOST_ID);}catch(_){}
 if(!window.Peer&&!window.BlockWorldRelay?.connected?.()){status('Not ready yet. Refresh the page.');return;}
 if(role==='host'){status('Stop first, then join.');return;}
 if(role==='guest'&&!isRetry&&(connected()||ready))return;

 clearTimeout(joinTimer);clearTimeout(retryTimer);
 destroyPeer();
 role='guest';ready=false;peerReady=false;
 try{sessionStorage.setItem(RESUME_KEY,'1');}catch(_){}
 if(window.BlockWorldRelay?.connected?.())setTimeout(relayOnline,0);
 if(!isRetry)retryCount=0;
 try{g.saveHost();}catch(_){}
 if($('coop-disconnect'))$('coop-disconnect').disabled=false;
 loader(true);
 status('Finding Daddy…', true);

 const id=guestId();
 try{
  peer=new window.Peer(id,opts());
 }catch(e){loader(false);status('Could not join. Try again.');return;}
 const p=peer;

 p.on('open',()=>{
  if(peer!==p||role!=='guest')return;
  peerReady=true;
  status('Connecting to Daddy…', true);
  try{
   const c=p.connect(FIXED_HOST_ID,{reliable:true,serialization:'json'});
   attach(c);
  }catch(_){scheduleGuestRetry();}
 });
 p.on('error',e=>{
  if(peer!==p||role!=='guest'||ready)return;
  status('Still looking for Daddy…', true);
  scheduleGuestRetry();
 });
 p.on('disconnected',()=>{
  if(peer!==p||role!=='guest')return;
  peerReady=false;
  if(!ready)scheduleGuestRetry();
 });

 joinTimer=setTimeout(()=>{
  if(role==='guest'&&!ready){
   status('Daddy is offline. Waiting and trying again automatically', true);
   scheduleGuestRetry();
  }
 },20000);
}

function tick(){
 const now=performance.now();
 if(secureOnly&&role==='guest'&&!ready&&connected()){
  // Retry acknowledgements idempotently; request a fresh snapshot if the handshake stalls.
  if(now-handshakeResyncAt>=5000){handshakeResyncAt=now;send({t:'resync'});}
  else if(guestStamp&&now-handshakeAt>=500)acknowledgeWorld();
  return;
 }
 if(!g.connected())return;
 if(role==='guest'&&now-inputAt>50){
  inputAt=now;
  const input=g.input?.()||{};
  const left=input.left===true,right=input.right===true,jump=input.jump===true;
  if(left!==lastInput.left||right!==lastInput.right||jump!==lastInput.jump||now-stateAt>180){
   lastInput={left,right,jump};
   send({t:'input',input:lastInput});
   stateAt=now;
  }
 }
 if(role==='host'&&ready&&now-remoteInputAt>600)g.remoteInput={left:false,right:false,jump:false};
 if(role==='host'&&ready&&now-snapshotAt>100){
  snapshotAt=now;
  try{const s=g.getState();if(s)send({t:'state',s});}catch(_){}
 }
}
setInterval(tick,40);

$('coop-give')?.addEventListener('click',()=>{
 if(!g.connected())return;
 const now=performance.now();if(now-lastGiveAt<200)return;
 const tile=g.selected?.();if(!Number.isInteger(tile))return;
 if(role==='guest'){send({t:'give',tile});lastGiveAt=now;return;}
 g.giveTo(myIndex(),tile);lastGiveAt=now;
});
$('coop-regroup')?.addEventListener('click',()=>{
 if(!g.connected())return;
 const now=performance.now(),who=myIndex();
 if(now-lastRegroupAt[who]<15000)return;
 if(role==='guest'){send({t:'regroup'});lastRegroupAt[who]=now;return;}
 if(g.regroup(myIndex()))lastRegroupAt[myIndex()]=now;
});
$('open-coop')?.addEventListener('click',show);
$('coop-close')?.addEventListener('click',hide);
$('coop-host')?.addEventListener('click',startHost);
$('coop-join')?.addEventListener('click',()=>join(false));
$('coop-disconnect')?.addEventListener('click',()=>leave({reason:'Stopped'}));
$('coop-share')?.addEventListener('click',async()=>{
 if(role!=='host'||!peerReady){status('Wait for Daddy’s room to be ready.');return;}
 status('No link needed — Jozef just taps the green button on his phone.');
});

document.addEventListener('visibilitychange',()=>{if(!document.hidden&&connected())lastPong=performance.now();});
window.addEventListener('pagehide',()=>{if(role==='host')try{g.saveHost();}catch(_){}});

if($('coop-code'))$('coop-code').value=FIXED_HOST_ID;
if(!secureOnly)try{history.replaceState(null,'',location.pathname+location.search);}catch(_){}
status('Daddy starts the room. Jozef taps the green button. Same game, two phones.');

function relayMessage(m){
 if(role==='solo'||conn?.open)return;
 if(!secureOnly&&m?.t==='world'&&role==='guest')ready=false;
 onMsg(m);
}
function relayOnline({refresh=true}={}){
 if(!window.BlockWorldRelay?.connected?.()||conn?.open)return;
 if(role==='host'){if(!secureOnly||refresh||!worldTransfer)ready=false;g.role(myIndex());fullWorld({refresh});status('Shared world ready · playing as '+playerName());}
 if(role==='guest'){ready=false;guestStamp=0;handshakeAt=handshakeResyncAt=performance.now();send({t:'resync'});status('Joining '+otherName()+' through family relay…');}
}
function automaticHost(){
 if(role==='host')return;
 leave({skipReload:true,reason:'Shared world ready'});
 role='host';ready=false;g.role(myIndex());hide();relayOnline({refresh:false});
}
function automaticJoin(){
 if(role==='guest')return;
 leave({skipReload:true,reason:'Joining shared world'});
 role='guest';ready=false;g.role(myIndex());hide();relayOnline();
}
window.BlockWorldCoop=Object.freeze({
 role:()=>role,connected,host:startHost,join:()=>join(false),
 handshakeDiagnostics:()=>({role,ready,transport:connected(),hostStamp,guestStamp,transferInFlight:!!worldTransfer,refreshPending:worldRefreshQueued,lastWorldTransfer,...handshakeCounts}),
 disconnect:()=>leave({reason:'Stopped'}),requestMode:mode=>{if(['creative','survival'].includes(mode))send({t:'mode-request',mode});},code:()=>hostId||invitedHost,relayMessage,relayOnline,automaticHost,automaticJoin
});
// Resume only an explicitly joined guest tab, never authorize access by this marker.
try{if(!secureOnly&&localStorage.getItem(FAMILY_ROLE_KEY)==='Jozef'&&sessionStorage.getItem(RESUME_KEY)==='1')join(true);}catch(_){}
})();
