import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { CreateMessageRequestSchema } from '@modelcontextprotocol/sdk/types.js';

test('MCP marks only preview and export as external when using remote audio', async () => {
  const moduleUrl = new URL('../src/mcp.mjs', import.meta.url);
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--input-type=module', '-e',
      `import { serve } from ${JSON.stringify(moduleUrl.href)}; await serve({}, '1.0.0', { remote: true });`]
  });
  const client = new Client({ name: 'rezsfx-test', version: '1.0.0' });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.filter(t => t.annotations.openWorldHint).map(t => t.name).sort(),
      ['export_audio_scene', 'export_kit', 'export_mix', 'export_sounds', 'preview_sound']);
  } finally {
    await client.close();
  }
});

test('MCP stdio supports discovery, paging, audio preview and confined batch export', async t => {
  const root = mkdtempSync(join(tmpdir(), 'rezsfx mcp '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = fileURLToPath(new URL('../bin/rezsfx.mjs', import.meta.url));
  const transport = new StdioClientTransport({
    command: process.execPath, args: [bin, 'mcp', '--output-root', root],
    cwd: tmpdir(), stderr: 'pipe'
  });
  let stderr = '';
  transport.stderr.on('data', chunk => { stderr += chunk; });
  const client = new Client({ name: 'rezsfx-test', version: '1.0.0' });
  const errors = [];
  client.onerror = error => errors.push(error.message);
  const call = (name, args = {}) => client.callTool({ name, arguments: args });
  try {
    await client.connect(transport);
    assert.equal(client.getServerVersion().name, 'rezsfx');
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(tool => tool.name).sort(),
      ['export_audio_scene', 'export_kit', 'export_mix', 'export_sounds', 'library_stats', 'plan_audio', 'preview_sound', 'search_sounds', 'similar_sounds', 'sound_info', 'sound_kits']);
    for (const tool of tools) {
      assert.equal(tool.annotations.readOnlyHint, !tool.name.startsWith('export_'));
      assert.equal(tool.annotations.openWorldHint, false);
      assert.equal(tool.inputSchema.additionalProperties, false);
    }

    const stats = await call('library_stats');
    const plan=await call('plan_audio',{scene:'spaceship',useModel:true});
    assert.ok(plan.structuredContent.cues.some(c=>c.name==='fireLaser'));
    assert.ok(plan.structuredContent.warnings.some(w=>w.includes('sampling unavailable')));
    assert.equal((await call('export_audio_scene',{entry:'../outside.js'})).isError,true);
    assert.ok(stats.structuredContent.total > 1);
    assert.deepEqual(JSON.parse(stats.content[0].text), stats.structuredContent);
    const page = await call('search_sounds', { limit: 2, maxMs: 2000, offset: 0 });
    assert.equal(page.structuredContent.results.length, 2);
    assert.equal((await call('search_sounds', { license: 'invalid' })).isError, true);
    const restricted = await call('search_sounds', { pack: 'rez-lockbox', license: 'CC-BY-4.0' });
    assert.equal(restricted.structuredContent.total, 0);
    const ids = page.structuredContent.results.map(s => s.id);
    const id = ids[0];
    assert.equal((await call('sound_info', { id })).structuredContent.id, id);
    const preview = await call('preview_sound', { id });
    assert.equal(preview.content[0].type, 'text');
    assert.equal(preview.content[1].type, 'audio');
    assert.match(preview.content[1].mimeType, /^audio\//);
    assert.ok(Buffer.from(preview.content[1].data, 'base64').length > 0);

    const missing = await call('sound_info', { id: 'definitely-missing-sound-id' });
    assert.equal(missing.isError, true);
    assert.ok(missing.structuredContent.error.message);
    assert.equal((await call('search_sounds', { limit: -1 })).isError, true);
    for (const folder of ['../out', '..\\out', '/out', 'C:\\out', '\\\\host\\share']) {
      assert.equal((await call('export_sounds', { ids, folder })).isError, true);
    }
    assert.equal((await call('export_sounds', { ids, outputRoot: root })).isError, true);
    const args = { ids, folder: 'effects', format: 'wav' };
    const output = await call('export_sounds', args);
    assert.ok(!output.isError, output.content[0].text);
    assert.equal(output.structuredContent.directory, join(realpathSync(root), 'effects'));
    assert.equal(output.structuredContent.files.length, 2);
    for (const file of output.structuredContent.files) {
      assert.equal(readFileSync(file.path).toString('ascii', 0, 4), 'RIFF');
    }
    assert.equal((await call('export_sounds', args)).isError, true);
    const kits = await call('sound_kits');
    const similar = await call('similar_sounds',{id:'orbit-deck-1',limit:3,license:'CC0-1.0'});
    assert.equal(similar.structuredContent.results.length,3);
    assert.match(similar.structuredContent.results[0].id,/^orbit-deck-[2345]$/);
    assert.ok(kits.structuredContent.kits.some(k => k.id === 'spaceship'));
    const kit = await call('export_kit',{id:'spaceship'});
    assert.ok(!kit.isError, kit.content[0].text);
    const bank = JSON.parse(readFileSync(kit.structuredContent.manifest));
    assert.equal(bank.events.engine.takes[0].loop,true);
    assert.equal(bank.events.laser.takes.length,3);
    assert.equal((await call('export_kit',{id:'spaceship',folder:'../elsewhere'})).isError,true);
    const long = await call('preview_sound',{id:'orbit-cockpit',startMs:200,lengthMs:7654});
    assert.ok(!long.isError, long.content[0].text);
    const data = Buffer.from(long.content[1].data,'base64');
    assert.ok(data.length <= 1000000 && data.toString('ascii',0,4) === 'RIFF');
    const mix = await call('export_mix',{name:'mix-test',layers:[
      {id:'orbit-cockpit',lengthMs:1000,gainDb:-9}, {id:'orbit-ok',atMs:100}
    ]});
    assert.ok(!mix.isError,mix.content[0].text);
    assert.equal(mix.structuredContent.durationMs,1000);
    assert.equal((await call('export_mix',{layers:[{id:'orbit-ok',pan:9}]})).isError,true);
    assert.equal((await call('export_mix',{name:'../../../evil',layers:[{id:'orbit-ok'}]})).isError,true);
    assert.deepEqual(errors, []);
    assert.equal(stderr, '');
  } finally {
    await client.close();
  }
});

test('MCP host can fill an unknown action without receiving source or selecting paths', async t=>{
  const root=mkdtempSync(join(tmpdir(),'rezsfx-sampling-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(join(root,'game.js'),'function greetQueen(){return "private-marker"}');
  const client=new Client({name:'test-host',version:'1.0.0'},{capabilities:{sampling:{}}});
  const prompts=[];
  client.setRequestHandler(CreateMessageRequestSchema,async req=>{
    prompts.push(req.params.messages[0].content.text);
    return {role:'assistant',model:'test',content:{type:'text',
      text:JSON.stringify({greetQueen:'reactions.applaud',unauthorized:'../unsafe'})}};
  });
  try{
    await client.connect(new StdioClientTransport({command:process.execPath,
      args:[fileURLToPath(new URL('../bin/rezsfx.mjs',import.meta.url)),'mcp','--output-root',root]}));
    const local=await client.callTool({name:'plan_audio',arguments:{}});
    assert.equal(local.structuredContent.unresolved[0].name,'greetQueen');
    assert.equal(prompts.length,0);
    const result=await client.callTool({name:'export_audio_scene',arguments:{useModel:true}});
    assert.ok(!result.isError,result.content[0].text);
    assert.equal(prompts.length,1);
    assert.ok(prompts[0].includes('greetQueen'));
    assert.doesNotMatch(prompts[0],/private-marker|game\.js/);
    assert.deepEqual(result.structuredContent.cues.map(c=>[c.name,c.origin]),[['greetQueen','model']]);
    assert.match(readFileSync(result.structuredContent.game,'utf8'),/\.play\("greetQueen"/);
  }finally{await client.close()}
});
