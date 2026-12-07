#!/usr/bin/env node
/* ============================================================
   章の登録簿を確かめる (tools/toccheck.mjs)

   assets/toc.js（部・章・題・読む順の正本）と、章のファイル・目次・用語索引との食い違いを探す。
   章を足したり、題・部・読む順・表紙のリードを変えたりしたら走らせる。食い違いがあれば終了コード 1。
     node tools/toccheck.mjs          … 確かめる
     node tools/toccheck.mjs --list   … 読む順の一覧も出す

   確かめること
     ・chapters/ の章のファイルと登録簿の章が 1 対 1 で、番号（n）がファイル名の頭の 2 桁と同じ
     ・部が登録簿にあり、部の章が読む順の中で続いていて、部の並びが parts の順。どの部にも章がある
     ・章の題が <title> と h1 と同じ。説明（sub）がある。lead が表紙のリードの 1 文目と同じ（違えば node tools/sync-lead.mjs）
     ・章のファイルが登録簿を engine.js の前に読み、表紙の小さい字が <p class="eyebrow" data-auto></p>、
       meta に eyebrow・prev・next を書いていない（エンジンが登録簿から埋める）
     ・章の表紙の構成の「まとめ」の行が書く次の章（「次の章（X）へ」など）が、読む順の次の章と同じ
     ・目次・用語索引・404・README の数（全 N 章、N章の一覧、N 部、本編の N 章、その先の N 章）が登録簿と同じ
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = createRequire(import.meta.url)('../assets/toc.js');
const { leadOf } = await import('./sync-lead.mjs');
const probs = [];
const bad = (s) => probs.push(s);
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const text = (h) => unesc(h.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/* ---------- 登録簿そのもの ---------- */
const files = fs.readdirSync(path.join(ROOT, 'chapters')).filter((f) => /^\d\d-[a-z0-9-]+\.html$/.test(f)).sort();
const seenN = new Set(), seenF = new Set();
for (const c of T.chapters) {
  if (seenN.has(c.n)) bad(`登録簿: 第${c.n}章が 2 回ある`);
  if (seenF.has(c.file)) bad(`登録簿: ${c.file} が 2 回ある`);
  seenN.add(c.n); seenF.add(c.file);
  if (Number(c.file.slice(0, 2)) !== c.n) bad(`登録簿: 第${c.n}章のファイル ${c.file} の番号が違う`);
  if (!files.includes(c.file)) bad(`登録簿: 第${c.n}章のファイル chapters/${c.file} が無い`);
  if (!T.partById[c.part]) bad(`登録簿: 第${c.n}章の部 ${c.part} が parts に無い`);
  if (!c.title || !c.sub || !c.lead) bad(`登録簿: 第${c.n}章に title・sub・lead のどれかが無い`);
}
for (const f of files) if (!T.byFile[f]) bad(`登録簿: chapters/${f} が登録されていない（assets/toc.js の chapters に足す）`);
// 部の章は読む順の中で続けて置き、部の並びは parts の順
const order = T.parts.map((p) => p.id);
let lastPart = -1;
const doneParts = new Set();
T.chapters.forEach((c) => {
  const k = order.indexOf(c.part);
  if (k === lastPart) return;
  if (doneParts.has(c.part)) bad(`登録簿: 第${c.part}部の章が読む順の中で続いていない（第${c.n}章）`);
  else if (k < lastPart) bad(`登録簿: 第${c.part}部（第${c.n}章）が、parts の順より後ろの部の後に置かれている`);
  if (lastPart >= 0) doneParts.add(order[lastPart]);
  lastPart = k;
});
for (const p of T.parts) {
  if (!T.inPart(p.id).length) bad(`登録簿: 第${p.id}部に章が無い`);
  if (!T.tierById[p.tier]) bad(`登録簿: 第${p.id}部の段 ${p.tier} が tiers に無い`);
  if (p.card && !T.cards[p.card]) bad(`登録簿: 第${p.id}部の札 ${p.card} が cards に無い`);
}
const cardIds = T.cardList().map((c) => c.id);
if (new Set(cardIds).size !== cardIds.length) bad('登録簿: card でまとめる部が parts の中で隣り合っていない');

/* ---------- 章のファイル ---------- */
for (const c of T.chapters) {
  const p = path.join(ROOT, 'chapters', c.file);
  if (!fs.existsSync(p)) continue;
  const h = fs.readFileSync(p, 'utf8'), at = `chapters/${c.file}`;
  const title = text((/<title>([^<]*)<\/title>/.exec(h) || [, ''])[1]).replace(/\s*—.*$/, '');
  const h1 = text((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(h) || [, ''])[1]);
  if (title !== c.title) bad(`${at}: <title> の題「${title}」が登録簿の「${c.title}」と違う`);
  if (h1 !== c.title) bad(`${at}: h1 の題「${h1}」が登録簿の「${c.title}」と違う`);
  const lead = leadOf(c.file);
  if (lead !== c.lead) bad(`${at}: 表紙のリードの 1 文目が登録簿の lead と違う（node tools/sync-lead.mjs で作り直す）`);
  const iToc = h.indexOf('<script src="../assets/toc.js"></script>'), iEng = h.indexOf('<script src="../assets/engine.js"></script>');
  if (iToc < 0 || iToc > iEng) bad(`${at}: 登録簿（../assets/toc.js）を engine.js の前に読んでいない`);
  if (!/<p class="eyebrow" data-auto><\/p>/.test(h)) bad(`${at}: 表紙の小さい字が <p class="eyebrow" data-auto></p> でない（エンジンが登録簿から埋める）`);
  const meta = (/YT\.chapter\(\{\s*meta: \{([\s\S]*?)\n    \}/.exec(h) || [, ''])[1];
  const extra = ['eyebrow', 'prev', 'next'].filter((k) => new RegExp('\\n\\s*' + k + ':').test(meta));
  if (extra.length) bad(`${at}: meta に ${extra.join('・')} がある（登録簿の読む順から決まるので書かない）`);
  // 表紙の構成の「まとめ」の行が書く次の章・次の部
  const items = [...h.matchAll(/<li><a href="#s\d+" data-go="\d+">[\s\S]*?<\/a><p>([\s\S]*?)<\/p><\/li>/g)];
  const last = items.length ? text(items[items.length - 1][1]) : '';
  const nx = T.next(c);
  const named = (/次の章（([^）]+)）/.exec(last) || /次の章 (.+?)へ/.exec(last) || /次は第\d+章 ([^。]+)/.exec(last) || [])[1];
  const namedPart = (/次の部（([^）]+)）/.exec(last) || [])[1];
  if (named && (!nx || named !== nx.title)) bad(`${at}: 表紙の構成のまとめの行の次の章「${named}」が、読む順の次の章（${nx ? nx.title : 'なし'}）と違う`);
  if (namedPart && (!nx || namedPart !== T.part(nx).name || nx.part === c.part)) bad(`${at}: 表紙の構成のまとめの行の次の部「${namedPart}」が、読む順の次の章の部（${nx ? T.part(nx).name : 'なし'}）と違う`);
  const numbered = /次は第(\d+)章/.exec(last);
  if (numbered && (!nx || Number(numbered[1]) !== nx.n)) bad(`${at}: 表紙の構成のまとめの行の「次は第${numbered[1]}章」が、読む順の次の章（第${nx ? nx.n : '—'}章）と違う`);
  if (!nx && !/教材の終わり/.test(last)) bad(`${at}: 読む順の最後の章なのに、表紙の構成のまとめの行が次の章を指している`);
}

/* ---------- 目次・用語索引ほかの数 ---------- */
const nMain = T.inTier('main').length, nBeyond = T.inTier('beyond').length;
const counts = [
  [/全\s?(\d+)\s?章/g, T.count, '全 N 章'],
  [/(\d+)\s?章の一覧/g, T.count, 'N 章の一覧'],
  [/(\d+)\s?部の構成/g, T.parts.length, 'N 部の構成'],
  [/章・(\d+)\s?部/g, T.parts.length, '全 N 章・M 部'],
  [/本編の\s?(\d+)\s?章/g, nMain, '本編の N 章'],
  [/その先の\s?(\d+)\s?章/g, nBeyond, 'その先の N 章']
];
for (const f of ['index.html', 'glossary.html', '404.html', 'README.md']) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
    for (const [re, want, label] of counts) {
      for (const m of line.matchAll(re)) if (Number(m[1]) !== want) bad(`${f}:${i + 1}: 「${m[0]}」が登録簿の数（${label} の N = ${want}）と違う`);
    }
  });
}

/* ---------- 出力 ---------- */
if (process.argv.includes('--list')) {
  for (const t of T.tiers) {
    console.log(`${t.name}（${T.partRange(t.id)}・${T.range(T.inTier(t.id))}）`);
    for (const cd of T.cardList(t.id)) console.log(`  第${cd.id}部 ${cd.name}: ` + cd.chapters.map((c) => `${c.n} ${c.title}`).join(' → '));
  }
}
console.log(`登録簿: ${T.count} 章・${T.parts.length} 部（本編 ${nMain} 章・その先 ${nBeyond} 章）、札 ${cardIds.length} 枚`);
if (probs.length) {
  console.log(`✗ 食い違い ${probs.length} 件`);
  probs.forEach((s) => console.log('  - ' + s));
  process.exitCode = 1;
} else console.log('✓ 食い違いなし');
