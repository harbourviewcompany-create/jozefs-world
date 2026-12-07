'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','block-world-cloud.js'),'utf8').replace(/^import .*;$/m,'');
function fixture({role=null,failLoads=0,remote=null,rejectWorld=false,initialStore=null}={}){
 let world={w:180,h:72,world:Array.from({length:72},()=>Array(180).fill(0)),surface:Array(180).fill(40),players:[{x:40,y:40,health:100,facing:1,inventory:{}},{x:80,y:40,health:100,facing:1,inventory:{}}]};
 const store=initialStore||new Map(role?[['jw2d-family-role-v4',role]]:[]),events={},timers=[];
 const status={textContent:''},live={textContent:'',classList:{remove(){}}};
 let hosts=0,loads=0,applied=0,subscription;
 const game={getWorld:()=>structuredClone(world),useWorld:w=>{applied++;if(rejectWorld)return false;world=structuredClone(w);return true;},saveHost(){}};
 const channel={on(){return this;},subscribe(fn){subscription=fn;return this;}};
 const db={channel:()=>channel,rpc:async()=>({data:true,error:null}),from:()=>({select:()=>({eq:()=>({single:async()=>{loads++;return loads<=failLoads?{error:new Error('network')}:{data:remote??{world,revision:1},error:null};}})})})};
 const window={JW_FAMILY_CLOUD:{url:'test',publishableKey:'test'},BlockWorld2D:game,BlockWorldCoop:{automaticHost(){hosts++;}},addEventListener:(name,fn)=>{events[name]=fn;}};
 vm.runInNewContext(source,{window,document:{hidden:false,getElementById:id=>id==='coop-live'?live:status,addEventListener(){}},createClient:()=>db,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},structuredClone,Date,Map,JSON,Array,Number,clearTimeout(){},setTimeout(){return 1;},setInterval:(fn,ms)=>{timers.push({fn,ms});}});
 return {window,game,store,events,live,subscribe:state=>subscription(state),session:()=>timers.find(t=>t.ms===10000).fn(),hosts:()=>hosts,loads:()=>loads,applied:()=>applied,status};
}
test('first player selection stores offline data in the selected role cache, never null',async()=>{
 const f=fixture();
 f.game.onBlockChanged();
 assert.equal(f.store.has('jw-block-open-offline-null'),false);
 f.events['blockworld-player-selected']({detail:{player:'Jozef'}});
 f.game.onBlockChanged();
 assert.ok(f.store.has('jw-block-open-offline-Jozef'));
 assert.equal(f.store.has('jw-block-open-offline-null'),false);
});
test('failed initial host load retries rather than starting with an unrestored world',async()=>{
 const f=fixture({role:'Daddy',failLoads:1});
 await f.subscribe('SUBSCRIBED');
 assert.equal(f.hosts(),0);
 assert.equal(f.window.BlockWorldCloud.status().owner,false);
 await f.session();
 assert.equal(f.loads(),2);
 assert.equal(f.hosts(),1);
 assert.equal(f.window.BlockWorldCloud.status().owner,true);
});
test('failed live subscription explicitly reports offline reconnecting',async()=>{
 const f=fixture({role:'Daddy'});
 await f.subscribe('CHANNEL_ERROR');
 assert.match(f.live.textContent,/OFFLINE · RECONNECTING/);
 assert.equal(f.window.BlockWorldCloud.status().connected,false);
});

test('malformed cloud snapshot cannot replace local progress or start hosting',async()=>{
 const f=fixture({role:'Daddy',remote:{world:{w:180,h:72,world:[]},revision:1}});
 await f.subscribe('SUBSCRIBED');
 assert.equal(f.applied(),0);
 assert.equal(f.hosts(),0);
 assert.equal(f.window.BlockWorldCloud.status().owner,false);
 assert.match(f.status.textContent,/Invalid cloud snapshot/);
});
test('invalid cloud revision does not advance the local revision',async()=>{
 const f=fixture({role:'Daddy',remote:{world:null,revision:-1}});
 await f.subscribe('SUBSCRIBED');
 assert.equal(f.window.BlockWorldCloud.status().revision,0);
 assert.equal(f.hosts(),0);
});
test('engine rejection cannot be reported as a successful host restore',async()=>{
 const f=fixture({role:'Daddy',rejectWorld:true});
 await f.subscribe('SUBSCRIBED');
 assert.equal(f.applied(),1);
 assert.equal(f.hosts(),0);
 assert.equal(f.window.BlockWorldCloud.status().owner,false);
 assert.match(f.status.textContent,/Restore failed/);
});

test('pending offline block edits survive reload and a newer remote revision',async()=>{
 const first=fixture({role:'Daddy'});
 await first.subscribe('SUBSCRIBED');
 await first.subscribe('CHANNEL_ERROR');
 const changed=first.game.getWorld();
 changed.world[40][12]=7;changed.players[0].inventory[7]=11;
 first.game.useWorld(changed);first.game.onBlockChanged();
 assert.equal(JSON.parse(first.store.get('jw-block-open-offline-Daddy')).pending,true);
 const remote=structuredClone(changed);remote.world[40][12]=3;remote.players[0].inventory[7]=2;
 const reopened=fixture({role:'Daddy',initialStore:first.store,remote:{world:remote,revision:2}});
 await reopened.subscribe('SUBSCRIBED');
 assert.equal(reopened.window.BlockWorldCloud.status().conflict,true);
 assert.equal(reopened.window.BlockWorldCloud.status().owner,false);
 assert.equal(reopened.game.getWorld().world[40][12],7);
 assert.equal(reopened.game.getWorld().players[0].inventory[7],11);
 assert.match(reopened.status.textContent,/Save conflict/);
});
