'use strict';
// Read-only, best-effort native evidence. Missing counters remain null, never zero.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const safeRead=p=>{try{return fs.readFileSync(p,'utf8').trim().slice(0,16384)}catch{return null}};
const browserName=/WebKit|WPEWebProcess|MiniBrowser|GPUProcess|NetworkProcess|chrome|chromium/i;
const decodeMount=s=>s.replace(/\\([0-7]{3})/g,(_,n)=>String.fromCharCode(parseInt(n,8)));
function locateMemoryCgroup(cgroup,mountinfo){
 if(typeof cgroup!=='string'||typeof mountinfo!=='string')return [];
 const groups=cgroup.split('\n').map(line=>line.match(/^\d+:([^:]*):(\/.*)$/)).filter(Boolean);
 const result=[];
 for(const line of mountinfo.split('\n')){
  const [left,right]=line.split(' - ');if(!left||!right)continue;
  const fields=left.split(' '),[type,,options]=right.split(' ');
  if(fields.length<5)continue;
  const version=type==='cgroup2'?2:type==='cgroup'&&options?.split(',').includes('memory')?1:0;
  if(!version)continue;
  const group=groups.find(g=>version===2?g[1]==='':g[1].split(',').includes('memory'));if(!group)continue;
  const root=decodeMount(fields[3]),mount=decodeMount(fields[4]),target=group[2];
  const relative=path.posix.relative(root,target);
  if(relative==='..'||relative.startsWith('../')||path.posix.isAbsolute(relative))continue;
  const directory=path.posix.join(mount,relative);
  result.push({version,directory});
 }
 return result;
}
function counters(read=safeRead){
 const groups=locateMemoryCgroup(read('/proc/self/cgroup'),read('/proc/self/mountinfo'));
 const names={2:['memory.current','memory.max','memory.peak','memory.events','memory.events.local','memory.pressure'],1:['memory.usage_in_bytes','memory.limit_in_bytes','memory.max_usage_in_bytes','memory.failcnt','memory.oom_control']};
 // Include visible ancestors: limits and OOM events can be enforced at a parent cgroup.
 const scopes=[];
 for(const group of groups){
  let dir=group.directory;
  for(let depth=0;depth<8;depth++){
   const values=Object.fromEntries(names[group.version].map(n=>[n,read(path.posix.join(dir,n))]));
   if(Object.values(values).some(v=>v!==null))scopes.push({version:group.version,directory:dir,values});
   const parent=path.posix.dirname(dir);if(parent===dir)break;dir=parent;
  }
 }
 const first=scopes[0],v=first?.values;
 return {scopes,memoryCurrent:v?.['memory.current']??v?.['memory.usage_in_bytes']??null,memoryEvents:v?.['memory.events']??v?.['memory.oom_control']??null};
}
function nativeEvidence({failure=false}={}){
 let processes=[],processDetails=[];
 try{
  processes=cp.execFileSync('ps',['-eo','pid,ppid,rss,comm'],{encoding:'utf8',timeout:1000}).split('\n').filter(l=>browserName.test(l)).slice(0,80);
  processDetails=processes.map(line=>{
   const pid=Number(line.trim().split(/\s+/)[0]),status=safeRead('/proc/'+pid+'/status'),stat=safeRead('/proc/'+pid+'/stat');
   return {pid,status:status?.split('\n').filter(v=>/^(Name|State|PPid|VmPeak|VmSize|VmHWM|VmRSS|RssAnon|RssFile|RssShmem|Threads):/.test(v))??null,startTicks:stat?.slice(stat.lastIndexOf(')')+2).split(' ')[19]??null};
  });
 }catch{}
 const memory=counters();
 const report={processes,processDetails,...memory,hostMemory:safeRead('/proc/meminfo')?.split('\n').filter(v=>/^(MemTotal|MemAvailable|SwapTotal|SwapFree):/.test(v))??null};
 if(failure){
  report.corePattern=safeRead('/proc/sys/kernel/core_pattern');
  report.coreLimit=safeRead('/proc/self/limits')?.split('\n').find(v=>v.startsWith('Max core file size'))??null;
  // Only retain relevant kernel messages, not full system logs. Permission denial is explicit.
  try{report.kernelMessages=cp.execFileSync('dmesg',['--color=never'],{encoding:'utf8',timeout:2000,maxBuffer:2*1024*1024,stdio:['ignore','pipe','ignore']}).split('\n').filter(v=>/oom-kill|out of memory|killed process|segfault|WPEWebProcess|MiniBrowser|WebKitWebProcess/i.test(v)).slice(-40);}
  catch{report.kernelMessages=null;}
 }
 return report;
}
module.exports={locateMemoryCgroup,counters,nativeEvidence};
