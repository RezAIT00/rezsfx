import { createPicker } from './picker.mjs';
export { createPicker } from './picker.mjs';

// Browser-only playback. The caller owns the audio context and its lifetime.
// Pass the URL of an exported kit manifest. No library server is required.
export async function loadKit(context, url, {
  seed = 1, destination = context.destination, signal
} = {}) {
  const response = await fetch(url, {signal});
  if (!response.ok) throw new Error('Unable to load kit: HTTP ' + response.status);
  const { schema, events, kit } = await response.json();
  if (schema !== 1 || !kit || !events || !Object.keys(events).length) throw new Error('Expected a Rez SFX kit');
  const names = new Set();
  for (const {takes, minGapMs, voices, gainDb} of Object.values(events)) {
    if (!Number.isFinite(minGapMs) || minGapMs < 0 || !Number.isInteger(voices) || voices < 1 ||
        !Number.isFinite(gainDb) || gainDb > 0 || !Array.isArray(takes) || !takes.length) {
      throw new Error('Invalid kit event');
    }
    for (const take of takes) {
      if (!/^[a-z0-9-]+\.(?:ogg|wav)$/.test(take.file) || !(take.durationMs > 0)) {
        throw new Error('Invalid kit take');
      }
      names.add(take.file);
    }
  }
  if (names.size > 50) throw new Error('Too many kit files');
  const buffers = new Map();
  const files = [...names];
  async function load() {
    while (files.length) {
      const file = files.pop();
      const src = await fetch(new URL(file, response.url), {signal});
      if (!src.ok) throw new Error('Missing kit audio: ' + file);
      buffers.set(file, await context.decodeAudioData(await src.arrayBuffer()));
    }
  }
  await Promise.all(Array.from({length:Math.min(5,files.length)},load));

  const master = context.createGain();
  master.connect(destination);
  const active = new Set();
  const trigger = createPicker(events,seed);
  let disposed = false;

  function play(event, { gainDb = 0, pan = 0 } = {}) {
    if (disposed) throw new Error('Kit is disposed');
    if (!Object.hasOwn(events,event)) throw new Error('Unknown kit event: ' + event);
    if (!Number.isFinite(gainDb) || gainDb > 6 || !Number.isFinite(pan) || Math.abs(pan) > 1) {
      throw new Error('Expected gainDb up to +6 and pan between -1 and 1');
    }
    if ([...active].some(v => v.event === event && v.source.loop)) return {skip:'already looping'};
    const take = trigger(event, context.currentTime*1000);
    if (take.skip) return take;

    const source = context.createBufferSource();
    const level = context.createGain();
    const stereo = context.createStereoPanner();
    source.buffer = buffers.get(take.file);
    source.loop = take.loop;
    stereo.pan.value = pan;
    level.gain.value = 10 ** ((gainDb + events[event].gainDb)/20);
    source.connect(level).connect(stereo).connect(master);
    const voice = {event,source,level};
    source.onended = () => {
      active.delete(voice);
      source.disconnect();
      level.disconnect();
      stereo.disconnect();
    };
    active.add(voice);
    source.start();
    return {id:take.id, durationMs:take.durationMs, loop:take.loop};
  }

  function stop(event, fadeMs = 35) {
    if (!Number.isFinite(fadeMs) || fadeMs < 0) throw new Error('Invalid fade duration');
    const now = context.currentTime;
    for (const voice of active) {
      if (event !== undefined && voice.event !== event) continue;
      const {source,level} = voice;
      level.gain.setValueAtTime(level.gain.value,now);
      level.gain.linearRampToValueAtTime(0, now + fadeMs/1000);
      source.stop(now + fadeMs/1000);
      active.delete(voice);
    }
    trigger.reset(event);
  }

  return {
    kit, events:Object.keys(events), gain:master.gain, play, stop,
    dispose() {
      stop(undefined,0);
      master.disconnect();
      buffers.clear();
      disposed = true;
    }
  };
}
