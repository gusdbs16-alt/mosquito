import { C, ZONES } from '../core/config';
import type { HappenId, Happening } from '../core/night';
import type { End, HostState, Sim } from '../core/sim';
import { probe } from '../core/world';

const $ = (id: string) => document.getElementById(id)!;
const set = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
const key = (k: string, s: string) => `<kbd>${k}</kbd>${s}`;

const RESULT: Record<End, [string, string]> = {
  eggs: ['알을 낳았다', '화분 받침의 물 위에 알이 떠 있습니다. 며칠 뒤면 다음 세대가 날아오릅니다.'],
  human: ['손바닥에 맞았다', '손이 다가오면 Space로 바로 날아오르세요. 가려움이 차기 전에 빠는 것을 멈추면 손이 오지 않습니다.'],
  many: ['매니의 냥펀치', '매니는 잠귀가 밝고 앞발이 빠릅니다. 짧게 끊어 빨고, 뒤척이면 멀리 떨어지세요.'],
  jjabdam: ['짭담이의 앞발에 눌렸다', '짭담이는 깊이 자지만 가려우면 배를 긁습니다. 앞발이 들리면 바로 날아오르세요.'],
  milk: ['우유의 앞발에 맞았다', '옷과 털이 덮지 않은 코와 앞발을 노리고, 가려워하면 잠시 떼세요.'],
  hoppang: ['호빵이의 앞발에 맞았다', '짧게 깎은 등은 코보다 오래 빨 수 있습니다. 가려워하면 잠시 떼세요.'],
  dawn: ['날이 밝았다', '물가로 돌아가지 못했습니다. 피가 60을 넘으면 바로 돌아가도 됩니다.'],
};

/** [왼쪽 위에 남는 짧은 이름, 시작할 때 나오는 말]. ~는 동물 이름, ^는 '매니가' */
const NIGHT: Record<HappenId, [string, string]> = {
  snore: ['코 고는 소리', '사람이 코를 곱니다. 지금은 날개 소리를 잘 듣지 못합니다'],
  turn: ['뒤척이는 사람', '사람이 뒤척입니다. 물린 자리를 긁을지도 모릅니다'],
  phone: ['울리는 전화', '전화가 울립니다. 손이 협탁으로 올 테니 떨어지세요'],
  gust: ['돌풍', '돌풍이 들이칩니다. 어디든 앉아서 버티세요'],
  storm: ['비와 천둥', '비가 쏟아집니다. 날개 소리는 묻히지만 천둥에 동물들이 놀랍니다'],
  car: ['자동차 불빛', '자동차 불빛이 지나갑니다. 빛에 들어가면 매니가 봅니다'],
  coil: ['모기향', '모기향이 켜졌습니다. 협탁 둘레의 연기 속에서는 힘이 빠집니다'],
  stroll: ['걸어 다니는 ~', '^ 일어났습니다. 위에 앉으면 타고 다닐 수 있습니다'],
  dream: ['꿈꾸는 ~', '^ 꿈을 꿉니다. 곧 버둥거리니 떨어지세요'],
};
const named = (s: string, h: Happening, sim: Sim) => { const d = sim.hosts.find((q) => q.def.id === h.pet)?.def; return s.replace('~', d?.name ?? '').replace('^', d?.subject ?? ''); };
const label = (h: HostState | undefined, z: string) => (h && h.def.id !== 'human' ? `${h.def.name}의 ${z}` : z);
export class Hud {
  constructor(sim: Sim) { $('hosts').innerHTML = sim.hosts.map((h, i) => `<div class="host" id="host${i}"><b>${h.def.name}</b><span></span><div><i></i></div></div>`).join(''); }
  private note = 0;
  update(sim: Sim, dt: number, sensing: boolean) {
    const m = 120 + Math.floor((sim.t / C.round) * 210);
    set($('clock'), `오전 ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);
    set($('goal'), sim.canLay ? '창가 책상의 화분 받침 물에 알을 낳으세요' : '피를 60까지 모으세요');
    set($('night'), sim.night.now.map((h) => named(NIGHT[h.id][0], h, sim)).join(', '));
    const y = 162 - sim.load * 158; $('fill').setAttribute('y', String(y)); $('fill').setAttribute('height', String(162 - y));
    set($('blood'), String(Math.floor(sim.blood + 1e-6)));
    $('stamina').style.transform = `scaleX(${sim.stamina})`; $('stamina').parentElement!.classList.toggle('on', sim.stamina < 0.98);
    sim.hosts.forEach((h, i) => {
      const e = $(`host${i}`), state = h.awake > 0 ? 2 : h.alert > 0.45 ? 1 : 0;
      set(e.querySelector('span')!, state === 0 && h.left <= 0 ? '다 빨았음' : ['깊이 잠듦', '뒤척임', '깨어남'][state]); e.dataset.state = String(state);
      (e.querySelector('i') as HTMLElement).style.transform = `scaleX(${state === 2 ? 1 : Math.min(1, h.alert)})`;
    });
    const on = sim.hosts.find((h) => h.def === sim.on?.host), ring = $('ring');
    const itch = on ? Math.min(1, on.itch) : 0; ring.style.opacity = on ? '1' : '0';
    ring.style.setProperty('--p', String(itch)); ring.dataset.hot = itch > 0.7 ? '1' : '0';
    const danger = sim.strikes.some((s) => !s.done && Math.hypot(s.target.x - sim.pos.x, s.target.y - sim.pos.y, s.target.z - sim.pos.z) < 26);
    document.body.classList.toggle('danger', danger); document.body.classList.toggle('sense', sensing);
    const p = $('prompt'), html = danger ? key('Space', '피하세요') : this.prompt(sim, on);
    if (p.innerHTML !== html) p.innerHTML = html;
    this.note -= dt; $('note').classList.toggle('on', this.note > 0);
  }
  private prompt(sim: Sim, on?: HostState): string {
    if (sim.mode === 'fly') { const h = probe(sim.pos); if (h.d > C.landReach) return ''; const z = h.zone && ZONES[h.zone]; return key('클릭', z ? `${label(sim.hosts.find((q) => q.def === h.host), z.name)}에 앉기` : h.look === 'water' ? '물 위에 앉기' : '앉기'); }
    if (sim.on?.look === 'water') return sim.canLay ? (sim.laying > 0 ? `알을 낳는 중 ${Math.floor((sim.laying / C.layTime) * 100)}%` : key('누르고 있기', '알 낳기')) : '알을 낳기에는 피가 모자랍니다';
    const z = sim.on?.zone && ZONES[sim.on.zone];
    if (!on || !z) return key('Space', '날아오르기');
    if (z.flow === 0) return `${label(on, z.name)} 위에서는 피부에 닿지 않습니다`;
    if (on.left <= 0) return `더 나오지 않습니다. 다른 상대를 찾으세요`;
    if (sim.blood >= C.maxBlood) return '배가 가득 찼습니다';
    if (sim.feeding) return on.itch > 0.7 ? '가려워합니다. 잠시 떼세요' : '';
    return on.itch > 0.35 ? '가라앉기를 기다리세요' : key('누르고 있기', `${label(on, z.name)}에서 빨기`);
  }
  say(s: string, long = 3.6) { set($('note'), s); this.note = long; }
  happen(h: Happening, sim: Sim) { this.say(named(NIGHT[h.id][1], h, sim), 5); }
  show(id: 'title' | 'pause' | 'result' | null) { for (const x of ['title', 'pause', 'result']) $(x).hidden = x !== id; document.body.classList.toggle('play', id === null); if (id !== 'result') document.body.classList.remove('dead'); }
  result(sim: Sim, best: number) {
    const [h, p] = RESULT[sim.end!]; set($('r-head'), h); set($('r-text'), p);
    const mins = Math.floor(sim.t / 60), rows: [string, string][] = [['낳은 알', `${sim.eggs}개`], ['모은 피', `${Math.round(sim.blood)}`], ['물어 본 상대', `${sim.tasted}`], ['걸린 시간', `${mins}분 ${Math.floor(sim.t % 60)}초`], ['가장 많이 낳은 알', `${best}개`]];
    $('r-rows').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    set($('again'), sim.end === 'eggs' ? '한 번 더' : '다시 날기');
  }
}
