// Conservative three-way reconciliation of full 2D snapshots.
// Terrain, inventory, quests, rewards, realms and equipment form ONE coupled transaction.
// Position/velocity and transient presentation are not part of the durable economy.
const transient=new Set(['x','y','vx','vy','ground','facing','action','actionT','renderX','renderY']);
const topTransient=new Set(['nightClock','weatherType']);
const canonical=value=>{
 if(value===null||typeof value!=='object')return JSON.stringify(value);
 if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
 return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
};
const copy=value=>JSON.parse(JSON.stringify(value));
function valid(s){return !!s&&typeof s==='object'&&Number.isInteger(s.w)&&Number.isInteger(s.h)&&['180x72','280x110'].includes(s.w+'x'+s.h)&&Array.isArray(s.world)&&s.world.length===s.h&&s.world.every(row=>Array.isArray(row)&&row.length===s.w&&row.every(n=>Number.isInteger(n)&&n>=0&&n<=62))&&Array.isArray(s.surface)&&s.surface.length===s.w&&s.surface.every(y=>Number.isInteger(y)&&y>=0&&y<s.h)&&Array.isArray(s.players)&&s.players.length===2&&s.players.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.inventory&&typeof p.inventory==='object'&&!Array.isArray(p.inventory));}
function durable(s){
 return Object.fromEntries(Object.entries(s).filter(([k])=>!topTransient.has(k)).map(([k,v])=>[k,k==='players'?v.map(p=>Object.fromEntries(Object.entries(p).filter(([field])=>!transient.has(field)))):v]));
}
export function reconcileWorld(base,local,remote){
 if(![base,local,remote].every(valid))return {status:'conflict',reason:'missing-or-invalid-base'};
 if(local.w!==base.w||local.h!==base.h||remote.w!==base.w||remote.h!==base.h)return {status:'conflict',reason:'world-size-changed'};
 const a=canonical(durable(base)),l=canonical(durable(local)),r=canonical(durable(remote));
 if(l===a)return {status:'remote',world:copy(remote)};
 if(r===a)return {status:'rebase',world:copy(local)};
 // Even identical changes may be two independent consumptions/rewards. Never infer event identity from snapshot equality.
 return {status:'conflict',reason:'concurrent-coupled-gameplay-changes'};
}
