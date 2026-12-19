/* oVision UnPro Talk Recap microphone tap (an AudioWorklet).
   Takes the microphone's sound, brings it down to 16,000 samples a second (what the speech model wants)
   and sends it on in 0.1-second pieces. It runs on the browser's audio thread, so the headset view never
   waits for it. The pieces go straight to the Talk Recap worker through a port the page hands over:
   In (on this.port):  { port }   where to send the pieces from now on
   Out (on that port): Float32Array(1600) pieces */
class OvRecapMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate/16000;          // input samples per output sample (3 at 48 kHz)
    this.buf = new Float32Array(1600); this.n = 0; this.acc = 0; this.accN = 0; this.t = 0; this.out = null;
    this.port.onmessage = e => { if (e.data && e.data.port) this.out = e.data.port; };
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]; if (!ch || !this.out) return true;
    for (let i = 0; i < ch.length; i++) {
      this.acc += ch[i]; this.accN++; this.t += 1;
      if (this.t >= this.step) {           // average the samples in each step: a simple low-pass and down-sample in one
        this.t -= this.step; this.buf[this.n++] = this.acc/this.accN; this.acc = 0; this.accN = 0;
        if (this.n === this.buf.length) { this.out.postMessage(this.buf, [this.buf.buffer]); this.buf = new Float32Array(1600); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor('ov-recap-mic', OvRecapMic);
