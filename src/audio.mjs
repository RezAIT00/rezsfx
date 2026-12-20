// Mono, 48 kHz, PCM16. Keeping the formats narrow makes the renderer portable.
export const hz = 48000;
export const frames = ms => Math.round(ms * hz / 1000);
export const gain = db => 10 ** (db / 20);
export const db = amplitude => 20 * Math.log10(amplitude);

export function readWav(b) {
  const str = offset => b.toString('ascii', offset, offset + 4);
  const fail = () => { throw new Error('Expected mono 48 kHz signed 16-bit PCM WAV'); };
  if (b.length < 44 || str(0) !== 'RIFF' || str(8) !== 'WAVE') fail();
  let pcm = false;
  for (let pos = 12; pos + 8 <= b.length;) {
    const size = b.readUInt32LE(pos + 4);
    const p = pos + 8;
    if (p + size > b.length) fail();
    if (str(pos) === 'fmt ') {
      if (size < 16 || b.readUInt16LE(p) !== 1 || b.readUInt16LE(p + 2) !== 1 ||
          b.readUInt32LE(p + 4) !== hz || b.readUInt16LE(p + 14) !== 16) fail();
      pcm = true;
    }
    if (str(pos) === 'data' && pcm && size > 0 && size % 2 === 0) {
      const y = new Float64Array(size / 2);
      for (let i = 0; i < y.length; ++i) y[i] = b.readInt16LE(p + i * 2) / 32768;
      return y;
    }
    pos = p + size + (size % 2);
  }
  fail();
}

export function wav(x) {
  const b = Buffer.alloc(44 + 2 * x.length);
  b.write('RIFF');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(hz, 24);
  b.writeUInt32LE(hz * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; ++i) {
    const v = Math.round(x[i] * 32768);
    if (!Number.isFinite(v) || v < -32768 || v > 32767) throw new Error('Clipped or invalid audio');
    b.writeInt16LE(v, 44 + i * 2);
  }
  return b;
}

export function peak(x) {
  let a = 0;
  for (const sample of x) a = Math.max(a, Math.abs(sample));
  return a;
}

export function mix(parts, length = 0) {
  for (const { start, audio } of parts) length = Math.max(length, start + audio.length);
  const y = new Float64Array(length);
  for (const { start, audio, scale = 1 } of parts) {
    for (let i = 0; i < audio.length; i++) y[start + i] += audio[i] * scale;
  }
  return y;
}

export function edit(x, { rate = 1, offsetMs = 0, limitMs, lowpassHz, levelDb = 0, delayMs = 0 }) {
  const offset = frames(offsetMs);
  const n = Math.min(Math.floor((x.length - offset) / rate), limitMs ? frames(limitMs) : Infinity);
  if (n < 48) throw new Error('Layer is too short or starts beyond its source');
  const y = new Float64Array(n);
  const fade = Math.min(n / 3, frames(14));
  const pole = lowpassHz ? Math.exp(-2 * Math.PI * lowpassHz / hz) : 0;
  const scale = gain(levelDb);
  let value = 0;
  for (let i = 0; i < n; i++) {
    const pos = offset + i * rate;
    const j = Math.floor(pos);
    const sample = x[j] + ((x[j + 1] ?? 0) - x[j]) * (pos - j);
    value = pole * value + (1 - pole) * sample;
    y[i] = value * scale * Math.min(1, i / 20, (n - 1 - i) / fade);
  }
  return { start: frames(delayMs), audio: y };
}

function filter(x, b0, b1, b2, a1, a2) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return x.map(v => {
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    return y;
  });
}

// Approximate integrated loudness for matching full scenes, not a mastering meter.
// K-weighting at 48 kHz, 400 ms windows, 100 ms steps, absolute and relative gates.
export function loudness(x) {
  const shelf = filter(x, 1.53512486, -2.69169619, 1.19839281, -1.69065929, 0.73248077);
  const y = filter(shelf, 1, -2, 1, -1.99004745, 0.99007225);
  const powers = [];
  const mean = a => a.reduce((sum, v) => sum + v, 0) / a.length;
  for (let start = 0; start + frames(400) <= y.length; start += frames(100)) {
    let power = 0;
    for (let i = start; i < start + frames(400); i++) power += y[i] * y[i];
    power /= frames(400);
    if (power > 10 ** ((-70 + 0.691) / 10)) powers.push(power);
  }
  if (!powers.length) throw new Error('No measurable audio in trace');
  const gate = mean(powers) / 10;
  return -0.691 + 10 * Math.log10(mean(powers.filter(p => p >= gate)));
}

export function match(a, b) {
  const levels = [loudness(a), loudness(b)];
  const target = Math.min(-21, ...[a,b].map((x, i) => levels[i] - db(peak(x)) - 2));
  return [a, b].map((x, i) => {
    const k = gain(target - levels[i]);
    return x.map(v => v * k);
  });
}
