'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {locateMemoryCgroup,counters,nativeEvidence}=require('./native-renderer-evidence.cjs');
test('resolves nested v2 and v1 memory cgroup mounts',()=>{
 const v2='0::/runner/job';
 const mount='31 20 0:27 /runner /sys/fs/cgroup rw - cgroup2 cgroup rw';
 assert.deepEqual(locateMemoryCgroup(v2,mount),[{version:2,directory:'/sys/fs/cgroup/job'}]);
 assert.deepEqual(locateMemoryCgroup('5:memory:/job','33 20 0:28 / /sys/fs/cgroup/memory rw - cgroup cgroup rw,memory'),[{version:1,directory:'/sys/fs/cgroup/memory/job'}]);
 assert.deepEqual(locateMemoryCgroup('0::/elsewhere',mount),[]);
});
test('retains ancestor limits and distinguishes missing counters from zero',()=>{
 const files={'/proc/self/cgroup':'0::/runner/job','/proc/self/mountinfo':'31 20 0:27 / /sys/fs/cgroup rw - cgroup2 cgroup rw','/sys/fs/cgroup/runner/job/memory.current':'100','/sys/fs/cgroup/runner/job/memory.events':'oom 0','/sys/fs/cgroup/runner/memory.max':'200','/sys/fs/cgroup/runner/memory.events':'oom 1'};
 const x=counters(p=>files[p]??null);
 assert.equal(x.memoryCurrent,'100');assert.equal(x.memoryEvents,'oom 0');
 assert.equal(x.scopes[1].values['memory.max'],'200');assert.equal(x.scopes[1].values['memory.events'],'oom 1');
 const unavailable=counters(()=>null);assert.equal(unavailable.memoryCurrent,null);assert.equal(unavailable.memoryEvents,null);
});
test('native collection remains best effort on the current host',()=>{const x=nativeEvidence();assert.ok(Array.isArray(x.processes));assert.ok(Array.isArray(x.scopes));assert.ok('memoryEvents' in x);});
