import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,readdir,mkdir,link} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import {openLibrary} from '../src/library.mjs';
import {sha} from '../src/engine.mjs';
import {decodePcm16} from '../src/mix.mjs';

async function fixture(t,files={}){
  const root=await mkdtemp(join(tmpdir(),'rezsfx-auto-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  for(const [name,contents] of Object.entries(files))await writeFile(join(root,name),contents);
  return {root,api:await openLibrary({outputRoot:root})};
}

test('inspect a silent project without executing code or returning source, respect existing audio',async t=>{
  const {root,api}=await fixture(t,{'index.html':'<title>Ship</title><script src="game.js?v=42"></script>',
    'game.js':'throw Error("private-marker");function jump(){} function takeDamage(){playSound(3)} const fireLaser=()=>bus.emit("laser",{x:2});function unknownThing(){}'});
  const plan=await api.planAudio({scene:'space'});
  assert.equal(plan.inspected,2);
  assert.deepEqual(plan.hooks.map(h=>h.name),['jump','laser']);
  assert.deepEqual(plan.covered.map(h=>h.name),['takeDamage']);
  assert.equal(plan.unresolved[0].name,'unknownThing');
  assert.doesNotMatch(JSON.stringify(plan),/private-marker/);
  assert.deepEqual((await readdir(root)).sort(),['game.js','index.html']);
  assert.equal(plan.cues.find(c=>c.name==='jump').layers[0].source,'spaceship.jump');
});

test('generated hooks respect guards, return values, emitter identity, inline code and source bytes',async t=>{
  const original='function jump(ok){if(!ok)return false;return true} const shoot=x=>x*2;function fire(){return bus.emit("laser",getData())}';
  const {root,api}=await fixture(t,{'index.html':'<!doctype html><script src="game.js?q=1"></script><script>function land(){}</script>','game.js':original});
  const out=await api.exportAudioScene({folder:'out/fx'});
  assert.equal(await readFile(join(root,'game.js'),'utf8'),original);
  const page=await readFile(out.game,'utf8');
  assert.match(page,/src="\.\/out\/fx\/rezsfx\.js"/);
  assert.match(page,/game\.fx\.js\?q=1/);
  assert.match(page,/play\("land"/);
  const calls=[],payload={x:42};
  let evaluated=0;
  const context={bus:{emit:(_,data)=>data},getData(){evaluated++;return payload},
    RezSFX:{play:(k,o)=>calls.push([k,o.x]),tap(k,d){calls.push([k,d.x]);return d}}};
  runInNewContext(await readFile(join(root,'game.fx.js'),'utf8'),context);
  assert.equal(context.jump(false),false);
  assert.equal(calls.length,0);
  assert.equal(context.jump(true),true);
  assert.equal(runInNewContext('shoot(3)',context),6);
  assert.equal(context.fire(),payload);
  assert.equal(evaluated,1);
  assert.deepEqual(calls,[['jump',undefined],['shoot',3],['laser',42]]);
  delete context.RezSFX;
  assert.equal(context.fire(),payload);
  assert.equal(evaluated,2);
  const manifest=JSON.parse(await readFile(out.manifest));
  assert.ok(manifest.events.laser.takes.length>1);
  for(const take of manifest.events.laser.takes){
    const file=await readFile(join(out.directory,take.file));
    assert.equal(sha(file),take.sha256);
    assert.equal(take.layers.length,2);
  }
  await assert.rejects(api.exportAudioScene({folder:'out/fx'}),/already exists/);
});

test('TypeScript import graph, nested files, alternative surfaces and model overrides',async t=>{
  const {root,api}=await fixture(t,{'main.ts':"import {footstep} from './src/steps';footstep('gravel');footstep('wood')"});
  await mkdir(join(root,'src'));
  await writeFile(join(root,'src','steps.ts'),"export const footstep=(surface:string)=>surface;export function salute(){return 1}");
  const opts={entry:'main.ts',folder:'assets/auto',scene:'forest',cues:[{name:'salute',layers:[{source:'ui.confirm'}]}]};
  const out=await api.exportAudioScene(opts);
  const manifest=JSON.parse(await readFile(out.manifest));
  assert.equal(manifest.events.footstep.surfaces.wood,'footstep.wood');
  assert.equal(manifest.events.footstep.surfaces.gravel,'footstep.gravel');
  assert.match(await readFile(out.game,'utf8'),/from '\.\/src\/steps\.auto'/);
  const ts=await readFile(join(root,'src','steps.auto.ts'),'utf8');
  assert.match(ts,/play\("footstep",\{surface\}\)/);
  assert.match(ts,/play\("salute"/);
  assert.match(await readFile(out.game,'utf8'),/import "\.\/assets\/auto\/rezsfx\.js"/);
});

test('no traversal, hard links, protected script edits, invalid layers or silent overwrites',async t=>{
  const {root,api}=await fixture(t,{'game.js':'function jump(){}','game.rezsfx.js':'reserved'});
  await assert.rejects(api.planAudio({entry:'../game.js'}),/unsafe path/);
  await assert.rejects(api.planAudio({folder:'../outside'}),/unsafe path/);
  await assert.rejects(api.exportAudioScene({cues:[{name:'jump',layers:[{source:'missing-id'}]}]}),/Unknown sound ID/);
  await assert.rejects(api.planAudio({cues:[{name:'jump',layers:[{source:'ui.coin',query:'coin'}]}]}),/exactly one/);
  await assert.rejects(api.exportAudioScene(),/already exists/);
  assert.equal(await readFile(join(root,'game.rezsfx.js'),'utf8'),'reserved');
  assert.deepEqual(await readdir(join(root,'rezsfx')),[]);
  await writeFile(join(root,'index.html'),'<script src="game.js" integrity="sha256-abc"></script>');
  await assert.rejects(api.planAudio(),/integrity/);
  await writeFile(join(root,'index.html'),'<script src="../game.js"></script>');
  await assert.rejects(api.planAudio(),/leaves/);
  await link(join(root,'game.js'),join(root,'linked.js'));
  await assert.rejects(api.planAudio({entry:'linked.js'}),/without links/);
});

test('standalone soundscapes, individual search and sample provenance',async t=>{
  const {api}=await fixture(t,{'game.js':'invalid source !'});
  const plan=await api.planAudio({sceneOnly:true,scene:'footsteps on gravel, a wolf and wind'});
  assert.deepEqual(plan.cues.map(c=>c.layers[0].source),['ambience.wind','footsteps.gravel','wildlife.howl']);
  const select=await api.planAudio({sceneOnly:true,cues:[{name:'drop',layers:[{query:'horse gallop'}]}]});
  assert.match(select.cues[0].layers[0].variants[0].id,/gallop/);
  const out=await api.exportAudioScene({sceneOnly:true,scene:'medieval tavern with rain outside'});
  assert.equal(out.game,null);
  const bank=JSON.parse(await readFile(out.manifest));
  assert.ok(bank.events.roomTone.takes[0].crossfadeFrames>0);
  assert.ok(bank.events.hearth.auto);
  assert.equal(bank.events.hearth.takes[0].crossfadeFrames,0);
  assert.equal(bank.events.openDoor.takes[0].layers.length,2);
  const clip=decodePcm16(await readFile(out.preview));
  assert.equal(clip.sampleRate,48000);
  assert.ok(clip.channelData.every(ch=>ch.some(v=>Math.abs(v)>.02)&&ch.every(v=>Math.abs(v)<.86)));
  const credits=await readFile(out.credits,'utf8');
  for(const s of bank.sources)assert.ok(credits.includes(s.id));
  assert.ok(out.takes<=50);
});

test('uncertain matches stay silent, strong field matches and host choices have distinct provenance',async t=>{
  const {api}=await fixture(t,{'game.js':'function flapWings(){} function doRitual(){} function jump(){}'});
  const local=await api.planAudio({ignore:['jump']},async()=>'{invalid');
  assert.equal(local.cues[0].origin,'catalog');
  assert.deepEqual(local.unresolved.map(s=>s.name),['doRitual']);
  assert.ok(local.warnings[0].includes('Model unavailable'));
  const model=await api.planAudio({},async()=>JSON.stringify({doRitual:'magic.cast',jump:'unknown',bad:'ui.confirm'}));
  assert.equal(model.cues.find(c=>c.name==='doRitual').origin,'model');
  assert.equal(model.cues.find(c=>c.name==='jump').origin,'action');
  assert.ok(!model.cues.some(c=>c.name==='bad'));
});
