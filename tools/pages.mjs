// Publish the on-demand release with site metadata. Never ship the local library's paths.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { publicBase, releaseBase } from '../src/distribution.mjs';

const site = 'https://rezait00.github.io/rezsfx/';
const root = new URL('../', import.meta.url);
const read = file => readFile(new URL(file, root));
const digest = data => createHash('sha256').update(data).digest('hex');
const release = await read('dist/rezsfx.html');
const sums = (await read('dist/SHA256SUMS.txt')).toString().split(/\r?\n/);
assert(sums.includes(digest(release) + '  rezsfx.html'), 'Browser checksum does not match the release');
const html = release.toString('utf8');
assert(html.includes(publicBase) && html.includes(releaseBase) && !html.includes('file:///'),
  'Expected the on-demand browser for the current release');

// Reuse the header mark. The release HTML already includes the Lucide license.
const icon = JSON.parse(await read('src/icons.json'))['audio-lines'].replace('currentColor', '#e95c32');
const description = 'Search and audition sound effects for games, apps and film. Download individual clips, WAV kits and credits, or connect your AI agent with MCP.';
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
const files = new Map([
  ['index.html', Buffer.from(html.replace('</title>', () => '</title>\n' + metadata))],
  ['browser.png', await read('docs/browser.png')],
  ['LICENSE', await read('LICENSE')],
  ['.nojekyll', Buffer.alloc(0)]
]);
const folder = new URL('build/pages/', root);
if (process.argv.includes('--verify')) {
  for (const [name, expected] of files) {
    if (name === '.nojekyll') continue;
    const url = name === 'index.html' ? site : site + name;
    const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
    assert(response.ok, url + ' returned ' + response.status);
    assert.equal(digest(Buffer.from(await response.arrayBuffer())), digest(expected), url);
    console.log('Verified', url);
  }
} else {
  await mkdir(folder, { recursive:true });
  for (const [name, data] of files) {
    await writeFile(new URL(name, folder), data);
    console.log(digest(data), 'build/pages/' + name);
  }
}
