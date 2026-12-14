// Deterministic, coverage-balanced random fault plan. No runtime random scheduling.
export const MODES=['normal','before-forward','after-commit','delay','duplicate','burst','relay-reconnect','handoff'];
export const MIN_CYCLES=120, MIN_DURATION_MS=300000;
export function makePlan(seed,cycles=MIN_CYCLES){
 if(!Number.isSafeInteger(seed)||seed<1||seed>0xffffffff||!Number.isInteger(cycles)||cycles<MIN_CYCLES||cycles>480||cycles%MODES.length!==0)throw Error('Invalid endurance plan');
 let state=seed>>>0;
 const next=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;};
 const plan=[];
 for(let block=0;block<cycles/MODES.length;block++){
  const modes=MODES.slice();
  for(let i=modes.length-1;i>0;i--){const j=next()%(i+1);[modes[i],modes[j]]=[modes[j],modes[i]];}
  for(const mode of modes)plan.push({cycle:plan.length+1,mode,delayMs:100+next()%251});
 }
 return plan;
}
export function assessEndurance({seed,plan,results,elapsedMs,finalRevision,initialRevision,finalHistory,finalOperations,expectedPlayers}){
 const errors=[];
 let expected;try{expected=makePlan(seed,plan?.length);}catch{errors.push('invalid plan');}
 if(!expected||JSON.stringify(expected)!==JSON.stringify(plan))errors.push('seed/plan mismatch');
 if(!Number.isFinite(elapsedMs)||elapsedMs<MIN_DURATION_MS)errors.push('duration below floor');
 if(!Array.isArray(results)||results.length!==plan?.length)errors.push('missing cycles');
 const seen=new Set(),players=new Set();
 for(const [i,r] of (results||[]).entries()){
  if(seen.has(r.cycle)||r.cycle!==i+1||r.mode!==plan?.[i]?.mode||r.pass!==true||r.revision!==initialRevision+i+1||!Number.isFinite(r.recoveryMs)||r.recoveryMs<0||r.recoveryMs>15000||r.conserved!==true||r.relayVerified!==true)errors.push('invalid cycle '+(i+1));
  seen.add(r.cycle);players.add(r.player);
 }
 if(!expectedPlayers?.every(p=>players.has(p))||players.size!==2)errors.push('both players not exercised');
 if(finalRevision!==initialRevision+plan?.length||finalHistory!==finalRevision||finalOperations!==finalRevision)errors.push('ledger mismatch');
 return {pass:errors.length===0,errors};
}
