/** Verify any local, installed or unpacked MCP entry point using the SDK. */
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import assert from 'node:assert/strict';
import { join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const root = await mkdtemp(join(tmpdir(),'Rez SFX smoke '));
const entry = resolve(process.argv.slice(2).find(arg=>arg!=='--live') ?? 'bin/rezsfx.mjs');
const live = process.argv.includes('--live');
const transport = new StdioClientTransport({
  command:process.execPath, cwd:root,
  args:[entry,'mcp','--output-root',root],stderr:'pipe'
});
const client = new Client({name:'rezsfx-smoke',version:'1.0.0'});
let log='';
transport.stderr?.on('data',b=>{log+=b});
async function call(name,args={}) {
  const reply = await client.callTool({name,arguments:args},undefined,{timeout:120000});
  assert.ok(!reply.isError,name+' '+reply.content[0].text.slice(0,160));
  return reply;
}

try {
  await client.connect(transport);
  const {tools} = await client.listTools();
  assert.equal(tools.length,11);
  const score=(await call('plan_audio',{sceneOnly:true,scene:'rainy medieval tavern'})).structuredContent;
  assert.equal(score.style,'tavern');
  assert.ok(score.cues.some(c=>c.name==='step' && c.layers[0].source==='footsteps.wood'));
  const demo=(await call('export_audio_scene',{sceneOnly:true,cues:[{name:'step',layers:[{source:'rez-boot-wood-1'}]}]})).structuredContent;
  assert.equal((await readFile(demo.preview)).toString('ascii',0,4),'RIFF');
  assert.match(await readFile(demo.audition,'utf8'),/rezsfx\.js/);
  const stats = (await call('library_stats')).structuredContent;
  assert.equal(client.getServerVersion().name,'rezsfx');
  const { results } = (await call('search_sounds',{query:'spaceship thruster loop',limit:1})).structuredContent;
  assert.equal(results[0].id,'orbit-thruster');
  const { results:alts } = (await call('similar_sounds',{id:'orbit-deck-1',limit:2})).structuredContent;
  assert.match(alts[0].id,/^orbit-deck-/);
  const preview = await call('preview_sound',{id:live?'orbit-cockpit':'rez-boot-wood-1',format:'wav'});
  const data = Buffer.from(preview.content[1].data,'base64');
  assert.equal(data.toString('ascii',0,4),'RIFF');
  const batch = (await call('export_kit',{id:live?'spaceship':'inventory'})).structuredContent;
  const bank = JSON.parse(await readFile(batch.manifest));
  for (const f of batch.files) {
    assert.equal(createHash('sha256').update(await readFile(f.path)).digest('hex'),f.sha256);
  }
  if (live) {
    const choice = (await call('search_sounds',{query:'footstep',license:'CC-BY-4.0',maxMs:1000,limit:1})).structuredContent.results[0];
    const mix = (await call('export_mix',{layers:[{id:choice.id},{id:'orbit-gravel-1',atMs:450}]})).structuredContent;
    assert.match(await readFile(mix.credits,'utf8'),/FoleySet/);
    assert.equal((await readFile(mix.files[0].path)).toString('ascii',0,4),'RIFF');
  }
  assert.equal(log,'');
  console.log(JSON.stringify({tools:tools.length,sounds:stats.total,packs:stats.packs.length,kit:bank.kit,
    verifiedFiles:batch.files.length,previewBytes:data.length,live}));
} finally {
  await client.close();
  await rm(root,{recursive:true,force:true});
}
