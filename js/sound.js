/**
 * SkyRisk 3D — Âm thanh chiến trường tổng hợp bằng Web Audio API:
 * - Tiếng kiếm va nhau (playSwordClash)
 * - Tiếng bước chân & trống hành quân (playMarching)
 * - Kèn chiến thắng khi chiếm đất (playConquer) & thắng trận (playVictory)
 */
class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._noiseBuffer = null;
  }

  _ensureCtx() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _getNoiseBuffer(ctx) {
    if (this._noiseBuffer) return this._noiseBuffer;
    const len = ctx.sampleRate * 0.5;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;
    return buf;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, duration, type = 'sine', gainVal = 0.12, delay = 0, filterFreq = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    if (filterFreq) {
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterFreq, now);
      osc.connect(flt);
      flt.connect(gain);
    } else {
      osc.connect(gain);
    }

    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noiseBurst(duration, bandFreq, q, gainVal, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this._getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(bandFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playClick() {
    this._tone(540, 0.06, 'triangle', 0.07);
  }

  playPlace() {
    this._tone(340, 0.08, 'triangle', 0.1);
    this._tone(510, 0.1, 'triangle', 0.09, 0.05);
  }

  // Tiếng kiếm kim loại va vào nhau chan chát (3 nhịp giao tranh)
  playSwordClash() {
    const hits = [0, 0.14, 0.27];
    hits.forEach((d, idx) => {
      const pitchShift = 1 + idx * 0.08;
      // Âm kim loại ngân cao (partials lệch tần)
      this._tone(1620 * pitchShift, 0.22, 'square', 0.06, d);
      this._tone(2490 * pitchShift, 0.18, 'triangle', 0.07, d);
      this._tone(3840 * pitchShift, 0.14, 'sine', 0.05, d);
      // Tiếng ma sát lưỡi kiếm (bandpass noise)
      this._noiseBurst(0.14, 3400 * pitchShift, 3.5, 0.18, d);
      // Lực va chạm trầm
      this._tone(130, 0.09, 'triangle', 0.12, d);
    });
  }

  playDice() {
    this.playSwordClash();
  }

  // Tiếng trống & nhịp bước chân hành quân (Điều quân)
  playMarching() {
    const beats = [0, 0.18, 0.36, 0.54];
    beats.forEach((d, idx) => {
      // Bước chân / trống cái trầm
      this._tone(95 - (idx % 2) * 12, 0.12, 'triangle', 0.18, d);
      // Trống quân đội (snare tap)
      this._noiseBurst(0.08, 1200, 1.4, 0.11, d + 0.01);
      if (idx === 3) {
        // Nhịp kết đôi (tat-tat!)
        this._noiseBurst(0.07, 1600, 1.6, 0.12, d + 0.09);
      }
    });
  }

  // Kèn đồng chiến thắng vang dội khi chiếm đất
  playConquer() {
    const notes = [
      { f: 523.25, d: 0.0, len: 0.16 }, // C5
      { f: 659.25, d: 0.13, len: 0.16 }, // E5
      { f: 783.99, d: 0.26, len: 0.18 }, // G5
      { f: 1046.5, d: 0.4, len: 0.42 }, // C6
    ];
    notes.forEach((n) => {
      this._tone(n.f, n.len, 'sawtooth', 0.09, n.d, 1900);
      this._tone(n.f * 0.5, n.len, 'triangle', 0.07, n.d);
    });
  }

  playTurn() {
    this._tone(440, 0.1, 'sine', 0.08, 0);
    this._tone(587, 0.14, 'sine', 0.08, 0.09);
  }

  // Khúc khải hoàn khi thống trị toàn bộ bản đồ
  playVictory() {
    const melody = [
      { f: 523.25, d: 0.0, len: 0.18 },
      { f: 659.25, d: 0.16, len: 0.18 },
      { f: 783.99, d: 0.32, len: 0.18 },
      { f: 1046.5, d: 0.48, len: 0.25 },
      { f: 783.99, d: 0.72, len: 0.16 },
      { f: 1046.5, d: 0.88, len: 0.65 },
    ];
    melody.forEach((n) => {
      this._tone(n.f, n.len, 'sawtooth', 0.1, n.d, 2200);
      this._tone(n.f * 0.5, n.len, 'triangle', 0.08, n.d);
    });
  }
}

export const soundFX = new SoundFX();
