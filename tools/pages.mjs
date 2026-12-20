// Publish the on-demand release with site metadata. Never ship the local library's paths.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import { publicBase, releaseBase } from '../src/distribution.mjs';
import { buildDirector } from './director-site/build.mjs';

const site = 'https://rezait00.github.io/rezsfx/';
const root = new URL('../', import.meta.url);
const read = file => readFile(new URL(file, root));
const digest = data => createHash('sha256').update(data).digest('hex');
const release = await read('dist/rezsfx.html');
const sums = (await read('dist/SHA256SUMS.txt')).toString().split(/\r?\n/);
assert(sums.includes(digest(release) + '  rezsfx.html'), 'Browser checksum does not match the release');
let html = release.toString('utf8');
assert(html.includes(publicBase) && html.includes(releaseBase) && !html.includes('file:///'),
  'Expected the on-demand browser for the current release');

// Reuse the header mark. The release HTML already includes the Lucide license.
const icon = JSON.parse(await read('src/icons.json'))['audio-lines'].replace('currentColor', '#e95c32');
const description = 'Search and audition game audio. Play Last Orders, try automatic sound direction, download WAV kits or connect an AI agent with MCP.';
const metadata = [
  '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,' + encodeURIComponent(icon) + '">',
  '<meta name="description" content="' + description + '">',
  '<meta property="og:title" content="Rez SFX · Sound library">',
  '<meta property="og:description" content="' + description + '">',
  '<meta property="og:url" content="' + site + '">',
  '<meta property="og:type" content="website">',
  '<meta property="og:image" content="' + site + 'browser.png">',
  '<meta property="og:image:alt" content="Rez SFX with waveform player, sound search and license filters">',
  '<meta name="twitter:card" content="summary_large_image">'
].join('\n');
assert(html.includes('</title>'), 'Missing browser title');
// Keep live demo links out of exported offline catalogs.
const hasFilm=await access(new URL('build/pages/long-play/index.html',root)).then(()=>true,()=>false);
const css=await read('tools/director-site/feature.css');
const director=await read('tools/director-site/feature.html');
const film=hasFilm||process.argv.includes('--long-play')?await read('tools/long-play/feature.html'):'';
const render='function render(){';
for (const anchor of ['</style>','<article>',render]) assert(html.includes(anchor),anchor);
html=html.replace('</style>',()=>css+'\n</style>')
  .replace('<article>',()=>'<article>\n<div id="highlights">'+director+film+'</div>')
  .replace(render,()=>render+'\n $("highlights").hidden=!!(page||mode||reference||kit||$("query").value.trim()||$("pack").value||$("length").value||$("licence").value||$("loops").classList.contains("active")||$("sort").value);');
const files = new Map([
  ['index.html', Buffer.from(html.replace('</title>', () => '</title>\n' + metadata))],
  ['browser.png', await read('docs/browser.png')],
  ['LICENSE', await read('LICENSE')],
  ['.nojekyll', Buffer.alloc(0)]
]);
const folder = new URL('build/pages/', root);
await buildDirector(files,sums.find(s=>s.endsWith('  rezsfx-last-orders.wav'))?.split(' ')[0]);
if (process.argv.includes('--verify')) {
  for (const [name, expected] of files) {
    if (name === '.nojekyll') continue;
    const url = site + name.replace(/(^|\/)index\.html$/,'$1');
    const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
    assert(response.ok, url + ' returned ' + response.status);
    assert.equal(digest(Buffer.from(await response.arrayBuffer())), digest(expected), url);
    console.log('Verified', url);
  }
} else {
  await mkdir(new URL('director/rezsfx/',folder), { recursive:true });
  for (const [name, data] of files) {
    await writeFile(new URL(name, folder), data);
    console.log(digest(data), 'build/pages/' + name);
  }
}
