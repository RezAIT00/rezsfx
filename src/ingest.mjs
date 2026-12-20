import { readFileSync, readdirSync, writeFileSync, renameSync, realpathSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { sha } from './engine.mjs';
import { readWav, peak } from './audio.mjs';

// Imports a local, human-reviewed CC0 pack. No downloads or shell commands.
export function ingest(manifestPath, dir) {
  const source = dirname(realpathSync(manifestPath));
  function localFile(path) {
    if (typeof path !== 'string' || isAbsolute(path)) throw new Error('Use relative file paths in the pack');
    const actual = realpathSync(resolve(source,path));
    const rel = relative(source,actual);
    if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) throw new Error('Path outside the pack');
    return actual;
  }
  const { pack, creator, url, license, notice, files } = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const safe = name => typeof name === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/.test(name)
    && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name);
  if (license !== 'CC0-1.0' || typeof creator !== 'string' || !creator.trim() ||
      typeof url !== 'string' || new URL(url).protocol !== 'https:' || !safe(pack)) {
    throw new Error('Expected a pack ID, creator, HTTPS source URL and CC0-1.0 license');
  }
  const text = readFileSync(localFile(notice),'utf8');
  if (!/CC0|Creative Commons Zero/i.test(text)) throw new Error('Supply a CC0 license notice');
  const noticeDir = join(dir,'notices');
  const noticeName = pack + '.txt';
  if (readdirSync(noticeDir).some(f => f.toLowerCase() === noticeName.toLowerCase())) {
    throw new Error('Pack ID is already in use');
  }
  const filename = join(dir,'index.json');
  const index = JSON.parse(readFileSync(filename,'utf8'));
  const names = new Set([...Object.keys(index), ...readdirSync(dir).map(n => n.replace(/\.wav$/i,''))]
    .map(n => n.toLowerCase()));
  if (!files || Array.isArray(files) || !Object.keys(files).length) throw new Error('Expected a files map');
  const pending = [];
  for (const [id, relative] of Object.entries(files)) {
    if (!safe(id) || names.has(id.toLowerCase())) throw new Error('Invalid or duplicate sample ID ' + id);
    names.add(id.toLowerCase());
    const bytes = readFileSync(localFile(relative));
    const x = readWav(bytes);
    if (x.length > 480000 || peak(x) <= 0.001) throw new Error('Use audible clips of at most ten seconds');
    const hash = sha(bytes);
    index[id] = { pack, creator, url, license, original:relative, originalSha256:hash, sha256:hash };
    pending.push([join(dir,id + '.wav'),bytes]);
  }
  // Complete all format and collision checks before writing any samples.
  for (const [file,bytes] of pending) writeFileSync(file,bytes,{flag:'wx'});
  writeFileSync(join(noticeDir,noticeName),text,{flag:'wx'});
  const tmp = filename + '.new';
  writeFileSync(tmp,JSON.stringify(index,null,2) + '\n',{flag:'wx'});
  renameSync(tmp,filename);
  return pending.length;
}
