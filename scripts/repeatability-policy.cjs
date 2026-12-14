'use strict';
// Every required cycle must succeed. A retry or a missing result cannot erase a failure.
function assessCycles(results,required){
 if(!Number.isSafeInteger(required)||required<1)throw Error('Invalid required cycle count');
 const seen=new Set();
 const failures=[];
 for(const row of results){
  if(!Number.isSafeInteger(row.cycle)||row.cycle<1||row.cycle>required||seen.has(row.cycle)){failures.push('invalid or duplicate cycle');continue;}
  seen.add(row.cycle);
  if(row.exitCode!==0||row.signal!=null||row.error!=null||row.evidence!==true)failures.push('cycle '+row.cycle+' failed or missing evidence');
 }
 for(let cycle=1;cycle<=required;cycle++)if(!seen.has(cycle))failures.push('missing cycle '+cycle);
 return {pass:failures.length===0,failures};
}
module.exports={assessCycles};
