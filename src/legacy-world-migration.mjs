// Pure, offline rehearsal only. Never reads a live database or mutates the input.
// Keep all old cells at original coordinates; expand east/down with deterministic
// terrain. Legacy dimensions change biome boundaries; final playtest required.
const clone=v=>JSON.parse(JSON.stringify(v));
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const mapValid=(v,w,h)=>v&&Array.isArray(v.world)&&v.world.length===h&&v.world.every(row=>Array.isArray(row)&&row.length===w&&row.every(n=>int(n,0,62)))&&Array.isArray(v.surface)&&v.surface.length===w&&v.surface.every(n=>int(n,0,h-1));
function positionsValid(players,w,h,inventoryRequired){
 return Array.isArray(players)&&players.length===2&&players.every(p=>p&&Number.isFinite(p.x)&&p.x>=0&&p.x<w*40&&Number.isFinite(p.y)&&p.y>=0&&p.y<h*40&&(!inventoryRequired||p.inventory&&typeof p.inventory==='object'&&!Array.isArray(p.inventory)&&Object.entries(p.inventory).every(([k,v])=>/^(?:[1-9]|[1-5][0-9]|6[0-2])$/.test(k)&&int(v,0,999999999))));
}
function validate(s){
 if(!s||!['180x72','280x110'].includes(s.w+'x'+s.h)||!mapValid(s,s.w,s.h)||!positionsValid(s.players,s.w,s.h,true))throw Error('Malformed legacy snapshot');
 if(!int(s.adventureSeed,1,999999)||!int(s.realmIndex,0,3))throw Error('Missing authoritative seed or realm');
 const a=s.realmArchive;
 if(a!==undefined){
  if(!a||a.version!==1||!int(a.baseSeed,1,999999)||!a.realms||typeof a.realms!=='object'||Array.isArray(a.realms))throw Error('Invalid realm archive');
  for(const [id,v] of Object.entries(a.realms)){
   if(!/^[0-3]$/.test(id)||Number(id)===s.realmIndex||!int(v?.seed,1,999999)||!mapValid(v,s.w,s.h)||!positionsValid(v.players,s.w,s.h,false))throw Error('Invalid archived realm');
  }
 }
}
function expandMap(source,w,h){
 if(w===280&&h===110)return clone(source);
 const result=clone(source),edge=source.surface[w-1];
 result.surface=[...source.surface,...Array(280-w).fill(edge)];
 result.world=Array.from({length:110},(_,y)=>Array.from({length:280},(_,x)=>{
  if(x<w&&y<h)return source.world[y][x];
  if(y===109)return 14;
  if(x<w)return 3;
  if(y<edge)return 0;
  if(y===edge)return 1;
  return y<=edge+3?2:3;
 }));
 return result;
}
export function rehearseLegacyMigration(source){
 validate(source);
 const original=clone(source),candidate=expandMap(source,source.w,source.h);
 candidate.w=280;candidate.h=110;
 if(source.realmArchive){candidate.realmArchive={...clone(source.realmArchive),realms:Object.fromEntries(Object.entries(source.realmArchive.realms).map(([id,v])=>[id,expandMap(v,source.w,source.h)]))};}
 // No automatic invention of missing progression or unknown legacy fields.
 validate(candidate);
 return {format:'JozefWorldMigrationRehearsal',version:1,original,candidate,manifest:{from:[source.w,source.h],to:[280,110],strategy:'preserve-original-rectangle',originalCells:source.w*source.h,archivedRealms:Object.keys(source.realmArchive?.realms||{}),warnings:source.w===180?['Biome boundaries and portal location change; physical gameplay review required.','New terrain is a deterministic extension, not a reconstruction of historical terrain.']:[]}};
}
export function verifyMigration(plan){
 if(plan?.format!=='JozefWorldMigrationRehearsal'||plan.version!==1)throw Error('Invalid rehearsal');
 const expected=rehearseLegacyMigration(plan.original);
 if(JSON.stringify(expected.candidate)!==JSON.stringify(plan.candidate)||JSON.stringify(expected.manifest)!==JSON.stringify(plan.manifest))throw Error('Migration artifact differs from deterministic plan');
 return true;
}
