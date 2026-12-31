import { C, ZONES } from '../core/config';
import { GameMap, MAPS, MAP_IDS, MapId } from '../core/maps';
import type { HappenId, Happening } from '../core/night';
import type { Kin, KinNote } from '../core/flock';
import { Life, broodAt, grownFrom } from '../core/life';
import type { End, HostState, Sim } from '../core/sim';
import { probe } from '../core/world';

const $ = (id: string) => document.getElementById(id)!;
const set = (e: HTMLElement, s: string) => { if (e.textContent !== s) e.textContent = s; };
const key = (k: string, s: string) => `<kbd>${k}</kbd>${s}`;

const RESULT: Record<End, [string, string]> = {
  eggs: ['알을 낳았다', '피가 알이 되는 사흘을 쉬고, @의 물 위에 알을 띄웠습니다. 몸이 다시 가벼워졌습니다.'],
  human: ['손바닥에 맞았다', '손이 다가오면 Space로 바로 날아오르세요. 가려움이 차기 전에 빠는 것을 멈추면 손이 오지 않습니다.'],
  many: ['매니의 냥펀치', '매니는 잠귀가 밝고 앞발이 빠릅니다. 짧게 끊어 빨고, 뒤척이면 멀리 떨어지세요.'],
  jjabdam: ['짭담이의 앞발에 눌렸다', '짭담이는 깊이 자지만 가려우면 배를 긁습니다. 앞발이 들리면 바로 날아오르세요.'],
  milk: ['우유의 앞발에 맞았다', '옷과 털이 덮지 않은 코와 앞발을 노리고, 가려워하면 잠시 떼세요.'],
  hoppang: ['호빵이의 앞발에 맞았다', '짧게 깎은 등은 코보다 오래 빨 수 있습니다. 가려워하면 잠시 떼세요.'],
  spider: ['거미의 저녁거리', '거미줄에 걸리면 W, A, S, D로 버둥거려 빠져나오세요. 거미는 5초 뒤에 옵니다.'],
  frog: ['개구리가 삼켰다', '개구리는 움직이는 것만 봅니다. 돌확 옆에서는 빨리 지나가거나 어디든 앉아 가만히 있으세요.'],
  zap: ['포충등에 닿았다', '푸른빛에 끌리기 시작하면 Shift를 누르고 반대쪽으로 날아가세요. 배가 무거울수록 벗어나기 어렵습니다.'],
  dawn: ['날이 밝았다', '이 밤에는 알을 낳지 못했습니다. 어두운 구석에서 낮을 보내고 다음 밤에 다시 날 수 있습니다.'],
};

/** [왼쪽 위에 남는 짧은 이름, 시작할 때 나오는 말]. ~는 동물 이름, ^는 '매니가' */
const NIGHT: Record<HappenId, [string, string]> = {
  snore: ['코 고는 소리', '사람이 코를 곱니다. 지금은 날개 소리를 잘 듣지 못합니다'],
  turn: ['뒤척이는 사람', '사람이 뒤척입니다. 물린 자리를 긁을지도 모릅니다'],
  phone: ['울리는 전화', '전화가 울립니다. 손이 @로 올 테니 떨어지세요'],
  gust: ['돌풍', '돌풍이 들이칩니다. 어디든 앉아서 버티세요'],
  storm: ['비와 천둥', '비가 쏟아집니다. 날개 소리는 묻히지만 천둥에 동물들이 놀랍니다'],
  car: ['자동차 불빛', '자동차 불빛이 지나갑니다. 빛에 들어가면 매니가 봅니다'],
  coil: ['모기향', '모기향이 켜졌습니다. @ 둘레의 연기 속에서는 힘이 빠집니다'],
  chorus: ['개구리 합창', '개구리들이 한꺼번에 웁니다. 지금은 아무도 날개 소리를 듣지 못합니다'],
  stroll: ['걸어 다니는 ~', '^ 일어났습니다. 위에 앉으면 타고 다닐 수 있습니다'],
  dream: ['꿈꾸는 ~', '^ 꿈을 꿉니다. 곧 버둥거리니 떨어지세요'],
};
/** 받침이 없거나 ㄹ이면 '로', 아니면 '으로' */
const toward = (w: string) => { const c = (w.charCodeAt(w.length - 1) - 0xac00) % 28; return `${w}${c === 0 || c === 8 ? '로' : '으로'}`; };
const named = (s: string, h: Happening, sim: Sim) => { const d = sim.hosts.find((q) => q.def.id === h.pet)?.def; return s.replace('@로', toward(sim.map.tableName)).replace('@', sim.map.tableName).replace('~', d?.name ?? '').replace('^', d?.subject ?? ''); };
const label = (h: HostState | undefined, z: string) => (h && h.def.id !== 'human' ? `${h.def.name}의 ${z}` : z);
export class Hud {
  constructor(sim: Sim) { $('hosts').innerHTML = sim.hosts.map((h, i) => `<div class="host" id="host${i}"><b>${h.def.name}</b><span></span><div><i></i></div></div>`).join(''); }
  private note = 0;
  update(sim: Sim, dt: number, sensing: boolean) {
    const m = ((sim.dusk ? 1200 : 1560) + Math.floor((sim.t / C.round) * (sim.dusk ? 570 : 210))) % 1440;
    set($('clock'), `${m < 720 ? '오전' : '오후'} ${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`);
    set($('goal'), !sim.mated ? '수컷 무리 속을 날며 짝을 만나세요' : sim.canLay ? `${sim.map.waterName}에 알을 낳으세요` : '피를 60까지 모으세요');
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
    const T = sim.trap, tongue = !!T.tongue && !T.tongue.done; if (tongue) document.body.classList.add('danger');
    const p = $('prompt'), html = T.stuck ? `${key('W A S D', '버둥거리세요')} ${Math.round((1 - T.level) * 100)}%` : tongue ? key('이동', '혀를 피하세요') : danger ? key('Space', '피하세요') : T.def?.kind === 'zapper' && T.level > 0.12 ? key('Shift', '포충등에 끌려갑니다. 반대로 날아가세요') : this.prompt(sim, on);
    if (p.innerHTML !== html) p.innerHTML = html;
    this.note -= dt; $('note').classList.toggle('on', this.note > 0);
  }
  private prompt(sim: Sim, on?: HostState): string {
    if (!sim.mated && sim.flock.courting > 0) return `수컷의 날개 소리에 맞춰 나는 중 ${Math.floor(Math.min(1, sim.flock.courting) * 100)}%`;
    if (sim.mode === 'fly') { const h = probe(sim.pos); if (h.d > C.landReach || h.look === 'air') return ''; const z = h.zone && ZONES[h.zone]; return key('클릭', z ? `${label(sim.hosts.find((q) => q.def === h.host), z.name)}에 앉기` : h.look === 'water' ? '물 위에 앉기' : '앉기'); }
    if (sim.on?.look === 'water') return sim.canLay ? (sim.laying > 0 ? `알을 낳는 중 ${Math.floor((sim.laying / C.layTime) * 100)}%` : key('누르고 있기', '알 낳기')) : !sim.mated ? '짝을 만나야 알을 낳을 수 있습니다' : '알을 낳기에는 피가 모자랍니다';
    const z = sim.on?.zone && ZONES[sim.on.zone];
    if (!on || !z) return key('Space', '날아오르기');
    if (z.flow === 0) return `${label(on, z.name)} 위에서는 피부에 닿지 않습니다`;
    if (on.left <= 0) return `더 나오지 않습니다. 다른 상대를 찾으세요`;
    if (sim.blood >= C.maxBlood) return '배가 가득 찼습니다';
    if (sim.feeding) return on.itch > 0.7 ? '가려워합니다. 잠시 떼세요' : '';
    return on.itch > 0.35 ? '가라앉기를 기다리세요' : key('누르고 있기', `${label(on, z.name)}에서 빨기`);
  }
  /** 시작 화면의 맵 고르기 */
  picker(now: MapId, best: (m: MapId) => number, pick: (m: MapId) => void, saved: Life | null) {
    $('carry').hidden = $('saved').hidden = !saved; $('start').classList.toggle('plain', !!saved); set($('start'), saved ? '처음부터' : '날아오르기'); if (saved) set($('saved'), `${where(saved)}, ${MAPS[saved.map].name}에서 이어집니다.`);
    set($('story'), '해 뜨기 전에 피를 모아 알을 낳고, 대를 이으세요.');
    const told = (m: GameMap) => { const b = best(m.id); $('intro').innerHTML = `${m.intro}<b>${b ? `가장 많이 낳은 알 ${b}개` : '아직 알을 낳지 못했습니다'}</b>`; };
    radios('maps', now, (id) => { told(MAPS[id]); pick(id); }); told(MAPS[now]);
  }
  /** 몇 대, 몇 번째 밤인지와 밤이 시작될 때의 말 */
  begin(l: Life, sim: Sim) {
    set($('life'), where(l)); const b = sim.brood, W = sim.map.waterOn;
    this.say(!sim.mated ? '물 위에서 어른이 되었습니다. 해 질 무렵, 수컷들이 모여 춤추는 곳을 찾으세요' : b.adults > 1 ? '먼저 낳은 알에서 자란 딸들이 함께 납니다' : b.pupae ? `${W}의 장구벌레가 번데기가 되었습니다. 곧 어른이 됩니다` : b.larvae ? `${W}에 장구벌레가 자라고 있습니다. 들여다보세요` : l.night > 1 && b.rafts ? '방금 낳은 알이 물 위에 떠 있습니다. 이제 다시 피를 찾으세요' : 'Q를 누르면 숨과 체온, 가려진 모기까지 느껴집니다', 6);
  }
  private quiet = 0;
  /** 다른 모기에게 생긴 일. 자주 있는 일은 가끔만 말한다 */
  kin(note: KinNote, sim: Sim, k?: Kin, h?: HostState) {
    const who = k ? `${k.kind === 'daughter' ? '딸 ' : ''}${k.name}` : '';
    if (note === 'mated') this.say('짝을 만났습니다. 평생 한 번이면 됩니다. 이제 피를 찾으세요', 5);
    if (note === 'chased') this.say(`${h!.def.subject} ${who}를 쫓습니다. 그동안은 당신을 때리지 못합니다`); if (note === 'dead') this.say(h!.def.id === 'human' ? `${who}가 손바닥에 맞았습니다` : `${who}가 ${h!.def.name}의 앞발에 맞았습니다`);
    if (note === 'raft') this.say(`${who}가 ${sim.map.waterOn}에 알을 낳았습니다`); if (note === 'bite' && this.note <= 0 && sim.t > this.quiet) { this.quiet = sim.t + 25; this.say(`${who}가 ${label(h, ZONES[k!.zone!].name)}에 앉았습니다`); }
  }
  say(s: string, long = 3.6) { set($('note'), s); this.note = long; }
  happen(h: Happening, sim: Sim) { this.say(named(NIGHT[h.id][1], h, sim), 5); }
  show(id: 'title' | 'pause' | 'result' | null) { for (const x of ['title', 'pause', 'result']) $(x).hidden = x !== id; document.body.classList.toggle('play', id === null); if (id !== 'result') document.body.classList.remove('dead'); }
  /** next: 이어질 밤이나 대를 이을 딸. pick: 다음 밤에 갈 곳을 고른다 */
  result(sim: Sim, best: number, l: Life, next: Life | null, old: boolean, pick: (m: MapId) => void) {
    const [h, p] = RESULT[sim.end!], child = !!next && next.gen > l.gen, eggs = sim.end === 'eggs', on = sim.map.waterOn;
    set($('r-head'), old ? '한 생애를 마쳤다' : h);
    let text = old ? `스무 날 남짓, ${l.night}번의 밤을 날았습니다.` : p.replace('@', on); if (eggs && !old) { const n = grownFrom({ map: sim.map.id, day: 0, eggs: sim.eggs }); text += ` ${sim.map.nursery.why}. 열흘 뒤 ${n}마리쯤 날아오릅니다.`; }
    if (child) text += ` ${MAPS[next.map].waterOn}에서 자란 딸이 대를 잇습니다.`; else if (!next) text += old || l.clutches.length ? ' 어른이 된 자손이 없어 대가 끊겼습니다.' : ''; set($('r-text'), text);
    const mins = Math.floor(sim.t / 60), b = next ? broodAt(next, sim.map.id) : null, kids = b ? [b.rafts && `알 더미 ${b.rafts}개`, b.larvae && `장구벌레 ${b.larvae}마리`, b.pupae && `번데기 ${b.pupae}마리`, b.adults && `어른 ${b.adults}마리`].filter(Boolean).join(', ') : '';
    const rows: [string, string][] = [['지금', `${where(l)}, ${sim.map.name}`], ['이 밤에 낳은 알', `${sim.eggs}개`], ['집안이 낳은 알', `${l.line + sim.eggs}개`], ...(kids ? [[`${on}의 자손`, kids] as [string, string]] : []), ['물어 본 상대', `${sim.tasted}`], ['걸린 시간', `${mins}분 ${Math.floor(sim.t % 60)}초`], ['이곳의 최고 기록', `알 ${best}개`]];
    $('r-rows').innerHTML = rows.map(([a, c]) => `<dt>${a}</dt><dd>${c}</dd>`).join('');
    const go = !!next && !child; $('r-where').hidden = $('r-maps').hidden = !go; if (go) radios('r-maps', next.map, pick);
    set($('again'), child ? '딸로 이어 날기' : next ? '다음 밤으로' : '처음부터 날기'); set($('elsewhere'), next ? '그만하기' : '다른 곳으로');
  }
}
const NTH = ['첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
export const where = (l: Life) => `${l.gen}대, ${NTH[l.night - 1] ?? l.night} 번째 밤`;
function radios(box: string, now: MapId, pick: (m: MapId) => void) {
  for (const e of [...$(box).querySelectorAll('label')]) e.remove();
  for (const id of MAP_IDS) { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'radio'; i.name = box; i.value = id; i.checked = id === now; i.onchange = () => pick(id); l.append(i, MAPS[id].name); $(box).append(l); }
}
