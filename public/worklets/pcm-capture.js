// Forwards raw microphone frames (Float32, context sample rate) to the main thread.
// Resampling to 16 kHz PCM16 happens there. See src/lib/stt/pcm.ts.
class PcmCapture extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("pcm-capture", PcmCapture);
