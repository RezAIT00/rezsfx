import { categories, details, forms, phrases, related } from './taxonomy.mjs';

const filler = new Set(`
  a an the to of on across through by from over under onto into in at around
  as am is are was were be being been with and or that this these those it its
  i me we my our your you can could would please find show give get need want
  looking like something some any very more really just when while someone
  somebody character player making make for sfx fx audio sound sounds effect
  effects game games clip clips sample samples recording recordings file files
  wav ogg rezsfx suitable using used use videogame video project animation
`.trim().split(/\s+/));

function normalize(word) {
  if (forms.has(word)) return forms.get(word);
  // Ordinary plurals, including categories like "impacts" and "doors".
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (/(?:sh|ch|ss|zz|x)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !/(?:ss|us|is)$/.test(word)) {
    const singular = word.slice(0, -1);
    return forms.get(singular) ?? singular;
  }
  return word;
}

export function tokenize(text) {
  const words = text.normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/['’](?:s|m|d|ve|re|ll)\b/gi, '')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase().match(/\p{L}+|\p{N}+/gu) ?? [];
  const tokens = [];
  for (let i = 0; i < words.length; ++i) {
    const pair = words[i] + ' ' + words[i + 1];
    const triple = phrases.get(pair + ' ' + words[i + 2]);
    const phrase = triple ?? phrases.get(pair);
    if (phrase) {
      tokens.push(normalize(phrase));
      i += triple ? 2 : 1;
    } else if (!filler.has(words[i])) {
      tokens.push(normalize(words[i]));
    }
  }
  return tokens;
}

function alternatives(term, terms) {
  // "Ocean" alone shouldn't satisfy both words in "ocean waves".
  const options = Object.hasOwn(related, term)
    ? related[term].split(' ').filter(word => !terms.has(word)) : [];
  // Keep ambiguous words local to their use. In particular a spaceship
  // hovering is not a mouse event, and a campfire isn't a gunshot.
  if (term === 'hover' && !['ui', 'inventory', 'button', 'menu', 'mouse'].some(t => terms.has(t))) return [];
  if (term === 'fire' && ['gun', 'rifle', 'laser', 'weapon', 'pistol', 'blaster'].some(t => terms.has(t))) {
    return ['shoot', 'shot', 'blast'];
  }
  if (term === 'rifle' && terms.has('laser')) options.push('blaster', 'phaser', 'laser');
  if (term === 'shoot' && terms.has('laser')) options.push('laser', 'zap');
  if (term === 'shot' && ['laser', 'gun', 'rifle', 'pistol', 'bow', 'blaster'].some(t => terms.has(t))) {
    options.push('shoot', 'blast', 'fire');
  }
  if (term === 'shot' && terms.has('basketball')) options.push('shoot');
  if (term === 'impact' && terms.has('drum')) options.push('beat', 'strike', 'stroke');
  if (term === 'slot' && terms.has('inventory')) options.push('item', 'menu', 'inventory');
  return options;
}

function isDetail(term, terms) {
  if (['boot', 'shoe', 'feet'].includes(term)) return ['footstep', 'run', 'walk', 'jog'].some(t => terms.has(t));
  if (term === 'mouse') return terms.has('hover') || terms.has('click');
  if (term === 'scifi' && ['gun', 'blast', 'weapon', 'blaster', 'rifle'].some(t => terms.has(t))) return false;
  return details.has(term);
}

export function passes(sound, { category, pack, minMs, maxMs, loop, license }) {
  return (category === undefined || category === sound.category)
    && (pack === undefined || pack === sound.pack)
    && (license === undefined || license === sound.license)
    && (minMs === undefined || sound.durationMs >= minMs)
    && (maxMs === undefined || sound.durationMs <= maxMs)
    && (loop === undefined || sound.loop === loop);
}

function byScore(a, b) {
  return b.score - a.score || (a.sound.id < b.sound.id ? -1 : a.sound.id > b.sound.id ? 1 : 0);
}

// Rerank *before* pagination. A small, bounded penalty spreads takes out
// without burying the best material under weaker, unrelated variations.
function diversify(hits) {
  const seen = new Map();
  hits.sort(byScore);
  for (const hit of hits) {
    const count = seen.get(hit.family) ?? 0;
    seen.set(hit.family, count + 1);
    hit.score = Math.round(hit.score * (1 - 0.24 * count / (count + 1)) * 100) / 100;
  }
  hits.sort(byScore);
}

/** Build once per catalog. No I/O, external services, or mutation of sounds. */
export function createSearch(sounds) {
  const index = new Map();
  const exact = new Map();
  const documents = sounds.map((sound, i) => {
    function add(terms, weight) {
      for (const term of terms) {
        if (!index.has(term)) index.set(term, new Map());
        const posting = index.get(term);
        posting.set(i, Math.max(posting.get(i) ?? 0, weight));
      }
    }
    const title = tokenize(sound.title);
    const filename = sound.original.split(/[\\/]/).at(-1);
    add(title, 1);
    for (const tag of sound.tags) add(tokenize(tag), 0.88);
    // A field recording's original title is provenance. Its incidental
    // descriptions can be misleading ("cicada with a robotic voice").
    // Still support exact filename and ID lookup for every source.
    if (!sound.pack?.startsWith('field-')) add(tokenize(filename), 0.9);
    add(tokenize(sound.category), 0.85);
    // Some banks split compounds into independent tags. Keep "fire truck"
    // out of campfire results and "camera shots" out of gunshot results.
    if (title.includes('firetruck')) index.get('fire')?.delete(i);
    if (sound.category === 'weapons' && (index.get('shot')?.has(i) || index.get('fire')?.has(i))) {
      add(['shoot'], 0.8);
    }
    if (typeof sound.loop === 'boolean') add([sound.loop ? 'loop' : 'nonloop'], 1);
    for (const key of [sound.id, filename]) {
      const name = key.toLowerCase();
      if (!exact.has(name)) exact.set(name, new Set());
      exact.get(name).add(i);
    }
    // Unlabeled banks often repeat names such as "Metal Hit 01" across packs.
    const stem = title.filter(t => !/^\d+$/.test(t) && !['take', 'variation', 'variant', 'alt'].includes(t));
    const family = sound.family ? sound.pack + '/' + sound.family : stem.join(' ') || sound.id;
    return { sound, title: ' ' + title.join(' ') + ' ', family };
  });

  return function search({ query = '', limit = 12, offset = 0, ...filters } = {}) {
    query = query.trim();
    if (!query) {
      const results = [];
      let total = 0;
      for (const { sound } of documents) {
        if (!passes(sound, filters)) continue;
        if (total >= offset && results.length < limit) results.push({ ...sound, score: 0, matched: [] });
        ++total;
      }
      return { total, results };
    }

    const names = exact.get(query.toLowerCase());
    const terms = new Set(tokenize(query));
    const primary = new Set([...terms].filter(term => !isDetail(term, terms)));
    const clauses = [...terms].map(term => {
      const required = !primary.size || primary.has(term);
      const postings = [term, ...alternatives(term, terms)].map(word => index.get(word));
      const size = postings.reduce((sum, p) => sum + (p?.size ?? 0), 0);
      // Bounded inverse frequency prevents a rare adjective dominating the action.
      const rarity = Math.min(2, 1 + Math.log((sounds.length + 1) / (size + 1)) * 0.2);
      return { term, required, postings, size, weight: (required ? 100 : 55) * Math.max(1, rarity) };
    });

    // Start with the most selective required clause. An empty posting list
    // means there is no evidence for that subject, even if its modifiers hit.
    const candidates = new Set(names);
    const seed = clauses.filter(c => c.required).sort((a, b) => a.size - b.size)[0];
    for (const posting of seed?.postings ?? []) {
      if (posting) for (const i of posting.keys()) candidates.add(i);
    }
    const phrase = ' ' + [...terms].join(' ') + ' ';
    const hits = [];
    candidate: for (const i of candidates) {
      const { sound, title, family } = documents[i];
      if (!passes(sound, filters)) continue;
      const named = names?.has(i);
      let score = named ? 1000 + terms.size * 200 : 0;
      // Avoid contradicting an explicitly labelled pace or direction. A
      // generic step or doorway without a direction can still be useful.
      if (!named) {
        for (const [a,b] of [['run','walk'],['walk','run'],['open','close'],['close','open']]) {
          if (terms.has(a) && !terms.has(b) && index.get(b)?.has(i) && !index.get(a)?.has(i)) continue candidate;
        }
        if (terms.has('loop') && sound.loop === false) continue;
      }
      const matched = [];
      for (const { term, required, postings, weight } of clauses) {
        let best = postings[0]?.get(i) ?? 0;
        if (!best) {
          for (let j = 1; j < postings.length; ++j) {
            best = Math.max(best, (postings[j]?.get(i) ?? 0) * 0.62);
          }
        }
        if (!best && required && !named) continue candidate;
        if (best) {
          const affinity = categories[term] === sound.category ? 1.19 : 1;
          score += weight * best * affinity;
          matched.push(term);
        }
      }
      if (terms.size && phrase === title) score += 35;
      else if (terms.size > 1 && title.includes(phrase)) score += 20;
      if (!named) {
        if (terms.has('long')) score *= .76 + .55 * Math.min(1, sound.durationMs / 3000);
        if (terms.has('short')) score *= 1.27 - .52 * Math.min(1, sound.durationMs / 1000);
        if (terms.has('loop') && sound.loop === true) score *= 1.18;
        if (terms.has('ambient') && sound.durationMs >= 4500) score *= 1.12;
        if (sound.category === 'voices' && ['levelup','gameover','powerup','victory'].some(t => terms.has(t))
            && !['voice','man','woman','announcer','speech'].some(t => terms.has(t))) score *= .58;
        if (sound.category === 'footsteps' && sound.tags.includes('one-shot') &&
            !terms.has('sequence') && !terms.has('loop')) score *= 1.07;
        if (terms.has('scifi') && sound.category === 'space') score *= 1.14;
      }
      hits.push({ sound, score, matched, family });
    }
    diversify(hits);
    const results = hits.slice(offset, offset + limit)
      .map(({ sound, score, matched }) => ({ ...sound, score, matched }));
    return { total: hits.length, results };
  };
}
