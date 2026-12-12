import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyResult, newWordState, planSession, planModes } from '../js/leitner.js';
import { today } from '../js/util.js';
const bank = JSON.parse(fs.readFileSync(new URL('../data/words.json',import.meta.url))).words;
const ids = bank.map(w => w.id);
const states = () => Object.fromEntries(ids.map(id => [id,newWordState()]));
const settings = {exam_mode:true,exam_date:'2026-12-15',exam_from:'2026-12-11',daily_total:10,new_per_day:3};
const req = p => [...p.review,...p.learn];
test('Taipei learning day rolls at 04:00',()=>{
 assert.equal(today(Date.parse('2026-12-12T19:59:00Z')),'2026-12-12');
 assert.equal(today(Date.parse('2026-12-12T20:00:00Z')),'2026-12-13');
});
test('no exam date and disabled exam tolerate normal mode',()=>{
 for(const cfg of [{...settings,exam_date:null},{...settings,exam_mode:false}]){
  const p=planSession(ids,states(),'2026-12-14',cfg);
  assert.equal(p.exam,false); assert.equal(p.total,10); assert.equal(p.learn.length,3);
 }
});
test('placement, hint, and same-day answer do not falsely advance a box',()=>{
 const w=newWordState(); const d='2026-12-12';
 assert.equal(applyResult(w,true,d,{kind:'placement',helped:true}).box_after,2);
 assert.equal(applyResult(w,true,d).counted,false);
 assert.equal(w.box,2); assert.equal(w.hw_total,2);
 assert.equal(applyResult(w,false,'2026-12-13').next_due,'2026-12-14');
 assert.equal(w.box,1);
});
test('12/13 prioritizes seen weak words even if not yet due, then spans 21 words in two days',()=>{
 const s=states(); for(const id of ids) Object.assign(s[id],{seen:true,box:3,next_due:'2026-12-20'});
 const weak=ids.at(-1); s[weak].last_wrong=true;
 const d13=req(planSession(ids,s,'2026-12-13',settings));
 assert.equal(d13.length,12); assert.equal(d13[0],weak);
 for(const id of d13) applyResult(s[id],true,'2026-12-13',{examDate:settings.exam_date});
 const d14=req(planSession(ids,s,'2026-12-14',settings));
 assert.ok(d14.length<=15); assert.equal(new Set([...d13,...d14]).size,21);
});
test('last-day overflow stays optional after finishing the exact 15 mandatory words',()=>{
 const s=states(), d='2026-12-14';
 const p=planSession(ids,s,d,settings), required=req(p);
 assert.equal(required.length,15);assert.equal(p.bonus.length,6);
 for(const id of required)applyResult(s[id],true,d);
 const q=planSession(ids,s,d,settings,{fixedRequired:required,answeredToday:new Set(required)});
 assert.deepEqual(req(q),[]);assert.deepEqual(q.bonus,p.bonus);
});
test('both modes used, with approximately 60/40 practice',()=>{
 for(let i=2;i<=21;i++){const m=planModes(i,()=>0.5);assert.equal(m.length,i);assert.equal(m.filter(x=>x==='audio').length,Math.max(1,Math.round(i*.4)));}
});
test('every precache item and every recorded word prompt exists',()=>{
 const sw=fs.readFileSync(new URL('../sw.js',import.meta.url),'utf8');
 const manifest=JSON.parse(sw.match(/const PRECACHE = (\[[^\n]+\]);/)[1]);
 for(const path of [...manifest,...bank.map(w=>w.audio)])assert.ok(fs.existsSync(new URL('../'+path,import.meta.url)),path);
 assert.ok(bank.length>0);assert.equal(new Set(ids).size,bank.length);
});
