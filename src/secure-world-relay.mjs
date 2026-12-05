// Bounded UTF-8 snapshot transfer over the authenticated private role relay.
// No compression on untrusted input, no unbounded decompression or allocation.
const CHUNK=6000,MAX=1600000,MAX_PARTS=Math.ceil(MAX/CHUNK),TTL=30000,MAX_IN_FLIGHT=4;
const KIND='jw-chunk-v1',enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const validId=x=>typeof x==='string'&&/^[0-9a-f-]{36}$/i.test(x);
const validMessage=m=>m&&typeof m==='object'&&typeof m.t==='string'&&m.t.length>0&&m.t.length<=32&&m.t!==KIND;
const base64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=2048)s+=String.fromCharCode(...bytes.subarray(i,i+2048));return btoa(s);};
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export async function encodeRelay(message,{randomUUID=()=>crypto.randomUUID()}={}){
 if(!validMessage(message))throw Error('Invalid relay message');
 const bytes=enc.encode(JSON.stringify(message));if(bytes.length>MAX)throw Error('Relay payload too large');
 if(bytes.length<=CHUNK)return [message];
 const id=randomUUID();if(!validId(id))throw Error('Invalid transfer id');
 const hash=await digest(bytes),total=Math.ceil(bytes.length/CHUNK),parts=[];
 for(let i=0;i<total;i++)parts.push({t:KIND,id,index:i,total,bytes:bytes.length,hash,part:base64(bytes.subarray(i*CHUNK,(i+1)*CHUNK))});
 return parts;
}
export function createRelayReceiver({now=()=>Date.now()}={}){
 const active=new Map(),completed=new Map();
 function sweep(){const t=now();for(const [id,v] of active)if(t-v.at>TTL)active.delete(id);for(const [id,at] of completed)if(t-at>TTL)completed.delete(id);}
 function quarantine(id){active.delete(id);if(completed.size>=256)completed.delete(completed.keys().next().value);completed.set(id,now());}
 async function accept(m){
  sweep();
  if(m?.t!==KIND){if(!validMessage(m)||enc.encode(JSON.stringify(m)).length>CHUNK)return null;return m;}
  if(!validId(m.id)||completed.has(m.id)||!Number.isInteger(m.total)||m.total<2||m.total>MAX_PARTS||!Number.isInteger(m.index)||m.index<0||m.index>=m.total||!Number.isInteger(m.bytes)||m.bytes<=CHUNK||m.bytes>MAX||m.total!==Math.ceil(m.bytes/CHUNK)||typeof m.hash!=='string'||!/^[a-f0-9]{64}$/.test(m.hash)||typeof m.part!=='string'||m.part.length>Math.ceil(CHUNK/3)*4)return null;
  let bytes;try{bytes=Uint8Array.from(atob(m.part),x=>x.charCodeAt(0));}catch{return null;}
  const expected=m.index===m.total-1?m.bytes-(m.total-1)*CHUNK:CHUNK;
  if(bytes.length!==expected)return null;
  let state=active.get(m.id);
  if(!state){if(active.size>=MAX_IN_FLIGHT)return null;state={at:now(),total:m.total,bytes:m.bytes,hash:m.hash,parts:new Map()};active.set(m.id,state);}
  if(state.total!==m.total||state.bytes!==m.bytes||state.hash!==m.hash){quarantine(m.id);return null;}
  const prior=state.parts.get(m.index);if(prior){if(prior.some((x,i)=>x!==bytes[i]))quarantine(m.id);return null;}
  state.parts.set(m.index,bytes);if(state.parts.size!==state.total)return null;
  quarantine(m.id);const raw=new Uint8Array(state.bytes);for(let i=0;i<state.total;i++)raw.set(state.parts.get(i),i*CHUNK);
  if(await digest(raw)!==state.hash)return null;
  try{const parsed=JSON.parse(dec.decode(raw));return validMessage(parsed)?parsed:null;}catch{return null;}
 }
 return {accept,clear:()=>{active.clear();completed.clear();},pending:()=>active.size};
}
