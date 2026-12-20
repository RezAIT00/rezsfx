import { passes, tokenize } from './search.mjs';

// The same comparison runs in the HTML catalog and Node. Features are
// measured offline, so finding alternatives never fetches any audio.
function featureVector(sound, metrics) {
  const m = metrics?.[sound.id];
  const data = sound.tone ?? (m?.[0] === sound.sha256.slice(0,16)
    ? [m[10],m[4],m[6],m[7]-m[8]] : null);
  if (!data?.[0]) return;
  const [bands,start,attack,crest] = data;
  return {
    bands:atob(bands), duration:Math.max(1,sound.durationMs-start),
    attack:Math.max(0,attack-start), crest,
    terms:new Set(tokenize([sound.title,...sound.tags].join(' ')).filter(t =>
      !/^\d+$/.test(t) && !['foley','designed','sequence','oneshot','take'].includes(t)))
  };
}

function resemblance(a,b) {
  let energy = 0;
  for (let i=0;i<a.bands.length;i++) {
    energy += ((a.bands.charCodeAt(i)-b.bands.charCodeAt(i))/255)**2;
  }
  const spectral = Math.exp(-energy*1.8);
  const duration = Math.exp(-Math.abs(Math.log(a.duration/b.duration)));
  const attack = Math.exp(-Math.abs(Math.log((a.attack+20)/(b.attack+20)))*.52);
  const dynamics = Math.exp(-Math.abs(a.crest-b.crest)*.09);
  let shared = 0;
  for (const term of a.terms) if (b.terms.has(term)) shared++;
  const terms = 2*shared/Math.max(1,a.terms.size+b.terms.size);
  return .48*spectral+.17*duration+.08*attack+.07*dynamics+.20*terms;
}

export function createSimilarity(sounds,metrics) {
  const index = new Map(sounds.map(s=>[s.id,s]));
  const cache = new Map();
  function features(s) {
    if (!cache.has(s.id)) cache.set(s.id,featureVector(s,metrics));
    return cache.get(s.id);
  }
  return function similar({id, limit=12, offset=0, across=false, ...options}) {
    const source = index.get(id);
    if (!source) throw new Error('Unknown sound ID');
    const key = features(source);
    if (!key) throw new Error('No acoustic measurements available for this sound');
    const filters = {...options, category:options.category ?? (across ? undefined : source.category)};
    const results = [];
    for (const sound of sounds) {
      if (!passes(sound,filters) || source.sha256 === sound.sha256) continue;
      const target = features(sound);
      if (!target) continue;
      const score = Math.round(resemblance(key,target)*10000)/100;
      results.push({sound,score});
    }
    results.sort((a,b) => b.score - a.score || (a.sound.id < b.sound.id ? -1 : a.sound.id > b.sound.id ? 1 : 0));
    return {
      total:results.length, reference:id,
      results:results.slice(offset,offset+limit).map(({sound,score}) => ({...sound,score}))
    };
  };
}
