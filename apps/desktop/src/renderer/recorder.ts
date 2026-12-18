import { downsample, encodeWav } from './wav';
import { micConstraints } from './audio-helpers';

const TARGET_RATE = 16000;

export interface Recorder {
  stop(): Promise<ArrayBuffer>;
}

function merge(chunks: Float32Array[]): Float32Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export async function startRecording(deviceId?: string): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: micConstraints(deviceId),
  });
  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];

  processor.onaudioprocess = (e) => {
    chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  };
  source.connect(processor);
  processor.connect(ctx.destination);

  const inputRate = ctx.sampleRate;

  return {
    async stop() {
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      await ctx.close();
      const merged = merge(chunks);
      const ds = downsample(merged, inputRate, TARGET_RATE);
      return encodeWav(ds, TARGET_RATE);
    },
  };
}
