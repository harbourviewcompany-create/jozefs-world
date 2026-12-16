import test from 'node:test';
import assert from 'node:assert/strict';
import {createSecureGameSession} from '../src/secure-game-session.mjs';
function fixture({owns=true,world={tiles:1},pending=null,resolution={status:'saved'},player='Jozef'}={}){
 let live=true,current=world,lease=owns,journal=pending;const events=[],game={role:i=>events.push(['role',i]),useWorld:w=>{current=w;events.push(['world',w]);return true;},getWorld:()=>current??{tiles:0},getConstruction:()=>null};
 const coop={automaticHost:()=>events.push(['host']),automaticJoin:()=>events.push(['guest']),relayOnline:()=>events.push(['online']),relayMessage:m=>events.push(['message',m])};
 const client={connect:async()=>({identity:{player},world:current,pending:journal}),openRelay:async cb=>({connected:()=>live,send:async()=>true}),claim:async()=>lease,release:async()=>{events.push(['release']);lease=false;return true;},read:async()=>({world:current}),pending:()=>journal,save:async w=>{events.push(['save',w]);journal=w;if(!lease)throw Error('lease lost');journal=null;return 1;},reconcilePending:async()=>{events.push(['reconcile']);if(resolution.status!=='conflict')journal=null;return resolution;},award:async id=>events.push(['award',id]),closeRelay:async()=>{}};
 const api=createSecureGameSession({client,game,coop,setPlayer:p=>events.push(['player',p]),installRelay:r=>events.push(['relay',!!r])});
 return {api,events,client,game,lease:v=>lease=v,journal:()=>journal};
}
test('first player claims world and second remains guest until lease transfers',async()=>{const f=fixture({owns:false});assert.equal((await f.api.start()).mode,'guest');assert.ok(f.events.some(e=>e[0]==='role'&&e[1]===1));assert.equal(f.events.filter(e=>e[0]==='save').length,0);f.lease(true);assert.equal(await f.api.tick(),'host');assert.ok(f.events.some(e=>e[0]==='host'));});
test('lost lease preserves pending local world and never loads conflicting remote state',async()=>{const f=fixture();await f.api.start();f.lease(false);assert.equal(await f.api.tick(),'held');assert.ok(f.journal());const applied=f.events.filter(e=>e[0]==='world').length;await f.api.tick();assert.equal(f.events.filter(e=>e[0]==='world').length,applied);});
test('unresolved journal prevents automatic guest replacement',async()=>{const f=fixture({pending:{tiles:9},resolution:{status:'conflict'}});assert.equal((await f.api.start()).mode,'held');assert.equal(f.events.filter(e=>e[0]==='world').length,0);assert.deepEqual(f.journal(),{tiles:9});});
test('new empty shared world is initialized by owner only and later saves reward verified project',async()=>{const f=fixture({world:null});assert.equal((await f.api.start()).mode,'host');assert.equal(f.events.filter(e=>e[0]==='save').length,1);f.game.getConstruction=()=>({complete:true,project:{id:'cabin'}});await f.api.tick();assert.ok(f.events.some(e=>e[0]==='award'&&e[1]==='block:build:cabin'));});

test('held session reinstalls relay and does not lose an in-memory world when storage fails',async()=>{const f=fixture();await f.api.start();const realSave=f.client.save;f.client.save=async()=>{throw Error('storage full')};f.lease(false);assert.equal(await f.api.tick(),'held');assert.equal(f.journal(),null);const before=f.events.filter(e=>e[0]==='world').length;await f.api.tick();assert.equal(f.events.filter(e=>e[0]==='world').length,before);f.client.save=realSave;f.lease(true);assert.equal(await f.api.tick(),'host');assert.ok(f.events.filter(e=>e[0]==='relay'&&e[1]).length>=2);});

test('graceful exit saves before releasing the lease',async()=>{const f=fixture();await f.api.start();await f.api.stop();const names=f.events.map(e=>e[0]);assert.ok(names.lastIndexOf('save')<names.lastIndexOf('release'));assert.equal(f.api.status().mode,'stopped');});

test('game mutation checkpoint is captured even while a save is outstanding',async()=>{const f=fixture();const drafts=[];f.client.stageDraft=w=>drafts.push(structuredClone(w));await f.api.start();f.game.getWorld=()=>({tiles:2});f.game.onDurableChange();assert.deepEqual(drafts.at(-1),{tiles:2});await f.api.tick();assert.deepEqual(drafts.at(-1),{tiles:2});});

test('historical restore pauses the world, protects current state and resumes the restored snapshot',async()=>{
 const original={w:280,h:110,tiles:'current'},historical={w:280,h:110,tiles:'old',realmIndex:0,questStage:1};
 const f=fixture({world:original});let revision=5;
 f.client.revision=()=>revision;f.client.previewVersion=async()=>historical;
 f.client.save=async w=>{f.events.push(['protected',w]);return ++revision;};
 f.client.restoreVersion=async args=>{assert.equal(args.expectedRevision,6);assert.equal(args.revision,3);return {revision:++revision,world:historical};};
 await f.api.start();const p=await f.api.inspectHistory(3);assert.equal(p.canRestore,true);await assert.rejects(f.api.restore({revision:3,expectedRevision:4}),/refresh history/);
 const result=await f.api.restore({revision:3,expectedRevision:5});assert.equal(result.revision,7);assert.deepEqual(f.game.getWorld(),historical);assert.equal(f.api.status().mode,'host');assert.deepEqual(f.events.find(e=>e[0]==='protected')[1],original);
});
test('restore cannot replace pending or incompatible snapshots',async()=>{const f=fixture({world:{w:280,h:110}});f.client.revision=()=>5;f.client.previewVersion=async()=>({w:180,h:72});await f.api.start();await assert.rejects(f.api.inspectHistory(2),/migration/);await assert.rejects(f.api.restore({revision:2,expectedRevision:5}),/migration/);assert.equal(f.api.status().mode,'held');assert.equal(f.events.filter(e=>e[0]==='save').length,0);});

test('failed initial enrollment can be retried explicitly',async()=>{const f=fixture();const connect=f.client.connect;f.client.connect=async()=>{throw Error('network unavailable')};await assert.rejects(f.api.start());f.client.connect=connect;assert.equal((await f.api.start()).mode,'host');});

test('background lease renewal avoids idle history writes but persists staged changes',async()=>{const f=fixture();let dirty=false;f.client.hasRecovery=()=>dirty;f.client.stageDraft=()=>{dirty=true;};const original=f.client.save;f.client.save=async w=>{const result=await original(w);dirty=false;return result;};await f.api.start();const prior=f.events.filter(e=>e[0]==='save').length;await f.api.tick({background:true});assert.equal(f.events.filter(e=>e[0]==='save').length,prior);f.game.onDurableChange();await f.api.tick({background:true});assert.equal(f.events.filter(e=>e[0]==='save').length,prior+1);});

test('travel freezes host input before saving and releases only after final persistence',async()=>{const f=fixture();await f.api.start();const offset=f.events.length;await f.api.stop();const names=f.events.slice(offset).map(e=>e[0]);assert.ok(names.indexOf('guest')<names.indexOf('save'));assert.ok(names.indexOf('save')<names.indexOf('release'));assert.equal(f.api.status().mode,'stopped');});
test('failed travel retains world without releasing unsaved lease',async()=>{const f=fixture();await f.api.start();f.client.save=async()=>{throw Error('offline');};await assert.rejects(f.api.stop(),/offline/);assert.equal(f.api.status().mode,'held');assert.equal(f.events.filter(e=>e[0]==='release').length,0);await assert.rejects(f.api.stop(),/Resolve retained progress/);});

test('completed construction reward is attempted after final travel save and before release',async()=>{const f=fixture();await f.api.start();f.game.getConstruction=()=>({complete:true,project:{id:'cabin'}});await f.api.stop();const names=f.events.map(e=>e[0]);assert.ok(names.lastIndexOf('save')<names.lastIndexOf('award'));assert.ok(names.lastIndexOf('award')<names.lastIndexOf('release'));});
test('reward service interruption does not freeze a successfully saved world; idle renewal retries',async()=>{const f=fixture();let attempts=0;f.client.award=async()=>{attempts++;if(attempts===1)throw Error('reward offline');return {progress:{stars:5,xp:50,completed:{'block:build:cabin':{kind:'Forest Cabin'}}}};};await f.api.start();f.game.getConstruction=()=>({complete:true,project:{id:'cabin'}});assert.equal(await f.api.tick(),'host');assert.equal(attempts,1);for(let i=0;i<3;i++)await f.api.tick({background:true});assert.equal(attempts,2);for(let i=0;i<3;i++)await f.api.tick({background:true});assert.equal(attempts,2);});
test('project changing during save cannot award the newer unsaved project',async()=>{const f=fixture();await f.api.start();let project='cabin';f.game.getConstruction=()=>({complete:true,project:{id:project}});const save=f.client.save;f.client.save=async w=>{project='tower';return save(w);};await f.api.tick();assert.ok(f.events.some(e=>e[0]==='award'&&e[1]==='block:build:cabin'));assert.ok(!f.events.some(e=>e[0]==='award'&&e[1]==='block:build:tower'));});

test('stadium and first cup award only after persistence, including travel',async()=>{const f=fixture();await f.api.start();f.game.getStadium=()=>({complete:true});f.game.getFootball=()=>({trophy:true});await f.api.stop();const names=f.events.map(e=>e[0]);const awards=f.events.filter(e=>e[0]==='award').map(e=>e[1]);assert.deepEqual(awards,['block:build:stadium','football:village-cup:first']);assert.ok(names.lastIndexOf('save')<names.indexOf('award'));assert.ok(names.lastIndexOf('award')<names.lastIndexOf('release'));});

test('reload freezes simulation before asynchronous device authorization; denial cannot attach or claim',async()=>{
 const f=fixture();let release;f.client.connect=()=>new Promise((_,reject)=>{release=reject;});
 const starting=f.api.start();
 assert.equal(f.api.status().mode,'connecting');
 assert.ok(f.events.some(e=>e[0]==='guest'));
 assert.ok(!f.events.some(e=>e[0]==='host'||e[0]==='world'||e[0]==='save'));
 release(Object.assign(Error('Device enrollment required'),{code:'42501'}));
 await assert.rejects(starting,/enrollment/);
 assert.equal(f.api.status().mode,'held');
 assert.ok(!f.events.some(e=>e[0]==='online'||e[0]==='host'||e[0]==='world'||e[0]==='save'));
});
