#!/usr/bin/env node
/* ============================================================
   本のサンプルコードの手元の写し (tools/algobook.mjs)

   アルゴリズムのページ（algo/）が載せる本のコード（drken1215/book_algorithm_solution の codes/）を、
   リポジトリの中の .cache/（.gitignore で外し、.assetsignore で配らない）に置く。
     .cache/book_algorithm_solution/   リポジトリの clone（tools/algocheck.mjs が --repo を省いたときに使う）
     .cache/book-utf8/code_N_M.cpp     読む用の写し（元は EUC-JP と CRLF。UTF-8 と LF に直したもの）

   使い方:
     node tools/algobook.mjs            clone が無ければ作り、読む用の写しを作り直す
     node tools/algobook.mjs --pull     clone を git pull --ff-only で新しくしてから、写しを作り直す
     node tools/algobook.mjs --show 4.9 code 4.9 を行番号つきで出す（ページのコードの板と同じ番号）
   clone の中のファイルは読むだけで、中のスクリプトは動かさない。
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const L = createRequire(import.meta.url)(path.join(ROOT, 'assets/algo-list.js'));
const CLONE = path.join(ROOT, '.cache/book_algorithm_solution');
const UTF8 = path.join(ROOT, '.cache/book-utf8');
const URL_ = 'https://github.com/drken1215/book_algorithm_solution';
const euc = new TextDecoder('euc-jp');
const read = (id) => {
  const f = path.join(CLONE, 'codes', L.file(id));
  return fs.existsSync(f) ? euc.decode(fs.readFileSync(f)).replace(/\r\n/g, '\n').replace(/\n$/, '') : null;
};

const args = process.argv.slice(2);
const show = args.indexOf('--show');
if (show >= 0) {
  const id = args[show + 1];
  const text = id && L.title[id] ? read(id) : null;
  if (text == null) { console.error(id && L.title[id] ? 'clone が無い。先に node tools/algobook.mjs を走らせる' : 'code の番号が違う: ' + id); process.exit(2); }
  console.log('code ' + id + ' ' + L.title[id] + '（codes/' + L.file(id) + '）');
  text.split('\n').forEach((s, i) => console.log(String(i + 1).padStart(3) + '  ' + s));
  process.exit(0);
}

const git = (a) => {
  const r = spawnSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.status !== 0) { console.error('git ' + a.join(' ') + ' に失敗\n' + (r.stderr || r.error)); process.exit(1); }
  return r.stdout.trim();
};
if (!fs.existsSync(path.join(CLONE, '.git'))) {
  fs.mkdirSync(path.dirname(CLONE), { recursive: true });
  git(['clone', '--depth', '1', '--quiet', URL_, CLONE]);
  console.log('clone を作った: ' + path.relative(ROOT, CLONE));
} else if (args.includes('--pull')) {
  git(['-C', CLONE, 'pull', '--ff-only', '--quiet']);
  console.log('clone を新しくした: ' + path.relative(ROOT, CLONE));
}
console.log('版: ' + git(['-C', CLONE, 'log', '-1', '--format=%h %cs']));

fs.rmSync(UTF8, { recursive: true, force: true });
fs.mkdirSync(UTF8, { recursive: true });
let n = 0;
const missing = [];
for (const c of L.chapters) {
  for (const [id] of c.codes) {
    const text = read(id);
    if (text == null) { missing.push(id); continue; }
    fs.writeFileSync(path.join(UTF8, 'code_' + id.replace('.', '_') + '.cpp'), text + '\n');
    n++;
  }
}
console.log('読む用の写し ' + n + ' 個: ' + path.relative(ROOT, UTF8) + '/code_N_M.cpp');
if (missing.length) { console.log('登録簿にあるのに clone に無いコード: ' + missing.join(', ')); process.exit(1); }
