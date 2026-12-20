import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { loadCatalog } from './catalog.mjs';
import { createKits } from './kits.mjs';
import { directoryFor,newFiles } from './storage.mjs';
import { publicBase, releaseBase, isBundled, remote } from './distribution.mjs';
import { createHash } from 'node:crypto';

const read = file => readFile(new URL(file,import.meta.url),'utf8');
const json = value => JSON.stringify(value).replaceAll('<','\\u003c');

// Embed the search index and local code in the page, so opening a file:// URL
// works without a helper process, CORS exceptions, fonts, or a local server.
export async function renderBrowser({base} = {}) {
  const {entries, stats} = await loadCatalog();
  const [template, icons, license, taxonomy, search, credits, measurements,similar] = await Promise.all([
    read('./browser.html'),read('./icons.json'),read('./LUCIDE-LICENSE.txt'),
    read('./taxonomy.mjs'),read('./search.mjs'),read('./credits.mjs'),read('./measurements.json'),read('./similar.mjs')
  ]);
  const metrics = JSON.parse(measurements);
  const data = Array.from(entries.values(), item => {
    const sound = item.sound, stats = metrics[sound.id];
    const src = base != null ? base + item.relative :
      (isBundled(item) ? pathToFileURL(item.path).href : publicBase + item.relative);
    const measured = stats?.[0] === sound.sha256.slice(0,16);
    return { ...sound, src, shape:measured ? stats[1] : undefined,
      tone:measured ? [stats[10],stats[4],stats[6],Math.round(stats[7]-stats[8])] : undefined };
  });
  const kits = createKits(entries);
  const kitList = kits.list().kits.map(k=>({...k,ids:kits.get(k.id).ids}));
  const helpers = ('\n' + taxonomy + '\n' + search + '\n' + credits + '\n' + similar)
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  const code = '/*\n' + license.replaceAll('*/','* /') + '\n*/\n' + helpers +
    '\nconst kitList=' + json(kitList) + ';\nconst icons=' + json(JSON.parse(icons)) + ';\nconst rows=' + json(data) +
    ';\nconst stats=' + json(stats) + ';\nconst online=' + json(remote || !!base?.startsWith('https:')) +
    ';\nconst releaseBase=' + json(releaseBase) + ';\nconst portable=' + json(base==='packs/') + ';';
  return {html:template.replace('/*DATA*/',() => code), total:stats.total};
}

export async function browse({outputRoot = process.cwd()} = {}) {
  const {html,total} = await renderBrowser();
  const dir = await directoryFor(outputRoot,'rezsfx-library');
  const key = createHash('sha256').update(html).digest('hex').slice(0,12);
  const filename = 'rezsfx-' + key + '.html';
  const path = await newFiles(dir, add => add(filename,html)).catch(async err => {
    if (!err.message.startsWith('File already exists:')) throw err;
    const {join} = await import('node:path');
    const {lstat} = await import('node:fs/promises');
    const path = join(dir,filename);
    if (!(await lstat(path)).isFile() || await readFile(path,'utf8') !== html) throw err;
    return path;
  });
  return {path,total};
}
