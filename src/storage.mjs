import { lstat, mkdir, open, realpath, unlink } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

// Use the same portable subset of folder names across CLI, JS and MCP.
export function segments(folder) {
  if (typeof folder !== 'string' || folder.length > 512 || !folder.trim() || isAbsolute(folder)) {
    throw new Error('Use a nonempty relative output folder');
  }
  const parts = folder.split(/[\\/]/);
  for (const part of parts) {
    if (!part || part.startsWith('.') || part.endsWith('.') || part !== part.trim() ||
        /[\u0000-\u001f<>:"|?*]/.test(part) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)) {
      throw new Error('Invalid relative output folder or unsafe path');
    }
  }
  return parts;
}

export async function directoryFor(outputRoot, folder) {
  const parts = segments(folder);
  const root = resolve(outputRoot);
  await mkdir(root, {recursive:true});
  let dir = await realpath(root);
  for (const part of parts) {
    const next = join(dir,part);
    try { await mkdir(next); }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
    const st = await lstat(next);
    if (!st.isDirectory() || st.isSymbolicLink() || await realpath(next) !== next) {
      throw new Error('Output path must be a regular directory without links');
    }
    dir = next;
  }
  return dir;
}

// Open for exclusive creation, never truncate existing files. Delete only the
// ordinary files this operation created, even after an interrupted conversion.
export async function newFiles(dir, write) {
  const created = [];
  async function add(filename, bytes) {
    if (!/^[a-z0-9_][a-z0-9_ .-]+$/i.test(filename)) throw new Error('Invalid output file name');
    const pathname = join(dir,filename);
    if (await realpath(dir) !== dir) throw new Error('Output directory changed');
    let handle;
    try { handle = await open(pathname,'wx'); }
    catch (err) {
      if (err.code === 'EEXIST') throw new Error('File already exists: ' + filename + '. Choose another folder.');
      throw err;
    }
    try {
      const stat = await handle.stat({bigint:true});
      created.push({pathname,stat});
      await handle.writeFile(bytes);
    } finally { await handle.close(); }
    return pathname;
  }
  try { return await write(add); }
  catch (error) {
    for (const {pathname,stat} of created.reverse()) {
      try {
        const now = await lstat(pathname, {bigint:true});
        if (now.dev === stat.dev && now.ino === stat.ino && now.isFile() && await realpath(dir) === dir) {
          await unlink(pathname);
        }
      } catch { /* Preserve the original failure. */ }
    }
    throw error;
  }
}
