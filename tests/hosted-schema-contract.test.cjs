'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('../scripts/hosted-schema-contract.cjs'),read=n=>fs.readFileSync(path.join(__dirname,'../supabase/recovery',n),'utf8');
const rows=()=>[...A.definitions(read).map(x=>'function:'+x.signature),'award:block:build:stadium','award:football:village-cup:first'].map(check_id=>({check_id,pass:true}));
test('audits seven final function bodies and two reward entries',()=>{assert.equal(A.definitions(read).length,7);assert.match(A.buildQuery(read),/p.prosrc=e.body/);assert.equal(A.assess(rows(),read).pass,true);});
test('missing, duplicate or failed checks block compatibility',()=>{assert.equal(A.assess(rows().slice(1),read).pass,false);assert.equal(A.assess([...rows(),rows()[0]],read).pass,false);assert.equal(A.assess(rows().map((x,i)=>i===0?{...x,pass:false}:x),read).pass,false);});
