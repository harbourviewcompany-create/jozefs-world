import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeRelay,createRelayReceiver} from '../src/secure-world-relay.mjs';
const msg={t:'world',w:{data:'森林🌲'.repeat(3000)}};
test('large UTF-8 snapshots reassemble in any order; duplicates cannot deliver twice',async()=>{
 const frames=await encodeRelay(msg),r=createRelayReceiver();assert.ok(frames.length>2);assert.ok(frames.every(x=>JSON.stringify(x).length<8500));assert.equal(await r.accept(frames[0]),null);assert.equal(await r.accept(frames[0]),null);
 let out;for(const part of frames.slice(1).reverse())out=await r.accept(part);assert.deepEqual(out,msg);assert.equal(await r.accept(frames[0]),null);
});
test('changed transfer metadata and corrupted bytes are rejected',async()=>{const frames=await encodeRelay(msg),r=createRelayReceiver();await r.accept(frames[0]);await r.accept({...frames[1],hash:'a'.repeat(64)});for(const p of frames.slice(1))assert.equal(await r.accept(p),null);
 const g=createRelayReceiver(),changed={...frames[0],part:(frames[0].part[0]==='A'?'B':'A')+frames[0].part.slice(1)};await g.accept(changed);for(const p of frames.slice(1))assert.equal(await g.accept(p),null);});
test('bounded inflight transfers expire and reserved message types are rejected',async()=>{let time=0;const r=createRelayReceiver({now:()=>time});for(let i=0;i<6;i++){const f=await encodeRelay(msg);await r.accept(f[0]);}assert.equal(r.pending(),4);time=31000;assert.deepEqual(await r.accept({t:'ping'}),{t:'ping'});assert.equal(r.pending(),0);await assert.rejects(encodeRelay({t:'jw-chunk-v1'}));await assert.rejects(encodeRelay({t:'world',data:'x'.repeat(1600001)}),/too large/);});
