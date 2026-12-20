// This file also runs in a game or browser. Pass monotonically increasing
// milliseconds from the game clock, and play only the returned file.
export function createPicker(bank, seed = 1) {
  const states = new Map();
  let lastTime = -Infinity;
  function nextInt(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }

  function trigger(id, ms) {
    if (!Object.hasOwn(bank, id)) throw new Error('No sound for ' + id);
    if (!Number.isFinite(ms) || ms < 0 || ms < lastTime) throw new Error('Invalid event time');
    lastTime = ms;
    const { minGapMs, voices, takes } = bank[id];
    if (!states.has(id)) states.set(id, { last: -Infinity, live: [], bag: [] });
    const s = states.get(id);
    if (ms - s.last < minGapMs) return { skip: 'cooldown' };
    s.live = s.live.filter(end => end > ms);
    if (s.live.length >= voices) return { skip: 'voice limit' };
    if (!s.bag.length) {
      s.bag = takes.slice();
      for (let i = s.bag.length - 1; i > 0; --i) {
        const j = nextInt(i + 1);
        [s.bag[i], s.bag[j]] = [s.bag[j], s.bag[i]];
      }
      // Guard the boundary between two shuffles as well.
      if (s.bag.length > 1 && s.bag.at(-1) === s.previous) {
        s.bag.unshift(s.bag.pop());
      }
    }
    const take = s.bag.pop();
    s.previous = take;
    s.last = ms;
    s.live.push(ms + take.durationMs);
    return take;
  }
  // Stopping a looping voice frees its slot immediately. Preserve the
  // shuffle order so the next trigger can still avoid the previous take.
  trigger.reset = id => {
    for (const [key,state] of states) {
      if (id !== undefined && key !== id) continue;
      state.live = [];
      state.last = -Infinity;
    }
  };
  return trigger;
}
