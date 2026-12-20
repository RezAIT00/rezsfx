import {readFile,copyFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {openLibrary} from '../../src/library.mjs';
import {player} from '../../src/director/runtime.mjs';
import {releaseBase} from '../../src/distribution.mjs';

const local=name=>readFile(new URL(name,import.meta.url),'utf8');
export async function buildDirector(files,expectedMix){
  const tmp=await mkdtemp(join(tmpdir(),'rezsfx-site-'));
  try{
    for(const file of ['game.js','index.html','landscape.js']){
      await copyFile(new URL('../../examples/tavern/'+file,import.meta.url),join(tmp,file));
    }
    const score=await (await openLibrary({outputRoot:tmp})).exportAudioScene();
    const manifest=JSON.parse(await readFile(score.manifest));
    assert.equal(manifest.preview.sha256,expectedMix,'The hosted demo and release must have the same score');
    const {events}=manifest;
    const publish=(file,data)=>files.set('director/'+file,Buffer.from(data));
    const icons=JSON.parse(await local('../../src/icons.json'));
    const header=(await local('header.html')).replace('__LOGO__',icons['audio-lines']).replace('__DOWNLOAD__',icons.download);
    const panel=(await local('panel.html')).replace('__WAVE__',icons['audio-waveform']).replace('__COPY__',icons.copy)
      .replace('__ARROW__',icons['move-right']).replace('__COUNT__',score.cues.length)
      .replace('__COMMAND__','npx --yes '+releaseBase+'rezsfx.tgz auto')
      .replace('__DOCS__','https://github.com/RezAIT00/rezsfx/blob/main/docs/DIRECTOR.md')
      .replace('__MCP__','https://github.com/RezAIT00/rezsfx/blob/main/docs/MCP.md');
    const page=(await readFile(score.game,'utf8'))
      .replace(/<title>.*?<\/title>/,'<title>Last Orders · Rez SFX Audio Director</title>'+
        '<meta name="description" content="Play a tavern game with and without automatic sound direction. Hear each action and explore the recordings.">'+
        '<meta property="og:image" content="https://rezait00.github.io/rezsfx/director/inn.webp">'+
        '<link rel="icon" href="data:image/svg+xml,'+encodeURIComponent(icons['audio-lines'].replace('currentColor','#ff764b'))+'">')
      .replace('</style>',()=>'</style><link rel="stylesheet" href="./page.css">')
      .replace('<body>',()=>'<body>'+header).replace('</main>',()=>'</main>'+panel)
      .replace('</body>','<script src="./page.js"></script></body>').replaceAll('__RELEASE__',releaseBase);
    assert(!page.includes('file:///')&&!/__\w+__/.test(page));
    publish('index.html',page);
    for(const file of ['landscape.js','game.rezsfx.js','rezsfx/scene.json','rezsfx/credits.txt','rezsfx/preview.wav','rezsfx/audition.html']){
      publish(file,await readFile(join(tmp,file)));
    }
    for(const {takes} of Object.values(events)){
      for(const {file} of takes)publish('rezsfx/'+file,await readFile(join(score.directory,file)));
    }
    publish('rezsfx/rezsfx.js',player(events,null));
    for(const file of ['page.css','page.js','inn.webp'])publish(file,await readFile(new URL(file,import.meta.url)));
    publish('icons-license.txt',await local('../../src/LUCIDE-LICENSE.txt'));
  }finally{await rm(tmp,{recursive:true,force:true})}
}
