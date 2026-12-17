'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const coop = fs.readFileSync(path.join(__dirname, '..', 'block-world-coop.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'block-world.html'), 'utf8');

test('co-op rejects unexpected world dimensions', () => {
  assert.match(coop, /WORLD_SIZES\.has\(s\.w\+'x'\+s\.h\)/);
  assert.match(coop, /MAX_WORLD_CELLS/);
});
test('co-op validates player health and position', () => {
  assert.match(coop, /Number\.isFinite\(p\.x\)/);
  assert.match(coop, /Number\.isFinite\(p\.health\)/);
});
test('heartbeat acknowledges only the latest nonce', () => {
  assert.match(coop, /m\.nonce===hbNonce/);
});
test('resend is scoped to its original open connection', () => {
  assert.match(coop, /conn===c&&c\.open&&role==='host'/);
});
test('Block World permits user zoom', () => {
  assert.doesNotMatch(html, /user-scalable=no/);
});

test('guest reconnect attempts do not stop permanently', () => {
  assert.doesNotMatch(coop, /if\(retryCount>=10\)\{loader\(false\);status\('Ask Daddy/);
  assert.match(coop, /Still looking for Daddy\. Retrying automatically/);
});
test('join timeout retains guest mode for retry', () => {
  assert.match(coop, /Daddy is offline\. Waiting and trying again automatically/);
});
test('backup import accepts expanded world sizes', () => {
  const adventure = fs.readFileSync(path.join(__dirname, '..', 'block-world-adventure.js'), 'utf8');
  assert.match(adventure, /280x110/);
  assert.match(adventure, /world\.world\.length!==world\.h/);
});

test('guest reconnect uses a new peer identity and bounded delay', () => {
  assert.match(coop, /Generate a fresh guest PeerJS ID on every reconnect/);
  assert.match(coop, /Math\.min\(15000,800\+retryCount\*500\)/);
});

test('guest readiness requires complete validated terrain and accepted restore',()=>{
 assert.match(coop,/s\.world\.length===s\.h/);
 assert.match(coop,/row\.length===s\.w/);
 assert.match(coop,/s\.surface\.length===s\.w/);
 assert.match(coop,/if\(g\.useWorld\(m\.w\)===false\)/);
});

const vm=require('node:vm');
function secureHarness(){
 const sent=[],pending=[];let now=1000;
 const node=()=>({classList:{toggle(){},add(){},remove(){}},style:{},addEventListener(){}});
 const nodes=new Map(),game={getWorld:()=>({realmIndex:0}),role(){},saveHost(){}};
 const window={JWSecureOnly:true,BlockWorld2D:game,BlockWorldRelay:{connected:()=>true,send:m=>{
  sent.push(structuredClone(m));
  if(m.t==='world')return new Promise(resolve=>pending.push(resolve));
  return Promise.resolve(true);
 }},addEventListener(){}};
 const context={window,document:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)},addEventListener(){},hidden:false},localStorage:{getItem:()=> 'Daddy',setItem(){}},sessionStorage:{removeItem(){}},location:{hash:''},performance:{now:()=>now},Date:{now:()=>now},setInterval(){return 1},clearInterval(){},setTimeout(){return 1},clearTimeout(){},Promise,structuredClone};
 vm.runInNewContext(coop,context);
 return {api:window.BlockWorldCoop,sent,pending,game,advance:()=>{now+=6000;}};
}
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
test('secure host coalesces overlapping full snapshot transfers without invalidating acknowledgements',async()=>{
 const f=secureHarness();f.api.automaticHost();f.api.relayOnline({refresh:false});
 const first=f.sent.find(m=>m.t==='world');
 assert.ok(first);
 f.advance();f.api.relayMessage({t:'resync'});f.api.relayMessage({t:'resync'});
 assert.equal(f.sent.filter(m=>m.t==='world').length,1);
 assert.equal(f.api.handshakeDiagnostics().hostStamp,first.stamp);
 f.api.relayMessage({t:'ready',stamp:first.stamp});
 assert.equal(f.game.connected(),true);
 assert.equal(f.sent.filter(m=>m.t==='ready-ack').length,1);
 f.pending.shift()(true);await settle();
 assert.equal(f.api.handshakeDiagnostics().transferInFlight,false);
 f.api.relayMessage({t:'resync'});
 assert.equal(f.sent.filter(m=>m.t==='world').length,2);
 assert.ok(f.api.handshakeDiagnostics().hostStamp>first.stamp);
 f.pending.shift()(true);await settle();
});
test('failed secure snapshot can be retried and old generation cannot clear newer transfer',async()=>{
 const f=secureHarness();f.api.automaticHost();f.pending.shift()(false);await settle();
 assert.equal(f.api.handshakeDiagnostics().failed,1);
 f.api.relayMessage({t:'resync'});const old=f.pending.shift();
 f.api.automaticJoin();f.api.automaticHost();const next=f.pending.shift();
 old(true);await settle();
 assert.equal(f.api.handshakeDiagnostics().transferInFlight,true);
 next(true);await settle();
 assert.equal(f.api.handshakeDiagnostics().transferInFlight,false);
});

test('explicit authoritative refresh during transfer delivers newest snapshot without acknowledging stale world',async()=>{
 const f=secureHarness();let revision=1;f.game.getWorld=()=>({realmIndex:0,revision});
 f.api.automaticHost();const first=f.sent.find(m=>m.t==='world');
 revision=2;f.api.relayOnline();
 revision=3;f.api.relayOnline();
 assert.equal(f.api.handshakeDiagnostics().refreshPending,true);
 assert.equal(f.sent.filter(m=>m.t==='world').length,1);
 f.api.relayMessage({t:'ready',stamp:first.stamp});
 assert.equal(f.game.connected(),false);
 f.pending.shift()(true);await settle();
 const worlds=f.sent.filter(m=>m.t==='world');
 assert.equal(worlds.length,2);
 assert.equal(worlds[1].w.revision,3);
 assert.equal(f.api.handshakeDiagnostics().refreshPending,false);
 f.api.relayMessage({t:'ready',stamp:first.stamp});
 assert.equal(f.game.connected(),false);
 f.api.relayMessage({t:'ready',stamp:worlds[1].stamp});
 assert.equal(f.game.connected(),true);
 f.pending.shift()(true);await settle();
});
test('queued authoritative refresh cannot cross host generation',async()=>{
 const f=secureHarness();f.api.automaticHost();f.api.relayOnline();const first=f.pending.shift();
 f.api.automaticJoin();f.api.automaticHost();const second=f.pending.shift();
 assert.equal(f.api.handshakeDiagnostics().refreshPending,false);
 first(true);await settle();
 assert.equal(f.sent.filter(m=>m.t==='world').length,2);
 assert.equal(f.api.handshakeDiagnostics().transferInFlight,true);
 second(true);await settle();
});
