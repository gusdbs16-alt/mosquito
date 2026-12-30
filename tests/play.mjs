// 빌드한 게임을 설치된 Chrome으로 열어 본다. 그림은 tmp/play/에 남는다
// 부분만: node tests/play.mjs scenes | cast | bot | fps. fps 말고는 동시에 돌려도 된다. fps는 다른 작업이 없을 때 잰다
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = new URL('../tmp/play/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const part = process.argv[2], run = (n) => !part || part === n;
const server = await preview({ preview: { port: 5198 + ['scenes', 'bot', 'fps', 'cast'].indexOf(part) + 1, strictPort: false }, logLevel: 'error' }), url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = [], ok = (name, pass, info = '') => { console.log(`${pass ? '통과' : '실패'}  ${name}${info ? `  (${info})` : ''}`); if (!pass) bad.push(name); };
const open = async (query) => { const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); p.on('console', (m) => { if (m.type() === 'error' || /shader|program/i.test(m.text())) bad.push(`콘솔: ${m.text().slice(0, 600)}`); }); p.on('pageerror', (e) => bad.push(`오류: ${e.message}`)); await p.goto(url + query); await p.waitForFunction(() => window.mosquito?.frames > 5, null, { timeout: 60000 }); return p; };
const shot = (p, n) => p.screenshot({ path: `${out}${n}.png` });
try {
  if (run('scenes')) {
  const p = await open('?test&seed=1');
  console.log('GPU:', await p.evaluate(() => { const g = window.mosquito.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }));
  await shot(p, '01-title');
  await p.click('#start'); await p.waitForTimeout(700); await shot(p, '02-start');
  const pos = () => p.evaluate(() => ({ ...window.mosquito.sim.pos })), a = await pos();
  await p.keyboard.down('w'); await p.waitForTimeout(1200); await p.keyboard.up('w'); const b = await pos();
  ok('W로 앞으로 난다', a.x - b.x > 40, `${(a.x - b.x).toFixed(0)}cm`);
  await p.keyboard.down('Space'); await p.waitForTimeout(500); await p.keyboard.up('Space'); ok('Space로 올라간다', (await pos()).y - b.y > 12);
  const spots = await p.evaluate(() => window.mosquito.spots()), at = (h, z) => { const q = spots[`${h}:${z}`]; return [q.x, q.y, q.z]; }, ARM = at('human', 'arm:armL');
  // 장면마다 자리를 옮겨 그림을 남긴다
  const stage = async (name, [x, y, z], [yw, pt], o = {}) => {
    await p.waitForTimeout(80);  // 앞 장면에서 뗀 키가 처리되기를 기다린다
    await p.evaluate(([x, y, z, yw, pt, o]) => { const s = window.mosquito.sim; Object.assign(s, { mode: 'fly', on: null, strikes: [], stamina: 1 }); s.vel = { x: 0, y: 0, z: 0 }; s.pos = { x, y, z }; s.hosts.forEach((h) => { h.itch = h.alert = h.awake = 0; }); if (o.blood !== undefined) s.blood = o.blood; window.mosquito.view.third = !!o.third; window.mosquito.look(yw, pt); }, [x, y, z, yw, pt, o]);
    if (o.sense) await p.keyboard.down('q'); if (o.sit) { await p.keyboard.press('e'); await p.waitForTimeout(500); if (await p.evaluate(() => window.mosquito.sim.mode) !== 'sit') bad.push(`${name}: 앉지 못함`); await p.evaluate(([a, b]) => window.mosquito.look(a, b), [yw, o.pitch ?? -0.6]); if (o.feed) await p.keyboard.down('e'); }
    await p.waitForTimeout(o.wait ?? 700); await shot(p, name); if (o.sense) await p.keyboard.up('q'); if (o.feed && !o.hold) await p.keyboard.up('e');
  };
  await stage('03-room', [215, 215, 175], [0.95, -0.42]); await stage('04-face', [-168, 92, -104], [0.8, -0.62]); await stage('05-body', [0, 120, -60], [1.15, -0.5]); await stage('06-dog', [18, 40, 128], [-0.95, -0.42]);
  await stage('07-sense', [120, 160, 20], [1.05, -0.4], { sense: true, wait: 1600 }); await stage('08-water', [178, 92, -40], [-0.9, -0.55], { blood: 80 });
  await stage('09-arm', ARM, [1.4, -0.4], { sit: true, feed: true, wait: 1500, blood: 20 }); await stage('10-arm-third', ARM, [0.9, -0.3], { sit: true, feed: true, third: true, pitch: -0.3, wait: 1600, blood: 70 }); await stage('11-fur', at('many', 'fur'), [1.2, -0.2], { sit: true, pitch: -0.12, third: true });
  await stage('12-ear', at('many', 'petEar'), [1.4, -0.4], { sit: true, pitch: -0.35 }); await stage('17-belly', at('jjabdam', 'petBelly'), [0.4, -0.4], { sit: true, feed: true, third: true, pitch: -0.3, wait: 1500 }); await stage('18-knit', at('milk', 'knit'), [1.2, -0.3], { sit: true, pitch: -0.25 });
  for (const [i, id] of [[1, 'many'], [3, 'milk']]) {
    await stage(`19-paw-${id}`, at(id, id === 'many' ? 'fur' : 'knit'), [1.2, 0.4], { sit: true, pitch: 0.4, third: true, wait: 50 }); await p.evaluate((i) => { const h = window.mosquito.sim.hosts[i]; h.itch = 1.1; h.coolIn = 1; }, i);
    await p.waitForFunction(() => window.mosquito.sim.strikes.length > 0, null, { timeout: 5000 }).catch(() => 0); await p.waitForTimeout(330); await shot(p, `19-paw-${id}`); await p.evaluate(() => { const s = window.mosquito.sim; s.strikes.length = 0; for (const h of s.hosts) h.itch = 0; });
  }
  await stage('13-slap', ARM, [0.4, 0.4], { sit: true, pitch: 0.95, wait: 50 }); await p.evaluate(() => { const h = window.mosquito.sim.hosts[0]; h.itch = 1.1; h.coolIn = 1; }); await p.waitForTimeout(700); await shot(p, '13-slap');
  await p.waitForFunction(() => window.mosquito.sim.end !== null, null, { timeout: 5000 }); await p.waitForTimeout(1300); await shot(p, '14-dead'); ok('맞으면 결과 화면', await p.isVisible('#result'));
  await p.click('#again'); await p.waitForTimeout(500); ok('다시 시작', await p.evaluate(() => window.mosquito.state === 'play' && window.mosquito.sim.t < 3));
  await p.evaluate(() => { window.mosquito.sim.hosts[0].alert = 1.1; const s = window.mosquito.sim; s.pos = { x: -20, y: 150, z: -10 }; s.vel = { x: 0, y: 0, z: 0 }; window.mosquito.look(1.0, -0.5); }); await p.waitForTimeout(900); await shot(p, '15-awake'); await p.close();
  }
  if (run('cast')) {
  const p = await open('?test&seed=1'); await p.click('#start'); await p.waitForTimeout(400);
  // 보이는 몸의 점마다 부딪히는 몸까지의 거리를 잰다. 털 길이의 60%에 앉으므로 그만큼 빼고 본다
  const gaps = await p.evaluate(() => window.mosquito.view.hosts.pets.map((q) => { const e = q.samples(160).map(({ p, fur }) => Math.abs(window.mosquito.distance({ x: p.x, y: p.y, z: p.z }) + fur * 0.6)).sort((a, b) => a - b); return [q.id, e[Math.floor(e.length * 0.5)], e[Math.floor(e.length * 0.9)]]; }));
  for (const [id, mid, most] of gaps) ok(`${id}: 보이는 몸과 부딪히는 몸이 같다`, mid < 0.35 && most < 1.2, `가운데 ${mid.toFixed(2)}cm, 90% ${most.toFixed(2)}cm`);
  const cam = async (name, from, to, o = {}) => { await p.evaluate(([f, t, o]) => { const m = window.mosquito; m.view.free = [f, t]; m.sim.strikes.length = 0; Object.assign(m.sim, { mode: 'fly', pos: { x: 230, y: 240, z: 190 }, vel: { x: 0, y: 0, z: 0 } }); m.sim.hosts.forEach((h, i) => { h.alert = 0; h.awake = o.awake?.includes(i) ? 9 : 0; }); if (o.at) m.sim.pos = { x: o.at[0], y: o.at[1], z: o.at[2] }; }, [from, to, o]); await p.waitForTimeout(o.wait ?? 450); await shot(p, name); };
  await cam('20-human', [-95, 135, -30], [-150, 55, -130]); await cam('21-face', [-172, 100, -96], [-186, 66, -127]); await cam('22-face-side', [-150, 72, -92], [-187, 65, -126]); await cam('23-body', [-20, 130, -40], [-100, 48, -128]);
  await cam('24-many', [120, 72, -52], [141, 60, -112]); await cam('25-jjabdam', [-100, 48, 78], [-150, 20, 34]); await cam('26-milk', [8, 34, 84], [60, 18, 58]); await cam('27-hoppang', [84, 36, 150], [114, 18, 92]);
  await cam('28-dogs', [30, 60, 150], [90, 12, 72]); await cam('29-hand', [-90, 76, -62], [-112, 56, -92]); await cam('30-feet', [2, 74, -70], [-44, 54, -122]); await cam('32-toes', [4, 78, -128], [-40, 58, -120]);
  await cam('31-awake', [120, 72, -52], [141, 60, -112], { awake: [0, 1, 2, 3, 4], at: [120, 95, -60], wait: 900 }); await p.close();
  }
  if (run('bot')) {
  const g = await open('?bot&test&seed=1&speed=8'); await g.waitForFunction(() => window.mosquito.sim.end !== null, null, { timeout: 90000 }); await g.waitForTimeout(1300);
  const end = await g.evaluate(() => ({ end: window.mosquito.sim.end, eggs: window.mosquito.sim.eggs })); await shot(g, '16-win'); ok('봇이 브라우저에서 이긴다', end.end === 'eggs', `알 ${end.eggs}`); await g.close();
  }
  if (run('fps')) {
  const p = await open('?test&seed=1'); await p.click('#start'); await p.waitForTimeout(800);
  const f0 = await p.evaluate(() => [window.mosquito.frames, performance.now()]); await p.waitForTimeout(3000); const f1 = await p.evaluate(() => [window.mosquito.frames, performance.now()]);
  const fps = ((f1[0] - f0[0]) / (f1[1] - f0[1])) * 1000; ok('평균 50fps 이상', fps >= 50, `${fps.toFixed(0)}fps`); await p.close();
  // 참고: 레티나 해상도에서 피부에 붙어 있을 때 (셰이더가 가장 무거운 장면)
  const c = await browser.newContext({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 2 }), r = await c.newPage(); await r.goto(url + '?test&seed=1'); await r.waitForFunction(() => window.mosquito?.frames > 5); await r.click('#start');
  await r.evaluate(() => { const s = window.mosquito.sim; const a = window.mosquito.spots()['human:arm:armL']; s.pos = { x: a.x, y: a.y, z: a.z }; s.vel = { x: 0, y: 0, z: 0 }; }); await r.keyboard.press('e'); await r.waitForTimeout(1500);
  const n0 = await r.evaluate(() => [window.mosquito.frames, performance.now(), window.mosquito.sim.mode]); await r.waitForTimeout(3000); const n1 = await r.evaluate(() => [window.mosquito.frames, performance.now()]);
  console.log(`참고  레티나 1512x860, 피부 위(${n0[2]}): ${(((n1[0] - n0[0]) / (n1[1] - n0[1])) * 1000).toFixed(0)}fps`); await c.close();
  }
} catch (e) { bad.push(String(e)); }
ok('콘솔 오류 없음', !bad.some((x) => /^(콘솔|오류)/.test(x)));
await browser.close(); server.httpServer.close();
if (bad.length) { console.error('\n문제:\n' + [...new Set(bad)].join('\n')); process.exit(1); }
process.exit(0);
