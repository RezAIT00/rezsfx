import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname } from 'node:path';

export const packRoot = fileURLToPath(new URL('../packs/',import.meta.url));
const slug = /^[a-z0-9][a-z0-9-]{0,159}$/;
const licenses = new Set(['CC0-1.0','LicenseRef-Public-Domain','CC-BY-4.0']);
const validText = s => typeof s === 'string' && !!s.trim() && !/[\x00-\x1f]/.test(s);
const validUrl = s => validText(s) && /^https:\/\//.test(s) && URL.canParse(s);
function check(condition, message) { if (!condition) throw new Error(message); }

export async function loadCatalog(dir = packRoot) {
  const packs = new Map(), entries = new Map(), categories = new Map();
  let bytes = 0;
  const groups = (await readdir(dir, {withFileTypes:true})).filter(p => p.isDirectory()).map(p => p.name).sort();
  for (const group of groups) {
    check(slug.test(group), 'Invalid bank directory');
    const base = join(dir,group);
    let data;
    try { data = JSON.parse(await readFile(join(base,'index.json'),'utf8')); }
    catch (e) { if (e.code === 'ENOENT') continue; throw e; }
    const ids = new Set();
    for (const {id, title, creator, url, license, dataset, changes} of data.packs) {
      check(slug.test(id) && !packs.has(id) && validText(title) && validText(creator) &&
        validUrl(url) && licenses.has(license), 'Invalid or duplicate pack ' + id);
      if (license === 'CC-BY-4.0') check(validText(changes), 'Missing modification notice for ' + id);
      packs.set(id,{id,title,creator,url,license,count:0,
        ...(validText(dataset) ? {dataset} : {}), ...(validText(changes) ? {changes} : {})});
      ids.add(id);
    }
    for (const row of data.sounds) {
      const {id,title,category,tags,pack,original,file,durationMs,sha256} = row;
      check(slug.test(id) && !entries.has(id) && ids.has(pack),'Invalid or duplicate sound ID ' + id);
      check(validText(file) && file.split('/').every(k => /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(k)),
        'Invalid sample path for ' + id);
      const format = extname(file).slice(1).toLowerCase();
      const record = packs.get(pack);
      const creator = row.creator ?? record.creator, url = row.url ?? row.sourceUrl ?? record.url;
      check(['wav','ogg'].includes(format) && validText(title) && validText(original) && validText(creator) &&
        validUrl(url) && slug.test(category) && Array.isArray(tags) && tags.length && tags.every(validText) &&
        /^[0-9a-f]{64}$/.test(sha256) && Number.isFinite(durationMs) && durationMs > 0 &&
        Number.isSafeInteger(row.bytes) && row.bytes >= 44 &&
        (row.license === undefined || row.license === record.license),
        'Invalid sample metadata for ' + id);
      const sound = { id, title, category, pack, tags, durationMs, format, bytes:row.bytes, sha256,
        original, license:record.license, creator, url };
      if (typeof row.loop === 'boolean') sound.loop = row.loop;
      if (validText(row.family)) sound.family = row.family;
      if (Number.isFinite(row.syncMs)) sound.syncMs = row.syncMs;
      if (record.dataset) sound.dataset = record.dataset;
      if (record.changes) sound.changes = record.changes;
      entries.set(id,{sound, path:join(base,file), relative:group + '/' + file});
      record.count++;
      bytes += row.bytes;
      categories.set(category,(categories.get(category) ?? 0) + 1);
    }
  }
  check(entries.size > 0, 'No installed sound banks');
  const sounds = [...entries.values()].map(e => e.sound);
  const stats = { total:entries.size, bytes, categories:Object.fromEntries([...categories].sort()),
    packs:[...packs.values()] };
  return {entries,sounds,stats};
}
