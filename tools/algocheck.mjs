#!/usr/bin/env node
/* ============================================================
   アルゴリズムのページの検査 (tools/algocheck.mjs)

   algo/<slug>.html に載せた本のコードと例の入力・出力を確かめる。
     ・登録簿（assets/algo-list.js）: 公開している（ready の）ページのファイルがあるか。ページに載せたコードの番号が、
       登録簿のそのページの codes と同じか。コードごとに例が 1 つ以上あるか
     ・コードをリポジトリのファイルと比べる（--repo DIR を渡したときだけ。ファイルは EUC-JP なので読み替えて比べる）
     ・コードを g++ でコンパイルし、例の入力を標準入力に渡して、標準出力が例の out と 1 字も違わないか
   図の動き（ページの JS がコードを写して動かしたもの）と例の出力の一致は、ページを開いたときにページ自身が確かめ、
   違えば console.error に出す（tools/verify.mjs が JS のエラーとして拾う）。

   使い方:
     node tools/algocheck.mjs                    公開している全ページ
     node tools/algocheck.mjs algo/linear-search.html
       --repo DIR   drken1215/book_algorithm_solution の clone。載せたコードが codes/ のファイルと同じかも比べる。
                    省くと .cache/book_algorithm_solution（node tools/algobook.mjs が作る）があればそれを使う
       --write      --repo と一緒に。ページのコードの中身を、リポジトリのファイル（EUC-JP を読み替えたもの）で書き換えてから確かめる。
                    新しいページは <script type="text/plain" id="src-6-1" data-code="6.1"></script> と空で置き、これで埋める
                    （手で写すと、空白だけの行の空白などが落ちる）
       --cxx CMD    コンパイラ（既定 g++）
   例（<script type="application/json" id="algo-cases">）の項目: { id, code, in, out }。main の無いコード（関数や構造体だけのもの）には、
     pre・post（コードの前と後ろに足す文字。#include と main など）を書いて動かすか、
     compileOnly: true（コンパイルだけ確かめ、動かさない。out は要らない）にする
   終了コード: 違いかエラーがあれば 1
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const L = createRequire(import.meta.url)(path.join(ROOT, 'assets/algo-list.js'));
const args = process.argv.slice(2);
const opt = { repo: null, cxx: 'g++', write: false, pages: [] };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--repo') opt.repo = path.resolve(args[++i]);
  else if (args[i] === '--write') opt.write = true;
  else if (args[i] === '--cxx') opt.cxx = args[++i];
  else opt.pages.push(args[i]);
}
if (!opt.pages.length) opt.pages = L.ready.map((p) => 'algo/' + p.slug + '.html');
if (!opt.repo && fs.existsSync(path.join(ROOT, '.cache/book_algorithm_solution/codes'))) opt.repo = path.join(ROOT, '.cache/book_algorithm_solution');
if (opt.write && !opt.repo) { console.error('--write には --repo が要る'); process.exit(2); }

let bad = 0;
const fail = (msg) => { bad++; console.log('  ✗ ' + msg); };
const ok = (msg) => console.log('  ✓ ' + msg);

// 登録簿: 公開しているページのファイル
for (const p of L.ready) {
  if (!fs.existsSync(path.join(ROOT, 'algo', p.slug + '.html'))) { console.log('登録簿'); fail('公開しているページ algo/' + p.slug + '.html が無い'); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'algocheck-'));
const euc = new TextDecoder('euc-jp');

for (const rel of opt.pages) {
  const file = path.resolve(ROOT, rel);
  console.log(path.relative(ROOT, file));
  if (!fs.existsSync(file)) { fail('ファイルが無い'); continue; }
  let html = fs.readFileSync(file, 'utf8');
  const page = L.of(file);
  const repoText = (id) => {
    const orig = path.join(opt.repo, 'codes', L.file(id));
    return fs.existsSync(orig) ? euc.decode(fs.readFileSync(orig)).replace(/\r\n/g, '\n').replace(/\n$/, '') : null;
  };
  if (opt.write) {
    // < と & は HTML の文字参照にしない（<script> の中は書いたまま読まれる）。</script> を含むコードは載せられない
    let n = 0;
    html = html.replace(/(<script type="text\/plain" id="[^"]+" data-code="([^"]+)">)[\s\S]*?<\/script>/g, (all, open, id) => {
      const text = repoText(id);
      if (text == null) { fail('code ' + id + ': リポジトリに ' + L.file(id) + ' が無い'); return all; }
      if (/<\/script/i.test(text)) { fail('code ' + id + ': </script を含むので載せられない'); return all; }
      n++;
      return open + '\n' + text + '\n</script>';
    });
    fs.writeFileSync(file, html);
    ok('コード ' + n + ' 個をリポジトリのファイルで書き換えた');
  }
  // 載せたコード: <script type="text/plain" id="…" data-code="3.1"> の中身（先頭と末尾の改行 1 つを外したもの）
  const srcs = new Map();
  for (const m of html.matchAll(/<script type="text\/plain" id="([^"]+)" data-code="([^"]+)">([\s\S]*?)<\/script>/g)) {
    srcs.set(m[2], m[3].replace(/^\n/, '').replace(/\n$/, ''));
  }
  const cm = /<script type="application\/json" id="algo-cases">([\s\S]*?)<\/script>/.exec(html);
  let cases = [];
  try { cases = cm ? JSON.parse(cm[1]) : []; } catch (e) { fail('例の JSON が読めない: ' + e.message); }
  if (!srcs.size) { fail('コード（<script type="text/plain" data-code>）が無い'); continue; }
  // 登録簿の codes と同じか
  if (page) {
    const want = page.codes.slice().sort().join(' '), got = [...srcs.keys()].sort().join(' ');
    if (want !== got) fail('載せたコード ' + got + ' が登録簿の codes ' + want + ' と違う');
    if (!page.ready) console.log('  ・登録簿ではまだ公開していない（ready が無い）');
  } else fail('登録簿（assets/algo-list.js）に無いページ');
  for (const [id, code] of srcs) {
    const tag = 'code ' + id;
    // リポジトリのファイルと比べる
    if (opt.repo) {
      const text = repoText(id);
      if (text == null) fail(tag + ': リポジトリに ' + L.file(id) + ' が無い');
      else {
        if (text === code) ok(tag + ': リポジトリの ' + L.file(id) + ' と同じ');
        else {
          const a = text.split('\n'), b = code.split('\n');
          let k = 0;
          while (k < Math.max(a.length, b.length) && a[k] === b[k]) k++;
          fail(tag + ': リポジトリの ' + L.file(id) + ' と ' + (k + 1) + ' 行めが違う\n      元: ' + JSON.stringify(a[k]) + '\n      頁: ' + JSON.stringify(b[k]));
        }
      }
    }
    // コンパイルして例を動かす
    const mine = cases.filter((c) => c.code === id);
    if (!mine.length) { fail(tag + ': 例が無い'); continue; }
    // 足す文字（pre・post）が同じ例ごとにコンパイルする
    const groups = new Map();
    for (const c of mine) {
      const k = (c.compileOnly ? 'c' : 'r') + '\u0000' + (c.pre || '') + '\u0000' + (c.post || '');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(c);
    }
    let g = 0;
    for (const list of groups.values()) {
      const c0 = list[0];
      const cpp = path.join(tmp, 'code_' + id.replace('.', '_') + '_' + (g++) + '.cpp'), bin = cpp.replace(/\.cpp$/, '');
      fs.writeFileSync(cpp, (c0.pre || '') + code + '\n' + (c0.post || ''));
      const cc = spawnSync(opt.cxx, ['-std=c++17', '-O2'].concat(c0.compileOnly ? ['-c', '-o', bin + '.o'] : ['-o', bin], [cpp]), { encoding: 'utf8' });
      if (cc.error || cc.status !== 0) { fail(tag + ' 例 ' + list.map((c) => c.id).join('・') + ': コンパイルできない\n' + (cc.error ? String(cc.error) : cc.stderr)); continue; }
      for (const c of list) {
        if (c.compileOnly) { ok(tag + ' 例 ' + c.id + ': コンパイルできた（動かさない）'); continue; }
        const run = spawnSync(bin, [], { input: c.in, encoding: 'utf8', timeout: 10000 });
        if (run.error || run.status !== 0) { fail(tag + ' 例 ' + c.id + ': 実行に失敗（' + (run.error ? run.error.message : '終了コード ' + run.status) + '）'); continue; }
        if (run.stdout === c.out) ok(tag + ' 例 ' + c.id + ': 出力 ' + JSON.stringify(c.out) + ' が一致');
        else fail(tag + ' 例 ' + c.id + ': 出力 ' + JSON.stringify(run.stdout) + ' が例の ' + JSON.stringify(c.out) + ' と違う');
      }
    }
  }
  const orphan = cases.filter((c) => !srcs.has(c.code));
  if (orphan.length) fail('コードの無い例: ' + orphan.map((c) => c.id).join(', '));
}
fs.rmSync(tmp, { recursive: true, force: true });
if (!opt.repo) console.log('（node tools/algobook.mjs で clone を置くか --repo を渡すと、載せたコードをリポジトリのファイルとも比べる）');
console.log(bad ? '✗ ' + bad + ' 件' : '✓ すべて一致');
process.exit(bad ? 1 : 0);
