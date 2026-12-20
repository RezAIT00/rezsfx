import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, symlink, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { openLibrary } from '../src/library.mjs';
import { loadCatalog } from '../src/catalog.mjs';
import { decodePcm16, mixLayers } from '../src/mix.mjs';
import { pcm16 } from '../src/convert.mjs';
import { createPicker } from '../src/picker.mjs';
import { segments } from '../src/storage.mjs';

const catalog = await loadCatalog();
const measurements = JSON.parse(await readFile(new URL('../src/measurements.json',import.meta.url)));
const digest = b => createHash('sha256').update(b).digest('hex');
const init = async t => {
  const root = await mkdtemp(join(tmpdir(),'rezsfx tests '));
  t.after(()=>rm(root,{recursive:true,force:true}));
  return {root,lib:await openLibrary({outputRoot:root})};
};

test('metadata, unique audio hashes, source evidence and measured waveforms agree', () => {
  const hashes = new Set();
  for (const sound of catalog.sounds) {
    assert.ok(!hashes.has(sound.sha256),'Repeated bytes for ' + sound.id);
    hashes.add(sound.sha256);
    assert.match(sound.url,/^https:\/\//);
    assert.ok(sound.creator && sound.original);
    if (sound.license === 'CC-BY-4.0') assert.ok(sound.dataset && sound.changes);
    const m = measurements[sound.id];
    assert.equal(m?.[0],sound.sha256.slice(0,16),sound.id);
    assert.equal(Buffer.from(m[1],'base64').length,96);
    assert.equal(Buffer.from(m[10],'base64').length,20);
    assert.ok(m[2] >= 8000 && [1,2].includes(m[3]) && m[9] <= .01, sound.id);
  }
  assert.equal(Object.keys(measurements).length,catalog.sounds.length);
});

test('every game kit exports a valid, credited event map and actual playable takes', async t => {
  const {lib} = await init(t);
  for (const entry of (await lib.kits()).kits) {
    const output = await lib.exportKit({id:entry.id});
    const bank = JSON.parse(await readFile(output.manifest));
    assert.equal(bank.kit,entry.id);
    assert.equal(output.files.length,entry.sounds);
    assert.deepEqual(Object.keys(bank.events),entry.events);
    const credits = await readFile(output.credits,'utf8');
    const picker = createPicker(bank.events,76);
    let time = 0;
    for (const [action,event] of Object.entries(bank.events)) {
      const unique = new Set(event.takes.map(t => t.file));
      assert.equal(unique.size,event.takes.length);
      const gap = 1 + Math.max(event.minGapMs,...event.takes.map(t => t.durationMs));
      let previous;
      for (let i=0;i<2*unique.size;i++) {
        const take = picker(action,time+=gap);
        assert.ok(unique.has(take.file),entry.id + '/' + action + ': ' + JSON.stringify(take));
        if (unique.size > 1) assert.notEqual(take.file,previous);
        previous = take.file;
      }
      for (const take of event.takes) {
        const record = bank.sounds.find(r=>r.file===take.file);
        assert.equal(record.source.license,'CC0-1.0');
        if (!take.loop && take.syncMs == null) {
          assert.ok(measurements[take.id][4] <= 100, 'Check lead-in before triggering ' + take.id);
        }
        assert.ok(credits.includes(take.file));
        const bytes = await readFile(join(output.directory,take.file));
        assert.equal(digest(bytes),record.sha256);
        const pcm = decodePcm16(bytes);
        assert.ok(Math.abs(pcm.samplesDecoded*1000/pcm.sampleRate - take.durationMs) <= 30,take.id);
      }
    }
  }
  await assert.rejects(lib.exportKit({id:'not-a-kit'}),/Unknown/);
});

test('performance cuts link to real, individually CC0 sources and distinct time ranges',async()=>{
  const {sounds}=JSON.parse(await readFile(new URL('../packs/cuts/index.json',import.meta.url)));
  const ranges=new Map();
  for(const cut of sounds){
    const source=catalog.entries.get(cut.parentId)?.sound;
    assert.equal(source?.sha256,cut.parentSha256,cut.id);
    assert.equal(source.license,'CC0-1.0');
    assert.equal(source.creator,cut.creator);
    assert.equal(source.url,cut.url);
    assert.ok(cut.startInParentMs >= 0 && cut.endInParentMs <= source.durationMs);
    assert.equal(cut.endInParentMs-cut.startInParentMs,cut.durationMs);
    if(!ranges.has(cut.parentId)) ranges.set(cut.parentId,[]);
    const prior=ranges.get(cut.parentId);
    assert.ok(prior.every(b=>cut.endInParentMs<=b.startInParentMs || b.endInParentMs<=cut.startInParentMs),cut.id);
    prior.push(cut);
  }
});

test('long soundtrack takes reserve their voice until the clip ends or is stopped',async t=>{
  const {lib}=await init(t);
  const clip=await lib.info('music-insistent');
  const pick=createPicker({music:{takes:[clip],minGapMs:0,voices:1}});
  assert.equal(pick('music',0).id,clip.id);
  assert.equal(pick('music',clip.durationMs-1).skip,'voice limit');
  assert.equal(pick('music',clip.durationMs).id,clip.id);
  pick.reset('music');
  assert.equal(pick('music',clip.durationMs+1).id,clip.id);
});

test('similarity compares measured audio, stays on topic and excludes the reference',async t=>{
  const {lib} = await init(t);
  const criteria={id:'orbit-deck-1',license:'CC0-1.0',limit:4};
  const {results} = await lib.similar(criteria);
  assert.deepEqual(results.map(s=>s.id).sort(),['orbit-deck-2','orbit-deck-3','orbit-deck-4','orbit-deck-5']);
  for (const s of results) {
    assert.ok(s.score>0 && s.score <= 100);
    assert.equal(s.category,'footsteps');
  }
  assert.deepEqual((await lib.similar({...criteria,offset:2,limit:2})).results,results.slice(2));
  await assert.rejects(lib.similar({id:'missing'}),/Unknown/);
});

test('exports record changes and preserve BY and source compilation credits',async t=>{
  const {lib}=await init(t);
  const id=catalog.sounds.find(s=>s.license==='CC-BY-4.0').id;
  const sounds = await lib.exportSounds({ids:[id,'field-rain-on-window-236292'],format:'wav'});
  const credits = await readFile(sounds.credits,'utf8');
  for (const str of ['FoleySet','FSD50K','CC BY 4.0','creativecommons.org/licenses/by/4.0/','Decoded to PCM','CC0 1.0']) {
    assert.ok(credits.includes(str),str);
  }
  const mix = await lib.exportMix({layers:[{id},{id:'orbit-airlock-open',gainDb:-8,atMs:15}]});
  assert.match(await readFile(mix.credits,'utf8'),/Edited and mixed[\s\S]*FoleySet/);
  const score = JSON.parse(await readFile(mix.manifest));
  const second = await lib.exportMix({layers:score.layers,folder:'again'});
  assert.equal(second.files[0].sha256,score.sha256);
  assert.equal(score.sources.length,2);
  assert.equal(score.sampleRate,48000);
  assert.equal(score.channels,2);
});

test('mix respects sample offsets, pan, playback rate, peak ceiling and bounded previews',async t=>{
  const {lib}=await init(t);
  const tone = new Float32Array(4410).fill(.85);
  const wav = pcm16({channelData:[tone],samplesDecoded:tone.length,sampleRate:44100});
  const layer = {id:'test',atMs:100,pan:1,speed:.5,gainDb:6};
  const mix = await mixLayers([layer,layer],async()=>wav);
  assert.equal(mix.durationMs,300);
  assert.ok(mix.trimDb<0);
  const {channelData:[l,r]}=decodePcm16(mix.data);
  assert.ok(l.every(v=>v===0));
  assert.ok(r.subarray(0,4800).every(v=>v===0));
  assert.ok(r[5010]>.65 && r.every(v=>Math.abs(v)<.842));
  assert.ok(Math.abs(r.at(-1)) < .001);
  const preview = await lib.preview('orbit-cockpit',{startMs:2200,lengthMs:835});
  const decoded = decodePcm16(Buffer.from(preview.data,'base64'));
  assert.equal(decoded.samplesDecoded*1000/decoded.sampleRate,835);
  await assert.rejects(lib.preview('orbit-ok',{startMs:30000}),/after the end/);
  for (const invalid of [[],Array(17).fill(layer),[{...layer,speed:3}],[{...layer,atMs:29996}],[{...layer,startMs:101}]]) {
    await assert.rejects(mixLayers(invalid,async()=>wav));
  }
});

test('authored continuous loops join in the normal range of adjacent samples',async ()=>{
  let n=0;
  for (const {sound,path} of catalog.entries.values()) {
    if (sound.pack !== 'rez-orbit' || !sound.loop) continue;
    n++;
    for (const x of decodePcm16(await readFile(path)).channelData) {
      let energy=0;
      for(let i=1;i<x.length;i++) energy+=(x[i]-x[i-1])**2;
      assert.ok(Math.abs(x[0]-x.at(-1)) < 5*Math.sqrt(energy/x.length),sound.id);
    }
  }
  assert.ok(n >= 10);
});

test('safe writes reject path tricks, duplicates, collisions and links, with batch rollback',async t=>{
  const {lib,root}=await init(t);
  for(const folder of ['..','a//b','./a','x/../dir','con','/abc','NUL.wav','SFX:alternate','aux','a/ b','C:\\files']) {
    assert.throws(()=>segments(folder));
  }
  const id='orbit-launch';
  const dir = join(root,'test');
  await mkdir(dir);
  await writeFile(join(dir,id+'.wav'),'existing file');
  await assert.rejects(lib.exportSounds({ids:['orbit-rain',id],folder:'test'}),/exists/);
  assert.deepEqual(await readdir(dir),[id+'.wav']);
  assert.equal(await readFile(join(dir,id+'.wav'),'utf8'),'existing file');
  await assert.rejects(lib.exportSounds({ids:[id,id]}),/distinct/);
  await assert.rejects(lib.exportMix({layers:[{id}],name:'../../x'}));
  await symlink(dir,join(root,'alias'),process.platform==='win32'?'junction':'dir');
  await assert.rejects(lib.exportSounds({ids:[id],folder:'alias/escape'}),/links/);
  assert.deepEqual(await readdir(dir),[id+'.wav']);
});
