// Preserve native sample rate and channels. Decoded Vorbis may overshoot full
// scale. Attenuate only when needed, with identical gain on both channels.
export async function decodeVorbis(bytes) {
  const { OggVorbisDecoder } = await import('@wasm-audio-decoders/ogg-vorbis');
  const decoder = new OggVorbisDecoder();
  await decoder.ready;
  try {
    const audio = await decoder.decodeFile(bytes);
    const { errors, channelData, samplesDecoded, sampleRate } = audio;
    if (errors.length || !samplesDecoded || !sampleRate || !channelData.length ||
        channelData.length > 8 || channelData.some(ch => ch.length !== samplesDecoded)) {
      throw new Error('Invalid or unsupported Ogg Vorbis stream');
    }
    return audio;
  } finally {
    decoder.free();
  }
}

export function pcm16({ channelData, samplesDecoded, sampleRate }) {
  const channels = channelData.length;
  const block = 2 * channels;
  const b = Buffer.alloc(44 + samplesDecoded * block);
  b.write('RIFF');
  b.writeUInt32LE(b.length-8,4);
  b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20);
  b.writeUInt16LE(channels,22);
  b.writeUInt32LE(sampleRate,24);
  b.writeUInt32LE(sampleRate * block,28);
  b.writeUInt16LE(block,32);
  b.writeUInt16LE(16,34);
  b.write('data',36);
  b.writeUInt32LE(b.length-44,40);
  let peak = 1;
  for (const ch of channelData) {
    for (const v of ch) peak = Math.max(peak, Math.abs(v));
  }
  if (!Number.isFinite(peak)) throw new Error('Invalid samples');
  const gain = 32767 / peak;
  for (let c = 0; c < channels; c++) {
    for (let i = 0; i < samplesDecoded; i++) {
      b.writeInt16LE(Math.round(channelData[c][i] * gain),44+i*block+c*2);
    }
  }
  return b;
}
