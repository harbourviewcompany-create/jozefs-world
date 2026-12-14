'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {WORKFLOWS,GATES,evaluate}=require('../scripts/certify-release.cjs');
const sha='a'.repeat(40),fixture=()=>({sha,approval:sha,workflows:Object.fromEntries(WORKFLOWS.map(n=>[n,{head_sha:sha,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success'}])),attestation:{sha,gates:Object.fromEntries(GATES.map(n=>[n,{result:'PASS',evidence:'synthetic-test-only'}]))}});
test('complete matching synthetic certificate passes policy',()=>assert.equal(evaluate(fixture()).pass,true));
test('old or missing approval blocks',()=>{const f=fixture();f.approval='b'.repeat(40);assert.equal(evaluate(f).pass,false);});
test('stale, pending, failed, PR-only, wrong branch and missing checks block',()=>{for(const change of [{head_sha:'b'.repeat(40)},{status:'in_progress'},{conclusion:'failure'},{event:'pull_request'},{head_branch:'other'},null]){const f=fixture();f.workflows[WORKFLOWS[0]]=change===null?null:{...f.workflows[WORKFLOWS[0]],...change};assert.equal(evaluate(f).pass,false);}});
test('missing, failed, unverified and stale attestations block',()=>{for(const gate of GATES){const f=fixture();delete f.attestation.gates[gate];assert.equal(evaluate(f).pass,false);}for(const change of [{result:'FAIL'},{result:'NOT RUN'},{evidence:''}]){const f=fixture();Object.assign(f.attestation.gates[GATES[0]],change);assert.equal(evaluate(f).pass,false);}const f=fixture();f.attestation.sha='b'.repeat(40);assert.equal(evaluate(f).pass,false);});
