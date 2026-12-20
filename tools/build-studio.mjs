// Commit this small, self-contained set so even a minimal install can audition it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from '../src/engine.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dir = join(root,'packs','studio');
const json = path => JSON.parse(readFileSync(join(root,path),'utf8'));
const recipes = json('recipes.json');
const { bank, files, used } = compile(recipes, json('samples/index.json'), join(root,'samples'));
const pack = {
  id: 'rez-lockbox', title: 'The Lockbox', creator: 'Rez SFX / Kenney',
  license: 'CC0-1.0', url: 'https://github.com/RezAIT00/rezsfx/tree/main/packs/studio'
};
const categories = {
  'boot.wood':'footsteps','lock.release':'doors','chest.open':'objects','coins.take':'objects',
  'chest.shut':'objects','bag.open':'objects','item.focus':'ui','item.equip':'weapons','bag.shut':'objects'
};
mkdirSync(join(dir,'audio'), {recursive:true});
const sounds = [];
for (const [id, entry] of Object.entries(bank)) {
  const cue = recipes[id];
  entry.takes.forEach(({file, durationMs, inputs, sha256},i) => {
    const key = 'rez-' + id.replaceAll('.','-') + '-' + (i+1);
    const bytes = files.get(file);
    const path = 'audio/' + key + '.wav';
    writeFileSync(join(dir,path),bytes);
    sounds.push({ id:key, pack:pack.id, title:cue.description + ' · ' + (i+1),
      category:categories[id] ?? 'objects', tags:[...new Set([...cue.tags, 'fantasy','rpg','layered'])],
      file:path, original:'recipes.json#' + id, durationMs:Math.round(durationMs),
      sha256, bytes:bytes.length, family:id, loop:false });
  });
}
writeFileSync(join(dir,'index.json'),JSON.stringify({packs:[pack],sounds},null,2)+'\n');
writeFileSync(join(dir,'credits.json'),JSON.stringify({bank,sources:used},null,2)+'\n');
console.log('Rebuilt ' + sounds.length + ' layered takes.');
