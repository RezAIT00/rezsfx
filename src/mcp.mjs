import { z } from 'zod';
import { scoreSpec } from './mix.mjs';
import { directorSpec } from './director/score.mjs';

const id = z.string().trim().min(1).max(256).describe('Exact sound ID returned by search_sounds');
const ms = z.int().nonnegative();
const folder = z.string().trim().min(1).max(512).refine(
  path => !/^[\\/]|[:\x00-\x1f]/.test(path) && !path.split(/[\\/]/).includes('..'),
  'Use a relative folder under the output root, without ".."'
);

export const inputs = {
  director: directorSpec.extend({
    useModel:z.boolean().optional().describe('Ask the connected MCP host to match unresolved action names to kit events. Shares action names and style, never source text. Defaults off.')
  }),
  stats: z.strictObject({}),
  kits: z.strictObject({ id: z.string().trim().min(1).max(80).optional() }),
  kit: z.strictObject({
    id: z.string().trim().min(1).max(80).describe('Kit ID returned by sound_kits'),
    folder: folder.optional(), format: z.enum(['original','wav']).optional()
  }),
  info: z.strictObject({ id }),
  similar: z.strictObject({
    id, across:z.boolean().optional().describe('Compare across categories instead of within the original category'),
    license:z.enum(['CC0-1.0','CC-BY-4.0','LicenseRef-Public-Domain']).optional(),
    limit:z.int().min(1).max(50).optional(), offset:ms.optional(), loop:z.boolean().optional()
  }),
  preview: z.strictObject({id, startMs:ms.optional(),lengthMs:ms.min(1).max(8000).optional(),
    format:z.enum(['original','wav']).optional()}),
  mix: z.strictObject({ layers:scoreSpec, folder:folder.optional(),
    name:z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/).optional() }),
  search: z.strictObject({
    query: z.string().max(512).optional(),
    category: z.string().trim().min(1).max(160).optional(),
    pack: z.string().trim().min(1).max(160).optional(),
    license: z.enum(['CC0-1.0', 'CC-BY-4.0', 'LicenseRef-Public-Domain']).optional(),
    limit: z.int().min(1).max(50).optional(),
    offset: z.int().nonnegative().optional(),
    minMs: ms.optional(),
    maxMs: ms.optional(),
    loop: z.boolean().optional()
  }).refine(({ minMs, maxMs }) => minMs == null || maxMs == null || minMs <= maxMs,
    'minMs must be less than or equal to maxMs'),
  export: z.strictObject({
    ids: z.array(id).min(1).max(50),
    folder: folder.optional(),
    format: z.enum(['original', 'wav']).optional()
  })
};

function response(data) {
  return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data };
}

export async function serve(library, version, { remote = false } = {}) {
  const { McpServer } = await import('@modelcontextprotocol/sdk/server/mcp.js');
  const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
  const server = new McpServer({ name: 'rezsfx', title: 'Rez SFX', version },
    { maxToolInputElements: 128 });

  const creditNote = 'CC-BY-4.0 sounds require attribution. Include the exported credits in your published project.';
  function register(name, description, inputSchema, run) {
    const writes = name.startsWith('export_');
    const usesAudio = name === 'preview_sound' || writes;
    server.registerTool(name, {
      description: remote && usesAudio ? description + ' May download audio.' : description,
      inputSchema,
      annotations: {
        readOnlyHint: !writes, destructiveHint: false, openWorldHint: remote && usesAudio
      }
    }, async args => {
      try {
        return await run(args);
      } catch (error) {
        // Keep filesystem diagnostics and stack traces out of tool results.
        const message = error?.syscall || !(error instanceof Error)
          ? 'Cannot access the local sound bank or export folder. Check paths and permissions.'
          : error.message.split(/[\r\n]/)[0].slice(0, 512);
        return { ...response({ error: { message } }), isError: true };
      }
    });
  }

  function direct(method) {
    return async ({useModel,...options})=>{
      const supported=!!server.server.getClientCapabilities()?.sampling;
      const sample=async text=>{
        const result=await server.server.createMessage({
          messages:[{role:'user',content:{type:'text',text}}],maxTokens:1400,temperature:0,includeContext:'none'
        },{timeout:30000});
        if(result.content.type!=='text')throw Error('Expected text');
        return result.content.text;
      };
      const data=await library[method](options,useModel&&supported?sample:undefined);
      if(useModel&&!supported)data.warnings.push('Host sampling unavailable. Used local direction. Supply cues for unresolved actions.');
      return response(data);
    };
  }
  register('plan_audio',
    'Read local browser game scripts under the output root without executing them. Plan an automatic soundtrack, spatial effects, loops and action hooks. Review unresolved names and supply semantic cues by name to export_audio_scene. No writes or audio downloads.',
    inputs.director,direct('planAudio'));
  register('export_audio_scene',
    'Score a browser game or scene. Export a Web Audio player, audition page, WAVs, manifest and credits. Pass timeline to rehearse logged events in seconds. The director wires sibling files for silent games. If bankOnly is true, integrate the returned takes with the existing mixer. Use sceneOnly for a standalone soundboard. ' + creditNote,
    inputs.director,direct('exportAudioScene'));
  register('library_stats', 'List installed packs, licenses, category counts and total bytes.',
    inputs.stats, async () => response(await library.stats()));
  register('sound_kits',
    'List ready-to-use CC0 game kits and their event names. Pass a kit ID for exact takes and playback rules.',
    inputs.kits, async ({id}) => response(await library.kits(id)));
  register('export_kit',
    'Install a curated sound kit, credits and event map in a new folder under the output root. Defaults to WAV and sounds/<kit ID>. Existing files are protected.',
    inputs.kit, async args => response(await library.exportKit(args)));
  register('search_sounds',
    'Search effects by words or browse with no query. Filter by pack, category, license or duration in ms. Default page size 12, offset 0. ' + creditNote,
    inputs.search, async args => response(await library.search(args)));
  register('sound_info', 'Look up metadata, source, license and SHA-256 for one sound. ' + creditNote,
    inputs.info, async ({ id }) => response(await library.info(id)));
  register('similar_sounds',
    'Rank alternatives to a sound by measured timbre, dynamics, duration, attack and labels. Defaults to the same category. Ranking scores are relative. ' + creditNote,
    inputs.similar, async args => response(await library.similar(args)));
  register('preview_sound',
    'Audition one sound as MCP audio. Large clips return a 6 second WAV excerpt. Request startMs or lengthMs (up to 8000) to listen to a section. Use format wav for clients without Vorbis.',
    inputs.preview, async ({ id,...options }) => {
      const { mimeType, data, excerpt } = await library.preview(id,options);
      const result = response({ id, mimeType, excerpt:!!excerpt });
      result.content.push({ type: 'audio', mimeType, data });
      return result;
    });
  register('export_sounds',
    'Write selected sounds, a manifest and credits under the output root. Use a relative folder (default sounds). Format defaults to original. Existing files are protected. ' + creditNote,
    inputs.export, async args => response(await library.exportSounds(args)));
  register('export_mix',
    'Create a stereo 48 kHz WAV from 1 to 16 catalog layers, up to 30 seconds total. Set atMs, startMs, lengthMs, gainDb, pan, speed and fades. Writes the score, credits and audio under the output root. ' + creditNote,
    inputs.mix, async args => response(await library.exportMix(args)));

  await server.connect(new StdioServerTransport());
}
