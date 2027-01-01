import '@fontsource/ibm-plex-sans-kr/400.css';
import '@fontsource/ibm-plex-sans-kr/600.css';
import './ui/style.css';
import { Sound } from './audio/sound';
import { C, ZONES } from './core/config';
import { Input, Sim, idle } from './core/sim';
import { Life, goTo, heir, isOld, newLife, nightOf, rest } from './core/life';
import { MAPS, MapId } from './core/maps';
import { clamp } from './core/vec';
import { distance, probe } from './core/world';
import { Bot, NEAR, SPOTS, spot } from './dev/bot';
import fieldUrl from './assets/human/field.bin?url';
import { loadBody } from './core/body';
import { loadHuman, unzip } from './render/human';
import { View } from './render/view';
import { Hud } from './ui/hud';

const q = new URLSearchParams(location.search), botMode = q.has('bot'), speed = Number(q.get('speed')) || 1;
const go = document.getElementById('start') as HTMLButtonElement;
await Promise.all([unzip(fieldUrl).then(loadBody), loadHuman()]).catch((e) => { go.textContent = '불러오지 못했습니다. 새로 고쳐 주세요'; throw e; });
go.disabled = false; go.textContent = '날아오르기';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const view = new View(canvas), sound = new Sound();
const stored = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k: string, x: string) => { try { localStorage.setItem(k, x); } catch { /* 저장 못 해도 계속 */ } };
const asked = (q.get('map') ?? stored('mosquito.map') ?? '') as MapId;
let map: MapId = asked in MAPS ? asked : 'bedroom', sim = new Sim(1, { map });
const hud = new Hud(sim);
let bot = new Bot(), state: 'title' | 'play' | 'pause' | 'result' = 'title';
let yaw = sim.map.yaw, pitch = -0.16, aim = 0, acc = 0, last = performance.now(), jump = false, mouse = false, tapped = false;
const keys = new Set<string>();

/** 가장 많이 낳은 알. 침실은 맵이 하나일 때의 기록을 이어 쓴다 */
const record = (m: MapId) => (m === 'bedroom' ? 'mosquito.best' : `mosquito.best.${m}`), best = (m: MapId) => Number(stored(record(m))) || 0;
/** 지금 살고 있는 생애와, 이 밤이 끝나면 이어질 생애. 밤이 끝날 때마다 저장한다 */
let life: Life = newLife(map), next: Life | null = null;
const saved = (): Life | null => { try { const l = JSON.parse(stored('mosquito.life') ?? 'null') as Life | null; return l && l.map in MAPS && Array.isArray(l.clutches) ? l : null; } catch { return null; } };
const save = (l: Life | null) => keep('mosquito.life', JSON.stringify(l));
function title() { sim = new Sim(1, { map }); yaw = sim.map.yaw; pitch = -0.16; state = 'title'; document.body.classList.remove('dead'); hud.picker(map, best, (m) => { map = m; keep('mosquito.map', m); sim = new Sim(1, { map }); yaw = sim.map.yaw; }, saved()); hud.show('title'); }
function lock() { if (!botMode) { try { void Promise.resolve(canvas.requestPointerLock()).catch(() => {}); } catch { /* 잠금을 못 쓰면 끌어서 본다 */ } } }
function start(l: Life = newLife(map)) {
  life = l; map = l.map; const o = nightOf(l); if (q.has('calm')) Object.assign(o, { calm: true, company: undefined, mated: true });
  sim = new Sim(Number(q.get('seed')) ? Number(q.get('seed')) + l.night - 1 + (l.gen - 1) * 100 : Date.now() & 0xffff, o); bot = new Bot(); yaw = sim.map.yaw; pitch = -0.16; acc = 0; keys.clear(); mouse = false; aim = 0;
  view.reset(); state = 'play'; document.body.classList.remove('dead'); hud.show(null); hud.begin(l, sim); sound.start(); lock();
}
function pause() { if (state !== 'play') return; state = 'pause'; keys.clear(); mouse = false; hud.show('pause'); sound.quiet(); }
function resume() { state = 'play'; hud.show(null); sound.start(); lock(); last = performance.now(); }

document.getElementById('start')!.onclick = () => start(); document.getElementById('carry')!.onclick = () => start(saved() ?? undefined); document.getElementById('again')!.onclick = () => start(next ?? undefined); document.getElementById('resume')!.onclick = resume; document.getElementById('elsewhere')!.onclick = title;
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
addEventListener('blur', () => { if (!q.has('test')) pause(); });
addEventListener('mousemove', (e) => {
  if (state !== 'play' || !(document.pointerLockElement || e.buttons)) return;
  const k = 0.0022; yaw -= clamp(e.movementX, -200, 200) * k; pitch = clamp(pitch - clamp(e.movementY, -200, 200) * k, -1.5, 1.5); aim = 0;
});
addEventListener('mousedown', (e) => { if (state === 'play' && e.button === 0) { mouse = tapped = true; if (!document.pointerLockElement) lock(); } });
addEventListener('mouseup', () => { mouse = false; });
addEventListener('keydown', (e) => {
  if (state !== 'play') return;
  if (['Space', 'KeyC', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') jump = true; if (e.code === 'KeyE') tapped = true;
  if (e.code === 'KeyV') view.third = !view.third; if (e.code === 'KeyM') { sound.muted = !sound.muted; hud.say(sound.muted ? '소리 끔' : '소리 켬'); }
  if (e.code === 'Escape') pause();
});
addEventListener('keyup', (e) => keys.delete(e.code));

const on = (k: string) => (keys.has(k) ? 1 : 0);
function input(): Input {
  if (botMode) { const i = bot.input(sim, C.dt); if (sim.mode === 'fly') { const d = Math.atan2(Math.sin(i.yaw - yaw), Math.cos(i.yaw - yaw)); yaw += d * 0.03; } return i; }
  const i = { ...idle(), x: on('KeyD') - on('KeyA'), z: on('KeyW') - on('KeyS'), y: on('Space') - on('KeyC'), yaw, pitch, boost: !!(on('ShiftLeft') || on('ShiftRight')), act: mouse || !!on('KeyE') || tapped, jump: jump && sim.mode === 'sit' };
  tapped = false; jump = false;
  return i;
}
function events() {
  for (const e of sim.events) {
    if (e.type === 'land') { sound.tick(); if (sim.up.y > 0.4) aim = 0.7; const z = e.hit.zone && ZONES[e.hit.zone]; const who = e.hit.host && e.hit.host.id !== 'human' ? `${e.hit.host.name}의 ` : ''; if (z && z.flow > 0) hud.say(z.itch > 0.3 ? `${who}${z.name}. 빨리 차지만 금방 알아챕니다` : `${who}${z.name}. 천천히 빨 수 있습니다`); }
    if (e.type === 'takeoff') aim = 0;
    if (e.type === 'warn') sound.warn(e.strike.warn);
    if (e.type === 'slap') { sound.slap(); view.thump(e.near ? 1 : 0.2); }
    if (e.type === 'wake') { sound.light(); hud.say(e.host.def.id === 'human' ? '사람이 깨어 불을 켰습니다. 멀리 숨으세요' : `${e.host.def.subject} 깼습니다. 앞발이 닿지 않게 떨어지세요`); }
    if (e.type === 'sleep') hud.say(`${e.host.def.subject} 다시 잠들었습니다`);
    if (e.type === 'happen') { hud.happen(e.h, sim); sound.happen(e.h); }
    if (e.type === 'thunder') { view.flash(); sound.thunder(); }
    if (e.type === 'toss') { sound.slap(); view.thump(0.5); hud.say(`${e.host.subject} 몸을 털어 날려 보냈습니다`); }
    if (e.type === 'trap') {
      sound.trap(e.note); if (e.note === 'lick' || e.note === 'zap') view.thump(0.8);
      const s = { web: '거미줄에 걸렸습니다. 거미가 옵니다', free: '빠져나왔습니다', croak: '개구리가 노려봅니다', lick: '', pull: '포충등이 끌어당깁니다', zap: '' }[e.note]; if (s) hud.say(s);
    }
    if (e.type === 'kin') { hud.kin(e.note, sim, e.kin, e.host); sound.kin(e.note); }
    if (e.type === 'full') hud.say('알을 낳을 만큼 모았습니다. 더 모으면 알이 늘지만 몸이 무거워집니다');
    if (e.type === 'end') { document.body.classList.toggle('dead', sim.end !== 'eggs' && sim.end !== 'dawn'); sound.end(e.won); sound.quiet(); const b = Math.max(best(map), sim.eggs); keep(record(map), String(b)); state = 'result';
      const after = rest(life, sim), old = !!after && isOld(after); next = after && !old ? after : heir(after ?? life); save(next); hud.result(sim, b, life, next, old, (m) => { next = goTo(after!, m); save(next); });
      setTimeout(() => { if (state === 'result') { hud.show('result'); document.exitPointerLock?.(); if (botMode) setTimeout(() => { if (state === 'result') start(next ?? undefined); }, 5000); } }, 900); }
  }
  sim.events.length = 0;
}
let frames = 0, least = 0;
function frame(now: number) {
  // 첫 프레임의 시각은 불러오기를 시작한 때라 now - last가 음수가 될 수 있다
  const dt = clamp((now - last) / 1000, 0, 0.05); least = Math.min(least, now - last); last = now; frames++;
  if (state === 'play') {
    acc += dt * speed;
    while (acc >= C.dt) { sim.step(input()); acc -= C.dt; }
    if (aim > 0) { aim -= dt; pitch += (-0.62 - pitch) * Math.min(1, dt * 6); }
    if (botMode && sim.mode === 'fly') pitch += (-0.25 - pitch) * Math.min(1, dt * 3);
    events(); hud.update(sim, dt, !!on('KeyQ')); if (sim.end === null) sound.update(sim, dt, yaw);
  }
  if (state === 'title') { sim.t += dt; view.render(sim, yaw + Math.sin(now / 5000) * 0.1, pitch, false, dt); }
  else view.render(sim, yaw, pitch, state === 'play' && !!on('KeyQ'), state === 'pause' ? 0 : dt);
  requestAnimationFrame(frame);
}
// 시험과 화면 확인용 손잡이
if (q.has('test') || botMode) Object.assign(window, { mosquito: { get sim() { return sim; }, get state() { return state; }, get life() { return life; }, get next() { return next; }, begin: (l: Life) => start(l), newLife, get frames() { return frames; }, get least() { return least; }, view, distance, probe, spot: (n: string) => { try { const { p, n: u } = spot(n); return [p.x + u.x * NEAR, p.y + u.y * NEAR, p.z + u.z * NEAR, u.x, u.y, u.z]; } catch { return null; } }, spots: () => Object.fromEntries([...SPOTS, 'many:fur', 'milk:knit', 'many:petPad'].filter((n) => { try { return spot(n); } catch { return false; } }).map((n) => [n, (({ p, n: u }) => ({ x: p.x + u.x * NEAR, y: p.y + u.y * NEAR, z: p.z + u.z * NEAR }))(spot(n))])), look: (y: number, p: number) => { yaw = y; pitch = p; aim = 0; } } });
title();
if (botMode) start();
requestAnimationFrame(frame);
