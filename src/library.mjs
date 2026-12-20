import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadCatalog } from './catalog.mjs';
import { sha } from './engine.mjs';
import { decodeVorbis, pcm16 } from './convert.mjs';
import { directoryFor, newFiles } from './storage.mjs';
import { creditsFor } from './credits.mjs';
import { createKits, mapEvents } from './kits.mjs';
import { excerpt, mixLayers } from './mix.mjs';
import { isBundled, remote, audioBytes } from './distribution.mjs';

export async function openLibrary({outputRoot = process.cwd()} = {}) {
  const root = resolve(outputRoot);
  const catalog = await loadCatalog();
  const kits = createKits(catalog.entries);
  const cached = new Map();
  let cachedBytes = 0;
  let searcher;
  let similarity;
  let measurements;

  function lookup(id) {
    const entry = catalog.entries.get(id);
    if (!entry) throw new Error('Unknown sound ID: ' + String(id).slice(0,160));
    return entry;
  }

  async function load(item) {
    const {sound} = item;
    if (cached.has(sound.sha256)) {
      const hit = cached.get(sound.sha256);
      cached.delete(sound.sha256);
      cached.set(sound.sha256,hit);
      return hit;
    }
    const data = await audioBytes(item);
    const magic = data.toString('ascii',0,4);
    if (sound.bytes !== data.length || sha(data) !== sound.sha256 ||
        magic !== (sound.format === 'wav' ? 'RIFF' : 'OggS')) {
      throw new Error('File failed integrity check: ' + sound.id);
    }
    // Reuse verified on-demand previews during a session. Nothing is written
    // to disk on a read-only MCP call. Offline files are always read afresh.
    if (!isBundled(item) && !cached.has(sound.sha256) && data.length <= 32*1024*1024) {
      while (cachedBytes + data.length > 32*1024*1024 && cached.size) {
        const oldest = cached.keys().next().value;
        cachedBytes -= cached.get(oldest).length;
        cached.delete(oldest);
      }
      cached.set(sound.sha256,data);
      cachedBytes += data.length;
    }
    return data;
  }

  async function search(options = {}) {
    if (!searcher) {
      const { createSearch } = await import('./search.mjs');
      searcher = createSearch(catalog.sounds);
    }
    return structuredClone(searcher(options));
  }

  async function preview(id, options = {}) {
    const entry = lookup(id);
    const data = await load(entry);
    if (entry.sound.bytes > 1_000_000 || options.startMs != null || options.lengthMs != null || options.format === 'wav') {
      const clip = await excerpt(data,options);
      return {mimeType:'audio/wav',data:clip.toString('base64'),excerpt:true};
    }
    return {mimeType:entry.sound.format === 'wav' ? 'audio/wav' : 'audio/ogg',data:data.toString('base64')};
  }

  async function verify({ids} = {}) {
    const selected = ids ?? [...catalog.entries.values()].filter(isBundled).map(s => s.sound.id);
    const errors = [];
    for (let i=0; i<selected.length; i+=12) {
      const chunk = await Promise.all(selected.slice(i,i+12).map(async id => {
        try { await load(lookup(id)); }
        catch (err) { return err.code ? id + ': ' + err.code : err.message; }
      }));
      errors.push(...chunk.filter(Boolean));
    }
    return { checked:selected.length, errors, ...(remote && !ids ? {remoteExcluded:catalog.stats.total - selected.length} : {}) };
  }

  async function info(id) {
    const sound = structuredClone(lookup(id).sound);
    measurements ??= JSON.parse(await readFile(new URL('./measurements.json',import.meta.url),'utf8'));
    const row = measurements[id];
    if (row?.[0] === sound.sha256.slice(0,16)) {
      const [,,sampleRate,channels,startMs,endMs,peakMs,peakDbfs,rmsDbfs] = row;
      sound.signal = {sampleRate,channels,startMs,endMs,peakMs,peakDbfs,rmsDbfs};
    }
    return sound;
  }

  async function similar(options) {
    if (!similarity) {
      const { createSimilarity } = await import('./similar.mjs');
      measurements ??= JSON.parse(await readFile(new URL('./measurements.json',import.meta.url),'utf8'));
      similarity = createSimilarity(catalog.sounds,measurements);
    }
    return structuredClone(similarity(options));
  }

  async function exportBatch({ids,folder='sounds',format='original'},kit) {
    if (!Array.isArray(ids) || ids.length < 1 || ids.length > 50 || new Set(ids).size !== ids.length) {
      throw new Error('Select 1 to 50 distinct sound IDs');
    }
    if (!['original','wav'].includes(format)) throw new Error('Choose original or wav');
    const selection = ids.map(lookup);
    const directory = await directoryFor(root,folder);
    return newFiles(directory, async add => {
      const files = [], records = [];
      for (let offset=0; offset<selection.length; offset+=4) {
        const batch = selection.slice(offset,offset+4);
        const bytes = await Promise.all(batch.map(load));
        for (const [i,item] of batch.entries()) {
          const { sound } = item;
          const data = bytes[i];
          const convert = format === 'wav' && sound.format === 'ogg';
          const audio = convert ? pcm16(await decodeVorbis(data)) : data;
          const file = sound.id + '.' + (convert ? 'wav' : sound.format);
          const path = await add(file,audio);
          const digest = sha(audio);
          files.push({id:sound.id,path,bytes:audio.length,sha256:digest});
          records.push({ file, sha256:digest, bytes:audio.length, source:sound });
        }
      }
      const bank = kit ? {kit:kit.id, title:kit.title, events:mapEvents(kit,records)} : {};
      const contents = JSON.stringify({schema:1, ...bank, sounds:records}, null, 2) + '\n';
      const basename = 'rezsfx-' + (kit?.id ?? sha(contents).slice(0,12));
      const credits = await add(basename + '-credits.txt',creditsFor(records));
      const manifest = await add(basename + '.json', contents);
      return {directory,manifest,credits,files,...(kit ? {kit:kit.id,events:Object.keys(bank.events)} : {})};
    });
  }

  async function exportMix({layers, name='mix',folder='sounds'}) {
    if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error('Invalid mix name');
    if (!Array.isArray(layers) || layers.length < 1 || layers.length > 16) throw new Error('Select 1 to 16 layers');
    const sources = [...new Set(layers.map(l => l.id))].map(id => lookup(id).sound);
    const directory = await directoryFor(root,folder);
    const { data, ...mix } = await mixLayers(layers, id => load(lookup(id)));
    const base = 'rezsfx-' + name;
    const file = base + '.wav';
    const record = {schema:1, file, bytes:data.length, sha256:sha(data), ...mix, sources};
    return newFiles(directory,async add => {
      const path = await add(file,data);
      const manifest = await add(base + '.json',JSON.stringify(record,null,2)+'\n');
      const credits = await add(base+'-credits.txt',file + '\nEdited and mixed from the sources below. Changes are recorded in '+base+'.json.\n\n'+creditsFor(sources));
      return {directory, manifest, credits, files:[{path,bytes:data.length,sha256:record.sha256}],
        durationMs:mix.durationMs,trimDb:mix.trimDb};
    });
  }

  const director = {root,kits,search,info,audio:id=>load(lookup(id))};
  return {
    planAudio: async (options,sample) => {
      const {planAudio} = await import('./director/plan.mjs');
      return (await planAudio(director,options,sample)).plan;
    },
    exportAudioScene: async (options,sample) => {
      const {exportAudioScene} = await import('./director/export.mjs');
      return exportAudioScene(director,options,sample);
    },
    stats: async () => structuredClone(catalog.stats),
    info,
    search, similar, preview, verify, exportMix,
    exportSounds: options => exportBatch(options),
    kits: async (id) => id === undefined ? kits.list() : kits.get(id),
    exportKit: async ({id,folder,format='wav'}) => {
      const kit = kits.get(id);
      return exportBatch({ids:kit.ids,folder:folder ?? 'sounds/' + kit.id,format},kit);
    }
  };
}
