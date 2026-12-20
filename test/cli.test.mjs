import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const bin = fileURLToPath(new URL('../bin/rezsfx.mjs', import.meta.url));

function cli(cwd, args, status = 0) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd, encoding: 'utf8', timeout: 30000, windowsHide: true
  });
  if (result.error) throw result.error;
  assert.equal(result.status, status, result.stderr || result.stdout);
  if (!status) assert.equal(result.stderr, '');
  return result;
}

test('CLI exposes help, package version and structured errors', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));
  assert.equal(cli(tmpdir(), ['--version']).stdout.trim(), version);
  assert.match(cli(tmpdir(), ['help']).stdout, /rezsfx search/);
  for (const args of [['build'], ['info'], ['search', '--limit', '1.5'], ['search', '--license', 'invalid'],
    ['search', '--min-ms', '22', '--max-ms', '10'], ['export', 'sample', '--folder', '../out']]) {
    const { stderr, stdout } = cli(tmpdir(), [...args, '--json'], 1);
    assert.equal(stdout, '');
    assert.ok(JSON.parse(stderr).error.message);
  }
});

test('auto plans and renders an independent scene from the CLI', t=>{
  const root=mkdtempSync(join(tmpdir(),'rezsfx auto CLI '));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const plan=JSON.parse(cli(root,['auto','spaceship','--dry-run','--json']).stdout);
  assert.equal(plan.style,'spaceship');
  const product=JSON.parse(cli(root,['auto','wolf','--scene-only','--folder','wolf','--json']).stdout);
  assert.equal(product.cues[0].layers[0].source,'wildlife.howl');
  assert.match(readFileSync(product.audition,'utf8'),/rezsfx\.js/);
  assert.match(cli(root,['auto','--entry','../index.html'],1).stderr,/unsafe path/);
});

test('CLI finds, inspects, verifies and exports original sounds from another working directory', t => {
  const root = mkdtempSync(join(tmpdir(), 'rezsfx cli '));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const json = (...args) => JSON.parse(cli(root, ['--json', ...args]).stdout);
  const stats = json('stats');
  assert.ok(stats.total > 1);
  assert.deepEqual(json('list'), stats);
  const { results } = json('search', '--limit', '2');
  assert.equal(results.length, 2);
  assert.equal(json('search', '--limit', '1', '--offset', '1').results[0].id, results[1].id);
  const { id, pack, category, sha256 } = results[0];
  const filtered = json('search', '--pack', pack, '--category', category);
  assert.ok(filtered.total > 0);
  assert.ok(filtered.results.every(s => s.pack === pack && s.category === category));
  const query = ['search', 'wooden', 'footsteps', '--pack', 'rez-lockbox', '--license'];
  assert.match(cli(root, [...query, 'CC0-1.0']).stdout, /rez-boot-wood-1.*CC0-1\.0/);
  assert.equal(json(...query, 'CC-BY-4.0').total, 0);
  assert.equal(json('info', id).sha256, sha256);
  assert.deepEqual(json('verify', id), { checked: 1, errors: [] });
  const { manifest, files } = json('export', id, '--folder', 'selected');
  assert.equal(files[0].sha256, sha256);
  assert.equal(readFileSync(files[0].path).length, files[0].bytes);
  assert.ok(readFileSync(manifest).length > 0);
  assert.equal(dirname(files[0].path), join(realpathSync(root), 'selected'));
  const failed = cli(root, ['verify', 'missing-id', '--json'], 1);
  assert.equal(JSON.parse(failed.stdout).errors.length, 1);
});
