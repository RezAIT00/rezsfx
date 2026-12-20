import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { db, edit, frames, gain, loudness, match, mix, peak, readWav, wav } from './audio.mjs';
import { createPicker } from './picker.mjs';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const rounded = x => Math.round(x * 100) / 100;
const safe = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/;
function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
function range(v, lo, hi, key) {
  requireThat(Number.isFinite(v) && v >= lo && v <= hi, 'Invalid ' + key);
}
function fields(obj, keys) {
  for (const key of Object.keys(obj)) requireThat(keys.includes(key), 'Unknown field ' + key);
}

export function compile(recipes, index, dir) {
  const bank = Object.create(null), sources = new Map(), files = new Map(), reference = new Map();
  const used = Object.create(null);
  function source(key) {
    requireThat(typeof key === 'string' && safe.test(key) && Object.hasOwn(index, key), 'Missing source ' + key);
    if (!sources.has(key)) {
      const item = index[key];
      requireThat(item.license === 'CC0-1.0' && item.creator && item.original && /^https:\/\//.test(item.url),
        'Missing source credits or unsupported license for ' + key);
      const bytes = readFileSync(join(dir, key + '.wav'));
      requireThat(sha(bytes) === item.sha256, 'Source hash mismatch for ' + key);
      const samples = readWav(bytes);
      requireThat(peak(samples) > 0.001, 'Silent source ' + key);
      sources.set(key, samples);
      used[key] = item;
    }
    return sources.get(key);
  }

  for (const [id, cue] of Object.entries(recipes)) {
    requireThat(safe.test(id), 'Invalid cue id ' + id);
    fields(cue, ['description','tags','minGapMs','voices','takes','peakDb','stock','layers']);
    const { minGapMs, voices, takes, peakDb, stock, layers } = cue;
    range(minGapMs, 0, 60000, 'minGapMs');
    range(voices, 1, 64, 'voices');
    range(takes, 1, 32, 'takes');
    range(peakDb, -48, -1, 'peakDb');
    requireThat(Number.isInteger(voices) && Number.isInteger(takes) && layers?.length, 'Invalid recipe ' + id);
    const raw = source(stock);
    const baseGain = gain(peakDb) / peak(raw);
    reference.set(id, raw.map(x => x * baseGain));
    const variants = [];
    for (let i = 0; i < takes; i++) {
      const inputs = [];
      const parts = layers.map(layer => {
        const { role, sources, ...params } = layer;
        requireThat(typeof role === 'string' && Array.isArray(sources) && sources.length, 'Invalid layer ' + id);
        const options = {};
        const limits = { rate: [0.4, 1.25], delayMs: [0, 2000], levelDb: [-60, 6],
          offsetMs: [0, 10000], limitMs: [1, 10000], lowpassHz: [40, 22000] };
        fields(params, Object.keys(limits));
        for (const [key, values] of Object.entries(params)) {
          const value = Array.isArray(values) ? values[i % values.length] : values;
          range(value, ...limits[key], key);
          options[key] = value;
        }
        const key = sources[i % sources.length];
        inputs.push({ role, source: key, ...options });
        return edit(source(key), options);
      });
      const audio = mix(parts);
      const top = peak(audio);
      requireThat(top > 0.001, 'Silent take in ' + id);
      const k = gain(peakDb) / top;
      const bytes = wav(audio.map(v => v * k));
      const hash = sha(bytes);
      requireThat(!variants.some(v => v.sha256 === hash), 'Duplicate take in ' + id);
      const file = id + '-' + (i + 1) + '.wav';
      files.set(file, bytes);
      variants.push({ file, durationMs: audio.length / 48, sha256: hash, inputs });
    }
    bank[id] = { minGapMs, voices, takes: variants };
  }
  return { bank, files, reference, used };
}

export function replay(scene, compiled) {
  const { bank, files, reference } = compiled;
  fields(scene, ['name','title','brief','seed','durationMs','events']);
  requireThat(typeof scene.name === 'string' && safe.test(scene.name), 'Invalid scene name');
  range(scene.durationMs, 400, 60000, 'durationMs');
  requireThat(Number.isInteger(scene.seed) && Array.isArray(scene.events) &&
    scene.events.length > 0 && scene.events.length <= 1000, 'Invalid trace');
  const pick = createPicker(bank, scene.seed);
  const stock = [], designed = [], decisions = [], cache = new Map();
  for (const event of scene.events) {
    fields(event, ['ms','cue','gainDb','optional']);
    const { ms, cue, gainDb = 0, optional = false } = event;
    range(ms, 0, scene.durationMs, 'event time');
    range(gainDb, -48, 0, 'event gain');
    requireThat(typeof optional === 'boolean' && typeof cue === 'string', 'Invalid event');
    const start = frames(ms), scale = gain(gainDb);
    const take = pick(cue, ms);
    stock.push({ start, scale, audio: reference.get(cue) });
    if (take.skip) {
      requireThat(optional, 'Required cue ' + cue + ' dropped at ' + ms + ' ms (' + take.skip + ')');
      decisions.push({ ...event, skip: take.skip });
      continue;
    }
    if (!cache.has(take.file)) cache.set(take.file, readWav(files.get(take.file)));
    designed.push({ start, scale, audio: cache.get(take.file) });
    decisions.push({ ...event, file: take.file });
  }
  const n = frames(scene.durationMs);
  const a = mix(stock, n), b = mix(designed, n);
  requireThat(a.length === n && b.length === n, 'Increase durationMs to preserve the final decay');
  const peakDb = db(peak(b));
  requireThat(peakDb <= -1, 'Mix exceeds -1 dBFS before matching in ' + scene.name);
  const [raw, edited] = match(a, b);
  const report = { seed: scene.seed, requested: decisions.length, played: designed.length,
    skipped: decisions.length - designed.length, peakDbBeforeMatch: rounded(peakDb),
    stockLufs: rounded(loudness(raw)), designedLufs: rounded(loudness(edited)), decisions };
  return { report, stock: wav(raw), designed: wav(edited) };
}
