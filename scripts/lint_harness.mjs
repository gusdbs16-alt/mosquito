// AGENTS.md의 규칙을 어긴 곳을 찾는다
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bad = [];
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const rank = { core: 0, dev: 1, render: 2, audio: 2, ui: 2, 'main.ts': 3 };
const layer = (f) => f.slice(join(root, 'src').length + 1).split('/')[0];

for (const f of walk(join(root, 'src')).filter((x) => x.endsWith('.ts'))) {
  const src = readFileSync(f, 'utf8'), rel = f.slice(root.length + 1), me = layer(f);
  if (!(me in rank)) bad.push(`${rel}: ARCHITECTURE.md에 없는 폴더`);
  for (const [, to] of src.matchAll(/(?:from|import)\s+'([^']+)'/g)) {
    if (!to.startsWith('.')) { if (rank[me] < 2) bad.push(`${rel}: ${me}에서 패키지 ${to}를 불러옴`); continue; }
    const them = layer(normalize(join(dirname(f), to)) + (to.endsWith('main') ? '.ts' : ''));
    if (them !== me && rank[them] >= rank[me]) bad.push(`${rel}: ${me} → ${them} 방향으로 불러옴`);
  }
  if (rank[me] < 2) for (const w of ['Math.random', 'Date.now', 'performance.', 'document.', 'window.']) if (src.includes(w)) bad.push(`${rel}: ${w} 사용`);
  if (/\p{Extended_Pictographic}/u.test(src)) bad.push(`${rel}: 이모지`);
}
const seen = new Set();
for (const x of JSON.parse(readFileSync(join(root, 'docs/features.json'), 'utf8'))) {
  if (seen.has(x.id)) bad.push(`features.json: ${x.id} 중복`);
  seen.add(x.id);
  if (x.passes && !(x.verify && existsSync(join(root, x.verify)))) bad.push(`features.json: ${x.id}는 통과로 적혔지만 검사 파일이 없음`);
}
for (const f of ['AGENTS.md', 'ARCHITECTURE.md', 'docs/progress.md']) if (!existsSync(join(root, f))) bad.push(`${f} 없음`);
if (readFileSync(join(root, 'AGENTS.md'), 'utf8').split('\n').length > 80) bad.push('AGENTS.md가 80줄을 넘음. 자세한 내용은 docs/로 옮길 것');
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log('하네스 검사 통과');
