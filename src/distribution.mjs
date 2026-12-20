import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

const config = JSON.parse(readFileSync(new URL('./distribution.json', import.meta.url)));
const version = config.bankVersion ?? JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version;
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid release version');
export const remote = config.kind === 'on-demand';
export const publicBase = 'https://raw.githubusercontent.com/RezAIT00/rezsfx/v' + version + '/packs/';
export const releaseBase = 'https://github.com/RezAIT00/rezsfx/releases/download/v' + version + '/';
export const isBundled = item => !remote || item.relative.startsWith('studio/');

// The lightweight release resolves paths exclusively from its signed-off local
// catalog. Never let a query, prompt or upstream attribution choose the host.
export async function audioBytes(item) {
  if (isBundled(item)) return readFile(item.path);
  const url = publicBase + item.relative;
  const response = await fetch(url, {redirect:'error',signal:AbortSignal.timeout(45000)});
  if (!response.ok || !response.body) throw new Error('Sound download failed (' + response.status + '): ' + item.sound.id);
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > item.sound.bytes) throw new Error('Downloaded sound exceeds its declared size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,length);
}
