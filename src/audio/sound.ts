import type { Sim } from '../core/sim';
import type { Happening } from '../core/night';
import type { KinNote } from '../core/flock';
import type { TrapNote } from '../core/traps';
import { clamp, dist, len, sub } from '../core/vec';

/** 날개 소리, 심장 박동, 손바닥 소리. 모두 그 자리에서 만든다 */
export class Sound {
  private ctx: AudioContext | null = null; private out!: GainNode; private wing!: OscillatorNode; private wing2!: OscillatorNode; private wingGain!: GainNode; private sip!: GainNode; private noise!: AudioBuffer; private beat = 0; private rain!: GainNode; private every = 0; private brook!: GainNode; private chirp = 0; private hum!: GainNode; private peer!: OscillatorNode; private peerGain!: GainNode; private peerPan!: StereoPannerNode;
  muted = false;
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()); this.out = c.createGain(); this.out.gain.value = 0.5; this.out.connect(c.destination);
    this.wing = c.createOscillator(); this.wing.type = 'sawtooth'; this.wing2 = c.createOscillator(); this.wing2.type = 'triangle'; this.wingGain = c.createGain(); this.wingGain.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 1100; lp.Q.value = 0.8; this.wing.connect(lp); this.wing2.connect(lp); lp.connect(this.wingGain).connect(this.out); this.wing.start(); this.wing2.start();
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 5; this.sip = c.createGain(); this.sip.gain.value = 0; n.connect(f).connect(this.sip).connect(this.out); n.start();
    const w = c.createBiquadFilter(); w.type = 'lowpass'; w.frequency.value = 1700; this.rain = c.createGain(); this.rain.gain.value = 0; n.connect(w).connect(this.rain).connect(this.out);
    // 맵의 배경: 개울이나 에어컨의 물결 같은 소리와 포충등의 웅웅거림
    const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 620; b.Q.value = 0.6; this.brook = c.createGain(); this.brook.gain.value = 0; n.connect(b).connect(this.brook).connect(this.out);
    const z = c.createOscillator(); z.type = 'sawtooth'; z.frequency.value = 120; const zf = c.createBiquadFilter(); zf.type = 'lowpass'; zf.frequency.value = 900; this.hum = c.createGain(); this.hum.gain.value = 0; z.connect(zf).connect(this.hum).connect(this.out); z.start();
    // 가장 가까이 나는 다른 모기
    this.peer = c.createOscillator(); this.peer.type = 'sawtooth'; const pf = c.createBiquadFilter(); pf.type = 'bandpass'; pf.frequency.value = 1300; pf.Q.value = 0.9; this.peerGain = c.createGain(); this.peerGain.gain.value = 0; this.peerPan = c.createStereoPanner(); this.peer.connect(pf).connect(this.peerGain).connect(this.peerPan).connect(this.out); this.peer.start();
  }
  quiet() { if (this.ctx) { this.wingGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); this.sip.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); for (const g of [this.rain, this.brook, this.hum, this.peerGain]) g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); } }
  update(sim: Sim, dt: number, yaw = 0) {
    const c = this.ctx; if (!c) return; const t = c.currentTime;
    this.out.gain.setTargetAtTime(this.muted ? 0 : 0.5, t, 0.03);
    // 배가 무거울수록 날개 소리가 낮아진다
    const hz = (470 + len(sim.vel) * 1.5) * (1 - sim.load * 0.24), on = sim.mode === 'fly' && !sim.end;
    this.wing.frequency.setTargetAtTime(hz, t, 0.06); this.wing2.frequency.setTargetAtTime(hz * 2.01, t, 0.06); this.wingGain.gain.setTargetAtTime(on ? 0.085 : 0, t, 0.04);
    this.sip.gain.setTargetAtTime(sim.feeding ? 0.12 : 0, t, 0.08);
    const N = sim.night, storm = N.get('storm'), snore = N.get('snore'), phone = N.get('phone'), walk = N.get('stroll');
    this.rain.gain.setTargetAtTime(storm && storm.dur - storm.t > 2 ? 0.16 : 0, t, 0.6);
    this.ambience(sim, dt, t); this.every -= dt;
    // 암컷은 나와 비슷한 음, 수컷은 더 높은 음. 짝을 만날 때 수컷은 내 소리의 한 배 반에 음을 맞춘다
    let near = 75, at = sim.pos, tone = 440; for (const k of sim.flock.all) { const d = dist(k.pos, sim.pos); if (k.mode === 'fly' && d < near) { near = d; at = k.pos; tone = (425 + len(k.vel) * 0.9) * (1 - k.load * 0.22); } }
    if (sim.flock.males) { const d = Math.max(4, dist(sim.map.swarm, sim.pos) - 14); if (d < near) { near = d; at = sim.map.swarm; const u = sim.flock.courting > 0 && !sim.mated ? 1 : 0; tone = u ? hz * 1.5 : 640 + 30 * Math.sin(sim.t * 2.2); } }
    const to = sub(at, sim.pos), side = (to.x * Math.cos(yaw) - to.z * Math.sin(yaw)) / Math.max(1, len(to)); this.peer.frequency.setTargetAtTime(tone, t, 0.25); this.peerPan.pan.setTargetAtTime(clamp(side, -0.9, 0.9), t, 0.08); this.peerGain.gain.setTargetAtTime(sim.end ? 0 : 0.075 * (1 - near / 75) ** 2, t, 0.08);
    if (this.every <= 0) {
      this.every = 0.4;
      if (snore) { this.burst(95, 210, 1.5, 0.9, 3, true); this.every = 4.19; } // 숨 쉬는 박자와 같다
      else if (phone && phone.t < 5) { this.tone(180, 180, 0.32, 0.16, 'square'); this.every = 0.7; }
      else if (walk) { this.tone(2350 + Math.random() * 500, 2200, 0.2, 0.035, 'sine'); this.every = 0.38; } // 목에 단 방울
    }
    const h = sim.hosts.find((x) => x.def === sim.on?.host);
    if (h && !sim.end) { this.beat -= dt; if (this.beat <= 0) { this.beat = 60 / (h.def.heart * (1 + h.itch * 0.7)); this.thud(0, 0.5); this.thud(0.17, 0.3); } }
  }
  /** 맵마다 늘 들리는 소리: 풀벌레, 개울, 모닥불, 포충등, 에어컨 */
  private ambience(sim: Sim, dt: number, t: number) {
    const M = sim.map, D = M.trap, near = M.id === 'camp' ? clamp(1 - Math.abs(sim.pos.x - M.water.x) / 420, 0, 1) : 0;
    this.brook.gain.setTargetAtTime(near * 0.09 + (M.id === 'living' ? 0.012 : 0), t, 0.3);
    this.hum.gain.setTargetAtTime(D?.kind === 'zapper' ? 0.05 * clamp(1 - dist(sim.pos, D.at) / 160, 0, 1) ** 2 : 0, t, 0.1);
    this.chirp -= dt; if (this.chirp > 0 || !M.open) return;
    const chorus = sim.night.get('chorus');
    if (chorus) { this.croak(0.1 + Math.random() * 0.14, 0.75 + Math.random() * 0.7); this.chirp = 0.13 + Math.random() * 0.16; return; }
    if (M.id === 'camp' && Math.random() < 0.45) this.burst(2400 + Math.random() * 2600, 900, 0.03, 0.22, 2, false); // 장작 튀는 소리
    const f = 3900 + Math.random() * 700; for (let i = 0; i < 4; i++) this.tone(f, f, 0.045, 0.012, 'sine', i * 0.062); this.chirp = 0.7 + Math.random() * 1.3;
  }
  private croak(k: number, pitch: number) { for (let i = 0; i < 5; i++) this.tone(330 * pitch, 250 * pitch, 0.035, k, 'square', i * 0.032); }
  kin(n: KinNote) { if (n === 'mated') [660, 880, 990].forEach((f, i) => this.tone(f, f, 0.3, 0.09, 'triangle', i * 0.12)); if (n === 'raft') this.tone(520, 700, 0.2, 0.05, 'sine'); }
  trap(n: TrapNote) {
    if (n === 'web') this.tone(420, 160, 0.25, 0.14, 'triangle'); if (n === 'free') this.tone(220, 620, 0.18, 0.12, 'triangle'); if (n === 'croak') this.croak(0.3, 0.8);
    if (n === 'lick') { this.burst(500, 2600, 0.09, 1.4, 1, true); if (this.ctx) this.thud(0.05, 0.7); } if (n === 'pull') this.tone(180, 240, 0.4, 0.08, 'sawtooth'); if (n === 'zap') { this.burst(5200, 1400, 0.3, 2.6, 0.7, false); this.tone(1900, 90, 0.28, 0.35, 'sawtooth'); }
  }
  private thud(at: number, k: number) { const c = this.ctx!, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.22); }
  private burst(f0: number, f1: number, dur: number, k: number, q: number, rise: boolean) { const c = this.ctx; if (!c) return; const t = c.currentTime, n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(rise ? 0.001 : k, t); g.gain.exponentialRampToValueAtTime(rise ? k : 0.001, t + dur); n.connect(f).connect(g).connect(this.out); n.start(t); n.stop(t + dur + 0.02); }
  private tone(f0: number, f1: number, dur: number, k: number, type: OscillatorType, at = 0) { const c = this.ctx; if (!c) return; const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + 0.015); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02); }
  happen(h: Happening) {
    this.every = 0.2;
    if (h.id === 'gust') this.burst(260, 620, 4.2, 0.8, 0.9, true);
    if (h.id === 'car') { this.burst(130, 420, 2.6, 0.7, 0.8, true); }
    if (h.id === 'turn') this.burst(900, 500, 1.4, 0.35, 0.7, false);
    if (h.id === 'coil') this.burst(3600, 2600, 0.5, 0.4, 2, false);
    if (h.id === 'dream') [0, 0.35, 0.8].forEach((t) => this.tone(620, 430, 0.22, 0.05, 'triangle', t));
  }
  thunder() { this.burst(150, 45, 2.8, 3, 0.5, false); if (this.ctx) { this.thud(0, 0.9); this.thud(0.3, 0.6); } }
  warn(dur: number) { this.burst(110, 520, dur, 0.9, 1.2, true); }
  slap() { this.burst(1900, 240, 0.22, 2.4, 0.6, false); if (this.ctx) this.thud(0, 1); }
  tick() { this.burst(2600, 1800, 0.04, 0.25, 3, false); }
  light() { this.burst(3200, 2400, 0.03, 0.8, 4, false); }
  end(won: boolean) { const c = this.ctx; if (!c) return; (won ? [392, 494, 587, 784] : [220, 185, 147]).forEach((f, i) => { const t = c.currentTime + 0.3 + i * 0.2, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.22, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 1.1); o.connect(g).connect(this.out); o.start(t); o.stop(t + 1.2); }); }
}
