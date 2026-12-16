// Test-only implementation of the Supabase client subset over actual local Auth,
// PostgREST and private Phoenix sockets. No SDK or hosted endpoints are involved.
export function createLocalProtocolClient({url,key}){
 const base=new URL(url);
 if(base.protocol!=='http:'||!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Refusing non-local test service');
 const sessionKey='jw-test-auth:'+base.origin;
 let session=null;try{session=JSON.parse(sessionStorage.getItem(sessionKey)||'null');}catch(_){}
 async function request(path,body,token=session?.access_token){
  const response=await fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{apikey:key,Authorization:'Bearer '+(token||key),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  let value;try{value=await response.json();}catch{value=null;}
  return response.ok?{data:value,error:null}:{data:null,error:{code:value?.code||'HTTP_'+response.status}};
 }
 const auth={
  getSession:async()=>({data:{session}}),
  getUser:async()=>{const r=await request('/auth/v1/user');return r.error?r:{data:{user:r.data}};},
  signInAnonymously:async()=>{const r=await request('/auth/v1/signup',{data:{test:true}},null);if(r.error)return r;session={access_token:r.data.access_token,user:r.data.user};sessionStorage.setItem(sessionKey,JSON.stringify(session));return {data:{session}};}
 };
 function channel(name,options){
  const topic='realtime:'+name,handlers=[],requests=new Map();let ws=null,serial=0,joinRef=null,closed=false;
  const socketURL=new URL('/realtime/v1/websocket',base);socketURL.protocol='ws:';socketURL.searchParams.set('apikey',key);socketURL.searchParams.set('vsn','1.0.0');
  function push(event,payload){
   if(ws?.readyState!==WebSocket.OPEN)return Promise.reject(Error('socket closed'));
   const ref=String(++serial);if(event==='phx_join')joinRef=ref;
   return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{requests.delete(ref);reject(Error('protocol timeout'));},10000);requests.set(ref,value=>{clearTimeout(timer);resolve(value);});ws.send(JSON.stringify({topic,event,payload,ref,join_ref:joinRef}));});
  }
  return {
   on(_kind,filter,callback){handlers.push({event:filter.event,callback});return this;},
   subscribe(callback){
    if(!options?.config?.private)throw Error('Private channel required');
    ws=new WebSocket(socketURL);
    ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.event==='phx_reply'&&requests.has(m.ref)){requests.get(m.ref)(m.payload);requests.delete(m.ref);}else if(m.event==='broadcast')for(const h of handlers)if(h.event===m.payload?.event)h.callback(m.payload);});
    ws.addEventListener('open',async()=>{try{const result=await push('phx_join',{config:{private:true,broadcast:{ack:options.config.broadcast?.ack===true,self:false},presence:{enabled:false,key:''},postgres_changes:[]},access_token:session.access_token});callback(result.status==='ok'?'SUBSCRIBED':'CHANNEL_ERROR');}catch{callback('CHANNEL_ERROR');}});
    ws.addEventListener('error',()=>callback('CHANNEL_ERROR'));
    ws.addEventListener('close',()=>{if(!closed)callback('CLOSED');});
    return this;
   },
   async send(value){try{const r=await push('broadcast',value);return r.status==='ok'?'ok':'error';}catch{return 'timed out';}},
   close(){closed=true;ws?.close();}
  };
 }
 return {auth,rpc:(name,args)=>request('/rest/v1/rpc/'+name,args),realtime:{setAuth:async()=>{}},channel,removeChannel:async c=>c.close()};
}
