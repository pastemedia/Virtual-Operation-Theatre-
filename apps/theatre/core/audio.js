// Procedural Operating Room Audio Engine (Web Audio API — zero external assets)
// Synthesizes SpO2-pitched pulse oximeter beeps, cautery crackle, suction whoosh,
// titanium clip snap, shear snip, and IEC-style warning alarms.
(function (root) {
  'use strict';

  class ORAudioEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.volume = 0.28;
      this.cauteryNode = null;
      this.suctionNode = null;
      this.lastBeatMs = 0;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.muted) {
        this.setCautery(false);
        this.setSuction(false);
      }
    }

    /** Pulse oximeter beat synced to HR with pitch mapped to SpO2 (660 Hz at 100%, 420 Hz at 85%) */
    tickMonitor(hr, spo2, nowMs) {
      if (this.muted || !hr || hr < 30) return;
      const intervalMs = 60000 / hr;
      if (nowMs - this.lastBeatMs < intervalMs) return;
      this.lastBeatMs = nowMs;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const sat = Math.max(82, Math.min(100, spo2 || 99));
      const freq = 400 + ((sat - 82) / 18) * 280;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(this.volume * 0.22, ctx.currentTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.085);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    }

    playClip() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1650, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(520, ctx.currentTime + 0.045);
      gain.gain.setValueAtTime(this.volume * 0.55, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    }

    playShear() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.07);
      gain.gain.setValueAtTime(this.volume * 0.35, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.085);
    }

    playDopplerTriphasic() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      // Classic triphasic arterial Doppler whoosh: systolic upstroke -> early diastolic reversal -> late forward flow
      const phases = [
        { offset: 0.0, f0: 260, f1: 720, dur: 0.14, gain: 0.35 },
        { offset: 0.16, f0: 360, f1: 180, dur: 0.07, gain: 0.22 },
        { offset: 0.25, f0: 210, f1: 390, dur: 0.09, gain: 0.18 },
      ];
      for (const ph of phases) {
        const t0 = ctx.currentTime + ph.offset;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(ph.f0, t0);
        osc.frequency.exponentialRampToValueAtTime(ph.f1, t0 + ph.dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(this.volume * ph.gain, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + ph.dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + ph.dur + 0.01);
      }
    }

    playAlarm(level = 'warn') {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const notes = level === 'high' ? [880, 1175, 880] : level === 'ok' ? [523, 659] : [660, 520];
      notes.forEach((freq, idx) => {
        const start = ctx.currentTime + idx * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = level === 'high' ? 'square' : 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(this.volume * (level === 'high' ? 0.3 : 0.25), start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.1);
      });
    }

    setCautery(active) {
      if (!active || this.muted) {
        if (this.cauteryNode) {
          try {
            this.cauteryNode.osc.stop();
          } catch {}
          this.cauteryNode = null;
        }
        return;
      }
      if (this.cauteryNode) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145, ctx.currentTime);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, ctx.currentTime);
      filter.Q.setValueAtTime(2.5, ctx.currentTime);
      gain.gain.setValueAtTime(this.volume * 0.2, ctx.currentTime);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.cauteryNode = { osc, gain };
    }

    setSuction(active) {
      if (!active || this.muted) {
        if (this.suctionNode) {
          try {
            this.suctionNode.src.stop();
          } catch {}
          this.suctionNode = null;
        }
        return;
      }
      if (this.suctionNode) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const bufferSize = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, ctx.currentTime);
      filter.Q.setValueAtTime(1.2, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(this.volume * 0.22, ctx.currentTime);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      this.suctionNode = { src, gain };
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { ORAudioEngine };
  } else {
    root.OmegaAudio = { ORAudioEngine };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
