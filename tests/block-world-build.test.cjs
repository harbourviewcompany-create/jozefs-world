'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');

test('2D world source compiles into a valid browser script',()=>{
  const result=spawnSync(process.execPath,[path.join(root,'scripts/build-2d-engine.cjs')],{
    cwd:root,encoding:'utf8',timeout:20000
  });
  assert.equal(result.status,0,(result.stderr||'')+'\n'+(result.stdout||''));
  assert.match(result.stdout,/2D engine verified: [0-9]+ bytes, sha256 [a-f0-9]{64}/);
  const built=fs.readFileSync(path.join(root,'block-world-engine.js'),'utf8');
  assert.ok(built.length>1000,'compiled engine is not empty');
  assert.match(built,/BlockWorld/);
});

test('2D page uses the compiled engine, not the gzip/eval loader',()=>{
  const html=fs.readFileSync(path.join(root,'block-world.html'),'utf8');
  assert.match(html,/<script src="\.\/block-world-engine\.js\?v=[^"]+" defer/);
  assert.doesNotMatch(html,/<script src="\.\/block-world\.js\?/);
  assert.match(html,/window\.Jozef2DStartup\.fail/);
  assert.match(html,/block-world-network\.js[^"]*" defer/);
});

test('compiled art loads before gameplay and adventure controls exist exactly once',()=>{
 const html=fs.readFileSync(path.join(root,'block-world.html'),'utf8');
 const art=html.indexOf('src="./block-world-art-engine.js?'),engine=html.indexOf('src="./block-world-engine.js?');
 assert.ok(art>=0&&engine>art,'compiled art precedes simulation');
 const payload=fs.readFileSync(path.join(root,'block-world-art-engine.js'),'utf8');
 assert.match(payload,/BlockWorldArt/);new (require('node:vm').Script)(payload);
 for(const id of ['bw-backup-status','bw-backup-now','bw-backup-export','bw-backup-import','bw-backup-import-file','bw-build-progress','bw-build-start','bw-build-blueprint']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' must be present once');
 }
});

test('input adapter is fail-closed on source drift and exposes real engine input',()=>{
 const patch=require('../scripts/block-world-input-adapter.cjs');
 assert.throws(()=>patch('unrelated source'),/anchor changed/);
 const compiled=fs.readFileSync(path.join(root,'block-world-engine.js'),'utf8');
 assert.match(compiled,/readLocalInput:\(\)=>/);
 assert.match(compiled,/down\.has\(keys\[1\]\)/);
 assert.match(compiled,/clearLocalInput:\(\)=>/);
});
