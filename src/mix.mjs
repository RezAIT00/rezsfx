import { z } from 'zod';
import { pcm16, decodeVorbis } from './convert.mjs';

const rate = 48_000;
const frames = ms => Math.round(ms * rate/1000);
const gain = db => 10 ** (db/20);
const ms = z.int().min(0).max(30_000);

// A small, declarative score. Deliberately accepts only catalog IDs.
export const layerSpec = z.strictObject({
  id:z.string().trim().min(1).max(160),
  atMs:ms.default(0).describe('Time in the output timeline'),
  startMs:z.int().nonnegative().default(0).describe('In point inside the source clip'),
  lengthMs:ms.positive().optional().describe('Maximum playback duration after rate change'),
  gainDb:z.number().min(-60).max(12).default(0),
  pan:z.number().min(-1).max(1).default(0).describe('-1 left, 0 center, 1 right'),
  speed:z.number().min(.5).max(2).default(1).describe('Playback rate. Pitch changes with speed.'),
  fadeInMs:ms.default(1), fadeOutMs:ms.default(18)
});
export const scoreSpec = z.array(layerSpec).min(1).max(16);

export function decodePcm16(bytes) {
  if (bytes.toString('ascii',0,4) !== 'RIFF' || bytes.toString('ascii',8,12) !== 'WAVE') {
    throw new Error('Invalid WAV header');
  }
  let channels, sampleRate;
  for (let pos=12;pos+8<=bytes.length;) {
    const type = bytes.toString('ascii',pos,pos+4);
    const size = bytes.readUInt32LE(pos+4);
    const start = pos+8;
    if (size > bytes.length-start) throw new Error('Truncated WAV chunk');
    if (type === 'fmt ') {
      if (size < 16 || bytes.readUInt16LE(start) !== 1 || bytes.readUInt16LE(start+14) !== 16) {
        throw new Error('Need a PCM16 WAV');
      }
      channels = bytes.readUInt16LE(start+2);
      sampleRate = bytes.readUInt32LE(start+4);
    } else if (type === 'data' && channels >= 1 && channels <= 2 && sampleRate >= 8000) {
      const samplesDecoded = size/(2*channels);
      if (!Number.isInteger(samplesDecoded) || !samplesDecoded) throw new Error('Invalid frame count');
      const channelData = Array.from({length:channels},(_,c) => {
        const data = new Float32Array(samplesDecoded);
        for (let i=0;i<samplesDecoded;i++) data[i] = bytes.readInt16LE(start+2*(channels*i+c))/32768;
        return data;
      });
      return {sampleRate,channelData,samplesDecoded};
    }
    pos = start + size + (size%2);
  }
  throw new Error('Missing or unsupported PCM data');
}

export async function decode(bytes) {
  return bytes.toString('ascii',0,4) === 'OggS' ? decodeVorbis(bytes) : decodePcm16(bytes);
}

// A polyphase windowed-sinc filter. Low-pass before downsampling so high
// frequencies do not fold back into the audible band at higher playback rates.
function sampler(step) {
  const phases = 256;
  const cutoff = Math.min(1,1/step);
  const r = Math.ceil(12/cutoff);
  const taps = 2*r;
  const kernel = new Float64Array((phases+1)*taps);
  for (let p=0;p<=phases;p++) {
    let total = 0;
    for (let j=0;j<taps;j++) {
      const x = j+1-r-p/phases;
      const a = Math.PI*x*cutoff;
      const w = Math.PI*x/r;
      const term = (a === 0 ? 1 : Math.sin(a)/a) * (.42+.5*Math.cos(w)+.08*Math.cos(2*w));
      kernel[p*taps+j] = term;
      total += term;
    }
    for (let j=0;j<taps;j++) kernel[p*taps+j] /= total;
  }
  return function sample(channel,t) {
    const i = Math.floor(t);
    const start = i+1-r;
    const phase = Math.round((t-i)*phases)*taps;
    let acc = 0;
    const end = Math.min(taps,channel.length-start);
    for (let j=Math.max(0,-start);j<end;j++) acc += channel[start+j]*kernel[phase+j];
    return acc;
  };
}

function addTake(out,layer,source) {
  const {sampleRate,channelData,samplesDecoded} = source;
  const offset = frames(layer.atMs);
  const first = Math.round(layer.startMs*sampleRate/1000);
  const step = sampleRate*layer.speed/rate;
  const size = Math.min(Math.ceil((samplesDecoded-first)/step),frames(layer.lengthMs ?? 30_001));
  if (size < 2) throw new Error('Empty source range for ' + layer.id);
  if (size+offset>out[0].length) throw new Error('Mix exceeds 30 seconds. Shorten a layer with lengthMs.');
  const attack = Math.min(size-1,frames(layer.fadeInMs));
  const release = Math.min(size-1,frames(layer.fadeOutMs));
  const level = gain(layer.gainDb);
  const mono = channelData.length === 1;
  const left = level*Math.sqrt((1-layer.pan)/(mono ? 2 : 1));
  const right = level*Math.sqrt((1+layer.pan)/(mono ? 2 : 1));
  const sample = step === 1 ? (x,i) => x[i] : sampler(step);
  for (let i=0;i<size;i++) {
    const t = first + i*step;
    const up = i < attack ? i/attack : 1;
    const down = size-1-i < release ? (size-1-i)/release : 1;
    const envelope = up*down;
    const a = sample(channelData[0],t);
    const b = mono ? a : sample(channelData[1],t);
    out[0][offset+i] += a*left*envelope;
    out[1][offset+i] += b*right*envelope;
  }
  return offset+size;
}

export async function mixLayers(input,getBytes) {
  const layers = scoreSpec.parse(input);
  const out = [new Float64Array(frames(30000)),new Float64Array(frames(30000))];
  let length = 0;
  // Decode once per distinct asset, then release its PCM before the next one.
  for (const id of new Set(layers.map(l => l.id))) {
    const source = await decode(await getBytes(id));
    for (const layer of layers) {
      if (layer.id === id) length = Math.max(length,addTake(out,layer,source));
    }
  }
  const channelData = out.map(x => x.subarray(0,length));
  let peak = 0;
  for (const ch of channelData) for (const v of ch) peak = Math.max(peak,Math.abs(v));
  if (!Number.isFinite(peak) || peak < .0001) throw new Error('The mix is silent or invalid');
  // Preserve quiet intentional mixes. Use a common gain only to leave headroom.
  const trim = Math.min(1,gain(-1.5)/peak);
  if (trim !== 1) for (const ch of channelData) for (let i=0;i<length;i++) ch[i] *= trim;
  return {
    layers, durationMs:length*1000/rate, sampleRate:rate, channels:2,
    trimDb:Number((20*Math.log10(trim)).toFixed(3)),
    data:pcm16({channelData,sampleRate:rate,samplesDecoded:length})
  };
}

export async function excerpt(bytes,{startMs=0,lengthMs=6000}) {
  if (!Number.isInteger(startMs) || startMs<0 || !Number.isInteger(lengthMs) || lengthMs<1 || lengthMs>8000) {
    throw new Error('Use a non-negative startMs and 1 to 8000 ms of audio');
  }
  const audio = await decode(bytes);
  const { sampleRate, samplesDecoded, channelData } = audio;
  const offset = Math.round(startMs*sampleRate/1000);
  if (offset >= samplesDecoded) throw new Error('Preview begins after the end of the sound');
  const targetRate = Math.min(channelData.length > 1 ? 24000 : 48000,sampleRate);
  const step = sampleRate/targetRate;
  const n = Math.min(Math.ceil((samplesDecoded-offset)/step),Math.round(lengthMs*targetRate/1000));
  const channels = channelData.map(() => new Float32Array(n));
  const sample = step === 1 ? (x,i) => x[i] : sampler(step);
  const fade = Math.round(.01*targetRate);
  for (let i=0;i<n;i++) {
    const taper = offset+n*step < samplesDecoded ? Math.min(1,(n-1-i)/fade) : 1;
    for (let c=0;c<channels.length;c++) channels[c][i] = taper*sample(channelData[c],offset+i*step);
  }
  return pcm16({channelData:channels,sampleRate:targetRate,samplesDecoded:n});
}
