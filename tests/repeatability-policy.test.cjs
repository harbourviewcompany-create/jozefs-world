'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {assessCycles}=require('../scripts/repeatability-policy.cjs');
const ok=cycle=>({cycle,exitCode:0,signal:null,error:null,evidence:true});
test('all independent cycles must pass',()=>{assert.equal(assessCycles([ok(1),ok(2),ok(3)],3).pass,true);});
test('a failed first cycle cannot be erased by a later pass',()=>{assert.equal(assessCycles([{...ok(1),exitCode:1},ok(2),ok(3)],3).pass,false);});
test('missing, duplicate, wrong cycle and missing evidence fail',()=>{for(const rows of [[ok(1),ok(2)],[ok(1),ok(2),ok(2)],[ok(1),ok(2),ok(4)],[ok(1),ok(2),{...ok(3),evidence:false}]])assert.equal(assessCycles(rows,3).pass,false);});
test('renderer termination or launcher error fails even with positive evidence',()=>{for(const change of [{signal:'SIGKILL'},{error:'launch failed'}])assert.equal(assessCycles([ok(1),{...ok(2),...change}],2).pass,false);});
