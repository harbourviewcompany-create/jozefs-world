import test from 'node:test';
import assert from 'node:assert/strict';
import {makePlan,assessEndurance,MODES,MIN_CYCLES,MIN_DURATION_MS} from '../tests/integration/endurance-policy.mjs';
test('seeded endurance schedule is reproducible with balanced coverage',()=>{
 const p=makePlan(20261214);assert.deepEqual(p,makePlan(20261214));assert.notDeepEqual(p,makePlan(20261215));
 for(const m of MODES)assert.equal(p.filter(x=>x.mode===m).length,MIN_CYCLES/MODES.length);
 assert.throws(()=>makePlan(0));assert.throws(()=>makePlan(1,8));
});
test('endurance certification fails closed on missing cycles, loss, duration and latency',()=>{
 const seed=20261214,plan=makePlan(seed),initialRevision=6,finalRevision=initialRevision+plan.length;
 const base={seed,plan,initialRevision,finalRevision,finalHistory:finalRevision,finalOperations:finalRevision,elapsedMs:MIN_DURATION_MS,expectedPlayers:['Daddy','Jozef'],results:plan.map((p,i)=>({...p,revision:initialRevision+i+1,pass:true,recoveryMs:5,conserved:true,relayVerified:true,player:i%2?'Jozef':'Daddy'}))};
 assert.equal(assessEndurance(base).pass,true);
 for(const patch of [{elapsedMs:MIN_DURATION_MS-1},{finalOperations:finalRevision-1},{results:base.results.slice(1)},{results:base.results.map((r,i)=>i===0?{...r,recoveryMs:15001}:r)},{results:base.results.map((r,i)=>i===0?{...r,conserved:false}:r)},{results:base.results.map(r=>({...r,player:'Daddy'}))}])assert.equal(assessEndurance({...base,...patch}).pass,false);
});
