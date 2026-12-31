// 물린 자리. 침이 들어간 곳은 모기가 떠난 뒤에도 한동안 더 부어오른다. 몸에 붙어 있어 몸이 움직이면 따라간다
import { C, HostId } from './config';
import type { Group } from './hosts';
import { Pin, pin, pinned } from './stage';
import { V3, add, dist } from './vec';

export interface Welt { host: HostId; group: string; pin: Pin; /** 여기서 빨린 피 */ dose: number; /** 부은 정도 0~1 */ size: number; mine: boolean }

export class Welts {
  all: Welt[] = [];
  /** 빨기 시작한 자리. 이미 부은 곳을 또 물면 그 자국이 커진다. pos는 앉은 모기의 자리 */
  open(host: HostId, g: Group, pos: V3, up: V3, mine: boolean): Welt {
    const p = add(pos, up, -C.sitHeight), old = this.all.find((w) => w.host === host && w.group === g.id && dist(pinned(w.pin).p, p) < C.weltR); if (old) { old.mine ||= mine; return old; }
    if (this.all.length >= C.welts) { const i = this.all.findIndex((w) => !w.mine); this.all.splice(Math.max(0, i), 1); }
    const w: Welt = { host, group: g.id, pin: pin(g, p, up), dose: 0, size: 0.12, mine }; this.all.push(w); return w;
  }
  step(dt: number) { for (const w of this.all) w.size += (goalOf(w) - w.size) * Math.min(1, dt / C.weltTime); }
}
/** 다 부었을 때의 크기. 많이 빨릴수록 크다 */
export const goalOf = (w: Welt) => Math.min(1, 0.45 + (0.55 * w.dose) / C.weltDose);
/** 솟은 살의 반지름과, 가운데에서 d만큼 떨어진 곳의 높이. 화면의 셰이더(render/welts.ts)도 같은 식이다 */
export const coreOf = (size: number) => C.weltR * (0.4 + 0.6 * size);
export const heightAt = (size: number, d: number) => { const x = Math.min(1, d / coreOf(size)); return C.weltH * size * (1 - x * x) ** 2; };
