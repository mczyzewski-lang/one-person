"use client";
/**
 * Taps an existing MediaStream (the same one MediaRecorder records) and emits
 * base64 PCM16 mono 16 kHz chunks of ~100 ms. The recording path is untouched:
 * this is a read-only branch of the audio graph.
 */
const TARGET_RATE = 16000;
const CHUNK_SAMPLES = 1600;

export interface PcmTap { stop(): void; level(): number }

export async function createPcmTap(stream: MediaStream, onChunk: (base64: string) => void): Promise<PcmTap> {
  const Ctx: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const source = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const levelBuf = new Uint8Array(analyser.fftSize);

  const ratio = ctx.sampleRate / TARGET_RATE;
  let carry = 0; // fractional read position carried between frames
  let out = new Int16Array(CHUNK_SAMPLES);
  let filled = 0;

  const push = (frame: Float32Array) => {
    let pos = carry;
    while (pos < frame.length) {
      const i = Math.floor(pos);
      const next = i + 1 < frame.length ? frame[i + 1] : frame[i];
      const sample = frame[i] + (next - frame[i]) * (pos - i);
      out[filled++] = Math.max(-1, Math.min(1, sample)) * 0x7fff;
      if (filled === CHUNK_SAMPLES) {
        const bytes = new Uint8Array(out.buffer);
        let bin = "";
        for (let b = 0; b < bytes.length; b++) bin += String.fromCharCode(bytes[b]);
        onChunk(btoa(bin));
        out = new Int16Array(CHUNK_SAMPLES);
        filled = 0;
      }
      pos += ratio;
    }
    carry = pos - frame.length;
  };

  let node: AudioNode;
  // Keep the graph alive without playing the microphone back to the speaker.
  const sink = ctx.createGain();
  sink.gain.value = 0;
  sink.connect(ctx.destination);
  if (ctx.audioWorklet) {
    await ctx.audioWorklet.addModule("/worklets/pcm-capture.js");
    const worklet = new AudioWorkletNode(ctx, "pcm-capture", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
    worklet.port.onmessage = (e: MessageEvent<Float32Array>) => push(e.data);
    node = worklet;
  } else {
    // Older WebKit: deprecated but still the only option without AudioWorklet.
    const sp = (ctx as AudioContext).createScriptProcessor(4096, 1, 1);
    sp.onaudioprocess = (e) => push(e.inputBuffer.getChannelData(0));
    node = sp;
  }
  source.connect(node);
  node.connect(sink);

  return {
    stop() {
      try { source.disconnect(); node.disconnect(); sink.disconnect(); } catch {}
      ctx.close().catch(() => {});
    },
    level() {
      analyser.getByteTimeDomainData(levelBuf);
      let peak = 0;
      for (let i = 0; i < levelBuf.length; i++) peak = Math.max(peak, Math.abs(levelBuf[i] - 128));
      return Math.min(1, peak / 90);
    },
  };
}
