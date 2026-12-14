// Isolated secure recovery controls. Render only with an explicitly supplied host element.
// Recovery downloads contain private world data, never auth credentials.
export function mountSecureRecovery({root,client,session,confirmRestore=message=>window.confirm(message),saveFile}){
 if(!root||!client||!session)throw Error('Recovery panel requires explicit dependencies');
 const doc=root.ownerDocument,make=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e;};
 const details=make('details');details.id='jw-secure-recovery';details.append(make('summary','Shared world recovery'));
 const status=make('p','Save history and interrupted progress');status.setAttribute('role','status');
 const refresh=make('button','Refresh saved revisions'),older=make('button','Older revisions'),newer=make('button','Newer revisions'),list=make('select'),preview=make('p'),restore=make('button','Restore selected revision'),retry=make('button','Retry secure connection'),exportButton=make('button','Export local recovery');
 for(const e of [refresh,older,newer,restore,retry,exportButton])e.type='button';
 list.setAttribute('aria-label','Saved world revision');list.disabled=true;restore.disabled=true;
 older.disabled=newer.disabled=true;details.append(status,refresh,newer,older,list,preview,restore,retry,exportButton);root.append(details);
 let busy=false,selection=null,disposed=false,pageBefore=null,pageTrail=[],nextBefore=null;
 const PAGE_SIZE=20;
 const describe=x=>{status.textContent=x;};
 async function act(fn){if(busy||disposed)return;busy=true;restore.disabled=true;refresh.disabled=true;older.disabled=newer.disabled=true;retry.disabled=true;exportButton.disabled=true;list.disabled=true;try{await fn();}catch(e){describe(e instanceof Error?e.message:'Recovery request failed');}finally{busy=false;if(!disposed){refresh.disabled=false;older.disabled=nextBefore===null;newer.disabled=pageTrail.length===0;retry.disabled=false;exportButton.disabled=false;restore.disabled=!selection?.canRestore;list.disabled=!list.options.length;}}}
 async function select(){
  selection=null;restore.disabled=true;const revision=Number(list.value);if(!Number.isSafeInteger(revision)||revision<1)return;
  const result=await session.inspectHistory(revision);selection=result;
  preview.textContent='Revision '+revision+' · Realm '+(result.summary.realm+1)+' · Mission '+result.summary.mission+(result.canRestore?' · Available for recovery':' · Save progress or become host first');
 }
 async function showPage(before,trail){
  // Fetch one extra row to detect the end without retaining unbounded revision data.
  const rows=await client.history({before,limit:PAGE_SIZE+1}),versions=rows.slice(0,PAGE_SIZE);
  selection=null;preview.textContent='';list.replaceChildren();pageBefore=before;pageTrail=trail;nextBefore=rows.length>PAGE_SIZE?versions.at(-1).revision:null;
  for(const v of versions){const option=make('option','Revision '+v.revision+' · '+new Date(v.created_at).toLocaleString());option.value=String(v.revision);list.append(option);}
  describe(versions.length?'Saved revisions '+versions[0].revision+'–'+versions.at(-1).revision:'No saved revisions yet');if(versions.length)await select();
 }
 refresh.onclick=()=>act(async()=>{selection=null;preview.textContent='';if(session.status().mode==='host')await session.tick();await showPage(null,[]);});
 older.onclick=()=>act(async()=>{if(nextBefore!==null)await showPage(nextBefore,[...pageTrail,pageBefore]);});
 newer.onclick=()=>act(async()=>{if(pageTrail.length)await showPage(pageTrail.at(-1),pageTrail.slice(0,-1));});
 list.onchange=()=>act(select);
 restore.onclick=()=>act(async()=>{const selected=selection;if(!selected?.canRestore)return;
  if(!confirmRestore('Restore revision '+selected.revision+'? Your current world will be saved as a separate recoverable revision first.'))return;
  selection=null;const result=await session.restore({revision:selected.revision,expectedRevision:selected.expectedRevision});describe('Restored as new revision '+result.revision+'. Earlier and later saves remain in history.');preview.textContent='';
 });
 retry.onclick=()=>act(async()=>{const mode=await session.tick();describe(mode==='host'?'Secure world restored':mode==='guest'?'Connected to shared world':'Recovery still required; local progress is retained');});
 exportButton.onclick=()=>act(async()=>{const report=session.exportRecovery();const filename='jozef-world-recovery-'+Date.now()+'.json';
  if(saveFile)await saveFile(report,filename);else{const href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}));const a=make('a');a.href=href;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);}
  describe('Recovery file prepared. Keep this private; it contains your world progress.');
 });
 return {dispose(){disposed=true;details.remove();},element:details};
}
