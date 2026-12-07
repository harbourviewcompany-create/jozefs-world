import './block-world-settlement.js';
import './block-world-craft-ops.js';
const craft=globalThis.JWBasicCraft;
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
function durable(s,includeOps=false){
 const model=Object.fromEntries(Object.entries(s).filter(([k])=>!topTransient.has(k)&&k!=='craftOperations').map(([k,v])=>[k,k==='players'?v.map(p=>Object.fromEntries(Object.entries(p).filter(([field])=>!transient.has(field)))):k==='friends'&&Array.isArray(v)?v.map(p=>Object.fromEntries(Object.entries(p).filter(([field])=>!['x','y','vx','phase'].includes(field)))):v]));
 if(includeOps)model.craftOperations=craft.normalize(s.craftOperations);return model;
}
function operationMerge(base,local,remote){
 const common=craft.normalize(base.craftOperations),left=craft.normalize(local.craftOperations),right=craft.normalize(remote.craftOperations);
 if(!common||!left||!right||!left.length||!right.length)return null;
 if(canonical(left.slice(0,common.length))!==canonical(common)||canonical(right.slice(0,common.length))!==canonical(common))return null;
 const l=left.slice(common.length),r=right.slice(common.length);
 if(!l.length||!r.length)return null;
 // Prove both branches are entirely explained by explicit recorded craft operations.
 for(const [snapshot,ops] of [[local,l],[remote,r]]){
  const model=copy(base);for(const op of ops)if(!craft.apply(model,op))return null;
  if(canonical(durable(model))!==canonical(durable(snapshot)))return null;
 }
 const merged=copy(remote),known=new Map(right.map(op=>[op.id,op])),log=right.slice();
 for(const op of l){
  if(known.has(op.id)){if(canonical(known.get(op.id))!==canonical(op))return null;continue;}
  if(!craft.apply(merged,op)||log.length>=craft.MAX)return null;log.push(op);known.set(op.id,op);
 }
 merged.craftOperations=log;return merged;
}
export function reconcileWorld(base,local,remote){
 if(![base,local,remote].every(valid))return {status:'conflict',reason:'missing-or-invalid-base'};
 if(local.w!==base.w||local.h!==base.h||remote.w!==base.w||remote.h!==base.h)return {status:'conflict',reason:'world-size-changed'};
 if([base,local,remote].some(s=>craft.normalize(s.craftOperations)===null))return {status:'conflict',reason:'invalid-operation-log'};
 const a=canonical(durable(base,true)),l=canonical(durable(local,true)),r=canonical(durable(remote,true));
 if(l===a)return {status:'remote',world:copy(remote)};
 if(r===a)return {status:'rebase',world:copy(local)};
 const merged=operationMerge(base,local,remote);if(merged)return {status:'rebase',world:merged,reason:merged.craftOperations.some(o=>o.kind==='depot'||o.kind==='place'||o.kind==='mine')?'verified-gameplay-operation-replay':'verified-craft-operation-replay'};
 // Even identical changes may be two independent consumptions/rewards. Never infer event identity from snapshot equality.
 return {status:'conflict',reason:'concurrent-coupled-gameplay-changes'};
}
