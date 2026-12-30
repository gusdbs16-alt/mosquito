import type { Sim } from '../core/sim';
import { len } from '../core/vec';

/** 날개 소리, 심장 박동, 손바닥 소리. 모두 그 자리에서 만든다 */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private wing!: OscillatorNode; private wing2!: OscillatorNode; private wingGain!: GainNode; private sip!: GainNode; private noise!: AudioBuffer; private beat = 0;
  muted = false;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = 0.5; this.out.connect(c.destination);
    this.wing = c.createOscillator(); this.wing.type = 'sawtooth'; this.wing2 = c.createOscillator(); this.wing2.type = 'triangle'; this.wingGain = c.createGain(); this.wingGain.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 1100; lp.Q.value = 0.8; this.wing.connect(lp); this.wing2.connect(lp); lp.connect(this.wingGain).connect(this.out); this.wing.start(); this.wing2.start();
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 5; this.sip = c.createGain(); this.sip.gain.value = 0; n.connect(f).connect(this.sip).connect(this.out); n.start();
  }
  quiet() { if (this.ctx) { this.wingGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); this.sip.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); } }
  update(sim: Sim, dt: number) {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    this.out.gain.setTargetAtTime(this.muted ? 0 : 0.5, t, 0.03);
    // 배가 무거울수록 날개 소리가 낮아진다
    const hz = (470 + len(sim.vel) * 1.5) * (1 - sim.load * 0.24), on = sim.mode === 'fly' && !sim.end;
    this.wing.frequency.setTargetAtTime(hz, t, 0.06); this.wing2.frequency.setTargetAtTime(hz * 2.01, t, 0.06); this.wingGain.gain.setTargetAtTime(on ? 0.085 : 0, t, 0.04);
    this.sip.gain.setTargetAtTime(sim.feeding ? 0.12 : 0, t, 0.08);
    const h = sim.hosts.find((x) => x.def === sim.on?.host);
    if (h && !sim.end) { this.beat -= dt; if (this.beat <= 0) { this.beat = 60 / (h.def.heart * (1 + h.itch * 0.7)); this.thud(0, 0.5); this.thud(0.17, 0.3); } }
  }
  private thud(at: number, k: number) { const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.22); }
  private burst(f0: number, f1: number, dur: number, k: number, q: number, rise: boolean) { const c = this.ctx; if (!c) return; const t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(rise ? 0.001 : k, t); g.gain.exponentialRampToValueAtTime(rise ? k : 0.001, t + dur); n.connect(f).connect(g).connect(this.out); n.start(t); n.stop(t + dur + 0.02); }
  warn(dur: number) { this.burst(110, 520, dur, 0.9, 1.2, true); }
  slap() { this.burst(1900, 240, 0.22, 2.4, 0.6, false); if (this.ctx) this.thud(0, 1); }
  tick() { this.burst(2600, 1800, 0.04, 0.25, 3, false); }
  light() { this.burst(3200, 2400, 0.03, 0.8, 4, false); }
  end(won: boolean) { const c = this.ctx; if (!c) return; (won ? [392, 494, 587, 784] : [220, 185, 147]).forEach((f, i) => { const t = c.currentTime + 0.3 + i * 0.2, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1); o.connect(g).connect(this.out); o.start(t); o.stop(t + 1.2); }); }
}
