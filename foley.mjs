#!/usr/bin/env node
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, replay, sha } from './src/engine.mjs';
import { loudness, match, readWav, wav } from './src/audio.mjs';
import { ingest } from './src/ingest.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const json = data => JSON.stringify(data, null, 2) + '\n';
const recipes = read(join(root, 'recipes.json'));
const [command, ...args] = process.argv.slice(2);

function search() {
  const words = [...new Set(args.join(' ').toLowerCase().match(/[a-z0-9]+/g) ?? [])];
  return Object.entries(recipes).map(([cue, { description, tags, takes }]) => {
    const keys = new Set([...tags, ...cue.split('.')]);
    const matched = words.filter(word => keys.has(word));
    return { cue, description, takes, matched };
  }).filter(hit => !words.length || hit.matched.length)
    .sort((a,b) => b.matched.length - a.matched.length);
}

const out = join(root, 'build');

function playerData(scene, report, stock, designed) {
  return { ...scene, report, stockSha256: sha(stock), designedSha256: sha(designed),
    audio: [stock, designed].map(b => b.toString('base64')) };
}

function writePlayer(filename, player) {
  const template = readFileSync(join(root, 'src', 'listen.html'), 'utf8');
  const payload = JSON.stringify(player).replaceAll('<', '\\u003c');
  writeFileSync(join(out, filename), template.replace('/*SCENES*/', () => payload));
}

function compare() {
  if (args.length !== 2) throw new Error('Usage: node foley.mjs compare before.wav after.wav');
  const [a,b] = args.map(path => readWav(readFileSync(path)));
  if (a.length !== b.length || a.length < 19200 || a.length > 2880000) {
    throw new Error('Use two time-aligned scenes of equal length, 0.4 to 60 seconds');
  }
  const [before,after] = match(a,b);
  const scene = { name: 'comparison', title: 'Revision test', comparison: true,
    durationMs: a.length / 48, brief: 'Compare two revisions at matched loudness. Switch mid-play and listen for the changes.' };
  const report = { stockLufs: loudness(before), designedLufs: loudness(after) };
  mkdirSync(out, { recursive: true });
  writePlayer('compare.html', [playerData(scene, report, wav(before), wav(after))]);
  console.log('Wrote ' + join(out, 'compare.html'));
}

function run(write) {
  const dir = join(root, 'samples');
  const index = read(join(dir, 'index.json'));
  const compiled = compile(recipes, index, dir);
  const sceneDir = join(root, 'scenes');
  const paths = args.length ? args : readdirSync(sceneDir).filter(f => f.endsWith('.json')).sort().map(f => join(sceneDir, f));
  const names = new Set();
  const renders = paths.map(path => {
    const scene = read(path);
    if (names.has(scene.name)) throw new Error('Duplicate scene ' + scene.name);
    names.add(scene.name);
    const result = replay(scene, compiled);
    const { decisions, ...summary } = result.report;
    console.log(json({ scene: scene.name, ...summary }).trim());
    return { scene, ...result };
  });
  if (!write) return;
  const soundDir = join(out, 'sounds');
  mkdirSync(soundDir, { recursive: true });
  for (const [file, data] of compiled.files) writeFileSync(join(soundDir, file), data);
  writeFileSync(join(soundDir, 'bank.json'), json(compiled.bank));
  writeFileSync(join(soundDir, 'sources.json'), json(compiled.used));
  copyFileSync(join(root, 'src', 'picker.mjs'), join(soundDir, 'picker.mjs'));
  const player = [];
  for (const { scene, report, stock, designed } of renders) {
    writeFileSync(join(out, scene.name + '.stock.wav'), stock);
    writeFileSync(join(out, scene.name + '.designed.wav'), designed);
    writeFileSync(join(out, scene.name + '.report.json'), json({ ...report,
      recipeSha256: sha(json(recipes)), traceSha256: sha(json(scene)),
      stockSha256: sha(stock), designedSha256: sha(designed) }));
    player.push(playerData(scene, report, stock, designed));
  }
  writePlayer('listen.html', player);
  console.log('Wrote ' + compiled.files.size + ' takes and ' + renders.length + ' listening tests to ' + out);
}

try {
  if (command === 'find') {
    const hits = search();
    console.log(json(hits));
    if (!hits.length) process.exitCode = 2;
  } else if (command === 'import') {
    if (args.length !== 1) throw new Error('Usage: node foley.mjs import pack.json');
    console.log('Imported ' + ingest(args[0], join(root,'samples')) + ' samples');
  } else if (command === 'compare') {
    compare();
  } else if (command === 'build' || command === 'check') {
    run(command === 'build');
  } else {
    console.log('Usage: node foley.mjs find [words] | check [trace.json ...] | build [trace.json ...] | compare before.wav after.wav | import pack.json');
    if (command && !['-h', '--help'].includes(command)) process.exitCode = 1;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
