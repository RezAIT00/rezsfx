import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {openLibrary} from '../src/library.mjs';
import {createPicker} from '../src/picker.mjs';
import {createPerformance} from '../src/director/performance.mjs';
import {decodePcm16} from '../src/mix.mjs';

async function fixture(t){
  const root=await mkdtemp(join(tmpdir(),'rezsfx-live-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return {root,api:await openLibrary({outputRoot:root})};
}

test('follow a large event-driven game without scoring helpers or doubling the mixer',async t=>{
  const {root,api}=await fixture(t);
  const modules=Array.from({length:115},(_,n)=>'part'+n+'.js');
  const events=['weapon:fire','combat:explosion','warp:start','warp:tunnel','player:hit','landed'];
  await Promise.all(modules.map(file=>writeFile(join(root,file),'export const value = 1')));
  await writeFile(join(root,'audio.js'),events.map(key=>'bus.on("'+key+'",data=>mix.play(data));').join('\n'));
  const source=[...modules,'audio.js'].map(file=>'import "./'+file+'";').join('\n')+
    'function step(){} function stepAsync(){} function ring(){} function toast(){}'+
    events.map(key=>'bus.emit("'+key+'",{});').join('\n');
  await writeFile(join(root,'main.js'),source);
  const plan=await api.planAudio({entry:'main.js',scene:'cinematic'});
  assert.equal(plan.inspected,117);
  assert.equal(plan.bankOnly,true);
  assert.equal(plan.style,'spaceship');
  assert.equal(plan.hooks.length+plan.copies.length,0);
  assert.equal(plan.covered.filter(x=>x.kind==='audio listener').length,events.length);
  for(const key of events)assert.ok(plan.cues.some(c=>c.name===key),key);
  assert.ok(!plan.cues.some(c=>['step','stepAsync','toast','ring'].includes(c.name)));
  const shot=plan.cues.find(c=>c.name==='weapon:fire');
  assert.equal(plan.cues.find(c=>c.name===shot.routes.enemy).role,'distant');
  assert.equal(await readFile(join(root,'main.js'),'utf8'),source);
});

test('bursts recover, impacts take priority and camera-relative shots pan and darken',()=>{
  const event={minGapMs:40,voices:8,gainDb:0,role:'weapon',vary:true,
    takes:[1,2,3].map(id=>({id,durationMs:275}))};
  const bank={shot:{...event,routes:{enemy:'far',secondary:'rocket',plasma:'cannon'}},
    far:{...event,role:'distant'},hit:{...event,role:'impact'},rocket:event,cannon:event};
  const play=createPerformance(bank,createPicker);
  const first=play('shot',0);
  assert.equal(play('shot',10).skip,'cooldown');
  const second=play('shot',100);
  assert.notEqual(first.take.id,second.take.id);
  assert.ok(second.gain<first.gain);
  assert.ok(play('shot',200).gain<second.gain);
  assert.ok(play('shot',2000).gain>.99*first.gain);
  assert.equal(play('shot',2100,{weapon:'plasma'}).id,'cannon');
  assert.equal(play('shot',2200,{group:'secondary'}).id,'rocket');
  const remote=play('shot',3000,{enemy:true,rel:[-900,0,100]});
  assert.equal(remote.id,'far');
  assert.ok(remote.pan<-.8&&remote.cutoff<=5400&&remote.gain<first.gain);
  assert.equal(play('hit',3900).priority,true);
  assert.ok(play('shot',3950,{enemy:true,rel:[-900,0,100]}).gain<remote.gain*.6);
  assert.equal(play('shot',4000,{volume:0}).skip,'silent');
  assert.equal(play('other',4000).skip,'unmapped');
  for(let i=0;i<5;i++)play('shot',5000+i*40);
  assert.equal(play('far',5180).skip,'mix budget');
});

test('render a reproducible rehearsal with payload routing and honest skip counts',async t=>{
  const {api}=await fixture(t);
  const timeline={duration:3,events:[
    {t:1,name:'warp:tunnel',on:false},{t:.01,name:'weapon:fire'},
    {t:.02,name:'weapon:fire'},{t:.25,name:'weapon:fire',weapon:'plasma'},
    {t:.3,name:'weapon:fire',enemy:true,rel:[500,200,300]},
    {t:.5,name:'weapon:fire',group:'secondary'},{t:1.1,name:'unmappedWidget'},
    {t:1.5,name:'player:hit'},{t:2,name:'weapon:fire.enemy'}
  ]};
  const options={sceneOnly:true,bankOnly:true,timeline};
  const out=await api.exportAudioScene(options);
  assert.equal(out.game,null);
  assert.equal(out.timeline.matched,8);
  const {rehearsal,events}=JSON.parse(await readFile(out.manifest,'utf8'));
  assert.equal(rehearsal.played,6);
  assert.deepEqual(rehearsal.skipped,{cooldown:1,inactive:1,unmapped:1});
  assert.equal(rehearsal.counts['weapon:fire.enemy'],2);
  assert.equal(rehearsal.counts['weapon:fire.plasma'],1);
  assert.equal(rehearsal.counts['weapon:fire.secondary'],1);
  assert.equal(events['weapon:fire.enemy'].role,'distant');
  assert.ok(events['weapon:fire'].takes.every(t=>Number.isFinite(t.balanceDb)&&t.durationMs<300));
  const wav=await readFile(out.rehearsal.path);
  const {samplesDecoded,channelData}=decodePcm16(wav);
  assert.equal(samplesDecoded,3*48000);
  assert.ok(channelData.every(c=>c.some(x=>Math.abs(x)>.01)&&c.every(x=>Math.abs(x)<.851)));
  assert.match(await readFile(out.audition,'utf8'),/src="rehearsal.wav"/);
  const repeat=await api.exportAudioScene({...options,folder:'copy'});
  assert.ok(wav.equals(await readFile(repeat.rehearsal.path)));
  await assert.rejects(api.planAudio({timeline:{...timeline,duration:121}}));
  await assert.rejects(api.exportAudioScene({timeline:{duration:1,events:[{t:0,name:'jump',gain:0}]}}),/No audible/);
});
