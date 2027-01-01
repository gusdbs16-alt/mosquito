// 빌드한 게임을 설치된 Chrome으로 열어 본다. 그림은 tmp/play/에 남는다
// 부분만: node tests/play.mjs scenes | cast | maps | bot | night | life | bites | welts | move | fps. fps 말고는 동시에 돌려도 된다. fps는 다른 작업이 없을 때 잰다
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const out = new URL('../tmp/play/', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const part = process.argv[2], run = (n) => !part || part === n;
const server = await preview({ preview: { port: 5198 + ['scenes', 'bot', 'fps', 'cast', 'night', 'maps', 'life', 'bites', 'welts', 'move'].indexOf(part) + 1, strictPort: false }, logLevel: 'error' }), url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const bad = [], ok = (name, pass, info = '') => { console.log(`${pass ? '통과' : '실패'}  ${name}${info ? `  (${info})` : ''}`); if (!pass) bad.push(name); };
// 시험이 이 컴퓨터를 쓰는 사람의 진짜 마우스를 잠그지 않게 한다
const noLock = () => { Element.prototype.requestPointerLock = () => Promise.resolve(); };
const open = async (query) => { const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); p.on('console', (m) => { if (m.type() === 'error' || /shader|program/i.test(m.text())) bad.push(`콘솔: ${m.text().slice(0, 600)}`); }); p.on('pageerror', (e) => bad.push(`오류: ${e.message}`)); 
  // 불러오기가 느린 컴퓨터처럼 첫 프레임의 시각을 1.5초 앞당긴다. 예전에는 번개가 커져 화면이 하얘졌다
  await p.addInitScript(noLock); await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let n = 0; window.requestAnimationFrame = (f) => raf((t) => f(n++ ? t : t - 1500)); });
  await p.goto(url + query, { timeout: 90000 }); await p.waitForFunction(() => window.mosquito?.frames > 5, null, { timeout: 60000 }); const [glow, least] = await p.evaluate(() => [window.mosquito.view.glow, window.mosquito.least]); ok('처음 열렸을 때 어두운 밤이다', glow < 4.6, `달빛 ${glow.toFixed(1)}, 가장 짧은 프레임 ${least.toFixed(0)}ms`); return p; };
const shot = (p, n) => p.screenshot({ path: `${out}${n}.png` });
// 보이는 몸의 점마다 부딪히는 몸까지의 거리를 잰다. 털 길이의 60%에 앉으므로 그만큼 빼고 본다
const same = async (p, id, when) => { const [mid, most] = await p.evaluate((id) => { const m = window.mosquito, q = m.view.hosts.pets.find((x) => x.id === id), e = (q ? q.samples(160) : m.view.hosts.human.samples(400).map((p) => ({ p, fur: 0 }))).map(({ p, fur }) => Math.abs(m.distance({ x: p.x, y: p.y, z: p.z }) + fur * 0.6)).sort((a, b) => a - b); return [e[Math.floor(e.length * 0.5)], e[Math.floor(e.length * 0.9)]]; }, id); ok(`${id} ${when}: 보이는 몸과 부딪히는 몸이 같다`, mid < 0.35 && most < 1.2, `가운데 ${mid.toFixed(2)}cm, 90% ${most.toFixed(2)}cm`); };
try {
  if (run('scenes')) {
  const p = await open('?test&calm&seed=1');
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
    // 앞발이 거의 닿은 순간에 시간을 멈추고 찍는다. 느린 컴퓨터에서는 찍는 사이에 맞아 버린다
    await p.waitForFunction(() => { const s = window.mosquito.sim, k = s.strikes[0]; if (s.end) return true; if (!k || k.t < k.warn * 0.72) return false; s.step = () => {}; return true; }, null, { timeout: 5000 }).catch(() => 0); await p.waitForTimeout(80); await shot(p, `19-paw-${id}`);
    ok(`${id}: 앞발이 다가오는 것이 보인다`, await p.evaluate(() => { const s = window.mosquito.sim, seen = s.strikes.length > 0 && !s.end; delete s.step; s.strikes.length = 0; for (const h of s.hosts) h.itch = 0; return seen; }));
  }
  await stage('13-slap', ARM, [0.4, 0.4], { sit: true, pitch: 0.95, wait: 50 }); await p.evaluate(() => { const h = window.mosquito.sim.hosts[0]; h.itch = 1.1; h.coolIn = 1; }); await p.waitForTimeout(700); await shot(p, '13-slap');
  await p.waitForFunction(() => window.mosquito.sim.end !== null, null, { timeout: 5000 }); await p.waitForTimeout(1300); await shot(p, '14-dead'); ok('맞으면 결과 화면', await p.isVisible('#result'));
  await p.click('#again'); await p.waitForTimeout(500); ok('다시 시작', await p.evaluate(() => window.mosquito.state === 'play' && window.mosquito.sim.t < 3));
  await p.evaluate(() => { window.mosquito.sim.hosts[0].alert = 1.1; const s = window.mosquito.sim; s.pos = { x: -20, y: 150, z: -10 }; s.vel = { x: 0, y: 0, z: 0 }; window.mosquito.look(1.0, -0.5); }); await p.waitForTimeout(900); await shot(p, '15-awake'); await p.close();
  }
  if (run('cast')) {
  const p = await open('?test&calm&seed=1'); await p.click('#start'); await p.waitForTimeout(400);
  for (const id of ['human', 'many', 'jjabdam', 'milk', 'hoppang']) await same(p, id, '누워 있을 때');
  const cam = async (name, from, to, o = {}) => { await p.evaluate(([f, t, o]) => { const m = window.mosquito; m.view.free = [f, t]; m.sim.strikes.length = 0; Object.assign(m.sim, { mode: 'fly', pos: { x: 230, y: 240, z: 190 }, vel: { x: 0, y: 0, z: 0 } }); m.sim.hosts.forEach((h, i) => { h.alert = 0; h.awake = o.awake?.includes(i) ? 9 : 0; }); if (o.at) m.sim.pos = { x: o.at[0], y: o.at[1], z: o.at[2] }; }, [from, to, o]); await p.waitForTimeout(o.wait ?? 450); await shot(p, name); };
  await cam('20-human', [-95, 135, -30], [-150, 55, -130]); await cam('21-face', [-172, 100, -96], [-186, 66, -127]); await cam('22-face-side', [-150, 72, -92], [-187, 65, -126]); await cam('23-body', [-20, 130, -40], [-100, 48, -128]);
  await cam('24-many', [120, 72, -52], [141, 60, -112]); await cam('25-jjabdam', [-95, 45, 62], [-150, 14, 34]); await cam('26-milk', [8, 34, 84], [60, 18, 58]); await cam('27-hoppang', [84, 36, 150], [114, 18, 92]);
  await cam('28-dogs', [30, 60, 150], [90, 12, 72]); await cam('29-hand', [-90, 76, -62], [-112, 56, -92]); await cam('30-feet', [2, 74, -70], [-44, 54, -122]); await cam('32-toes', [4, 78, -128], [-40, 58, -120]);
  await cam('31-awake', [120, 72, -52], [141, 60, -112], { awake: [0, 1, 2, 3, 4], at: [120, 95, -60], wait: 900 }); await p.close();
  }
  if (run('night')) {
  const p = await open('?test&calm&seed=1'); await p.click('#start'); await p.waitForTimeout(300);
  // 이벤트를 하나씩 일으키고 가장 잘 보이는 때에 찍는다
  const happen = async (name, id, pet, wait, from, to, pos = [-100, 250, 100]) => {
    await p.evaluate(([id, pet, f, t, pos]) => { const m = window.mosquito, s = m.sim; s.strikes.length = 0; s.night.now.length = 0; s.hosts.forEach((h) => { h.alert = h.awake = h.itch = 0; }); Object.assign(s, { mode: 'fly', on: null, pos: { x: pos[0], y: pos[1], z: pos[2] }, vel: { x: 0, y: 0, z: 0 } }); m.view.free = f && [f, t]; s.night.begin(s, id, pet ?? undefined); }, [id, pet, from, to, pos]);
    await p.waitForFunction((w) => !window.mosquito.sim.night.now.length || window.mosquito.sim.night.now[0].t >= w, wait, { timeout: 30000 }); await shot(p, name);
  };
  await happen('40-snore', 'snore', null, 3.4, [-160, 92, -92], [-184, 66, -127]); await happen('41-turn', 'turn', null, 2.7, [-95, 125, -40], [-150, 60, -125]); await happen('42-phone', 'phone', null, 4.3, [-110, 110, 10], [-195, 60, -75]);
  await happen('43-gust', 'gust', null, 2.4, [60, 140, 0], [239, 150, -110]); await happen('44-storm', 'storm', null, 2.62, [20, 150, -20], [239, 140, -110]); await p.evaluate(() => { const v = window.mosquito.view; v.hold = 1; }); await p.waitForTimeout(60); await shot(p, '44-storm'); await p.evaluate(() => { window.mosquito.view.hold = 0; }); await happen('45-car', 'car', null, 2.6, [60, 130, 40], [-239, 120, 0]); await happen('46-coil', 'coil', null, 8, [-90, 110, 40], [-220, 70, -50]);
  await happen('51-dream', 'dream', 'jjabdam', 1.9, [-95, 45, 62], [-150, 14, 34]); await same(p, 'jjabdam', '꿈꿀 때');
  await happen('47-walk-many', 'stroll', 'many', 4.4, [100, 34, 40], [100, 16, -45]); await same(p, 'many', '걸을 때');
  await p.waitForFunction(() => !window.mosquito.sim.night.now.length, null, { timeout: 30000 }); await p.evaluate(() => { window.mosquito.view.free = [[60, 50, 20], [10, 14, -26]]; }); await p.waitForTimeout(400); await shot(p, '48-many-floor');
  await happen('49-walk-milk', 'stroll', 'milk', 4.6, [-20, 40, 130], [-10, 16, 45]); await same(p, 'milk', '걸을 때'); await p.waitForFunction(() => !window.mosquito.sim.night.now.length, null, { timeout: 30000 });
  await happen('50-walk-hoppang', 'stroll', 'hoppang', 3.4, [40, 40, 70], [80, 14, 130]); await same(p, 'hoppang', '걸을 때'); await p.waitForFunction(() => !window.mosquito.sim.night.now.length, null, { timeout: 30000 });
  await p.close();
  }
  if (run('maps')) {
  // 시작 화면에서 고르고, 위험에 당하고, 결과 화면에서 다른 곳으로 간다
  const p = await open('?test&calm&seed=1'), sim = (f, ...a) => p.evaluate(`(${f})(window.mosquito.sim, ...${JSON.stringify(a)})`);
  const put = (at) => sim((s, [x, y, z]) => { Object.assign(s, { mode: 'fly', on: null, pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 } }); }, at), until = (f, ms = 9000) => p.waitForFunction(`(${f})(window.mosquito.sim)`, null, { timeout: ms });
  const free = (from, to) => p.evaluate(([f, t]) => { window.mosquito.view.free = f && [f, t]; }, [from, to]);
  const V = { bedroom: [[215, 200, 180], [-60, 40, -60]], living: [[250, 190, 40], [-60, 40, 0]], yard: [[250, 210, 220], [-20, 40, 0]], camp: [[180, 170, 210], [0, 40, 0]] };
  for (const [i, [map, name]] of [['bedroom', '침실'], ['living', '거실'], ['yard', '한옥 마당'], ['camp', '캠핑장']].entries()) {
    await p.click(`#maps label:has-text("${name}")`); await p.waitForTimeout(500); ok(`${name}: 시작 화면에서 고른다`, await sim((s, m) => s.map.id === m, map)); await shot(p, `6${i}-${map}-title`);
    await p.click('#start'); await free(...V[map]); await p.waitForTimeout(700); await shot(p, `6${i}-${map}`); for (const id of ['human', 'many', 'jjabdam', 'milk', 'hoppang']) await same(p, id, `${name}에서`);
    const T = await sim((s) => s.map.trap); let end = 'human';
    if (map === 'living') {
      await free([T.at.x + 14, T.at.y + 6, T.at.z - 34], [T.at.x, T.at.y, T.at.z]); await put([T.at.x + 6, T.at.y - 6, T.at.z]); await until((s) => s.trap.stuck); await p.waitForTimeout(600); await shot(p, '65-web');
      await p.keyboard.down('d'); await until((s) => !s.trap.stuck).catch(() => 0); await p.keyboard.up('d'); ok('거미줄: 버둥거리면 풀린다', await sim((s) => !s.trap.stuck && !s.end)); await p.waitForTimeout(1700); await put([T.at.x + 6, T.at.y - 6, T.at.z]); end = 'spider';
    } else if (map === 'yard') {
      await free([T.at.x + 24, T.at.y + 20, T.at.z + 34], [T.at.x - 8, T.at.y + 4, T.at.z]); await put([T.at.x - 22, T.at.y + 14, T.at.z]); await until((s) => s.trap.tongue && s.trap.tongue.t > 0.72); await shot(p, '66-frog'); end = 'frog';
    } else if (map === 'camp') {
      await free([T.at.x - 60, T.at.y + 6, T.at.z + 50], [T.at.x, T.at.y, T.at.z]); await put([T.at.x - 55, T.at.y, T.at.z]); await p.waitForTimeout(300); await shot(p, '67-zapper'); end = 'zap';
    } else await sim((s) => s.finish('human'));
    await until((s) => s.end).catch(() => 0); ok(`${name}: 위험에 당하면 끝난다`, await sim((s) => s.end) === end, await sim((s) => s.end));
    await p.waitForSelector('#elsewhere', { state: 'visible' }); await p.waitForTimeout(300); if (map === 'yard') await shot(p, '68-result'); await free(null); await p.click('#elsewhere'); await p.waitForTimeout(200);
  }
  await p.reload(); await p.waitForFunction(() => window.mosquito?.frames > 5); ok('다시 열면 고른 맵이 남아 있다', await sim((s) => s.map.id === 'camp'));
  const again = await p.evaluate(() => { const q = document.querySelector('#title'); return q.scrollHeight <= q.clientHeight + 1; }); ok('시작 화면이 넘치지 않는다', again); await p.close();
  }
  if (run('life')) {
  // 알을 낳은 뒤의 밤, 물속의 자손, 딸로 이어 날기, 다른 모기와 수컷 무리
  const p = await open('?test&seed=1&map=yard'), sim = (f, ...a) => p.evaluate(`(${f})(window.mosquito.sim, ...${JSON.stringify(a)})`), text = (id) => p.textContent(id);
  const put = (at) => sim((s, [x, y, z]) => { Object.assign(s, { mode: 'fly', on: null, pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 } }); s.night.next = 1e9; s.trap.tongue = null; }, at), free = (from, to) => p.evaluate(([f, t]) => { window.mosquito.view.free = f && [f, t]; }, [from, to]);
  const lay = async () => { const W = await sim((s) => s.map.water); await sim((s) => { s.blood = 95; }); await free(null); await put([W.x - 6, W.y + 3, W.z - 4]); await p.waitForTimeout(150); await p.keyboard.press('e'); await p.waitForFunction(() => window.mosquito.sim.mode === 'sit', null, { timeout: 4000 }); await p.keyboard.down('e'); };
  // 감각을 켜지 않고도 다른 모기의 모습이 보이는가. 시각을 멈추고 이름표를 뺀 다음, 모기가 있을 때와 없을 때를 견준다
  let nth = 0;
  const seen = async () => {
    await shot(p, 'D0-start'); ok('밤이 시작되면 다른 모기가 화면 안에 보인다', await p.evaluate(() => { const m = window.mosquito, c = m.view.camera; return m.sim.flock.all.filter((k) => { const q = c.position.clone().set(k.pos.x, k.pos.y, k.pos.z).project(c); return Math.abs(q.x) < 0.95 && Math.abs(q.y) < 0.95 && q.z < 1; }).length; }) >= 2);
    const count = async (at, up, mode, eye, host) => { const grab = async (on) => { await p.evaluate(([on, at, up, mode, eye, host]) => { const m = window.mosquito, s = m.sim, f = m.view.flock; s.step = () => {}; s.flock.males = 0; s.flock.all.forEach((k, i) => { Object.assign(k, { mode, load: 0.4, up: { x: up[0], y: up[1], z: up[2] }, host: host === null ? null : s.hosts[host], pos: i ? { x: 0, y: -900, z: 0 } : { x: at[0], y: at[1], z: at[2] } }); }); for (const k of f.kin) k.tag.material.colorWrite = false; f.root.visible = on; m.view.free = [eye, at]; }, [on, at, up, mode, eye, host]); await p.waitForTimeout(160); return (await p.screenshot({ clip: { x: 540, y: 260, width: 200, height: 200 } })).toString('base64'); }; const a = await grab(true); if (process.env.SEEN) await p.screenshot({ path: `tmp/film/seen-${++nth}.png` }); const b = await grab(false);
      return p.evaluate(async ([a, b]) => { const [x, y] = await Promise.all([a, b].map(async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 200; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, 200, 200).data; })); let n = 0; for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2]) > 60) n++; return n; }, [a, b]); };
    for (const map of ['bedroom', 'living', 'yard', 'camp']) { // 시작 자리에서 바라보는 쪽으로 2m, 그리고 시작 자리 쪽 2m에서 45도 넘게 내려다본 팔 위
      await p.evaluate((map) => { const m = window.mosquito; m.begin(m.newLife(map)); }, map); await p.waitForTimeout(500);
      const [S, yaw] = await sim((s) => [s.map.spawn, s.map.yaw]), q = await p.evaluate(() => window.mosquito.spot('human:arm:armL')), skin = [q[0], q[1] - 0.75, q[2]], eye = [S.x, S.y, S.z], far = [S.x - Math.sin(yaw) * 200, S.y, S.z - Math.cos(yaw) * 200], r = eye.map((e, i) => (i === 1 ? Math.max(e - skin[1], Math.hypot(S.x - skin[0], S.z - skin[2])) : e - skin[i])), l = Math.hypot(...r), from = skin.map((e, i) => e + (r[i] / l) * 200);
      const fly = await count(far, [0, 1, 0], 'fly', eye, null), sit = await count(skin, [0, 1, 0], 'sit', from, 0), hid = await count([skin[0], skin[1] - 34, skin[2]], [0, 1, 0], 'fly', [skin[0] + 60, skin[1] + 180, skin[2] + 60], null);
      ok(`${map}: 2m 떨어진 다른 모기가 보인다`, fly > 90 && sit > 90, `나는 모기 ${fly}점, 앉은 모기 ${sit}점`); ok(`${map}: 가려진 모기는 비쳐 보이지 않는다`, hid < 12, `${hid}점`);
    }
    await p.evaluate(() => { const m = window.mosquito; delete m.sim.step; m.view.free = null; m.view.flock.root.visible = true; m.begin(m.newLife('yard')); }); await p.waitForTimeout(300);
  };
  await p.click('#start'); await p.waitForTimeout(500); ok('다른 모기가 함께 난다', await sim((s) => s.flock.all.length) >= 3); ok('첫 밤이라고 알려 준다', /1대, 첫 번째 밤/.test(await text('#life')), await text('#life'));
  await seen();
  await lay(); await p.waitForTimeout(1500); await p.evaluate(() => { window.mosquito.look(0.4, -0.75); }); await p.waitForTimeout(600); await shot(p, '70-laying'); await p.waitForFunction(() => window.mosquito.sim.end, null, { timeout: 15000 }); await p.keyboard.up('e'); await p.waitForSelector('#again', { state: 'visible' }); await p.waitForTimeout(400); await shot(p, '71-result-eggs');
  ok('알을 낳으면 다음 밤이 있다', await sim((s) => s.end) === 'eggs' && /다음 밤/.test(await text('#again'))); const day = await p.evaluate(() => window.mosquito.life.day);
  await p.click('#again'); await p.waitForTimeout(900); await shot(p, '72-next-night');
  ok('사흘 뒤 밤, 물 위에서 배가 빈 채로 이어진다', await p.evaluate((d) => { const m = window.mosquito, W = m.sim.map.water; return m.life.night === 2 && m.life.day === d + 3 && m.sim.blood === 0 && Math.abs(m.sim.pos.y - W.y) < 6 && m.sim.brood.rafts === 1; }, day));
  const W = await sim((s) => s.map.water), over = [[W.x - 3, W.y + 13, W.z + 13], [W.x - 5, W.y, W.z - 1]], begin = (o) => p.evaluate((o) => { const m = window.mosquito; m.begin({ ...m.newLife(o.map ?? 'yard'), ...o }); }, o);
  await put([W.x + 60, W.y + 80, W.z + 40]); await free([W.x - 2.6, W.y + 1.5, W.z - 7.6], [W.x - 3.4, W.y, W.z - 9.2]); await p.waitForTimeout(500); await shot(p, '73-raft');
  for (const [name, ago, n, kind] of [['74-larvae', 5, 300, 'larvae'], ['75-pupae', 9, 300, 'pupae']]) { await begin({ day: 14, night: 4, eggs: n, line: n, clutches: [{ map: 'yard', day: 14 - ago, eggs: n }] }); await put([W.x + 60, W.y + 80, W.z + 40]); await free(...over); await p.waitForTimeout(700); await shot(p, name); await free([W.x - 5, W.y + 5, W.z + 5], [W.x - 5, W.y, W.z + 1]); await p.waitForTimeout(300); await shot(p, `${name}-near`); ok(`${kind}: 낳은 알이 물에서 자란다`, await sim((s, k) => s.brood[k], kind) > 5, `${await sim((s, k) => s.brood[k], kind)}마리`); }
  // 물가의 다른 맵에서도 물 위에 제대로 놓인다
  for (const map of ['bedroom', 'living', 'camp']) { await begin({ map, day: 14, night: 4, clutches: [{ map, day: 13, eggs: 200 }, { map, day: 8, eggs: 300 }, { map, day: 5, eggs: 300 }] }); const w = await sim((s) => s.map.water); await put([w.x, w.y + 70, w.z]); await free([w.x - 3, w.y + 15, w.z + 15], [w.x - 5, w.y, w.z - 1]); await p.waitForTimeout(700); await shot(p, `76-water-${map}`); }
  // 다른 모기: 나는 모습, 피 빠는 모습, 손에 맞은 모습
  await begin({ day: 14, night: 5, map: 'bedroom', clutches: [{ map: 'bedroom', day: 2, eggs: 300 }] }); ok('자란 딸이 함께 난다', await sim((s) => s.flock.all.some((k) => k.kind === 'daughter')));
  await put([200, 220, 180]); await p.waitForTimeout(600);
  const pose = async (name, i, at, up, mode, load, off) => { await sim((s, a) => { s.flock.step = () => {}; const k = s.flock.all[a.i]; Object.assign(k, { mode: a.mode, load: a.load, feeding: a.mode === 'sit' && a.load > 0.2, pos: { x: a.at[0], y: a.at[1], z: a.at[2] }, up: { x: a.up[0], y: a.up[1], z: a.up[2] }, yaw: 0.6 }); }, { i, at, up, mode, load }); await free([at[0] + off[0], at[1] + off[1], at[2] + off[2]], at); await p.waitForTimeout(400); await shot(p, name); };
  const last = await sim((s) => s.flock.all.length - 1), skin = await p.evaluate(() => window.mosquito.spot('human:arm:armL')); await pose('77-kin-fly', 0, [60, 120, 40], [0, 1, 0], 'fly', 0.1, [1.6, 0.7, 1.4]); await pose('78-kin-feed', last, [skin[0], skin[1] - 1.1 + 0.32, skin[2]], [0, 1, 0], 'sit', 0.75, [2.2, 1.5, 2]); await pose('79-kin-dead', 1, [skin[0] + 3, skin[1] - 0.6, skin[2]], [0, -1, 0], 'dead', 0.3, [2, 1.8, 2]);
  await begin({ day: 14, night: 5, map: 'bedroom' }); await put([120, 170, 120]); await free(null); await p.evaluate(() => window.mosquito.look(0.8, 0)); await p.keyboard.down('q'); await p.waitForTimeout(1500); await shot(p, '80-sense-kin'); await p.keyboard.up('q');
  // 늙으면 딸이 대를 잇고, 딸은 짝부터 만난다
  await begin({ born: 0, day: 20, night: 7, map: 'yard', clutches: [{ map: 'yard', day: 10, eggs: 300 }], eggs: 300, line: 300 }); await lay(); await p.waitForFunction(() => window.mosquito.sim.end, null, { timeout: 15000 }); await p.keyboard.up('e'); await p.waitForSelector('#again', { state: 'visible' }); await p.waitForTimeout(400); await shot(p, '81-result-old'); ok('수명이 다하면 딸로 이어 난다', /딸로/.test(await text('#again')));
  await p.click('#again'); await p.waitForTimeout(900); await shot(p, '82-daughter'); ok('딸은 짝이 없고 해 질 무렵에 난다', await p.evaluate(() => window.mosquito.life.gen === 2 && !window.mosquito.sim.mated) && /오후/.test(await text('#clock')) && /짝/.test(await text('#goal')), `${await text('#clock')}, ${await text('#goal')}`);
  const S = await sim((s) => s.map.swarm); await put([S.x - 40, S.y, S.z + 34]); await p.evaluate(() => window.mosquito.look(-0.87, 0)); await p.waitForTimeout(500); await shot(p, '83-swarm'); await sim((s) => { const W = s.map.swarm; s.flock.male = (i, t) => ({ x: W.x + (i % 4) * 1.6 + t * 1e-3, y: W.y + Math.floor(i / 4) * 1.3, z: W.z + t * 1e-3 }); }); await free([S.x + 4.6, S.y + 1.4, S.z + 3.4], [S.x + 2.4, S.y + 1, S.z]); await p.waitForTimeout(300); await shot(p, '84-males'); await sim((s) => { delete s.flock.male; }); await free(null);
  await put([S.x, S.y, S.z]); await p.keyboard.down('Space'); await p.waitForTimeout(90); await p.keyboard.up('Space'); await p.waitForTimeout(900); await shot(p, '85-courting'); for (let i = 0; i < 6 && !(await sim((s) => s.mated)); i++) { await sim((s, [x, y, z]) => { s.pos = { x, y, z }; }, [S.x, S.y, S.z]); await p.waitForTimeout(600); } ok('수컷 무리 속을 날면 짝을 만난다', await sim((s) => s.mated)); await p.waitForTimeout(200); await shot(p, '86-mated');
  // 대가 끊기는 죽음과, 다시 열어 이어 하기
  await sim((s) => s.finish('human')); await p.waitForSelector('#again', { state: 'visible' }); ok('죽어도 남은 알이 있으면 딸로 이어 난다', /딸로/.test(await text('#again')), await text('#r-text')); await p.reload(); await p.waitForFunction(() => window.mosquito?.frames > 5); await p.waitForTimeout(400); await shot(p, '87-title-saved'); ok('다시 열면 이어서 날 수 있다', await p.isVisible('#carry'), await text('#saved'));
  ok('시작 화면이 넘치지 않는다', await p.evaluate(() => { const q = document.querySelector('#title'); return q.scrollHeight <= q.clientHeight + 1; })); await p.click('#carry'); await p.waitForTimeout(300); ok('3대로 이어진다', await p.evaluate(() => window.mosquito.life.gen === 3));
  await sim((s) => s.finish('human')); await p.waitForSelector('#again', { state: 'visible' }); await p.close();
  }
  if (run('bites')) {
  // 털이 짧은 귀, 코, 입가, 눈꺼풀, 발에 앉아 실제로 피를 빤다
  const p = await open('?test&calm&seed=1'); await p.click('#start'); await p.waitForTimeout(400); const missed = [];
  for (const [id, zones] of [['many', ['petEar', 'petNose', 'petLid', 'petPaw']], ['jjabdam', ['petEar', 'petLip', 'petPaw']], ['milk', ['petEar', 'petLid', 'petPad']], ['hoppang', ['petEar', 'petNose', 'petPaw']]]) for (const z of zones) {
    const at = await p.evaluate((n) => window.mosquito.spot(n), `${id}:${z}`); if (!at) { missed.push(`${id}:${z}`); continue; }
    await p.evaluate(([x, y, z]) => { const m = window.mosquito, s = m.sim; s.strikes.length = 0; Object.assign(s, { mode: 'fly', on: null, blood: 20, pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 } }); s.hosts.forEach((h) => { h.itch = h.alert = h.awake = 0; }); m.view.third = true; }, at); await p.waitForTimeout(80); await p.keyboard.press('e'); await p.waitForTimeout(450); await p.evaluate(([x, y, z, a, b, c]) => { const m = window.mosquito, l = Math.hypot(a, c) || 1; m.view.free = [[x + a * 5 + (c / l) * 4, y + b * 5 + 1, z + c * 5 - (a / l) * 4], [x - a, y - b, z - c]]; }, at); await p.keyboard.down('e'); await p.waitForTimeout(1300); await shot(p, `90-${id}-${z}`);
    const r = await p.evaluate(() => ({ mode: window.mosquito.sim.mode, zone: window.mosquito.sim.on?.zone, blood: window.mosquito.sim.blood })); await p.keyboard.up('e'); ok(`${id} ${z}: 앉아서 빤다`, r.mode === 'sit' && r.zone === z && r.blood > 20, `${r.zone}, 피 ${r.blood.toFixed(1)}`);
  }
  console.log(`참고  위에서 내려앉을 수 없는 자리: ${missed.join(', ') || '없음'}`); await p.close();
  }
  if (run('welts')) {
  // 물린 자국: 빠는 동안, 떠난 뒤, 멀리서, 움직이는 팔에서, 동물에게서
  const p = await open('?test&calm&seed=1'); await p.click('#start'); await p.waitForTimeout(300); const size = () => p.evaluate(() => window.mosquito.sim.welts.all.map((w) => +w.size.toFixed(2)));
  const at = (n) => p.evaluate((n) => window.mosquito.spot(n), n), free = (f, t) => p.evaluate(([f, t]) => { window.mosquito.view.free = f && [f, t]; }, [f, t]);
  const bite = async (n, sec = 3.2) => { const q = await at(n); await p.evaluate(([x, y, z]) => { const s = window.mosquito.sim; Object.assign(s, { mode: 'fly', on: null, strikes: [], blood: 10, pos: { x, y, z }, vel: { x: 0, y: 0, z: 0 } }); s.hosts.forEach((h) => { h.itch = h.alert = h.awake = 0; h.left = 60; }); s.mood = () => {}; }, q); await p.waitForTimeout(80); await p.keyboard.press('e'); await p.waitForTimeout(450); await p.keyboard.down('e'); await p.waitForTimeout(sec * 1000); return q; };
  const off = async () => { await p.keyboard.up('e'); await p.evaluate(() => { Object.assign(window.mosquito.sim, { mode: 'fly', on: null, feeding: false, pos: { x: 230, y: 240, z: 190 }, vel: { x: 0, y: 0, z: 0 } }); }); };
  const near = ([x, y, z, a, b, c], k = 1) => { const l = Math.hypot(a, c) || 1; return [[x + (a * 4 + (c / l) * 4) * k, y + (b * 4 + 1.5) * k, z + (c * 4 - (a / l) * 4) * k], [x - a, y - b, z - c]]; };
  const arm = await bite('human:arm:armL'); await p.evaluate(() => { window.mosquito.look(1.4, -0.7); }); await p.waitForTimeout(100); await shot(p, 'A0-feeding'); await p.evaluate(() => { window.mosquito.view.third = true; }); await p.waitForTimeout(700); await shot(p, 'A1-feeding-third'); await p.evaluate(() => { window.mosquito.view.third = false; }); await off(); const was = (await size())[0]; await p.waitForTimeout(7000);
  const later = (await size())[0]; ok('떠난 뒤에도 더 붓는다', later > was, `${was} → ${later}`); await free(...near(arm)); await p.waitForTimeout(200); await shot(p, 'A2-arm'); await free([arm[0] + 7, arm[1] + 1.2, arm[2] + 5], [arm[0], arm[1] - 1, arm[2]]); await p.waitForTimeout(200); await shot(p, 'A7-arm-side'); const far = [[arm[0] + 45, arm[1] + 80, arm[2] + 45], arm.slice(0, 3)];
  // 1m 떨어진 곳에서 자국이 있을 때와 없을 때의 붉은 기를 견준다
  const red = async (clip = { x: 590, y: 310, width: 100, height: 100 }) => { const b = (await p.screenshot({ clip })).toString('base64'); return p.evaluate(async ([b, W, H]) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, W, H).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 70 && d[k] > 1.5 * d[k + 1] && d[k] > 1.5 * d[k + 2]) n++; return n; }, [b, clip.width, clip.height]); };
  await free(...far); await p.waitForTimeout(250); await shot(p, 'A3-arm-1m'); const with1 = await red(); await p.evaluate(() => { const s = window.mosquito.sim; window.kept = s.welts.all; s.welts.all = []; }); await p.waitForTimeout(150); const without = await red(); await p.evaluate(() => { window.mosquito.sim.welts.all = window.kept; }); ok('1m 떨어진 곳에서도 붉게 보인다', with1 > without + 25, `붉은 점 ${without} → ${with1}`);
  // 물린 팔이 움직일 때도 자국이 붙어 있다
  await p.evaluate(() => { const s = window.mosquito.sim, h = s.hosts[0], l = h.def.limbs.find((q) => q.group === 'armL'); s.reach(h, l.id, { x: l.rest.x + 12, y: l.rest.y + 14, z: l.rest.z + 12 }); }); await p.waitForFunction(() => { const s = window.mosquito.sim, k = s.strikes[0]; if (k && k.t > k.warn * 0.55) { s.step = () => {}; return true; } return false; }, null, { timeout: 5000 }); await p.waitForTimeout(100); await shot(p, 'A4-arm-moving'); const c = await p.evaluate(() => { const q = window.mosquito.view.hosts.carried[0]; return q && [q.p.x, q.p.y, q.p.z]; }); ok('움직이는 팔에 자국이 옮겨 붙는다', !!c && Math.hypot(c[0] - arm[0], c[1] - arm[1], c[2] - arm[2]) > 5, c && c.map((x) => x.toFixed(0)).join());
  if (c) { let most = 0; for (const [i, d] of [[14, 4, 14], [-14, 4, 14], [14, 4, -14], [-14, 4, -14]].entries()) { await free([c[0] + d[0], c[1] + d[1], c[2] + d[2]], c); await p.waitForTimeout(150); const a = await red(); await p.evaluate(() => { const s = window.mosquito.sim; window.was = s.welts.all; s.welts.all = []; }); await p.waitForTimeout(100); const b = await red(); await p.evaluate(() => { window.mosquito.sim.welts.all = window.was; }); await p.waitForTimeout(100); if (a - b > most) { most = a - b; await shot(p, 'A6-arm-moving-near'); } } ok('움직이는 팔에서도 붉게 보인다', most > 300, `붉은 점 ${most}`); }
  await p.evaluate(() => { const s = window.mosquito.sim; delete s.step; s.strikes.length = 0; });
  for (const n of ['human:neck', 'human:calf:legL', 'many:petEar', 'many:petNose', 'jjabdam:petBelly', 'jjabdam:petPad', 'milk:petNose', 'hoppang:petBack']) { await free(null); const q = await bite(n, 2.6); await off(); await p.evaluate(() => { for (const w of window.mosquito.sim.welts.all) w.size = Math.max(w.size, 0.85); }); await free(...near(q, 1.8)); await p.waitForTimeout(250); await shot(p, `B-${n.replaceAll(':', '-')}`); }
  await free([-60, 150, 10], [-130, 50, -110]); await p.waitForTimeout(250); await shot(p, 'A5-body'); await p.close();
  }
  if (run('move')) {
  // 사람이 움직일 때: 누워 있던 그 몸이 그대로 움직이는가. 시각을 멈춰 두고 본다
  const p = await open('?test&calm&seed=1'); await p.click('#start'); await p.waitForTimeout(300); await p.addStyleTag({ content: '#hud{visibility:hidden!important}' });
  const hold = (limb, at, t, cam, air = false) => p.evaluate(([limb, at, t, cam, air]) => { const m = window.mosquito, s = m.sim, h = s.hosts[0]; s.step = () => {}; m.view.free = cam; s.strikes.length = 0; Object.assign(s, { t: 1, mode: 'fly', on: null, pos: { x: 200, y: 220, z: 150 }, vel: { x: 0, y: 0, z: 0 } }); if (t === null) return; const q = typeof at === 'string' ? m.spot(at) : at; s.launch(h, h.def.limbs.find((l) => l.id === limb), air, { x: q[0], y: q[1] - 1.1, z: q[2] }); const k = s.strikes[0]; k.warn = 0.95; k.t = t; k.done = true; }, [limb, at, t, cam, air]).then(() => p.waitForTimeout(140));
  const differ = async (a, b) => p.evaluate(async ([a, b]) => { const [x, y] = await Promise.all([a, b].map(async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; })); let n = 0; for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2]) > 36) n++; return n; }, [a.toString('base64'), b.toString('base64')]);
  const UP = [[-80, 125, -40], [-145, 60, -130]], LOW = [[-5, 105, -45], [-70, 54, -112]];
  for (const [limb, at, cam] of [['armL', 'human:neck', UP], ['armR', 'human:arm:armL', UP], ['legR', 'human:calf:legL', LOW], ['legL', 'human:foot:legR', LOW]]) {
    await hold(limb, at, null, cam); const lie = await p.screenshot(); await hold(limb, at, 0, cam); const first = await p.screenshot(); await hold(limb, at, 0.95 + 1.499 /* config의 armBack 직전 */, cam); const last = await p.screenshot(); await hold(limb, at, 0.5, cam); await shot(p, `C-${limb}-lift`); await hold(limb, at, 0.95, cam); const hit = await p.screenshot({ path: `${out}C-${limb}-hit.png` });
    const [a, b, c] = [await differ(lie, first), await differ(lie, last), await differ(lie, hit)]; ok(`${limb}: 움직임의 처음과 끝이 누운 모습 그대로다`, a < 60 && b < 60 && c > 3000, `다른 점 ${a}, ${b}. 때릴 때 ${c}`);
  }
  await hold('armL', [-135, 100, -70], 0.8, UP, true); await shot(p, 'C-air'); await p.close();
  await Promise.all(['living', 'yard', 'camp'].map(async (map) => { // 누운 방향이 달라도 같다
    const q = await open(`?test&calm&seed=1&map=${map}`); await q.click('#start'); await q.waitForTimeout(300); await q.evaluate(() => { const m = window.mosquito, s = m.sim, h = s.hosts[0], R = h.def.limbs.find((l) => l.id === 'armR').rest, q = [R.x, R.y + 4, R.z], H = h.def.head, L = h.def.limbs.find((l) => l.id === 'legL').rest, c = { x: (H.x + L.x) / 2, z: (H.z + L.z) / 2 }, A = h.def.limbs.find((l) => l.id === 'armL').from, B = h.def.limbs.find((l) => l.id === 'armR').from, n = Math.hypot(A.x - B.x, A.z - B.z); Object.assign(s, { pos: { x: 0, y: 200, z: 0 } }); m.view.free = [[c.x + ((A.x - B.x) / n) * 95, H.y + 75, c.z + ((A.z - B.z) / n) * 95], [c.x, H.y - 8, c.z]]; s.launch(h, h.def.limbs[1], false, { x: q[0], y: q[1] - 1.1, z: q[2] }); s.strikes[0].t = s.strikes[0].warn * 0.97; s.strikes[0].done = true; s.step = () => {}; }); await q.waitForTimeout(200); await shot(q, `C-${map}`); await q.close(); }));
  }
  if (run('bot')) {
  const g = await open('?bot&test&seed=1&speed=8'); await g.waitForFunction(() => window.mosquito.sim.end !== null, null, { timeout: 90000 }); await g.waitForTimeout(1300);
  const end = await g.evaluate(() => ({ end: window.mosquito.sim.end, eggs: window.mosquito.sim.eggs })); await shot(g, '16-win'); ok('봇이 브라우저에서 이긴다', end.end === 'eggs', `알 ${end.eggs}`); await g.close();
  }
  if (run('fps')) {
  const p = await open('?test&calm&seed=1'); await p.click('#start'); await p.waitForTimeout(800);
  const f0 = await p.evaluate(() => [window.mosquito.frames, performance.now()]); await p.waitForTimeout(3000); const f1 = await p.evaluate(() => [window.mosquito.frames, performance.now()]);
  const fps = ((f1[0] - f0[0]) / (f1[1] - f0[1])) * 1000; ok('평균 50fps 이상', fps >= 50, `${fps.toFixed(0)}fps`);
  // 가장 바쁜 밤: 걷는 동물이 그림자를 매번 다시 그리고 비와 연기가 겹친다
  await p.evaluate(() => { const m = window.mosquito, s = m.sim; for (const [id, pet] of [['storm'], ['coil'], ['stroll', 'many']]) s.night.begin(s, id, pet); m.view.free = [[60, 90, 60], [-60, 40, -60]]; }); await p.waitForTimeout(2600);
  const g0 = await p.evaluate(() => [window.mosquito.frames, performance.now()]); await p.waitForTimeout(3000); const g1 = await p.evaluate(() => [window.mosquito.frames, performance.now()]), busy = ((g1[0] - g0[0]) / (g1[1] - g0[1])) * 1000; ok('바쁜 밤에도 50fps 이상', busy >= 50, `${busy.toFixed(0)}fps`); await p.close();
  for (const map of ['living', 'yard', 'camp']) { // 다른 맵에서도 비나 바람이 불 때
    const q = await open(`?test&calm&seed=1&map=${map}`); await q.click('#start'); await q.evaluate((m) => { const s = window.mosquito.sim; for (const [id, pet] of [[m === 'yard' ? 'chorus' : 'storm'], ['coil'], ['stroll', 'milk']]) s.night.begin(s, id, pet); }, map); await q.waitForTimeout(1500);
    const a = await q.evaluate(() => [window.mosquito.frames, performance.now()]); await q.waitForTimeout(2500); const b = await q.evaluate(() => [window.mosquito.frames, performance.now()]), n = ((b[0] - a[0]) / (b[1] - a[1])) * 1000; ok(`${map}: 바쁜 밤에도 50fps 이상`, n >= 50, `${n.toFixed(0)}fps`); await q.close();
  }
  { // 다른 모기 다섯, 수컷 무리, 알 더미와 장구벌레와 번데기가 한 화면에 있을 때
    const q = await open('?test&seed=1&map=yard'); await q.evaluate(() => { const m = window.mosquito; m.begin({ ...m.newLife('yard'), day: 14, night: 5, mated: false, clutches: [[13, 200], [8, 300], [5, 300], [2, 300]].map(([day, eggs]) => ({ map: 'yard', day, eggs })) }); const W = m.sim.map.water, S = m.sim.map.swarm; m.view.free = [[W.x + 10, W.y + 40, W.z + 40], [W.x - 5, W.y, W.z]]; m.sim.flock.male = (i, t) => ({ x: W.x + Math.sin(t + i) * 15, y: W.y + 20 + i, z: W.z + Math.cos(t + i) * 15 }); const h = m.sim.hosts[3], g = h.def.groups[0]; for (let i = 0; i < 24; i++) m.sim.welts.open('milk', g, { x: m.view.free[1][0] + i * 9, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, true); window.many = m.sim.welts.all.length; }); await q.waitForTimeout(1200);
    const a = await q.evaluate(() => [window.mosquito.frames, performance.now()]); await q.waitForTimeout(2500); const b = await q.evaluate(() => [window.mosquito.frames, performance.now()]), n = ((b[0] - a[0]) / (b[1] - a[1])) * 1000; ok('모기와 자손과 자국이 많은 밤에도 50fps 이상', n >= 50, `${n.toFixed(0)}fps, 자국 ${await q.evaluate(() => window.many)}개`); await shot(q, '88-crowd'); await q.close();
  }
  // 참고: 레티나 해상도에서 피부에 붙어 있을 때 (셰이더가 가장 무거운 장면)
  const c = await browser.newContext({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 2 }), r = await c.newPage(); await r.addInitScript(noLock); await r.goto(url + '?test&calm&seed=1'); await r.waitForFunction(() => window.mosquito?.frames > 5); await r.click('#start');
  await r.evaluate(() => { const s = window.mosquito.sim; const a = window.mosquito.spots()['human:arm:armL']; s.pos = { x: a.x, y: a.y, z: a.z }; s.vel = { x: 0, y: 0, z: 0 }; }); await r.keyboard.press('e'); await r.waitForTimeout(1500);
  const n0 = await r.evaluate(() => [window.mosquito.frames, performance.now(), window.mosquito.sim.mode]); await r.waitForTimeout(3000); const n1 = await r.evaluate(() => [window.mosquito.frames, performance.now()]);
  console.log(`참고  레티나 1512x860, 피부 위(${n0[2]}): ${(((n1[0] - n0[0]) / (n1[1] - n0[1])) * 1000).toFixed(0)}fps`); await c.close();
  }
} catch (e) { bad.push(String(e)); }
ok('콘솔 오류 없음', !bad.some((x) => /^(콘솔|오류)/.test(x)));
await browser.close(); server.httpServer.close();
if (bad.length) { console.error('\n문제:\n' + [...new Set(bad)].join('\n')); process.exit(1); }
process.exit(0);
