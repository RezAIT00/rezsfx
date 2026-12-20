/** Build standalone release downloads. Run after both npm pack commands. */
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReadStream } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile,writeFile,copyFile,cp,mkdir,mkdtemp,rm,stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { openLibrary } from '../src/library.mjs';
import { renderBrowser } from '../src/browse.mjs';
import { publicBase,remote } from '../src/distribution.mjs';

if (remote) throw new Error('Make release downloads from the full source checkout');
const root=fileURLToPath(new URL('../',import.meta.url));
const dist=join(root,'dist');
const dir=await mkdtemp(join(tmpdir(),'rezsfx-assets-'));
const products=['rezsfx.tgz','rezsfx-offline.tgz','rezsfx.mcpb','rezsfx-skill.zip','rezsfx.html','rezsfx-library.zip',
  'rezsfx-last-orders.zip','rezsfx-last-orders.wav',
  'rezsfx-departure.wav','rezsfx-departure.json','rezsfx-departure-credits.txt','rezsfx-listening-test.html'];
function run(command,args) {
  const result = spawnSync(command,args,{cwd:root,stdio:'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Build failed: '+command);
}

try {
  await mkdir(dist,{recursive:true});
  const lib=await openLibrary({outputRoot:dir});
  const {checked,errors}=await lib.verify();
  if (errors.length) throw new Error(errors.slice(0,5).join('\n'));
  console.log('Verified',checked,'sound files.');
  await writeFile(join(dist,'rezsfx.html'),(await renderBrowser({base:publicBase})).html);
  await writeFile(join(dir,'index.html'),(await renderBrowser({base:'packs/'})).html);
  const {kits}=await lib.kits();
  for(const kit of kits){
    await lib.exportKit({id:kit.id,folder:'kits/'+kit.id});
    products.push('rezsfx-kit-'+kit.id+'.zip');
  }
  console.log('Exported',kits.length,'WAV kits.');
  const game=join(dir,'last-orders');
  await cp(join(root,'examples/tavern'),game,{recursive:true,filter:p=>['tavern','index.html','landscape.js','game.js'].includes(p.split(/[\\/]/).at(-1))});
  const directed=await (await openLibrary({outputRoot:game})).exportAudioScene();
  if(!directed.game||directed.hooks.length!==10||directed.takes!==31)throw Error('Unexpected Last Orders score');
  await copyFile(directed.preview,join(dist,'rezsfx-last-orders.wav'));
  await copyFile(join(root,'LICENSE'),join(game,'LICENSE'));
  const mix=await lib.exportMix(JSON.parse(await readFile(join(root,'examples/departure.json'))));
  await copyFile(mix.files[0].path,join(dist,'rezsfx-departure.wav'));
  await copyFile(mix.manifest,join(dist,'rezsfx-departure.json'));
  await copyFile(mix.credits,join(dist,'rezsfx-departure-credits.txt'));
  run(process.execPath,['foley.mjs','build']);
  await copyFile(join(root,'build/listen.html'),join(dist,'rezsfx-listening-test.html'));
  run(process.env.PYTHON || (process.platform==='win32'?'python':'python3'),
      ['tools/offline.py',join(dir,'index.html'),join(dist,'rezsfx-library.zip')]);
  const checksums=[];
  for (const file of products) {
    const path=join(dist,file);
    const hash=createHash('sha256');
    for await (const block of createReadStream(path)) hash.update(block);
    checksums.push(hash.digest('hex')+'  '+file);
    console.log(file,(await stat(path)).size);
  }
  await writeFile(join(dist,'SHA256SUMS.txt'),checksums.join('\n')+'\n');
} finally {
  await rm(dir,{recursive:true,force:true});
}
