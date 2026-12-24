// Zbiera dźwięk z mikrofonu porcjami po 100 ms dla „Hej Miko”.
registerProcessor('ucho', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1600); this.n = 0; }
  process([[ch]]) { if (ch) for (const v of ch) { this.buf[this.n++] = v; if (this.n === 1600) { this.port.postMessage(this.buf.slice()); this.n = 0; } } return true; }
});
