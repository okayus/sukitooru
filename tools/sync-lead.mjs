#!/usr/bin/env node
/* ============================================================
   章の導入（lead）を作り直す (tools/sync-lead.mjs)

   章の登録簿（assets/toc.js）の各章の lead を、その章の表紙のリード（p.standfirst）の 1 文目から作り直す（冪等）。
   lead は、読む順で前の章のまとめの下に「次の章の導入」として出る（engine.js。目次の最後の場面の次も同じ）。
   表紙のリードの 1 文目を変えたら走らせる。食い違いは node tools/toccheck.mjs でも分かる。
     node tools/sync-lead.mjs
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TOC_FILE = path.join(ROOT, 'assets', 'toc.js');
const TOC = createRequire(import.meta.url)(TOC_FILE);
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const js = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
/* 表紙のリードの 1 文目 */
export function leadOf(file) {
  const m = /<p class="standfirst">([\s\S]*?)<\/p>/.exec(fs.readFileSync(path.join(ROOT, 'chapters', file), 'utf8'));
  if (!m) return null;
  return unesc(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim().split('。')[0] + '。';
}

if (import.meta.url === 'file://' + process.argv[1]) {
  let src = fs.readFileSync(TOC_FILE, 'utf8'), changed = 0;
  for (const c of TOC.chapters) {
    const want = leadOf(c.file);
    if (!want || want === c.lead) continue;
    // 登録簿の章の項の lead（「{ n: 19, file: '19-tcp.html', …」から次の「lead: '…'」まで）を書き換える
    const re = new RegExp("(\\{ n: " + c.n + ", file: '" + c.file.replace(/[.]/g, '\\.') + "'[\\s\\S]*?lead: ')((?:\\\\.|[^'\\\\])*)(')");
    if (!re.test(src)) { console.error('登録簿に第' + c.n + '章の lead が見つからない'); process.exitCode = 1; continue; }
    src = src.replace(re, (m, a, b, z) => a + js(want) + z);
    changed++;
    console.log('更新: 第' + c.n + '章 →', want);
  }
  if (changed) fs.writeFileSync(TOC_FILE, src);
  console.log('lead を更新した数:', changed);
}
