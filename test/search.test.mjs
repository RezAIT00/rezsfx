import test from 'node:test';
import assert from 'node:assert/strict';
import { createSearch } from '../src/search.mjs';

// Synthetic records. No dependency on the size or order of any installed bank.
function sound(id, title, category, tags = [], overrides = {}) {
  return {
    id, title, category, tags, pack: 'game', original: 'audio/' + id + '.ogg',
    durationMs: 500, loop: false, bytes: 1024, format: 'ogg', sha256: '0'.repeat(64),
    creator: 'Fixture', license: 'CC0-1.0', url: 'https://example.org/', ...overrides
  };
}

const bank = [
  sound('space-1', 'Starship propulsion', 'space', ['seamless'], { loop: true }),
  sound('space-2', 'Hovering spacecraft', 'space'),
  sound('car', 'Truck engine', 'vehicles', ['idling']),
  sound('rifle', 'Rifle reload', 'weapons'),
  sound('ray', 'Plasma blaster', 'weapons', ['sci-fi', 'one-shot']),
  sound('zap', 'Laser rifle burst', 'weapons', ['shot']),
  sound('step-1', 'Boots on gravel', 'footsteps', ['walk', 'crunchy']),
  sound('step-2', 'Footfall', 'footsteps', ['pebbles']),
  sound('step-3', 'Hardwood floorboards', 'footsteps'),
  sound('stones', 'Gravel falling', 'objects'),
  sound('window', 'Rainfall against the window', 'weather', [], {
    pack: 'field', format: 'wav', original: 'rain.wav', loop: true, durationMs: 5000,
    license: 'CC-BY-4.0', extra: { location: 'Paris' }
  }),
  sound('rain', 'Heavy rain in the city', 'weather', [], { pack: 'field', loop: undefined }),
  sound('shatter', 'Shattering glass', 'impacts'),
  sound('clang', 'Heavy steel clang', 'impacts'),
  sound('hit', 'Metal hit', 'impacts', ['heavy']),
  sound('menu', 'Menu highlight', 'ui'),
  sound('slot', 'Inventory mouse-over', 'ui'),
  sound('orc', 'Goblin snarl', 'creatures'),
  sound('beast', 'Monster growling', 'creatures'),
  sound('pet', 'Dog growls', 'nature'),
  sound('birds', 'Birdsong at dawn', 'nature', ['forest']),
  sound('sword', 'Unsheathe a blade', 'weapons'),
  sound('heal', 'Healing spell', 'magic'),
  sound('chest', 'Oak chest opening', 'objects'),
  sound('fire', 'Campfire crackling', 'fire'),
  sound('level', 'Level-up fanfare', 'musical'),
  sound('street', 'Café de nuit', 'ambience', ['city'])
];
const search = createSearch(bank);
const ids = (query, options) => search({ query, ...options }).results.map(s => s.id);

test('multiword requests require evidence for the action and its subject', () => {
  assert.deepEqual(ids('spaceship thruster'), ['space-1']);
  assert.deepEqual(ids('space ship engine loop'), ['space-1']);
  assert.deepEqual(ids('laser rifle'), ['zap', 'ray']);
  assert.deepEqual(ids('footsteps on gravel'), ['step-1', 'step-2']);
  assert.deepEqual(ids('rain on glass'), ['window']);
  assert.deepEqual(ids('metallic impact'), ['hit', 'clang']);
  assert.deepEqual(ids('inventory hover'), ['slot', 'menu']);
  assert.deepEqual(ids('monster growl'), ['beast', 'orc']);
});

test('natural language, plurals, spelling, related words and multiword tags', () => {
  for (const [query, first] of [
    ['Could you find me the sound of someone walking across a gravel path?', 'step-1'],
    ["I'm looking for a character’s boots on gravel", 'step-1'],
    ['soft wooden foot steps', 'step-3'],
    ['a heavy metallic strike', 'hit'],
    ['a monster snarling', 'orc'],
    ['a truck motor idling', 'car'],
    ['the sound of glass breaking', 'shatter'],
    ['a sci-fi blaster', 'ray'],
    ['a mouse hovering over an inventory slot', 'slot'],
    ['I want a sword being drawn', 'sword'],
    ['magic healing', 'heal'],
    ['opening a wooden chest', 'chest'],
    ['fire crackling', 'fire'],
    ['forest ambience with birds', 'birds'],
    ['level up', 'level'],
    ['CAFE', 'street']
  ]) assert.equal(ids(query)[0], first, query);
});

test('ambiguous words stay within context', () => {
  assert.deepEqual(ids('hover').sort(), ['slot', 'space-2']);
  assert.deepEqual(ids('hovering spaceship'), ['space-2']);
  assert.deepEqual(ids('laser fire'), ['zap']);
  assert.deepEqual(ids('fire'), ['fire']);
  assert.deepEqual(ids('heavy rain'), ['rain', 'window']);
  assert.deepEqual(ids('rain on glass', { category: 'impacts' }), []);
});

test('compound queries do not reuse one ambiguous tag for two different concepts', () => {
  const find = createSearch([
    sound('camera', 'Camera shots', 'objects', ['shot']),
    sound('revolver', 'Revolver shot', 'weapons'),
    sound('horn', 'Ocean and fog horn', 'ambience'),
    sound('truck', 'Fire truck siren', 'vehicles', ['fire', 'truck'])
  ]);
  assert.equal(find({ query: 'ocean waves' }).total, 0);
  assert.equal(find({ query: 'fire' }).total, 0);
  assert.equal(find({ query: 'fire engine' }).results[0].id, 'truck');
  assert.equal(find({ query: 'camera shot' }).results[0].id, 'camera');
  assert.deepEqual(find({ query: 'gunshot' }).results.map(s => s.id), ['revolver']);
});

test('category helps disambiguate a label and never supplies an unrelated subject', () => {
  const find = createSearch([
    sound('a', 'Alarm chirp', 'vehicles', ['bird']),
    sound('b', 'Morning chirp', 'nature', ['bird']),
    sound('c', 'Rainforest', 'nature')
  ]);
  assert.deepEqual(find({ query: 'bird chirp' }).results.map(s => s.id), ['b', 'a']);
});

test('irrelevant or punctuation-only requests never become a browse', () => {
  for (const query of [
    'saxophone underwater', 'metallic xylophant', 'hovercraft', 'glass harmonica',
    'footsteps on mud', 'sfx sound effects', 'please find me', '???', 'constructor',
    '__proto__', 'example.org', 'audio', 'creat'
  ]) assert.deepEqual(search({ query }), { total: 0, results: [] }, query);
  assert.deepEqual(createSearch([])({ query: 'fire' }), { total: 0, results: [] });
});

test('camel case, acronym boundaries, take numbers, exact IDs and base filenames', () => {
  const find = createSearch([
    sound('bank-222', 'Take 1', 'objects', [], { original: 'Music/Audio/impactMetal_heavy_000.ogg' }),
    sound('bank-111', 'Take 2', 'objects', [], { original: 'Other\\UIClick-07.wav' }),
    sound('bank-333', 'Take 3', 'objects', ['power-up'])
  ]);
  for (const [query, id] of [
    ['metallic hit', 'bank-222'], ['impactMetal_heavy_000.ogg', 'bank-222'],
    ['BANK-111', 'bank-111'], ['ui click 07', 'bank-111'], ['uiclick-07.wav', 'bank-111'],
    ['power up', 'bank-333']
  ]) assert.equal(find({ query }).results[0]?.id, id, query);
  assert.equal(find({ query: 'music' }).total, 0);
  assert.equal(find({ query: 'BANK-111', category: 'ui' }).total, 0);
});

test('exact filters combine, duration bounds are inclusive and unknown loop status stays unknown', () => {
  const filters = { pack: 'field', category: 'weather', minMs: 5000, maxMs: 5000,
    license: 'CC-BY-4.0', loop: true };
  assert.deepEqual(ids('rain', filters), ['window']);
  assert.deepEqual(ids('', filters), ['window']);
  for (const diff of [{ pack: 'Field' }, { category: 'weat' }, { maxMs: 4999 },
    { minMs: 5001 }, { license: 'CC-BY' }, { loop: false }]) {
    assert.deepEqual(ids('rain', { ...filters, ...diff }), []);
  }
  assert.deepEqual(ids('rain', { loop: false }), []);
  assert.deepEqual(ids('rifle', { loop: false }).sort(), ['rifle', 'zap']);
  assert.deepEqual(ids('one shot'), ['ray']);
  assert.deepEqual(ids('non-looping', { category: 'weather' }), []);
});

test('empty searches browse in catalog order and paginate after filtering', () => {
  assert.equal(search().total, bank.length);
  assert.equal(search().results.length, 12);
  assert.deepEqual(ids('   ', { limit: 3 }), bank.slice(0, 3).map(s => s.id));
  const page = search({ category: 'footsteps', offset: 1, limit: 1 });
  assert.equal(page.total, 3);
  assert.equal(page.results[0].id, 'step-2');
  assert.equal(page.results[0].score, 0);
  assert.deepEqual(search({ query: 'rain', offset: 10 }), { total: 2, results: [] });
  assert.deepEqual(search({ limit: 0 }), { total: bank.length, results: [] });
});

test('results preserve metadata and report the matched query concepts', () => {
  const original = bank.find(s => s.id === 'window');
  const { score, matched, ...row } = search({ query: 'quiet rain on glass' }).results[0];
  assert.deepEqual(row, original);
  assert.ok(Number.isFinite(score) && score > 0);
  assert.deepEqual(matched, ['rain', 'glass']);
  assert.equal(Object.hasOwn(original, 'score'), false);
  assert.equal(Object.hasOwn(original, 'matched'), false);
  assert.deepEqual(ids('rain rain rain'), ids('rain'));
});

test('different takes are spread out deterministically before paging', () => {
  const takes = Array.from({ length: 15 }, (_, i) =>
    sound('a-' + i, 'Metal impact take ' + i, 'impacts', [], { pack: 'bank-' + (i % 3) }));
  takes.push(sound('b', 'Metal impact echo', 'impacts'));
  const find = createSearch(takes);
  const options = { query: 'metal impact', limit: 50 };
  const { results, total } = find(options);
  assert.equal(total, 16);
  assert.equal(results[1].id, 'b');
  assert.deepEqual(createSearch([...takes].reverse())(options).results, results);
  for (let i = 1; i < total; ++i) assert.ok(results[i - 1].score >= results[i].score);
  for (let offset = 0; offset < total; offset += 3) {
    const page = find({ ...options, offset, limit: 3 });
    assert.equal(page.total, total);
    assert.deepEqual(page.results, results.slice(offset, offset + 3));
  }
});
