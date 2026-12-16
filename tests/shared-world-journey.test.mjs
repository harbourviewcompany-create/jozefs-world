import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyModel} from '../src/shared-world-journey.mjs';
const base={status:{mode:'host',player:'Daddy'},world:{questStage:2},connected:false,next:{title:'Recruit Rowan'}};
test('unavailable and unverified progress never impersonates server data',()=>{
 const m=journeyModel({...base,status:{mode:'held',player:'Daddy'},progress:{xp:50,stars:5,completed:{}}});
 assert.equal(m.active,false);assert.equal(m.canPlay,false);assert.equal(m.rewards,'Shared rewards unavailable');
 assert.equal(journeyModel(base).rewards,'Shared rewards unavailable');
 assert.equal(journeyModel({...base,progress:{xp:-1,stars:5,completed:{}}}).rewards,'Shared rewards unavailable');
});
test('settlement and stadium are derived from real state; match readiness requires both players',()=>{
 assert.equal(journeyModel(base).objective,'Recruit Rowan');
 const village={...base,camp:{economy:{tier:2}},next:{id:'village',title:'Develop Forest Village'}};
 assert.equal(journeyModel(village).objective,'Mark and build your football ground');
 const pitch={...village,stadium:{complete:true,near:true,away:false},football:{ready:true},progress:{xp:100,stars:10,completed:{}}};
 assert.equal(journeyModel(pitch).canPlay,false);
 assert.equal(journeyModel({...pitch,connected:true}).canPlay,true);
 assert.equal(journeyModel({...pitch,connected:true,stadium:{...pitch.stadium,away:true}}).canPlay,false);
 assert.equal(journeyModel(pitch).rewards,'100 shared XP · 10 stars (server confirmed)');
});
