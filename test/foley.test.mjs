import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { ingest } from '../src/ingest.mjs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, replay, sha } from '../src/engine.mjs';
import { createPicker } from '../src/picker.mjs';
import { db, loudness, peak, readWav, wav } from '../src/audio.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const read = p => JSON.parse(readFileSync(join(root, p)));
const index = read('samples/index.json');
const recipes = read('recipes.json');
const dir = join(root, 'samples');
const compiled = compile(recipes, index, dir);
const scenes = readdirSync(join(root,'scenes')).filter(f => f.endsWith('.json')).map(f => read('scenes/' + f));
const event = (ms, cue = 'boot.wood') => ({ ms, cue });
const render = (events, durationMs = 3000) => replay({ name:'test', durationMs, seed: 11, events }, compiled);

test('bundled source index covers every WAV, and compilation checks the hashes', () => {
  const wavs = readdirSync(dir).filter(f => f.endsWith('.wav')).sort();
  assert.deepEqual(wavs, Object.keys(index).map(k => k + '.wav').sort());
  for (const [key, entry] of Object.entries(index)) {
    assert.equal(entry.license,'CC0-1.0');
    assert.equal(entry.sha256,sha(readFileSync(join(dir,key+'.wav'))));
    assert.match(readFileSync(join(dir,'notices',entry.pack+'.txt'),'utf8'),/CC0|Creative Commons Zero/i);
  }
});

test('pack import validates the full list before writing and refuses collisions', t => {
  const temp = mkdtempSync(join(tmpdir(), 'rezsfx-'));
  t.after(() => rmSync(temp, { recursive:true, force:true }));
  mkdirSync(join(temp,'notices'));
  writeFileSync(join(temp,'index.json'),'{}');
  writeFileSync(join(temp,'license.txt'),readFileSync(join(dir,'notices','rpg-audio.txt')));
  writeFileSync(join(temp,'shoe.wav'),readFileSync(join(dir,'footstep00.wav')));
  const path = join(temp,'pack.json');
  const meta = { pack:'demo', creator:'Kenney', url:index.footstep00.url, license:'CC0-1.0',
    notice:'license.txt', files:{ left:'shoe.wav' } };
  const attempt = changes => {
    writeFileSync(path,JSON.stringify({...meta,...changes}));
    return ingest(path,temp);
  };
  assert.throws(() => attempt({ license:'unknown' }), /CC0/);
  assert.throws(() => attempt({ files:{ ...meta.files, bad:path } }),/relative file/);
  assert.throws(() => attempt({ files:{ ...meta.files, bad:'pack.json' } }),/Expected mono/);
  assert.deepEqual(readdirSync(temp).sort(),['index.json','license.txt','notices','pack.json','shoe.wav']);
  assert.equal(attempt({}),1);
  assert.throws(() => attempt({}),/already in use/);
  assert.throws(() => attempt({pack:'other'}),/duplicate sample/);
  const added = JSON.parse(readFileSync(join(temp,'index.json')));
  assert.equal(added.left.sha256,index.footstep00.sha256);
});

test('rejects unverified, changed and unknown sources', () => {
  const altered = structuredClone(index);
  altered.footstep00.license = 'unknown';
  assert.throws(() => compile(recipes, altered, dir),/license/);
  altered.footstep00 = { ...index.footstep00, sha256:'bad' };
  assert.throws(() => compile(recipes, altered, dir),/hash mismatch/);
  delete altered.footstep00;
  assert.throws(() => compile(recipes, altered, dir),/Missing source/);
});

test('catches repeated renders, type errors, misspelled controls and silent edits', () => {
  const build = layer => compile({ custom: { ...recipes['boot.wood'], takes:2, layers:[layer] } }, index, dir);
  const base = { role:'body', sources:['footstep00'] };
  assert.throws(() => build(base),/Duplicate take/);
  assert.throws(() => build({ ...base, rate:'fast' }), /Invalid rate/);
  assert.throws(() => build({ ...base, deleyMs:7 }), /Unknown field/);
  assert.throws(() => build({ ...base, offsetMs:2000 }), /beyond/);
});

test('every shipped take decodes cleanly, has headroom and quiet edges', () => {
  for (const [name, data] of compiled.files) {
    const x = readWav(data);
    assert.ok(db(peak(x)) < -1 && db(peak(x)) > -40, name);
    assert.ok(Math.abs(x[0]) + Math.abs(x.at(-1)) < 0.0001, name);
    assert.deepEqual(wav(x),data);
  }
  assert.throws(() => wav([1]),/Clipped/);
  assert.throws(() => readWav(Buffer.from('no')),/Expected/);
});

test('shuffle bags cover all takes and never repeat across boundaries', () => {
  for (const [id, def] of Object.entries(compiled.bank)) {
    const n = def.takes.length;
    for (let seed = 0; seed < 10; ++seed) {
      const play = createPicker(compiled.bank, seed);
      const list = Array.from({length:n*6}, (_,i) => play(id,2000*i).file);
      for (let i=0; i<list.length; i+=n) assert.equal(new Set(list.slice(i,i+n)).size,n);
      if (n > 1) assert.ok(list.every((file,i) => i === 0 || file !== list[i-1]));
    }
  }
});

test('cooldown and voice caps neither consume a take nor postpone the next one', () => {
  const bank = { cue: { minGapMs:30, voices:1, takes:[{file:'a',durationMs:100},{file:'b',durationMs:100}] } };
  const play = createPicker(bank);
  const first = play('cue',0).file;
  assert.equal(play('cue',29).skip,'cooldown');
  assert.equal(play('cue',30).skip,'voice limit');
  assert.equal(play('cue',99).skip,'voice limit');
  assert.notEqual(play('cue',100).file,first);
});

test('missing events, backwards clocks and dropped required hits fail', () => {
  assert.throws(() => render([event(100,'absent')]), /No sound/);
  assert.throws(() => render([event(100),event(0)]), /event time/);
  assert.throws(() => render([event(50),event(80)]), /Required cue/);
  assert.throws(() => render([event(2900)]), /final decay/);
  assert.equal(render([event(50),{ ...event(80), optional:true }]).report.skipped,1);
});

test('an excessive peak fails before the listening copy can hide it', () => {
  const bank = { loud: { ...compiled.bank['boot.wood'], minGapMs:0, voices:4,
    takes: [compiled.bank['boot.wood'].takes[0]] } };
  const scene = { name:'too-loud', durationMs:2000, seed:1, events:Array(4).fill(event(10,'loud')) };
  const reference = new Map([['loud',compiled.reference.get('boot.wood')]]);
  assert.throws(() => replay(scene, { ...compiled, bank, reference }),/exceeds/);
});

for (const scene of scenes) {
  test(scene.name + ' replays deterministically at matched loudness', () => {
    const result = replay(scene, compiled);
    const copy = replay(scene, compiled);
    const { stock, designed, report } = result;
    assert.equal(sha(designed),sha(copy.designed));
    assert.notEqual(sha(stock),sha(designed));
    assert.ok(Math.abs(loudness(readWav(stock))-loudness(readWav(designed))) < .15);
    assert.equal(readWav(designed).length, scene.durationMs * 48);
    assert.ok(report.decisions.every(d => !d.skip || d.optional));
    assert.ok(report.decisions.filter(d => d.file).every(d => compiled.files.has(d.file)));
    if (scene.name === 'inventory') assert.equal(report.skipped,7);
  });
}

test('keyword search returns useful matches and reports genuine misses', () => {
  const find = q => spawnSync(process.execPath, [join(root, 'foley.mjs'),'find', q], {encoding:'utf8'});
  assert.equal(JSON.parse(find('wooden chest open').stdout)[0].cue,'chest.open');
  const miss = find('helicopter');
  assert.equal(miss.status,2);
  assert.deepEqual(JSON.parse(miss.stdout),[]);
});
