import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { inputs, serve } from './mcp.mjs';
import { remote } from './distribution.mjs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const help = `Rez SFX ${version} | ${remote ? 'Local search, on-demand audio' : 'Offline sound effects'}

Usage: rezsfx <command> [options]

  auto [scene...]       Detect game actions, score them and wire a playable copy
    --entry PATH        HTML or JS/TS entry relative to --output-root
    --scene-only        Build a standalone soundboard without reading project files
    --bank-only         Create replacement audio without changing game playback
    --timeline FILE     Render a rehearsal WAV from a JSON event log (times in seconds)
    --spec FILE         JSON with optional scene, custom cues and ignore list
    --folder PATH       Relative output directory (default rezsfx)
    --dry-run           Show the plan without rendering or writing anything
  search [words...]     Find effects or browse a page of sounds
    --category NAME     Filter by category from stats
    --pack ID           Filter by pack from stats
    --license ID        CC0-1.0, CC-BY-4.0 or LicenseRef-Public-Domain
    --limit N           Page size, 1 to 50 (default 12)
    --offset N          Skip N matches (default 0)
    --min-ms N          Minimum duration in milliseconds
    --max-ms N          Maximum duration in milliseconds
    --loop | --no-loop  Filter by loop status
  similar ID            Find other sounds by timbre, envelope and labels
    --across            Include other categories
    --license ID        Restrict by license, e.g. CC0-1.0
    --limit N           Page size, 1 to 50 (default 12)
  info ID               Show metadata, license and source
  stats | list          List packs, categories, counts and bytes
  kits [ID]             List game kits or inspect the takes in a kit
  mix SCORE.json        Render a timed mix to stereo WAV (up to 16 layers)
    --folder PATH       Relative destination (default sounds)
    --name NAME         Output name, lowercase letters, digits and hyphens
  kit ID                Export a kit (default WAV in sounds/ID)
    --folder PATH       Relative destination
    --format FORMAT     wav (default) or original
  export ID [ID...]     Write effects, credits and a manifest (up to 50 sounds)
    --folder PATH       Relative destination (default sounds)
    --format FORMAT     original (default) or wav
  verify [ID...]        Check selected sounds, or all bundled sounds
  browse                Build a local catalog for your browser
  mcp                   Run the MCP server over stdin/stdout
  help, -h, --help      Show this guide
  -v, --version         Print the version

Use --json for machine-readable output (except mcp).
Use --output-root PATH with auto, export, kit, mix, browse or mcp (default current directory).
CC-BY-4.0 sounds require attribution. Include the credits in your published project.

Examples:
  rezsfx auto "medieval tavern with rain outside"
  rezsfx kit spaceship --folder assets/sfx
  rezsfx search wooden footsteps --max-ms 450 --limit 5
  rezsfx search --pack rez-lockbox --json
  rezsfx export rez-boot-wood-1 --format wav --folder assets/sfx
  rezsfx mcp --output-root "/path/to/project"`;

const string = { type: 'string' };
const boolean = { type: 'boolean' };
const rootOption = { 'output-root': string };
const options = {
  auto: {...rootOption, entry:string, folder:string, spec:string, timeline:string, 'bank-only':boolean, 'scene-only':boolean, 'dry-run':boolean},
  search: { category: string, pack: string, license: string, limit: string, offset: string,
    'min-ms': string, 'max-ms': string, loop: boolean, 'no-loop': boolean },
  info: {}, stats: {}, list: {}, verify: {},
  similar: { across:boolean, license:string, limit:string, offset:string, loop:boolean },
  kits: {}, kit: { ...rootOption, folder: string, format: string },
  mix: { ...rootOption, name: string, folder: string },
  export: { ...rootOption, folder: string, format: string },
  browse: rootOption, mcp: rootOption
};

function integer(value, flag) {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new Error(`--${flag} expects a nonnegative integer`);
  return Number(value);
}

function validate(schema, args) {
  const result = schema.safeParse(args);
  if (result.success) return result.data;
  const { path, message } = result.error.issues[0];
  throw new Error(path.length ? path.join('.') + ': ' + message : message);
}

function searchArgs(words, flags) {
  if (flags.loop && flags['no-loop']) throw new Error('Choose either --loop or --no-loop');
  return validate(inputs.search, {
    query: words.join(' '), category: flags.category, pack: flags.pack, license: flags.license,
    limit: integer(flags.limit, 'limit'), offset: integer(flags.offset, 'offset'),
    minMs: integer(flags['min-ms'], 'min-ms'), maxMs: integer(flags['max-ms'], 'max-ms'),
    loop: flags['no-loop'] ? false : flags.loop
  });
}

function formatResult(command, data) {
  switch (command) {
    case 'auto':
      return [
        (data.manifest?'Rendered ':'Planned ')+data.cues.length+' cues for '+data.style+
          ' / '+data.hooks.length+' hooks in '+data.inspected+' inspected files',
        ...data.cues.map(c=>'  '+c.name+'  '+c.layers.map(l=>l.source).join(' + ')+(c.loop?' (loop)':' ('+c.count+' takes)')),
        ...data.warnings.map(w=>'  '+w),
        ...(data.bankOnly?['Bank only. The current game mixer is unchanged. Map its events to the WAV takes in scene.json.']:[]),
        ...(data.timeline?['Timeline: '+data.timeline.matched+' of '+data.timeline.events+' logged events matched']:[]),
        ...(data.rehearsal?['Rehearsal: '+data.rehearsal.path+' ('+[data.rehearsal.played+' played',
          ...Object.entries(data.rehearsal.skipped).map(([s,n])=>n+' '+s)].join(', ')+')']:[]),
        ...(data.unresolved.length?['Unmapped: '+[...new Set(data.unresolved.map(s=>s.name))].slice(0,8).join(', ')+' (see --json for locations)']:[]),
        ...(data.game?['Game: '+data.game]:[]),
        ...(data.manifest?['Audition: '+data.audition,'Mix: '+data.preview,'Manifest: '+data.manifest,'Credits: '+data.credits]:[])
      ].join('\n');
    case 'list':
    case 'stats':
      return [
        `${data.total} sounds in ${data.packs.length} ${data.packs.length === 1 ? 'pack' : 'packs'} (${data.bytes} bytes)`,
        '\nPacks',
        ...data.packs.map(p => `  ${p.id}  ${p.title}  (${p.count})  ${p.creator}  ${p.license}`),
        '\nCategories',
        ...Object.entries(data.categories).map(([key, count]) => `  ${key}  ${count}`)
      ].join('\n');
    case 'similar':
    case 'search':
      return [
        ...data.results.map(s => `${s.id}  ${s.title}  [${s.category}, ${s.durationMs} ms, ${s.format}, ${s.license}]`),
        `Showing ${data.results.length} of ${data.total} matches`
      ].join('\n');
    case 'kits':
      return data.kits
        ? data.kits.map(k => k.id + '  ' + k.title + '  (' + k.sounds + ' sounds)').join('\n')
        : Object.entries(data.events).map(([key, e]) => key + '  ' + e.ids.join(', ')).join('\n');
    case 'info':
      return [
        `${data.title} (${data.id})`,
        `${data.pack} / ${data.category}  ${data.durationMs} ms  ${data.format}  ${data.bytes} bytes`,
        'Tags: ' + data.tags.join(', '),
        'Loop: ' + (data.loop ?? 'unknown'),
        ...(data.signal ? [`Signal: ${data.signal.sampleRate} Hz, ${data.signal.channels} ch, peak ${data.signal.peakDbfs} dBFS, onset ${data.signal.startMs} ms`] : []),
        ...(data.syncMs != null ? ['Sync: ' + data.syncMs + ' ms'] : []),
        'Source: ' + data.original,
        `${data.creator}  ${data.license}  ${data.url}`,
        'SHA-256: ' + data.sha256
      ].join('\n');
    case 'mix':
    case 'kit':
    case 'export':
      return [
        ...data.files.map(f => f.path), 'Manifest: ' + data.manifest,
        ...(data.credits ? ['Credits: ' + data.credits] : []),
        'For CC-BY-4.0 sounds, include the credits in your published project.'
      ].join('\n');
    case 'verify':
      return [`Checked ${data.checked} sounds, ${data.errors.length} errors`,
        ...(data.remoteExcluded ? [`Excluded ${data.remoteExcluded} on-demand sounds. Supply IDs to verify them.`] : []), ...data.errors].join('\n');
    case 'browse':
      return `Open ${data.path} in a browser to explore ${data.total} sounds.`;
  }
}

async function run(command, args, flags, outputRoot) {
  if (command === 'browse') {
    const { browse } = await import('./browse.mjs');
    return browse({ outputRoot });
  }
  const { openLibrary } = await import('./library.mjs');
  const library = await openLibrary({ outputRoot });
  switch (command) {
    case 'auto': {
      const spec=flags.spec?JSON.parse(readFileSync(flags.spec,'utf8').replace(/^\uFEFF/,'')):{};
      const options={...spec,scene:args.length?args.join(' '):spec.scene,entry:flags.entry??spec.entry,
        folder:flags.folder??spec.folder,sceneOnly:flags['scene-only']??spec.sceneOnly,
        bankOnly:flags['bank-only']??spec.bankOnly,
        timeline:flags.timeline?JSON.parse(readFileSync(flags.timeline,'utf8').replace(/^\uFEFF/,'')):spec.timeline};
      return flags['dry-run']?library.planAudio(options):library.exportAudioScene(options);
    }
    case 'mcp': return serve(library, version, {remote});
    case 'stats':
    case 'list': return library.stats();
    case 'search': return library.search(searchArgs(args, flags));
    case 'similar':
      if (args.length !== 1) throw new Error('Usage: rezsfx similar ID');
      return library.similar(validate(inputs.similar,{id:args[0], across:flags.across,
        license:flags.license, limit:integer(flags.limit,'limit'), offset:integer(flags.offset,'offset'), loop:flags.loop}));
    case 'kits':
      if (args.length > 1) throw new Error('Usage: rezsfx kits [ID]');
      return library.kits(args[0]);
    case 'mix': {
      if (args.length !== 1) throw new Error('Usage: rezsfx mix SCORE.json');
      const score = JSON.parse(readFileSync(args[0],'utf8').replace(/^\uFEFF/,''));
      return library.exportMix(validate(inputs.mix,{ ...score,
        name:flags.name ?? score.name, folder:flags.folder ?? score.folder
      }));
    }
    case 'kit':
      if (args.length !== 1) throw new Error('Usage: rezsfx kit ID');
      return library.exportKit(validate(inputs.kit,{id:args[0],folder:flags.folder,format:flags.format}));
    case 'info':
      if (args.length !== 1) throw new Error('Usage: rezsfx info ID');
      return library.info(validate(inputs.info, { id: args[0] }).id);
    case 'export':
      if (!args.length) throw new Error('Usage: rezsfx export ID [ID...]');
      return library.exportSounds(validate(inputs.export, {
        ids: args, folder: flags.folder, format: flags.format
      }));
    case 'verify': return library.verify(args.length ? { ids: args } : {});
  }
}

export async function main(argv) {
  const json = argv.includes('--json');
  const [command, ...args] = argv[0] === '--json' ? argv.slice(1) : argv;
  try {
    if (!command || ['help', '-h', '--help'].includes(command) || args.includes('--help') || args.includes('-h')) {
      console.log(json ? JSON.stringify({ help }) : help);
      return;
    }
    if (['--version', '-v'].includes(command)) {
      console.log(json ? JSON.stringify({ version }) : version);
      return;
    }
    if (!Object.hasOwn(options, command)) throw new Error(`Unknown command "${command}". Try rezsfx help.`);
    if (command === 'mcp' && json) throw new Error('mcp uses stdio. Omit --json.');
    const { values, positionals } = parseArgs({
      args, options: { ...options[command], json: boolean },
      allowPositionals: ['auto', 'search', 'similar', 'export', 'info', 'verify', 'kit', 'kits', 'mix'].includes(command)
    });
    if (values['output-root']?.trim() === '') throw new Error('--output-root requires a directory');
    const outputRoot = resolve(values['output-root'] ?? process.cwd());
    const data = await run(command, positionals, values, outputRoot);
    if (command === 'mcp') return;
    if (command === 'verify' && data.errors.length) process.exitCode = 1;
    console.log(json ? JSON.stringify(data) : formatResult(command, data));
  } catch (error) {
    let message = error instanceof Error ? error.message : 'Command failed';
    if(command==='auto'&&message.startsWith('File already exists:'))message+=' Try --folder rezsfx-next.';
    console.error(json ? JSON.stringify({ error: { message } }) : 'rezsfx: ' + message);
    process.exitCode = 1;
  }
}
