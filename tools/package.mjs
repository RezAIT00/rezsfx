import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog } from '../src/catalog.mjs';

const root = fileURLToPath(new URL('../',import.meta.url));
const dist = join(root,'dist');
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run via npm run pack:light or npm run pack:release');
const stage = await mkdtemp(join(tmpdir(),'rezsfx-pack-'));
const catalog = await loadCatalog();
const light = process.argv.includes('--light');
const desktop = process.argv.includes('--desktop');
const preview = process.argv.find(arg=>arg.startsWith('--preview='))?.slice(10);
if(preview&&(!light||desktop||!/^\d+\.\d+\.\d+-[a-z0-9.-]+$/.test(preview)))throw Error('Use --preview=VERSION with pack:light and a prerelease version');
const allowed = ['bin','src','packs','samples','scenes','docs','examples','skills/rezsfx',
  'package.json','recipes.json','foley.mjs','README.md','LICENSE','AGENT_GUIDE.md','SOURCES.md',
  'CONTRIBUTING.md','DESIGN.md','tools/field/sources.tsv','tools/game/sources.json','tools/sport-sources.json'];
const pathKey = name => name.replaceAll('\\','/');
const bundled = name => !/^packs\/[^/]+\/audio\//.test(name) || name.startsWith('packs/studio/audio/');

async function pack(cwd,label,complete) {
  const result = spawnSync(process.execPath,[npm,'pack','--json','--ignore-scripts','--pack-destination',dist],{
    cwd, encoding:'utf8', maxBuffer:32*1024*1024
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  const [report] = JSON.parse(result.stdout);
  const paths = new Set(report.files.map(f=>pathKey(f.path)));
  for(const file of ['package.json','bin/rezsfx.mjs','src/distribution.json','src/measurements.json',
                     'src/player.mjs','src/picker.mjs','src/browser.html','src/kits.mjs','examples/departure.json',
                     'src/director/audition.html','src/director/plan.mjs','src/director/runtime.mjs','src/director/export.mjs',
                     'src/director/inspect.mjs','src/director/score.mjs','src/director/performance.mjs','examples/tavern/index.html','docs/DIRECTOR.md',
                     'skills/rezsfx/SKILL.md','SOURCES.md','tools/game/sources.json','tools/field/sources.tsv','tools/sport-sources.json']) {
    if (!paths.has(file)) throw new Error('Package is missing ' + file);
  }
  const audio = new Set([...paths].filter(p=>p.startsWith('packs/') && /\.(ogg|wav)$/.test(p)));
  for (const item of catalog.entries.values()) {
    const path = 'packs/'+item.relative;
    if (audio.delete(path) !== (complete || bundled(path))) throw new Error('Unexpected package content for ' + path);
  }
  if (audio.size) throw new Error('Unindexed audio: '+[...audio].slice(0,5));
  for (const path of paths) {
    if (!allowed.some(name=>path===name||path.startsWith(name+'/')) || /(?:^|\/)(?:\.env|\.npmrc|node_modules|.*\.tmp|.*\.pem)(?:$|\/)/.test(path)) {
      throw new Error('Unexpected path in package: ' + path);
    }
  }
  await rename(join(dist,report.filename),join(dist,label));
  console.log(label,report.size,'bytes,',paths.size,'files');
}

// Install directly from the pinned checkout lockfile in a clean directory.
// No npm lifecycle scripts run and there is no dependency install on startup.
async function bundle() {
  await copyFile(join(root,'package-lock.json'),join(stage,'package-lock.json'));
  await cp(join(root,'tools/desktop'),stage,{recursive:true});
  await cp(join(root,'tools/bundle-licenses'),join(stage,'bundle-licenses'),{recursive:true});
  const manifest = JSON.parse(await readFile(join(stage,'manifest.json')));
  const pkg = JSON.parse(await readFile(join(stage,'package.json')));
  if (manifest.version !== pkg.version) throw new Error('Update the desktop manifest version');
  function run(args,cwd=stage) {
    const proc = spawnSync(process.execPath,args,{cwd,stdio:'inherit'});
    if (proc.error) throw proc.error;
    if (proc.status !== 0) throw new Error('Bundle command failed: ' + args[1]);
  }
  run([npm,'ci','--ignore-scripts','--omit=dev','--no-fund','--no-audit']);
  const mcpb = process.env.MCPB_CLI
    ? [process.env.MCPB_CLI]
    : [npm,'exec','--yes','--ignore-scripts','--package=@anthropic-ai/mcpb@2.1.2','--','mcpb'];
  run([...mcpb,'validate',join(stage,'manifest.json')],root);
  run([...mcpb,'pack',stage,join(dist,'rezsfx.mcpb')],root);
}

try {
  await mkdir(dist,{recursive:true});
  if (JSON.parse(await readFile(join(root,'src/distribution.json'))).kind !== 'complete') {
    throw new Error('Build from a full checkout');
  }
  for (const name of allowed) {
    const path = join(root,name);
    if (existsSync(path)) {
      await cp(path,join(stage,name),{recursive:true,filter:src => {
        const k = pathKey(relative(root,src));
        return !(/^packs\/[^/]+\/audio$/.test(k) && k !== 'packs/studio/audio');
      }});
    }
  }
  const distribution={kind:'on-demand'};
  if(preview){
    // A prerelease of the CLI can use the unchanged, already released bank.
    const manifest=join(stage,'package.json');
    const pkg=JSON.parse(await readFile(manifest));
    distribution.bankVersion=pkg.version;
    pkg.version=preview;
    await writeFile(manifest,JSON.stringify(pkg,null,2)+'\n');
  }
  await writeFile(join(stage,'src/distribution.json'),JSON.stringify(distribution)+'\n');
  if (desktop) await bundle();
  else {
    await pack(stage,preview?'rezsfx-'+preview+'-light.tgz':'rezsfx.tgz',false);
    if (!light) await pack(root,'rezsfx-offline.tgz',true);
  }
} finally {
  // Only the unique directory just created by mkdtemp is removed.
  await rm(stage,{recursive:true,force:true});
}
