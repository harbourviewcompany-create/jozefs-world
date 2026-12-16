'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
execFileSync(process.execPath,[path.join(root,'scripts/build-2d-engine.cjs')],{cwd:root,stdio:'inherit'});
const code=fs.readFileSync(path.join(root,'block-world-engine.js'),'utf8');
assert.match(code,/const TILE=40,W=280,H=110,KEY='jozefs-world-block-v4'/,'expected published v4 engine');
assert.ok(code.length>58000,'full compiled engine required');
module.exports=code;
