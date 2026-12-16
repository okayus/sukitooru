#!/usr/bin/env node
/* ============================================================
   ニュースのページを作る (tools/build-news.mjs)

   news/*.md（README.md を除く）を、場面に分けたページ news/<同じ名前>.html にし、
   一覧のページ news/index.html、月ごとのページ news/YYYY-MM.html、タグの一覧 news/tags.html、タグごとのページ news/tag-<id>.html、
   ノートのデータ news/news-data.js、news/README.md の一覧の表（印の行の間）を作り直す。
   ノートを足したり直したりしたら走らせる:  node tools/build-news.mjs
   news/ の .html と news-data.js はすべてこの道具が作る（手で置かない。元のノートが無い .html は消す）。
   ノートの書き方（どの見出しが場面になるか）は news/README.md。

   一覧のページは、層の地図（assets/news-graph.js が描く）、新着（新しい順の PER_SCENE 件）、月ごと（月のページへのリンク）、
   詳しいノート（日刊でないノート）、教材に無い（ノートが挙げた、教材に無い概念）。月のページにも、その月の層の地図を置く。
   日刊のノート（毎朝 1 件を自動で書くノート。行だけの印 <!-- kind: daily --> を持つ）は、新着と月のページに出る。

   ノートの層（assets/layers.js の id）は、章へのリンクと、要点の最初の文の「第N章」の層の和。中心の層は、
   行だけの印 <!-- layer: id, id --> の先頭。無ければ、要点の最初の文に出る章で最も多い層（同数は「層」の場面の表で多い方）、
   それも無ければ「層」の場面の表で最も多い層。教材に無い概念は <!-- missing: 名前、名前 --> に書く。
   近い場面は、その名前（「（」より前）と「教材に無い」を含む表の行・箇条書き・段落の、章の場面へのリンクから拾う。
   タグは <!-- tags: … -->（内容のタグ）・<!-- prereqs: … -->（前提のタグ）・<!-- tag-candidates: … -->（語彙に無い語）に書く。
   読み方と語彙は assets/tags.js（日刊の検査と同じ checkNote）。別名は正規の名前に読み替え、語彙に入った候補は内容のタグにする。

   読める Markdown は、ノートで使う分だけ: 見出し（# ## ###）、段落、箇条書き（入れ子は 1 段）、
   表、`コード`、**太字**、[リンク](URL) と [リンク][参照]・参照の定義、> 引用、``` で囲んだコード。
   公開版の URL（https://sukitooru.shiraoka.workers.dev/…）へのリンクは、ページから見た相対パスに直す。

   台本（```anim <部品> のブロック。docs/layers-plan.md §3 P6）: 台本のある ## の場面は動きの場面になる。左に台本より前の文（リード）・
   段階の説明欄・台本より後の文、右に部品（assets/parts/<部品>.js、詳しいノートだけは news/anim/<部品>.js も）が描く図。
   台本の読み方と検査は assets/anim-script.js（tools/news-pr-check.mjs と同じもの）、場面の組み立ては assets/anim.js。
   段階の本文の Markdown はここで HTML にし（章の場面へのリンクは板を開く）、ノートの文字は部品が SVG の文字として描く。

   苔むすへの記録の導線（assets/kokemusu.js）: ノートのページに、苔むすに渡す中身（題とリンク、「透き通る」と内容のタグ、向き）を埋める。
   「苔むすに積む」は持ち主の端末だけに出る。中身が苔むすの契約に合うかは tools/kokemusucheck.mjs（このページを作った後に走らせる）。

   前提のクイズ（mazuoboeru）: 作るたびに mazuoboeru の公開のタグの一覧を引き、前提のタグの札に「クイズ」を添え、タグのページにクイズへの
   リンクを置き、タグの一覧にクイズ待ち（クイズが無い前提のタグ）の場面を置く。引けないときと --no-quiz では、どれも出さずに作る。
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const L = createRequire(import.meta.url)('../assets/layers.js');
const AS = createRequire(import.meta.url)('../assets/anim-script.js');
const T = createRequire(import.meta.url)('../assets/tags.js');
const K = createRequire(import.meta.url)('../assets/kokemusu.js');
const NEWS = path.join(ROOT, 'news');
const SITE = 'https://sukitooru.shiraoka.workers.dev/';
const MZO = 'https://mazuoboeru.shiraoka.workers.dev';   // 持ち主の mazuoboeru（クイズの URL は MZO/#/quiz/<id>）
const REPO = 'https://github.com/okayus/sukitooru/blob/main/news/';
const PER_SCENE = 6;   // 一覧の 1 場面に並べるノートの数（1画面版で収まる数）
const PER_MONTHS = 24;   // 「月ごと」の 1 場面に並べる月の数（4 列 × 6 行）
const PER_MISSING = 24;   // 「教材に無い」の 1 場面に並べる概念の数（3 列 × 8 行）
const CANDIDATE = 3;   // この数のノートに出た「教材に無い」概念は、章の候補として印を付ける
const CARD_LAYERS = 5;   // 一覧のカードに出す層の札の数（ほかは「ほか N」）
const CARD_TAGS = 3;   // 一覧のカードに出す内容のタグの数（ほかは「ほか N」）
const PER_TAGS = 24;   // タグの一覧の「クイズ待ち」の 1 場面に並べるタグの数（3 列 × 8 行）
// タグの一覧の「候補」の 1 場面に並べる札の数。1280x688 に 9 字の名前なら 290 個ほど収まる。名前が長くても収まるよう、その半分
const PER_CANDS = 150;
const COVER_NOTES = 6;   // タグのページの表紙に題を並べるノートの数（内容と前提を合わせて。1280x688 で、題がどれも 2 行に折れ、2 組とも「ほか N 件」が付いても収まる）。残りは「ほか N 件」で場面へ
const QUIZ_COVER = 3;   // タグのページの表紙に題を並べるクイズの数。超えたら表紙には数だけ出し、題は「クイズ」の場面に並べる（mazuoboeru のクイズはこのリポジトリと関わりなく増える）
const PER_QUIZ = 21;   // 「クイズ」の 1 場面に並べるクイズの数（3 列 × 7 行。1280x688 で題がどれも 3 行に折れても収まる）
const RE_DAILY = /^<!--\s*kind:\s*daily\s*-->\s*$/m;   // 日刊のノートの印（行だけの注釈。本文には出ない）
const RE_LAYER = /^<!--\s*layer:\s*([^>]*?)\s*-->\s*$/m;   // 層の指定。先頭が中心の層
const RE_MISSING = /^<!--\s*missing:\s*([^>]*?)\s*-->\s*$/m;   // 教材に無い概念（「、」で区切る）

/* ---------- 章の一覧（帯に使う）。部・章・題・読む順は章の登録簿（assets/toc.js）から ---------- */
// 帯の組は登録簿の札（部か、まとめた部。第VIII・IX部は「実物を読む」の 1 つ。docs/plans/site-improvements.md §3 の 1）
const TOC = createRequire(import.meta.url)('../assets/toc.js');
const chapters = TOC.chapters.map((c) => ({ n: c.n, file: c.file, title: c.title, part: c.part }));

/* ---------- Markdown ---------- */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plain = (s) => s.replace(/`([^`]+)`/g, '$1').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1');
/* 行をつなぐ。英数字どうしの間だけ空白を入れる（日本語の行は詰める） */
const joinLines = (ls) => ls.reduce((a, l) => (a && /[A-Za-z0-9.,)]$/.test(a) && /^[A-Za-z0-9(]/.test(l) ? a + ' ' + l : a + l), '');

/* リンク先を news/ のページから見た場所にする。ノートどうしのリンク（.md）は .html に */
function href(url) {
  if (url.startsWith(SITE)) return '../' + url.slice(SITE.length);
  if (!/^[a-z]+:/i.test(url) && !url.startsWith('#')) return url.replace(/\.md(?=#|$)/, '.html');
  return url;
}

/* 章の場面へのリンク h（../chapters/28-compiler.html#s2）を、掘り下げの板の行き先（28-compiler.html#s2.4）にする。
   段階は、リンクが #s2.4 と指していればそれ、無ければリンクの直後の「の段階4」（「の段階4・5」「の段階2〜4」は最初の数） */
function drillTo(h, after) {
  const m = /(?:^|\/)chapters\/(\d\d-[a-z0-9-]+\.html)(?:#s(\d+)(?:\.(\d+))?)?$/.exec(h);
  if (!m) return '';
  const st = m[3] || (/^\s*の段階\s*(\d+)/.exec(after || '') || [])[1];
  return m[1] + (m[2] ? '#s' + m[2] + (st ? '.' + st : '') : '');
}

/* opt.drill なら、章の場面へのリンクに data-to（drillTo）を付ける（層の歩きの表。押すと板を開く） */
function inline(s, refs, opt) {
  const keep = [];
  const hold = (h) => '\u0000' + (keep.push(h) - 1) + '\u0000';
  const fmt = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/`([^`]+)`/g, (_, c) => hold('<code>' + esc(c) + '</code>'));
  s = s.replace(/\[([^\]]+)\](?:\(([^)\s]+)\)|\[([^\]]*)\])/g, (m, text, url, ref, off, str) => {
    const u = url !== undefined ? url : refs.get((ref || text).toLowerCase());
    if (u === undefined) return m;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u) && !/^https?:/i.test(u)) return hold(fmt(text));   // http(s)・相対・# のほか（javascript: など）はリンクにしない
    const h = href(u);
    const ch = /(^|\/)chapters\/\d\d-/.test(h);
    const attr = /^https?:/.test(h) ? ' target="_blank" rel="noopener"' : ch ? ' class="nw-ch"' : '';
    const to = opt && opt.drill && ch ? drillTo(h, str.slice(off + m.length)) : '';
    return hold(`<a href="${esc(h)}"${attr}${to ? ` data-to="${esc(to)}"` : ''}>${fmt(text)}</a>`);
  });
  s = fmt(s);
  while (/\u0000\d+\u0000/.test(s)) s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[Number(i)]);
  return s;
}

/* 表の行をセルに分ける（`…` の中の | では分けない） */
function cells(row) {
  let s = row.trim().replace(/^\|/, '');
  if (/[^\\]\|$/.test(s)) s = s.slice(0, -1);
  const out = [];
  let cur = '', code = false;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\' && s[k + 1] === '|') { cur += '|'; k++; continue; }
    if (c === '`') code = !code;
    if (c === '|' && !code) { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  out.push(cur.trim());
  return out;
}

const RE_ITEM = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const RE_START = /^(#{1,6}\s|```|>|\s*([-*]|\d+\.)\s|\s*\|)/;

function parse(src) {
  const refs = new Map();
  const lines = [];
  let fenced = false;   // ``` の中の行は参照の定義として拾わない（台本やコードの行がそう見えても消さない）
  for (const raw of src.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^```/.test(raw)) fenced = !fenced;
    const m = !fenced && /^\s{0,3}\[([^\]]+)\]:\s*(\S+)\s*$/.exec(raw);
    if (m) refs.set(m[1].toLowerCase(), m[2]);
    else lines.push(raw);
  }
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    let m;
    if (!l.trim()) { i++; continue; }
    if (/^\s*<!--/.test(l)) {   // 行だけの注釈は読み飛ばす
      while (i < lines.length && !/-->/.test(lines[i])) i++;
      i++;
    } else if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) {
      const tab = /<!--\s*tab:\s*(.*?)\s*-->/.exec(m[2]);
      blocks.push({ t: 'h', level: m[1].length, text: m[2].replace(/<!--[\s\S]*?-->/g, '').trim(), tab: tab ? tab[1] : '' });
      i++;
    } else if (/^```/.test(l)) {
      const info = l.slice(3).trim(), body = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) body.push(lines[i]);
      i++;
      // ```anim <部品> は台本（中身は assets/anim-script.js が読む。readNote が script を付ける）
      if (/^anim(\s|$)/.test(info)) blocks.push({ t: 'anim', part: info.slice(4).trim(), text: body.join('\n') });
      else blocks.push({ t: 'code', text: body.join('\n') });
    } else if (/^\s*\|/.test(l) && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] || '')) {
      const rows = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) rows.push(cells(lines[i]));
      blocks.push({ t: 'table', head: rows[0], rows: rows.slice(2) });
    } else if (RE_ITEM.test(l)) {
      const items = [];
      for (; i < lines.length && lines[i].trim(); i++) {
        const mm = RE_ITEM.exec(lines[i]);
        const last = items[items.length - 1];
        if (mm && mm[1].length < 2) items.push({ text: mm[3], sub: [], subTag: 'ul' });
        else if (mm && last) { last.sub.push(mm[3]); last.subTag = /\d/.test(mm[2]) ? 'ol' : 'ul'; }
        else if (last) { if (last.sub.length) last.sub[last.sub.length - 1] = joinLines([last.sub[last.sub.length - 1], lines[i].trim()]); else last.text = joinLines([last.text, lines[i].trim()]); }
        else break;
      }
      blocks.push({ t: /\d/.test(RE_ITEM.exec(l)[2]) ? 'ol' : 'ul', items });
    } else if (/^>/.test(l)) {
      const body = [];
      for (; i < lines.length && /^>/.test(lines[i]); i++) body.push(lines[i].replace(/^>\s?/, '').trim());
      blocks.push({ t: 'quote', text: joinLines(body) });
    } else {
      const body = [];
      for (; i < lines.length && lines[i].trim() && !RE_START.test(lines[i]); i++) body.push(lines[i].trim());
      blocks.push({ t: 'p', text: joinLines(body) });
    }
  }
  return { blocks, refs };
}

function render(bs, refs, opt) {
  return bs.map((b) => {
    if (b.t === 'p') return `<p>${inline(b.text, refs)}</p>`;
    if (b.t === 'ul' || b.t === 'ol') {
      return `<${b.t}>${b.items.map((it) => `<li>${inline(it.text, refs)}${it.sub.length ? `<${it.subTag}>${it.sub.map((x) => `<li>${inline(x, refs)}</li>`).join('')}</${it.subTag}>` : ''}</li>`).join('')}</${b.t}>`;
    }
    if (b.t === 'table') {
      const head = b.head.map((h) => `<th>${inline(h, refs)}</th>`).join('');
      const rows = b.rows.map((r) => `<tr>${r.map((c, k) => `<td data-label="${esc(plain(b.head[k] || ''))}">${inline(c, refs, opt)}</td>`).join('')}</tr>`).join('\n');
      return `<div class="tbl-wrap"><table class="plain stack nw-tbl"><thead><tr>${head}</tr></thead><tbody>\n${rows}\n</tbody></table></div>`;
    }
    if (b.t === 'quote') return `<blockquote>${inline(b.text, refs)}</blockquote>`;
    if (b.t === 'anim') return '';   // 台本は動きの場面（animScene）が図にする
    // 長い行は pre の中で横に送る（.nw-body pre の overflow-x: auto）。data-scroll-x は、verify.mjs がその中身を縦読み版のはみ出しに数えない印
    if (b.t === 'code') return `<pre data-scroll-x><code>${esc(b.text)}</code></pre>`;
    const lv = Math.min(6, b.level);   // 場面の中の #### 以下
    return `<h${lv}>${inline(b.text, refs)}</h${lv}>`;
  }).join('\n');
}

/* ---------- 台本（assets/anim-script.js） ---------- */
/* 台本の down: の行き先（28-compiler.html#s2.4）が在るか。章のファイル、場面の section、段階の数（const sK = { steps: [ の 1 段階 1 行） */
const chapterSrc = new Map();
function chapterOk(to) {
  const m = /^(\d\d-[a-z0-9-]+\.html)#s(\d+)(?:\.(\d+))?$/.exec(to);
  if (!m) return '行き先の形が正しくない';
  const file = path.join(ROOT, 'chapters', m[1]);
  if (!chapterSrc.has(m[1])) chapterSrc.set(m[1], fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null);
  const html = chapterSrc.get(m[1]);
  if (html === null) return '章のファイルが無い';
  if (!html.includes(`id="s${m[2]}"`)) return `場面${m[2]} が無い`;
  if (m[3]) {
    const b = new RegExp(`const\\s+s${m[2]}\\s*=\\s*\\{[\\s\\S]*?steps:\\s*\\[([\\s\\S]*?)\\n\\s*\\],?`).exec(html);
    const n = b ? b[1].split('\n').filter((ln) => /^\s*\{\s*title:/.test(ln)).length : 0;
    if (n && Number(m[3]) > n) return `場面${m[2]} の段階は ${n} まで`;
  }
  return null;
}
/* 詳しいノートが使える手書きの部品（news/anim/<名前>.js） */
const customPart = (name) => /^[a-z][a-z0-9-]*$/.test(name) && fs.existsSync(path.join(NEWS, 'anim', name + '.js'));

/* ---------- 層（assets/layers.js） ---------- */
const keyOf = (p) => (p.sc ? `${p.ch}-${p.sc}` : `${p.ch}`);
const byKey = (a, b) => { const [a1, a2 = 0] = a.split('-').map(Number), [b1, b2 = 0] = b.split('-').map(Number); return a1 - b1 || a2 - b2; };
const sceneName = (k) => { const [ch, sc] = k.split('-'); return `第${ch}章` + (sc ? ` 場面${sc}` : ''); };
const sceneHref = (k) => { const [ch, sc] = k.split('-').map(Number); const c = chapters.find((x) => x.n === ch); return c ? `../chapters/${c.file}${sc ? '#s' + sc : ''}` : ''; };
const layerName = (id) => L.byId[id].name;

/* Markdown の文の中の、章へのリンク（{ ch, sc }） */
const RE_LINK = /\[([^\]]+)\](?:\(([^)\s]+)\)|\[([^\]]*)\])/g;
function linksIn(text, refs) {
  const out = [];
  for (const m of text.matchAll(RE_LINK)) {
    const u = m[2] !== undefined ? m[2] : refs.get((m[3] || m[1]).toLowerCase());
    const p = u && L.parse(href(u));
    if (p) out.push(p);
  }
  return out;
}
/* 文が指す章: リンクと、リンクの外の「第N章」「第N章 場面K」「第N・M章」 */
function sentenceRefs(text, refs) {
  const out = linksIn(text, refs);
  for (const m of text.replace(RE_LINK, ' ').matchAll(/第(\d+(?:[・、]\d+)*)章(?:\s*場面\s*(\d+))?/g)) {
    const chs = m[1].split(/[・、]/).map(Number);
    chs.forEach((ch, k) => { if (L.chapters[ch]) out.push({ ch, sc: k === chs.length - 1 && m[2] ? Number(m[2]) : 0 }); });
  }
  return out;
}
const layersOf = (ps) => new Set(ps.flatMap((p) => L.of(p.ch, p.sc)));
/* 層ごとに、いくつの集まり（表の行・文の参照）に出たかと、最初に出た位置 */
function tally(sets) {
  const c = new Map();
  sets.forEach((s, k) => s.forEach((id) => { const x = c.get(id); if (x) x.n++; else c.set(id, { n: 1, k }); }));
  return c;
}
/* 最も多く出た層。同数なら tie（別の数え）で多い方、それも同じなら先に出た方 */
function top(c, tie) {
  const n = (m, id) => (m && m.get(id) ? m.get(id).n : 0);
  return [...c.keys()].sort((a, b) => n(c, b) - n(c, a) || n(tie, b) - n(tie, a) || c.get(a).k - c.get(b).k)[0];
}
/* 教材に無い概念の近い場面: 名前（「（」より前）を含み「教材に無い」とも書いた行・項目・段落の、章の場面へのリンク。
   そういう所が無ければ、名前を含む所のリンク */
function nearScenes(name, units, refs) {
  const key = name.split('（')[0].trim().toLowerCase();
  const has = units.filter((u) => plain(u).toLowerCase().includes(key));
  const said = has.filter((u) => u.includes('教材に無い'));
  return [...new Set((said.length ? said : has).flatMap((u) => linksIn(u, refs)).filter((p) => p.sc).map(keyOf))].sort(byKey);
}

/* ---------- ノート 1 件 ---------- */
/* # が題、## 要点 は表紙のリード、ほかの ## が場面 1 つ、場面の中の ### が 1画面版の列 1 つ */
function readNote(file) {
  const src = fs.readFileSync(path.join(NEWS, file), 'utf8');
  const { blocks, refs } = parse(src);
  const n = { file, slug: file.replace(/\.md$/, ''), date: file.slice(0, 10), month: file.slice(0, 7), daily: RE_DAILY.test(src), title: '', head: [], lead: [], scenes: [] };
  let into = n.head;
  for (const b of blocks) {
    if (b.t === 'h' && b.level === 1 && !n.title) n.title = b.text.replace(/\s*（\d{4}-\d\d-\d\d）$/, '');
    else if (b.t === 'h' && b.level === 2 && b.text === '要点') into = n.lead;
    else if (b.t === 'h' && b.level === 2) {
      const sc = { title: b.text, tab: b.tab || b.text, groups: [{ title: '', blocks: [] }] };
      n.scenes.push(sc);
      into = sc.groups[0].blocks;
    } else if (b.t === 'h' && b.level === 3 && n.scenes.length) {
      const sc = n.scenes[n.scenes.length - 1];
      if (!sc.groups[0].blocks.length && !sc.groups[0].title) sc.groups.shift();
      sc.groups.push({ title: b.text, blocks: [] });
      into = sc.groups[sc.groups.length - 1].blocks;
    } else into.push(b);
  }
  const first = n.lead.find((b) => b.t === 'p');
  n.leadFirst = first ? (first.text.match(/^.*?。/) || [first.text])[0] : '';
  n.refs = refs;

  /* 台本: 形を確かめ（日刊の検査と同じ assets/anim-script.js）、ブロックに段階ごとの姿を付ける。順はノートの中の順 */
  const ac = AS.checkNote(src, { daily: n.daily, custom: n.daily ? null : customPart, chapterOk });
  if (ac.errors.length) throw new Error(`news/${file} の台本:\n  ` + ac.errors.join('\n  '));
  const animBlocks = [];
  n.scenes.forEach((s, k) => s.groups.forEach((g) => g.blocks.forEach((b) => { if (b.t === 'anim') animBlocks.push({ b, k }); })));
  // checkNote（行を見る）と、この道具の Markdown の読み方（ブロックを見る）で台本の数が違う。checkNote が拾わない形の崩れ
  if (animBlocks.length !== ac.blocks.length) throw new Error(`news/${file}: 台本 ${ac.blocks.length} つ（${ac.blocks.map((b) => b.line + ' 行目').join('・')}）のうち、場面の中の台本に読めたのは ${animBlocks.length} つ。\`\`\`anim の行の前後に空行を置く`);
  n.anims = animBlocks.map(({ b, k }, j) => { b.script = ac.blocks[j].script; return { k: k + 1, block: b, part: b.part, script: b.script, custom: !AS.GENERIC.includes(b.part) }; });

  /* ノートがリンクしている章（帯に印を付ける）。台本の down: の行き先も、章の場面へのリンクとして数える */
  const downs = n.anims.flatMap((a) => a.script.steps.flatMap((s) => s.down.map((d) => SITE + 'chapters/' + d.to)));
  const all = [...refs.values(), ...[...src.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]), ...downs];
  n.chapters = [...new Set(all.map((u) => /chapters\/(\d\d)-[a-z0-9-]+\.html/.exec(href(u))).filter(Boolean).map((m) => Number(m[1])))].sort((a, b) => a - b);

  /* 層と中心の層 */
  const links = all.map((u) => L.parse(href(u))).filter(Boolean);
  n.sceneKeys = [...new Set(links.map(keyOf))].sort(byKey);
  const layerScene = n.scenes.find((s) => s.tab === '層');
  const table = layerScene && layerScene.groups.flatMap((g) => g.blocks).find((b) => b.t === 'table');
  const tableCount = tally(table ? table.rows.map((r) => layersOf(linksIn(r.join(' | '), refs))) : []);
  const leadRefs = sentenceRefs(n.leadFirst, refs);
  const leadCount = tally(leadRefs.map((p) => layersOf([p])));
  n.pinned = (RE_LAYER.exec(src) || [, ''])[1].split(/[、,\s]+/).filter(Boolean);
  for (const id of n.pinned) if (!L.byId[id]) throw new Error(`news/${file}: layer の ${id} は assets/layers.js に無い`);
  const set = new Set([...layersOf(links), ...layersOf(leadRefs), ...n.pinned]);
  n.center = n.pinned[0] || top(leadCount, tableCount) || top(tableCount) || [...set][0] || '';
  const order = (id) => L.layers.indexOf(L.byId[id]);
  const cnt = (m, id) => (m.get(id) ? m.get(id).n : 0);
  n.layers = [...set].sort((a, b) => (b === n.center) - (a === n.center) || cnt(tableCount, b) - cnt(tableCount, a) || cnt(leadCount, b) - cnt(leadCount, a) || order(a) - order(b));

  /* 教材に無い概念 */
  const units = [];
  const put = (bs) => bs.forEach((b) => {
    if (b.t === 'table') b.rows.forEach((r) => units.push(r.join(' | ')));
    else if (b.t === 'ul' || b.t === 'ol') b.items.forEach((it) => { units.push(it.text); it.sub.forEach((x) => units.push(x)); });
    else if (b.t === 'p' || b.t === 'quote') units.push(b.text);
  });
  put(n.head); put(n.lead); n.scenes.forEach((s) => s.groups.forEach((g) => put(g.blocks)));
  n.missing = (RE_MISSING.exec(src) || [, ''])[1].split('、').map((s) => s.trim()).filter(Boolean).map((name) => ({ name, near: nearScenes(name, units, refs) }));
  n.walk = walkOf(n, layerScene, refs);

  /* タグ（assets/tags.js）。数の決まりは日刊の検査が確かめる。ここでは語彙に無い名前だけを止める */
  const tg = T.checkNote(src, { daily: n.daily, isLayer: (s) => !!L.byId[s] });
  if (tg.errors.length) throw new Error(`news/${file} のタグ:\n  ` + tg.errors.join('\n  '));
  tg.warnings.forEach((w) => console.warn(`注意 news/${file}: ${w}`));
  n.tags = [...tg.tags, ...tg.promoted.map((p) => p.tag)];
  n.prereqs = tg.prereqs;
  n.candidates = tg.candidates;
  return n;
}

/* 文の中の、章へのリンク（{ ch, sc, to }。to は掘り下げの板の行き先） */
function chLinks(text, refs) {
  const out = [];
  for (const m of text.matchAll(RE_LINK)) {
    const u = m[2] !== undefined ? m[2] : refs.get((m[3] || m[1]).toLowerCase());
    const h = u && href(u), p = h && L.parse(h), to = p && drillTo(h, text.slice(m.index + m[0].length));
    if (to) out.push({ ...p, to });
  }
  return out;
}
/* 層の歩き: 「層」の場面の表（層 | 起きること | 章・場面 の 3 列）の行を段階にする。場面が列（###）に分かれている、
   表が無いか 2 つ以上ある、列の形が違う、行が 2 つより少ないときは null（表のまま出す）。
   行ごとに、章の場面へのリンク（l: 行き先・層・「教材に無い」で始まる欄なら近い場面）と、
   その行が挙げる教材に無い概念（m: n.missing の番号。名前（「（」より前）と「教材に無い」を含む行）を持つ */
function walkOf(n, sc, refs) {
  if (!sc || sc.groups.length !== 1 || sc.groups[0].title) return null;
  const bs = sc.groups[0].blocks, tables = bs.filter((b) => b.t === 'table');
  if (tables.length !== 1) return null;
  const tb = tables[0], ti = bs.indexOf(tb), head = tb.head.map((h) => plain(h).trim());
  if (head.length !== 3 || head[0] !== '層' || !head[2].includes('章') || tb.rows.length < 2 || tb.rows.some((r) => r.length !== 3)) return null;
  const keys = n.missing.map((m) => m.name.split('（')[0].trim().toLowerCase());
  const rows = tb.rows.map((r) => {
    const near = plain(r[2]).trim().startsWith('教材に無い'), seen = new Set(), l = [];
    for (const x of chLinks(r[2], refs)) {
      if (seen.has(x.to)) continue;
      seen.add(x.to);
      l.push({ to: x.to, ids: L.of(x.ch, x.sc), n: near ? 1 : 0 });
    }
    const all = plain(r.join(' | ')).toLowerCase();
    const m = r.join(' ').includes('教材に無い') ? keys.map((k, i) => (k && all.includes(k) ? i : -1)).filter((i) => i >= 0) : [];
    return { l, m };
  });
  return { k: n.scenes.indexOf(sc) + 1, before: bs.slice(0, ti), table: tb, after: bs.slice(ti + 1), rows };
}

/* 全章の帯。リンクしている章に印を付け、その章へのリンクにする */
function strip(on, label) {
  const set = new Set(on);
  const groups = TOC.cardList().map((cd) => {
    const p = cd.id, name = cd.short, cs = cd.chapters;
    const cellsHtml = cs.map((c) => set.has(c.n)
      ? `<a class="nw-cell on" href="../chapters/${esc(c.file)}" title="第${c.n}章 ${esc(c.title)}">${c.n}</a>`
      : `<span class="nw-cell" title="第${c.n}章 ${esc(c.title)}">${c.n}</span>`).join('');
    return `<div class="nw-grp" style="--n:${cs.length}"><span class="nw-part">${p} ${esc(name)}</span><div class="nw-cells">${cellsHtml}</div></div>`;
  }).join('');
  const names = on.map((k) => { const c = chapters.find((x) => x.n === k); return c ? `第${k}章 ${c.title}` : `第${k}章`; });
  return `<div class="nw-strip" role="group" aria-label="${esc(label)}: ${esc(names.join('、') || 'なし')}">${groups}</div>`;
}

/* 層の札。中心の層を先頭に太字で。札は一覧の層の地図（場面 1）をその層で絞るリンク。max があれば残りは「ほか N」 */
function layerChips(n, max) {
  const shown = max ? n.layers.slice(0, max) : n.layers;
  const more = n.layers.length - shown.length;
  return `<p class="nw-layers" aria-label="層（先頭が中心の層）">${shown.map((id) => `<a class="chip nw-lc${id === n.center ? ' c' : ''}" href="index.html?layer=${id}#s1" title="${esc(layerName(id))}${id === n.center ? '（中心の層）' : ''}">${esc(L.label(id))}</a>`).join('')}${more > 0 ? `<span class="chip nw-more" title="${esc(n.layers.slice(shown.length).map(layerName).join('、'))}">ほか ${more}</span>` : ''}</p>`;
}

/* タグの札（角の丸い札。押すとタグのページ）。pre があれば、前提のタグを「前提」の後に破線の札で並べる。
   mazuoboeru にクイズがある前提のタグには「クイズ」を添える（クイズへのリンクはタグのページに置く） */
const tagChip = (t, pre) => {
  const q = pre ? quizzesOf(t).length : 0;
  return `<a class="chip nw-tag${pre ? ' p' : ''}" href="tag-${esc(t.id)}.html" title="${pre ? '前提のタグ' : '内容のタグ'}「${esc(t.name)}」のページ${q ? `（mazuoboeru のクイズ ${q} 個へのリンクがある）` : ''}">${esc(t.name)}${q ? '<span class="nw-q">クイズ</span>' : ''}</a>`;
};
function tagChips(tags, pre = [], max = 0) {
  if (!tags.length && !pre.length) return '';
  const shown = max ? tags.slice(0, max) : tags, more = tags.slice(shown.length);
  return `<p class="nw-tags" aria-label="タグ">${shown.map((t) => tagChip(t)).join('')}${more.length ? `<span class="chip nw-more" title="${esc(more.map((t) => t.name).join('、'))}">ほか ${more.length}</span>` : ''}${pre.length ? `<span class="nw-tl">前提</span>${pre.map((t) => tagChip(t, true)).join('')}` : ''}</p>`;
}

/* ---------- ページの骨組み ---------- */
const STYLE = `<style>
  /* ニュースのページだけのスタイル（tools/build-news.mjs が書く） */
  .sc-nw { grid-template-areas: "sh" "text"; }
  .fit .sc-nw { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); grid-template-areas: "sh" "text"; }
  .nw-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.15rem; align-content: start; }
  .fit .nw-body { grid-template-columns: var(--cols, minmax(0, 1fr)); column-gap: 40px; }
  .fit .nw-body.nw-narrow { max-width: 60em; }
  .nw-body h3 { font-family: var(--display); font-weight: 700; font-size: 1.05rem; line-height: 1.5; }
  .nw-body h4 { font-weight: 600; font-size: 0.95rem; }
  .nw-body ul, .nw-body ol { padding-left: 1.3em; display: grid; gap: 0.35rem; }
  .nw-body li > ul, .nw-body li > ol { margin-top: 0.3rem; }
  .nw-body blockquote { border-left: 3px solid var(--rule); padding-left: 0.9rem; color: var(--fg-mid); }
  .nw-body pre { background: var(--inset); border-radius: 4px; padding: 0.6rem 0.8rem; overflow-x: auto; font-size: 0.8rem; }
  .nw-tbl b { font-weight: 600; }
  table.nw-tbl td[data-label]::before { border-left: 0; padding-left: 0; }   /* 縦読み版の見出しの色見本（章の表で使う）は出さない */
  a.nw-ch { white-space: nowrap; text-decoration: underline dotted; text-decoration-color: var(--fg-dim); text-underline-offset: 0.22em; }
  a.nw-ch:hover { text-decoration-style: solid; text-decoration-color: var(--fg); }
  .nw-meta { list-style: none; padding: 0; margin-top: 1rem; display: grid; gap: 0.2rem; font-size: 0.84rem; line-height: 1.7; color: var(--fg-mid); }
  .fit .nw-meta { margin-top: 18px; }
  .nw-meta li { padding-left: 1em; text-indent: -1em; }
  .nw-meta li::before { content: "・"; }

  /* 全章の帯。部の帯が 1 行に並ぶのは、章の数 × 14px と部の間（6px ずつ）の和が帯の幅以下の間。1280×688 の 2 列のカードの帯は約 725px で、部が 9 つなら 48 章まで並ぶ */
  .nw-strip { display: flex; flex-wrap: wrap; gap: 6px 6px; margin-top: 1rem; }
  .nw-grp { flex: var(--n) 1 calc(var(--n) * 14px); min-width: 0; display: grid; gap: 2px; }
  .nw-part { font-size: 0.68rem; line-height: 1.5; color: var(--fg-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-left: 2px solid var(--rule); padding-left: 3px; }
  .nw-cells { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 2px; }
  .nw-cell { font-family: var(--mono); font-size: 0.68rem; line-height: 1.75rem; text-align: center; border-radius: 3px; background: var(--inset); color: var(--fg-dim); text-decoration: none; }
  a.nw-cell.on { background: var(--fg); color: var(--surface); font-weight: 600; }
  a.nw-cell.on:hover { outline: 2px solid var(--fg-dim); outline-offset: 1px; }

  /* 一覧 */
  .sc-nwlist { grid-template-areas: "sh" "tbl"; }
  .fit .sc-nwlist { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); grid-template-areas: "sh" "tbl"; }
  .nw-cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.9rem; align-content: start; }
  .fit .nw-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 20px; }
  .nw-card { background: var(--surface); border: 1px solid var(--rule); border-radius: 6px; padding: 0.75rem 0.95rem 0.8rem; display: grid; gap: 0.35rem; align-content: start; }
  .nw-card .nw-date, .nw-month .nw-date { font-family: var(--mono); font-size: 0.72rem; letter-spacing: 0.06em; color: var(--fg-dim); }
  .nw-card h3 { font-family: var(--display); font-weight: 700; font-size: 1.02rem; line-height: 1.5; }
  .nw-card h3 a { text-decoration: none; }
  .nw-card h3 a:hover { text-decoration: underline; text-underline-offset: 0.2em; }
  .nw-card .nw-lead, .nw-month .nw-lead { font-size: 0.86rem; line-height: 1.7; color: var(--fg-mid); }
  .nw-card .nw-strip { margin-top: 0.35rem; }

  /* 月ごと */
  .nw-months { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.6rem; align-content: start; }
  .fit .nw-months { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px 16px; }
  .nw-month { background: var(--surface); border: 1px solid var(--rule); border-radius: 6px; padding: 0.6rem 0.9rem 0.65rem; display: grid; gap: 0.1rem; align-content: start; color: var(--fg); text-decoration: none; }
  .nw-month:hover { border-color: var(--fg-dim); }
  .nw-month b { font-family: var(--display); font-weight: 700; font-size: 1.02rem; line-height: 1.5; }

  /* 層の札（中心の層は太字） */
  .nw-layers { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .nw-card .nw-layers { margin-top: 0.2rem; }
  .nw-eyebrow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 1rem; margin-bottom: 0.9rem; }
  .nw-eyebrow .eyebrow { margin-bottom: 0; }
  a.nw-lc { text-decoration: none; }
  a.nw-lc:hover { border-color: var(--fg-dim); color: var(--fg); }
  a.nw-lc.c { color: var(--fg); border-color: var(--fg); font-weight: 600; }
  .nw-more { color: var(--fg-dim); border-style: dashed; }

  /* タグの札（角の丸い札。前提のタグは破線） */
  .nw-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; }
  .sc-cover .nw-tags { margin-top: 0.5rem; }
  .nw-chead { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 0.8rem; }
  .nw-chead .nw-tags { justify-content: flex-end; gap: 0.25rem; }
  .nw-chead .nw-tag { line-height: 1.45; }
  a.nw-tag { border-radius: 999px; padding: 0 0.6rem; color: var(--fg); border-color: var(--fg-dim); text-decoration: none; }
  a.nw-tag:hover { border-color: var(--fg); }
  a.nw-tag.p { border-style: dashed; color: var(--fg-mid); }
  .nw-q { margin-left: 0.4rem; padding-left: 0.4rem; border-left: 1px dashed var(--fg-dim); font-size: 0.68rem; font-weight: 600; color: var(--fg); }
  .nw-tl { font-size: 0.72rem; color: var(--fg-dim); margin-left: 0.5rem; }
  .nw-unused { font-size: 0.86rem; line-height: 1.9; color: var(--fg-mid); }

  /* 層の地図（assets/news-graph.js が中身を入れる） */
  .sc-nwmap { grid-template-areas: "sh" "left" "fig"; }
  .fit .sc-nwmap { grid-template-columns: 31fr 69fr; grid-template-rows: auto minmax(0, 1fr); grid-template-areas: "sh sh" "left fig"; }
  .fit .sc-nwmap .a-left { align-self: stretch; min-height: 0; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
  .nwg-ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; font-size: 0.8rem; color: var(--fg-mid); }
  .nwg-seg { display: inline-flex; border: 1px solid var(--rule); border-radius: 4px; overflow: hidden; }
  .nwg-seg button { font: inherit; padding: 0.15rem 0.65rem; background: var(--surface); color: var(--fg-mid); border: 0; cursor: pointer; }
  .nwg-seg button + button { border-left: 1px solid var(--rule); }
  .nwg-seg button[aria-pressed="true"] { background: var(--fg); color: var(--surface); }
  .nwg-chip { display: inline-flex; align-items: center; border: 1px solid var(--fg); border-radius: 3px; padding-left: 0.45rem; color: var(--fg); }
  .nwg-chip button { font: inherit; border: 0; background: none; cursor: pointer; color: var(--fg-mid); padding: 0 0.4rem; }
  .nwg-list { list-style: none; padding: 0; margin-top: 0.7rem; display: grid; gap: 0.25rem; align-content: start; }
  .fit .nwg-list { overflow-y: auto; min-height: 0; padding-right: 4px; }
  .nwg-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0.6rem; border-left: 3px solid transparent; padding: 0.3rem 0.5rem 0.35rem 0.6rem; border-radius: 0 4px 4px 0; }
  .nwg-list li.on { border-left-color: var(--c-x); background: var(--inset); }
  .nwg-list li.nwg-none { display: block; color: var(--fg-dim); font-size: 0.86rem; }
  .nwg-pick { font: inherit; text-align: left; background: none; border: 0; padding: 0; cursor: pointer; color: var(--fg); display: grid; gap: 0.05rem; min-width: 0; }
  .nwg-pick .d { font-family: var(--mono); font-size: 0.7rem; color: var(--fg-dim); }
  .nwg-pick b { font-weight: 600; font-size: 0.88rem; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .nwg-pick .c { font-size: 0.74rem; color: var(--fg-mid); }
  .nwg-list a { font-size: 0.8rem; white-space: nowrap; }
  .nwg-foot { font-size: 0.78rem; line-height: 1.6; color: var(--fg-dim); margin-top: 0.6rem; }
  .nwg-box { cursor: pointer; }
  .nwg-box:focus-visible { outline: none; }
  .nwg-box:focus-visible rect { stroke: var(--fg); stroke-width: 2.5; }

  /* 層の歩き（assets/news-graph.js の walk）。1画面版は表を段階（説明欄と行の一覧）に置き換え、縦読み版は表を縦に並べる */
  .sc-nwwalk { grid-template-areas: "sh" "lead" "fig" "tbl" "after"; }
  .sc-nwwalk .a-panel, .sc-nwwalk .a-mbar, .fit .sc-nwwalk .a-tbl { display: none; }
  .fit .sc-nwwalk .a-panel { display: block; }
  .sc-nwwalk .drill-list { display: none; }   /* 板の行き先は、説明欄の「章・場面」の欄のリンクと図の ↓ の札 */
  html:not(.fit) .sc-nwwalk .drill-badges { display: none; }   /* 縦読み版は、表の章と場面のリンクで板を開く */
  .nw-fit { display: none; }
  .fit .nw-fit { display: inline; }
  .fit .nw-phone { display: none; }
  .nw-route { list-style: none; padding: 0; }
  .nw-route li + li { margin-top: 1px; }
  .nw-route a { display: grid; grid-template-columns: 1.6rem minmax(0, 1fr); align-items: baseline; padding: 0.1rem 0.6rem 0.12rem 0.45rem; border-left: 3px solid transparent; border-radius: 0 4px 4px 0; color: var(--fg-mid); text-decoration: none; font-size: 0.86rem; line-height: 1.6; }
  .nw-route a:hover { color: var(--fg); background: var(--hl); }
  .nw-route .n { font-family: var(--mono); font-size: 0.74rem; color: var(--fg-dim); }
  .nw-route .t { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nw-route b { color: var(--fg); }
  .nw-route li.on a { border-left-color: var(--c-x); background: var(--inset); color: var(--fg); }
  .nw-route li.on .n { color: var(--c-x); font-weight: 600; }
  .nw-ref { margin-top: 0.55rem; font-size: 0.86rem; line-height: 1.7; color: var(--fg-mid); }
  .nw-ref-l { font-family: var(--mono); font-size: 0.7rem; color: var(--fg-dim); border: 1px solid var(--rule); border-radius: 3px; padding: 0 0.35rem; margin-right: 0.5rem; white-space: nowrap; }
  .nw-wtbl tbody { counter-reset: nw-row; }
  .nw-wtbl tbody tr { counter-increment: nw-row; }
  .nw-wtbl table.stack td[data-label]:first-child::before { content: counter(nw-row); font-family: var(--mono); font-size: 0.74rem; color: var(--fg-dim); min-width: 1.4rem; margin-right: 0.2rem; }

  /* 教材に無い */
  .nw-miss { list-style: none; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.55rem 1.4rem; align-content: start; }
  .fit .nw-miss { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px 28px; }
  /* 行末の全角の閉じ括弧を半角に詰めない（text-spacing-trim の既定 normal）。詰めて 1 行に収めた行も、文字の箱は詰める前の幅で、
     縦読み版では場面の右端を越える（「CI の秘密の受け渡し（secrets と environment）」で 4.7px） */
  .nw-miss li { display: grid; gap: 0.1rem; border-left: 2px dashed var(--rule); padding-left: 0.7rem; text-spacing-trim: space-all; }
  .nw-miss li.cand { border-left: 2px solid var(--c-x); }
  .nw-miss b { font-weight: 600; }
  .nw-miss .nw-n { font-family: var(--mono); font-size: 0.78rem; color: var(--fg-mid); margin-left: 0.4rem; }
  .nw-miss .cand-mark { color: var(--c-x); border-color: var(--c-x); margin-left: 0.4rem; }
  .nw-miss small { font-size: 0.8rem; line-height: 1.6; color: var(--fg-mid); }

  /* タグの一覧（候補は破線） */
  .nw-tlist { list-style: none; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.55rem 1.4rem; align-content: start; }
  .fit .nw-tlist { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px 28px; }
  .nw-tlist li { display: grid; gap: 0.1rem; border-left: 2px solid var(--rule); padding-left: 0.7rem; }
  .nw-tlist li.cand { border-left-style: dashed; }
  .nw-tlist b { font-weight: 600; }
  .nw-tlist .nw-n { font-family: var(--mono); font-size: 0.78rem; color: var(--fg-mid); margin-left: 0.4rem; }
  .nw-tlist small { font-size: 0.8rem; line-height: 1.6; color: var(--fg-mid); }

  /* タグの一覧の「タグ」の場面。層の地図の列に分け、1 行に 1 つの層（左に層の名前、右に札）。札の右の数は付いたノートの数 */
  .nw-tmap { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.6rem; align-content: start; }
  .fit .nw-tmap { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 24px 28px; }
  .nw-tband { grid-column: 1 / -1; }
  .nw-tcol { display: grid; gap: 0.45rem; align-content: start; }
  .nw-tcol h3 { font-size: 0.78rem; font-weight: 600; letter-spacing: 0.06em; color: var(--fg-dim); padding-bottom: 0.3rem; border-bottom: 1px solid var(--rule-soft); }
  .nw-tcol h3:not(:first-child) { margin-top: 0.9rem; }
  .nw-tlay { display: grid; grid-template-columns: 7em minmax(0, 1fr); column-gap: 0.5rem; align-items: baseline; }
  .nw-tlay h4 { font-size: 0.74rem; font-weight: 500; line-height: 1.4; color: var(--fg-mid); }
  .nw-tmap .nw-tags, .nw-cands { gap: 0.3rem; }
  /* 名前は 30 字まで（tags.js の MAX_LEN）。列より長い札は折り返す */
  .nw-tmap a.nw-tag, .nw-cands a.nw-tag { white-space: normal; overflow-wrap: anywhere; }
  .nw-tc { margin-left: 0.4rem; padding-left: 0.4rem; border-left: 1px solid var(--rule); color: var(--fg-mid); }
  a.nw-tag.c { border-style: dashed; }

  /* タグのページの表紙の、ノートの題（押すとノートを開く） */
  .nw-tn h2 { font-size: 0.78rem; font-weight: 600; letter-spacing: 0.06em; color: var(--fg-dim); margin: 0 0 0.4rem; }
  .nw-tn ol + h2 { margin-top: 1.4rem; }
  .nw-tn ol { list-style: none; margin: 0; padding: 0; display: grid; }
  .nw-tn li { border-top: 1px solid var(--rule-soft); }
  .nw-tn li:last-child { border-bottom: 1px solid var(--rule-soft); }
  .nw-tn li > a { display: grid; gap: 0.1rem; padding-block: 0.45rem; color: var(--fg); text-decoration: none; }
  .nw-tn .d { font-family: var(--mono); font-size: 0.72rem; letter-spacing: 0.06em; color: var(--fg-dim); }
  .nw-tn b { font-weight: 600; font-size: 0.95rem; line-height: 1.55; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .nw-tn li > a:hover b { text-decoration: underline; text-underline-offset: 0.22em; }
  .nw-tn li.more > a { font-size: 0.84rem; color: var(--fg-mid); }
  .nw-tn li.more > a:hover { color: var(--fg); }

  /* 前後のノート（ノートの最後の場面）。1画面版は見出しの札と上部バーの ‹ › で移り、縦読み版はページの終わりにも題つきで置く */
  .nw-end { margin-top: 0.5rem; }
  .fit .nw-end { display: none; }
  a.nw-near { color: var(--fg); border-color: var(--fg-dim); text-decoration: none; }

  /* 苔むすに積む（assets/kokemusu.js が持ち主の端末だけに置く）。1画面版は上部バーのボタン（収まらなければ表紙の下）、
     縦読み版は表紙のタグの下（top）とページの終わり（end） */
  .nw-koke { display: grid; justify-items: start; gap: 0.5rem; font-size: 0.84rem; line-height: 1.7; color: var(--fg-mid); }
  .nw-koke.top { margin-top: 0.75rem; }
  .nw-koke.end { margin-top: 2.75rem; padding-top: 1.75rem; border-top: 1px solid var(--rule); }
  .fit .nw-koke { display: none; }
  .nw-koke a { font-weight: 600; font-size: 0.95rem; color: var(--fg); text-decoration: none; border: 1px solid var(--fg-dim); border-radius: 4px; padding: 0.3rem 0.9rem; }
  .nw-koke a:hover { border-color: var(--fg); }
</style>`;

/* graph があるページは、層の地図（assets/news-graph.js）を場面 graph.k に描く。graph.opts はその場面の絞り込み。
   walk があるページは、場面 walk.k を層の歩き（同じファイルの YT_NEWS_GRAPH.walk）にする。walk.data はその値。
   anims（[{ k, part, custom, data }]）は、場面 k を台本の動きの場面（assets/anim.js の YT_ANIM.scene）にする。
   部品は assets/parts/<part>.js、手書きの部品（custom）は news/anim/<part>.js。
   koke（ノートのページだけ）は苔むすに渡す中身（assets/kokemusu.js の post）。どのページも kokemusu.js を読む（?kokemusu= を受けるため） */
function page({ title, description, body, meta, graph, walk, anims = [], koke = null }) {
  const scripts = ['../assets/kokemusu.js'].concat(graph ? ['../assets/layers.js', 'news-data.js', '../assets/news-graph.js'] : walk ? ['../assets/layers.js', '../assets/news-graph.js'] : []);
  if (anims.length) scripts.push('../assets/anim.js', ...[...new Set(anims.map((a) => (a.custom ? 'anim/' : '../assets/parts/') + a.part + '.js'))]);
  const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
  const entries = [];
  if (walk) entries.push(`s${walk.k}: YT_NEWS_GRAPH.walk(document.getElementById('s${walk.k}'), ${json(walk.data)})`);
  anims.forEach((a) => entries.push(`s${a.k}: YT_ANIM.scene(document.getElementById('s${a.k}'), ${json(a.data)})`));
  const scenes = entries.length ? `, scenes: { ${entries.join(', ')} }` : '';
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<link rel="icon" href="../assets/icon.svg" type="image/svg+xml">
<!-- このページは tools/build-news.mjs が news/ の Markdown から作る（手で直さない） -->
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="article">
<meta property="og:locale" content="ja_JP">
<meta property="og:site_name" content="透き通る">
<meta property="og:image" content="https://sukitooru.shiraoka.workers.dev/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="透き通る — 電子から画素まで。本編の 6 部の層を 1 本の道が通り抜ける図">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans+JP:wght@400;500;600&family=Zen+Kaku+Gothic+New:wght@700&display=swap">
<link rel="stylesheet" href="../assets/base.css">
<script src="../assets/engine.js"></script>
${scripts.map((s) => `<script src="${s}"></script>\n`).join('')}${STYLE}
</head>
<body>
<div class="app">
<main class="scenes">

${body}

</main>
</div>

<script>
${graph ? `YT_NEWS_GRAPH.mount(document.getElementById('s${graph.k}'), ${JSON.stringify(graph.opts)});\n` : ''}YT.chapter({ meta: ${json(meta)}${scenes} });
${koke ? `YT_KOKEMUSU.mount(${json(koke)});\n` : ''}</script>
</body>
</html>
`;
}

const KEYS = '上のタブで場面を選ぶ。<kbd>↓</kbd><kbd>↑</kbd>（または右上の <kbd>‹</kbd><kbd>›</kbd>）で場面を移る。';
const cardsKeys = (w) => `${w}の四角い札はそのノートの層（太字が中心の層）、丸い札は内容のタグ（押すとタグのページ）、帯は全 ${chapters.length} 章を部ごとに並べたもので、塗りつぶした番号がリンクしている章。`;
const CARDS_KEYS = cardsKeys('一覧');

/* ノートのページ。newer・older は、新しい順の並び（一覧の新着と同じ）で隣り合うノート（無ければ undefined）。
   表紙の移動と最後の場面の見出しに、両方へのリンクを置く（縦読み版は最後の場面の終わりにも、題つきで置く）。
   上部バーの › は最後の場面から古いノートの表紙へ、‹ は場面1 から新しいノートの最後の場面へ進む（章の前後と同じ通し方。新着の順に読み進める） */
function notePage(n, newer, older) {
  const nearA = (x, word, cls) => (x ? `<a${cls ? ` class="${cls}"` : ''} href="${esc(x.slug)}.html" title="${word}：${esc(plain(x.title))}">${word === '新しいノート' ? `‹ ${word}` : `${word} ›`}</a>` : '');
  const nearChips = nearA(newer, '新しいノート', 'chip nw-near') + nearA(older, '古いノート', 'chip nw-near');
  const nearEnd = newer || older ? `\n  <nav class="chnav nw-end" aria-label="前後のノート">${older ? `<a class="next" href="${esc(older.slug)}.html"><small>古いノート</small> ${esc(plain(older.title))} ›</a>` : ''}${newer ? `<a href="${esc(newer.slug)}.html">‹ <small>新しいノート</small> ${esc(plain(newer.title))}</a>` : ''}<a href="index.html">ニュースの一覧</a></nav>` : '';
  const head = n.head.map((b) => (b.t === 'ul' || b.t === 'ol' ? b.items.map((it) => `<li>${inline(it.text, n.refs)}</li>`).join('') : `<li>${inline(b.text || '', n.refs)}</li>`)).join('');
  const lead = n.lead.map((b) => (b.t === 'p' ? `<p class="standfirst">${inline(b.text, n.refs)}</p>` : render([b], n.refs))).join('\n');
  const toc = n.scenes.map((s, i) => `<li><a href="#s${i + 1}" data-go="${i + 1}"><span class="n">${i + 1}</span>${inline(s.title, n.refs)}</a></li>`).join('\n      ');
  // 図の番号は、層の歩きと動きの場面を、ページの中の順に 1 から
  const figs = n.scenes.map((s, i) => (n.walk && n.walk.k === i + 1) || n.anims.some((a) => a.k === i + 1));
  const figNo = (k) => figs.slice(0, k).filter(Boolean).length;
  const scenes = n.scenes.map((s, i) => {
    const k = i + 1;
    if (n.walk && n.walk.k === k) return walkScene(n, s, k, figNo(k));
    const an = n.anims.find((a) => a.k === k);
    if (an) return animScene(n, s, k, an, figNo(k));
    // 列の幅は、表のある列を 3、ない列を 2 の割合にする。表の無い 1 列だけの場面は、行が長くなりすぎないよう幅を絞る
    const hasTable = s.groups.map((g) => g.blocks.some((b) => b.t === 'table'));
    const cols = s.groups.length > 1 ? hasTable.map((t) => (t ? '3fr' : '2fr')).join(' ') : '';
    const narrow = s.groups.length === 1 && !hasTable[0] ? ' nw-narrow' : '';
    const groups = s.groups.map((g) => `<div class="col">${g.title ? `<h3>${inline(g.title, n.refs)}</h3>\n` : ''}${render(g.blocks, n.refs)}</div>`).join('\n');
    const last = k === n.scenes.length;
    return `<!-- ================= ${k} ${esc(s.title)} ================= -->
<section class="scene sc-nw" id="s${k}" data-tab="${esc(s.tab)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>${inline(s.title, n.refs)}</h2>${last && nearChips ? `\n    <p class="sh-meta">${nearChips}</p>` : ''}
  </header>
  <div class="nw-body a-text${narrow}"${cols ? ` style="--cols: ${cols}"` : ''}>
${groups}
  </div>${last ? nearEnd : ''}
</section>`;
  }).join('\n\n');
  const eyebrow = `ニュースから層へ ／ ${n.daily ? '日刊 ／ ' : ''}${n.date}`;
  const body = `<!-- ================= 表紙 ================= -->
<section class="scene sc-cover on" id="s0" data-tab="表紙" aria-labelledby="h-s0">
  <div class="a-main">
    <div class="nw-eyebrow"><p class="eyebrow">${esc(eyebrow)}</p>${layerChips(n, CARD_LAYERS)}</div>
    <h1 id="h-s0">${inline(n.title, n.refs)}</h1>
    ${tagChips(n.tags, n.prereqs)}
    ${lead}
    <ul class="nw-meta">${head}</ul>
    ${strip(n.chapters, 'このノートがリンクしている章')}
  </div>
  <nav class="toc a-toc" aria-labelledby="h-toc">
    <h2 id="h-toc">構成</h2>
    <ol>
      ${toc}
    </ol>
    <!-- 操作の説明は構成の列に置く。左の列は題・札・要点・帯で 1280x688 の高さを使い切る -->
    <p class="keys fit-only">${KEYS}上の四角い札はこのノートの層（太字が中心の層。押すと層の地図で絞る）、題の下の丸い札はタグ（破線は前提のタグ、「クイズ」はクイズのある前提。押すとタグのページ）、帯の塗りつぶした番号はリンクしている章。</p>
  </nav>
  <footer class="cover-foot a-foot">
    <nav class="chnav" aria-label="移動"><a class="next" href="#s1" data-go="1">読む ›</a>${nearA(newer, '新しいノート')}${nearA(older, '古いノート')}<a href="index.html">ニュースの一覧</a><a href="${esc(n.month)}.html">${esc(monthLabel(n.month))}</a><a href="../index.html">目次</a><a href="../glossary.html#s1">用語索引</a></nav>
    <p>元のノート: <a href="${REPO}${esc(n.file)}" target="_blank" rel="noopener">news/${esc(n.file)}</a></p>
  </footer>
</section>

${scenes}`;
  return page({
    title: `${n.title} — ニュースから層へ`,
    description: plain(n.leadFirst),
    body,
    meta: {
      eyebrow, title: n.title, home: 'index.html', actions: [{ href: 'index.html', label: 'ニュースの一覧' }],
      ...(older ? { next: { href: `${older.slug}.html#s0`, title: plain(older.title), kind: '古いノート' } } : {}),
      ...(newer ? { prev: { href: `${newer.slug}.html`, title: plain(newer.title), kind: '新しいノート' } } : {})
    },
    walk: n.walk ? { k: n.walk.k, data: { layers: n.layers, missing: n.missing.map((m) => m.name), rows: n.walk.rows } } : null,
    anims: n.anims.map((a) => ({ k: a.k, part: a.part, custom: a.custom, data: animData(n, a) })),
    koke: K.post({ title: n.title, url: `${SITE}news/${n.slug}.html`, tags: n.tags.map((t) => t.name) })
  });
}

/* 動きの場面に渡す値: 部品の名前、台本（段階の本文は記号を外した plain だけ）、段階の本文の HTML（章の場面へのリンクは板を開く） */
function animData(n, a) {
  const script = { ...a.script, steps: a.script.steps.map((s) => { const o = { ...s }; delete o.text; return o; }) };
  return { part: a.part, script, html: a.script.steps.map((s) => inline(s.text, n.refs, { drill: true })) };
}

/* 動きの場面（台本）。左に台本より前の文（リード）・説明欄・台本より後の文、右に部品が描く図（assets/anim.js の scene） */
function animScene(n, s, k, a, fig) {
  const bs = s.groups[0].blocks, ai = bs.indexOf(a.block);
  const before = bs.slice(0, ai), after = bs.slice(ai + 1);
  return `<!-- ================= ${k} ${esc(s.title)}（動き：${esc(a.part)}） ================= -->
<section class="scene sc-anim sc-nwanim" id="s${k}" data-tab="${esc(s.tab)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>${inline(s.title, n.refs)}</h2>
  </header>
  <div class="col a-left">
    ${before.length ? `<div class="prose a-lead nw-wtext">${render(before, n.refs)}</div>` : ''}
    <div class="narr-slot a-panel"></div>${after.length ? `\n    <div class="prose a-after nw-wtext">${render(after, n.refs)}</div>` : ''}
  </div>
  <figure class="anim-fig a-fig">
    <div class="fig-scroll" data-scroll-x><svg viewBox="0 0 960 560" role="img" aria-label="${esc(AS.plain(a.script.title))}"></svg></div>
    <figcaption>図${fig}　${inline(a.script.caption, n.refs)}</figcaption>
  </figure>
</section>`;
}

/* 層の歩きの場面（assets/news-graph.js の walk が動かす）。左に表の前の文・行の一覧（1画面版）・説明欄、右に層の図。
   表は縦読み版にだけ出し（1画面版は段階に置き換える）、1画面版の説明欄の文と「章・場面」もこの表から写す */
function walkScene(n, s, k, fig) {
  const w = n.walk;
  // 行の一覧の項目はそれ自体がリンクなので、1 列目の中のリンクは文字だけにする
  const route = w.table.rows.map((r, j) => `<li><a href="#s${k}.${j + 1}" data-go="${k}" data-step="${j}"><span class="n">${j + 1}</span><span class="t">${inline(r[0].replace(RE_LINK, '$1'), n.refs)}</span></a></li>`).join('\n      ');
  const after = w.after.length ? `\n    <div class="prose a-after nw-wtext">${render(w.after, n.refs)}</div>` : '';
  return `<!-- ================= ${k} ${esc(s.title)}（層の歩き） ================= -->
<section class="scene sc-anim sc-nwwalk" id="s${k}" data-tab="${esc(s.tab)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>${inline(s.title, n.refs)}</h2>
  </header>
  <div class="col a-left">
    <div class="prose a-lead nw-wtext">${render(w.before, n.refs)}</div>
    <ol class="nw-route fit-only" aria-label="表の行（1 行が 1 段階）">
      ${route}
    </ol>
    <div class="narr-slot a-panel"></div>${after}
  </div>
  <figure class="anim-fig a-fig">
    <div class="fig-scroll" data-scroll-x><svg viewBox="0 0 960 560" role="img" aria-label="教材の 25 の層を列に並べ、このノートの表の行が触れる層を行の順に線でたどる図"></svg></div>
    <figcaption>図${fig || 1}　濃い札がこのノートの層、札の右の数字が表の行。<span class="nw-fit">x の枠がいまの行の層で、線は前の行の層から伸びる。</span><span class="nw-phone">線は行の順に層をたどる。</span>破線は「教材に無い」行（枠は近い層）。<span class="nw-fit">↓ の札で章の場面を開く。</span></figcaption>
  </figure>
  <div class="nw-wtbl a-tbl">${render([w.table], n.refs, { drill: true })}</div>
</section>`;
}

/* ---------- 一覧のカードと、カードを並べた場面 ---------- */
const monthLabel = (m) => `${m.slice(0, 4)} 年 ${Number(m.slice(5))} 月`;
/* 内容のタグは日付の行の右に、先頭の CARD_TAGS 個まで置く（日付の行を折り返さず、一覧の 1 場面に 6 枚を収めるため） */
const card = (n) => `<article class="nw-card">
  <div class="nw-chead"><p class="nw-date">${esc(n.date)}${n.daily ? ' ／ 日刊' : ''}</p>${tagChips(n.tags, [], CARD_TAGS)}</div>
  <h3><a href="${esc(n.slug)}.html">${inline(n.title, n.refs)}</a></h3>
  <p class="nw-lead">${inline(n.leadFirst, n.refs)}</p>
  ${layerChips(n, CARD_LAYERS)}
  ${strip(n.chapters, 'リンクしている章')}
</article>`;
const span = (ns) => (!ns.length ? 'まだ無い' : ns[0].date === ns[ns.length - 1].date ? ns[0].date : `${ns[ns.length - 1].date} 〜 ${ns[0].date}`);
const tocItem = (s) => `<li><a href="#s${s.k}" data-go="${s.k}"><span class="n">${s.k}</span>${esc(s.label)}</a><p>${esc(s.note)}</p></li>`;

/* ノート（新しい順）を PER_SCENE 件ずつ場面にする。k0 は最初の場面の番号。2 つ以上に分かれたら、名前に番号を付ける */
function cardScenes(notes, k0, name) {
  const chunks = [];
  for (let i = 0; i < notes.length; i += PER_SCENE) chunks.push(notes.slice(i, i + PER_SCENE));
  if (!chunks.length) chunks.push([]);
  return chunks.map((ns, i) => {
    const k = k0 + i;
    const label = name + (chunks.length > 1 ? ` ${i + 1}` : '');
    return {
      k, label, note: ns.length ? `${span(ns)} の ${ns.length} 件` : 'まだ無い',
      html: `<!-- ================= ${k} ${esc(label)} ================= -->
<section class="scene sc-nwlist" id="s${k}" data-tab="${esc(label)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>${esc(name)} — 新しい順</h2>
    <p class="sh-meta"><span class="chip">${esc(span(ns))}</span><span class="chip">塗りつぶした番号 = ノートがリンクしている章</span></p>
  </header>
  <div class="nw-cards a-tbl">
${ns.map(card).join('\n')}
  </div>
</section>`
    };
  });
}

/* 層の地図の場面。左の一覧と図の中身は assets/news-graph.js が入れる */
function graphScene(k, what) {
  return {
    k, label: '層の地図', note: `${what}を、教材の層の上に置いた図`,
    html: `<!-- ================= ${k} 層の地図 ================= -->
<section class="scene sc-nwmap" id="s${k}" data-tab="層の地図" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>層の地図 — どの層のニュースか</h2>
    <p class="sh-meta"><span class="chip">数 = その層に触れたノート</span><span class="chip">線の太さ = 両方の層に触れたノートの数</span></p>
  </header>
  <div class="nwg-side a-left"></div>
  <figure class="nwg-fig anim-fig a-fig">
    <div class="fig-scroll" data-scroll-x><svg viewBox="0 0 960 560" role="img" aria-label="教材の 25 の層を、計算機の中・通信・配信と動画・横断の列に並べ、層ごとのノートの数と、選んだノートの層を線で結んだ図"></svg></div>
    <figcaption>図1　列の中は、下ほど電子に近い層。x の枠が選んだノートの層で、線は中心の層（塗った札）から引く。下の破線の札は、そのノートが挙げた教材に無い概念。</figcaption>
  </figure>
</section>`
  };
}

/* 教材に無い概念を、出たノートの数が多い順（同数は新しい順）に PER_MISSING 個ずつ場面にする */
function missingScenes(notes, k0) {
  const map = new Map();
  for (const n of notes) {
    for (const m of n.missing) {
      if (!map.has(m.name)) map.set(m.name, { name: m.name, notes: [], near: new Set() });
      const x = map.get(m.name);
      x.notes.push(n);
      m.near.forEach((k) => x.near.add(k));
    }
  }
  const xs = [...map.values()].sort((a, b) => b.notes.length - a.notes.length || (a.notes[0].date < b.notes[0].date ? 1 : a.notes[0].date > b.notes[0].date ? -1 : 0) || a.name.localeCompare(b.name, 'ja'));
  const chunks = [];
  for (let i = 0; i < xs.length; i += PER_MISSING) chunks.push(xs.slice(i, i + PER_MISSING));
  if (!chunks.length) chunks.push([]);
  const cand = xs.filter((x) => x.notes.length >= CANDIDATE).length;
  return chunks.map((ys, i) => {
    const k = k0 + i;
    const label = '教材に無い' + (chunks.length > 1 ? ` ${i + 1}` : '');
    const item = (x) => `<li${x.notes.length >= CANDIDATE ? ' class="cand"' : ''}><span><b>${esc(x.name)}</b><span class="nw-n">${x.notes.length} 件</span>${x.notes.length >= CANDIDATE ? '<span class="chip cand-mark">章の候補</span>' : ''}</span>`
      + `<small>近い場面: ${x.near.size ? [...x.near].sort(byKey).map((s) => `<a class="nw-ch" href="${esc(sceneHref(s))}">${esc(sceneName(s))}</a>`).join('・') : 'なし'}</small>`
      + `<small>ノート: ${x.notes.map((n) => `<a href="${esc(n.slug)}.html" title="${esc(plain(n.title))}">${esc(n.date)}</a>`).join('・')}</small></li>`;
    return {
      k, label, note: ys.length ? `${xs.length} 個のうち ${i * PER_MISSING + 1}〜${i * PER_MISSING + ys.length} 個目${cand ? `。章の候補 ${cand} 個` : ''}` : 'まだ無い',
      html: `<!-- ================= ${k} ${esc(label)} ================= -->
<section class="scene sc-nwlist" id="s${k}" data-tab="${esc(label)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>教材に無い — ノートが前提にした、教材に無い概念</h2>
    <p class="sh-meta"><span class="chip">出たノートの数が多い順</span><span class="chip">${CANDIDATE} 件のノートに出たら章の候補</span></p>
  </header>
  <ul class="nw-miss a-tbl">
${ys.map(item).join('\n')}
  </ul>
</section>`
    };
  });
}

/* ニュースが出た月ごとにまとめる。新しい月から */
function byMonth(notes) {
  const map = new Map();
  for (const n of notes) { if (!map.has(n.month)) map.set(n.month, []); map.get(n.month).push(n); }
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([m, ns]) => ({ m, notes: ns, daily: ns.filter((n) => n.daily).length }));
}
const monthCount = (x) => [x.daily ? `日刊 ${x.daily} 件` : '', x.notes.length - x.daily ? `詳しいノート ${x.notes.length - x.daily} 件` : ''].filter(Boolean).join('・');

/* 月のページへのリンクを PER_MONTHS 個ずつ場面にする */
function monthScenes(ms, k0) {
  const chunks = [];
  for (let i = 0; i < ms.length; i += PER_MONTHS) chunks.push(ms.slice(i, i + PER_MONTHS));
  if (!chunks.length) chunks.push([]);
  return chunks.map((xs, i) => {
    const k = k0 + i;
    const label = '月ごと' + (chunks.length > 1 ? ` ${i + 1}` : '');
    const range = !xs.length ? 'まだ無い' : xs.length === 1 ? xs[0].m : `${xs[xs.length - 1].m} 〜 ${xs[0].m}`;
    return {
      k, label, note: xs.length ? `${range} の ${xs.length} か月分` : 'まだ無い',
      html: `<!-- ================= ${k} ${esc(label)} ================= -->
<section class="scene sc-nwlist" id="s${k}" data-tab="${esc(label)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>月ごと — ニュースが出た月</h2>
    <p class="sh-meta"><span class="chip">${esc(range)}</span><span class="chip">日刊 = 毎朝 1 件を自動で選んで書いたノート</span></p>
  </header>
  <div class="nw-months a-tbl">
${xs.map((x) => `<a class="nw-month" href="${esc(x.m)}.html"><span class="nw-date">${esc(x.m)}</span><b>${x.notes.length} 件</b><span class="nw-lead">${esc(monthCount(x))}</span></a>`).join('\n')}
  </div>
</section>`
    };
  });
}

function indexPage(notes, ms) {
  const graph = graphScene(1, `全 ${notes.length} 件のノート`);
  const fresh = cardScenes(notes.slice(0, PER_SCENE), 2, '新着');
  const mon = monthScenes(ms, 2 + fresh.length);
  const deep = cardScenes(notes.filter((n) => !n.daily), 2 + fresh.length + mon.length, '詳しいノート');
  const miss = missingScenes(notes, 2 + fresh.length + mon.length + deep.length);
  const all = [graph, ...fresh, ...mon, ...deep, ...miss];
  const body = `<!-- ================= 表紙 ================= -->
<section class="scene sc-cover on" id="s0" data-tab="表紙" aria-labelledby="h-s0">
  <div class="a-main">
    <p class="eyebrow">ニュースから層へ ／ ${notes.length} 件</p>
    <h1 id="h-s0">ニュースから層へ</h1>
    <p class="standfirst">tech ニュースを 1 件ずつ調べ、この教材のどの層の話かを、章と場面へのリンクで示したノート。各ノートは、層ごとに何が起きるかを表にする。脆弱性と事故のノートは確かなことと確かでないことを、更新のノートは解決することと前提知識を書き分ける。日刊のノートは、毎朝 1 件を自動で選んで書いた短いノートで、人は確かめていない。</p>
    <p class="keys fit-only">${KEYS}${CARDS_KEYS}</p>
  </div>
  <nav class="toc a-toc" aria-labelledby="h-toc">
    <h2 id="h-toc">構成</h2>
    <ol>
      ${all.map(tocItem).join('\n      ')}
    </ol>
  </nav>
  <footer class="cover-foot a-foot">
    <nav class="chnav" aria-label="移動"><a class="next" href="#s1" data-go="1">層の地図 ›</a><a href="#s2" data-go="2">新着</a><a href="tags.html">タグ</a><a href="../index.html">目次</a><a href="../glossary.html#s1">用語索引</a></nav>
  </footer>
</section>

${all.map((s) => s.html).join('\n\n')}`;
  return page({
    title: 'ニュースから層へ — 透き通る',
    description: 'tech ニュースを 1 件ずつ調べ、教材「透き通る」のどの層（章・場面）の話かに結びつけたノートの一覧。',
    body,
    meta: { eyebrow: 'ニュースから層へ', title: 'ニュースの一覧', home: '../index.html', actions: [{ href: '../index.html', label: '教材の目次' }] },
    graph: { k: 1, opts: { period: true } }
  });
}

/* 月のページ。x はその月、older・newer は前後の月（ノートのある月。無ければ undefined） */
function monthPage(x, older, newer) {
  const label = monthLabel(x.m);
  const scenes = [graphScene(1, `${label}のノート ${x.notes.length} 件`), ...cardScenes(x.notes, 2, '一覧')];
  const near = (y, word) => (y ? `<a href="${esc(y.m)}.html"><small>${word}</small> ${esc(monthLabel(y.m))}</a>` : '');
  const body = `<!-- ================= 表紙 ================= -->
<section class="scene sc-cover on" id="s0" data-tab="表紙" aria-labelledby="h-s0">
  <div class="a-main">
    <p class="eyebrow">ニュースから層へ ／ ${esc(x.m)} ／ ${x.notes.length} 件</p>
    <h1 id="h-s0">${esc(label)}のニュース</h1>
    <p class="standfirst">${esc(label)}に出たニュースのノート ${x.notes.length} 件（${esc(monthCount(x))}）を、新しい順に並べる。日付はニュースが出た日で、ノートを書いた日ではない。</p>
    <p class="keys fit-only">${KEYS}${CARDS_KEYS}</p>
  </div>
  <nav class="toc a-toc" aria-labelledby="h-toc">
    <h2 id="h-toc">構成</h2>
    <ol>
      ${scenes.map(tocItem).join('\n      ')}
    </ol>
  </nav>
  <footer class="cover-foot a-foot">
    <nav class="chnav" aria-label="移動"><a class="next" href="#s1" data-go="1">層の地図 ›</a><a href="#s2" data-go="2">一覧</a>${near(newer, '次の月')}${near(older, '前の月')}<a href="index.html">ニュースの一覧</a><a href="tags.html">タグ</a><a href="../index.html">目次</a></nav>
  </footer>
</section>

${scenes.map((s) => s.html).join('\n\n')}`;
  return page({
    title: `${label}のニュース — ニュースから層へ`,
    description: `${label}に出た tech ニュースを、教材「透き通る」のどの層（章・場面）の話かに結びつけたノート ${x.notes.length} 件の一覧。`,
    body,
    meta: { eyebrow: `ニュースから層へ ／ ${x.m}`, title: `${label}のニュース`, home: 'index.html', actions: [{ href: 'index.html', label: 'ニュースの一覧' }] },
    graph: { k: 1, opts: { month: x.m } }
  });
}

/* ---------- 前提のクイズ（mazuoboeru） ---------- */
/* mazuoboeru の公開のタグの一覧（GET /api/public/tag-graph。認証なし。{ tags: [{ id, name }], quizzes: [{ id, title, tagIds }] }）を引き、
   語彙のタグごとに、正規の名前か別名と key が同じタグを持つクイズを、題の順に集める。引けなければ null（リンクもクイズ待ちも出さない）。
   この一覧は mazuoboeru が公開の契約として出しているものではないので、形が違えば引けなかったものとして扱う */
let QUIZ = null;
async function loadQuizzes() {
  if (process.argv.includes('--no-quiz')) return null;
  let err;
  for (let i = 0; i < 2; i++) {   // 一時の失敗で配り直しのたびにリンクが消えないよう、1 回だけ引き直す
    try {
      const r = await fetch(MZO + '/api/public/tag-graph', { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return quizIndex(await r.json());
    } catch (e) { err = e; }
  }
  console.warn(`mazuoboeru のクイズの一覧を引けなかった（${err.message}）。前提のクイズのリンクとクイズ待ちの一覧なしで作る`);
  return null;
}
function quizIndex(g) {
  if (!g || !Array.isArray(g.tags) || !Array.isArray(g.quizzes)) throw new Error('tags と quizzes の並びが無い');
  const keyOf = new Map(g.tags.filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string').map((t) => [t.id, T.key(t.name)]));
  const byKey = new Map();
  for (const q of g.quizzes) {
    // id は URL の # の後ろに入れるので、UUID の字だけを通す
    if (!q || typeof q.id !== 'string' || !/^[0-9a-f-]{8,64}$/i.test(q.id) || typeof q.title !== 'string' || !Array.isArray(q.tagIds)) continue;
    for (const id of q.tagIds) {
      const k = keyOf.get(id);
      if (!k) continue;
      if (!byKey.has(k)) byKey.set(k, new Map());
      byKey.get(k).set(q.id, { id: q.id, title: q.title, url: `${MZO}/#/quiz/${q.id}` });
    }
  }
  return new Map(T.tags.map((t) => {
    const qs = new Map();
    for (const a of [t.name].concat(t.alias || [])) for (const [id, q] of byKey.get(T.key(a)) || []) qs.set(id, q);
    return [t.id, [...qs.values()].sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0))];
  }));
}
const quizzesOf = (t) => (QUIZ && QUIZ.get(t.id)) || [];
/* その層を持つ章（assets/layers.js の chapters） */
const layerChapters = (id) => chapters.filter((c) => (L.chapters[c.n] || []).includes(id));
/* タグのページの「クイズ」の場面。クイズが QUIZ_COVER 個以下なら置かない（表紙に題を並べる）。k0 は最初の場面の番号 */
function quizScenes(qs, k0) {
  if (qs.length <= QUIZ_COVER) return [];
  const chunks = [];
  for (let i = 0; i < qs.length; i += PER_QUIZ) chunks.push(qs.slice(i, i + PER_QUIZ));
  return chunks.map((ys, i) => {
    const k = k0 + i;
    const label = 'クイズ' + (chunks.length > 1 ? ` ${i + 1}` : '');
    return {
      k, label, note: chunks.length > 1 ? `${qs.length} 個のうち ${i * PER_QUIZ + 1}〜${i * PER_QUIZ + ys.length} 個目` : `${qs.length} 個`,
      html: `<!-- ================= ${k} ${esc(label)} ================= -->
<section class="scene sc-nwlist" id="s${k}" data-tab="${esc(label)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>mazuoboeru のクイズ — 題の順</h2>
    <p class="sh-meta"><span class="chip">${qs.length} 個</span><span class="chip">押すと mazuoboeru で開く</span></p>
  </header>
  <ul class="nw-tlist a-tbl">
${ys.map((q) => `<li><a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.title)}</a></li>`).join('\n')}
  </ul>
</section>`
    };
  });
}

/* ---------- タグ（assets/tags.js） ---------- */
/* 語彙の順に、内容のタグに持つノート（notes）と、前提のタグに持つノート（pre）を集める。どちらも新しい順 */
function tagIndex(notes) {
  const m = new Map(T.tags.map((t) => [t.id, { t, notes: [], pre: [] }]));
  for (const n of notes) {
    n.tags.forEach((t) => m.get(t.id).notes.push(n));
    n.prereqs.forEach((t) => m.get(t.id).pre.push(n));
  }
  return [...m.values()];
}
const tagUsed = (x) => x.notes.length + x.pre.length > 0;
const tagCount = (x) => [x.notes.length ? `内容 ${x.notes.length} 件` : '', x.pre.length ? `前提 ${x.pre.length} 件` : ''].filter(Boolean).join('・');
const tagAbout = '内容のタグはノートが何の話か、前提のタグはノートを読むのに要る知識のうち層より細かいもの。';

/* タグのページの表紙に題を並べる数を、内容のタグに持つノート（nc 件）と前提にするノート（np 件）に分ける。合わせて COVER_NOTES まで。
   収まらなければ、どちらにも半分までを先に配り、余りを残っている方に回す */
function coverSplit(nc, np) {
  if (nc + np <= COVER_NOTES) return [nc, np];
  const half = Math.floor(COVER_NOTES / 2);
  let a = Math.min(nc, half), b = Math.min(np, half);
  a += Math.min(nc - a, COVER_NOTES - a - b);
  b += Math.min(np - b, COVER_NOTES - a - b);
  return [a, b];
}
/* 表紙の題の一覧の 1 組。ns は新しい順のノート、shown は題を並べる数、scenes はその組のカードの場面（cardScenes）。
   並べきれなければ、残りの件数と、残りが載るカードの場面へのリンクを最後に置く */
function coverNotes(label, ns, shown, scenes) {
  const li = (n) => `<li><a href="${esc(n.slug)}.html"><span class="d">${esc(n.date)}${n.daily ? ' ／ 日刊' : ''}</span><b>${inline(n.title, n.refs)}</b></a></li>`;
  const rest = ns.length - shown;
  const k1 = rest ? scenes[Math.floor(shown / PER_SCENE)].k : 0, k2 = scenes[scenes.length - 1].k;
  return `<h2>${esc(label)}</h2>
    <ol>
      ${ns.slice(0, shown).map(li).join('\n      ')}${rest ? `\n      <li class="more"><a href="#s${k1}" data-go="${k1}">ほか ${rest} 件（場面 ${k1}${k2 > k1 ? `〜${k2}` : ''}）</a></li>` : ''}
    </ol>`;
}

/* タグのページ。表紙に、そのタグを内容のタグに持つノートと前提のタグに持つノートの題を、新しい順に並べる（押すとノートを開く）。
   場面には同じノートを新しい順のカードで並べる。
   表紙に mazuoboeru のクイズへのリンクを置く。無ければ、前提のタグのときだけクイズ待ちの一覧（wait）を指す */
function tagPage(x, wait) {
  const { t } = x;
  const a = x.notes.length ? cardScenes(x.notes, 1, 'ノート') : [];
  const b = x.pre.length ? cardScenes(x.pre, 1 + a.length, '前提にするノート') : [];
  const [na, nb] = coverSplit(x.notes.length, x.pre.length);
  const list = [a.length ? coverNotes('ノート', x.notes, na, a) : '', b.length ? coverNotes('前提にするノート', x.pre, nb, b) : ''].filter(Boolean).join('\n    ');
  const qs = quizzesOf(t);
  const q = quizScenes(qs, 1 + a.length + b.length);
  const scenes = [...a, ...b, ...q];
  const what = [x.notes.length ? `内容のタグに持つノート ${x.notes.length} 件` : '', x.pre.length ? `前提のタグに持つノート ${x.pre.length} 件` : ''].filter(Boolean).join('と、');
  const quiz = !QUIZ ? ''
    : q.length ? `<li>mazuoboeru のクイズ: ${qs.length} 個（<a href="#s${q[0].k}" data-go="${q[0].k}">場面 ${q[0].k}${q.length > 1 ? `〜${q[q.length - 1].k}` : ''}</a>）</li>`
    : qs.length ? `<li>mazuoboeru のクイズ: ${qs.map((z) => `<a href="${esc(z.url)}" target="_blank" rel="noopener">${esc(z.title)}</a>`).join('、')}</li>`
    : x.pre.length ? `<li>mazuoboeru のクイズ: まだ無い（<a href="${esc(wait)}">クイズ待ちの一覧</a>）</li>` : '';
  const meta = quiz + (t.layer ? `<li>層: <a href="index.html?layer=${esc(t.layer)}#s1">${esc(layerName(t.layer))}</a>（層の地図で絞る）</li>` : '<li>層: 層をまたぐ語</li>')
    + (t.alias && t.alias.length ? `<li>別名: ${esc(t.alias.join('、'))}（mazuoboeru のタグや表記の揺れ。ノートには正規の名前を書く）</li>` : '');
  const body = `<!-- ================= 表紙 ================= -->
<section class="scene sc-cover on" id="s0" data-tab="表紙" aria-labelledby="h-s0">
  <div class="a-main">
    <p class="eyebrow">ニュースから層へ ／ タグ ／ ${esc(tagCount(x))}</p>
    <h1 id="h-s0">${esc(t.name)}</h1>
    <p class="standfirst">「${esc(t.name)}」を${what}を、新しい順に並べる。${tagAbout}</p>
    <ul class="nw-meta">${meta}</ul>
    <p class="keys fit-only">${KEYS}題を押すと、そのノートを開く。${cardsKeys('場面のカード')}</p>
  </div>
  <nav class="nw-tn a-toc" aria-label="このタグのノート">
    ${list}
  </nav>
  <footer class="cover-foot a-foot">
    <nav class="chnav" aria-label="移動"><a class="next" href="#s1" data-go="1">${esc(scenes[0].label)} ›</a><a href="tags.html">タグの一覧</a><a href="index.html">ニュースの一覧</a><a href="../index.html">目次</a></nav>
  </footer>
</section>

${scenes.map((s) => s.html).join('\n\n')}`;
  return page({
    title: `${t.name} — タグ — ニュースから層へ`,
    description: `「${t.name}」のタグが付いた tech ニュースのノート（${tagCount(x)}）の一覧。`,
    body,
    meta: { eyebrow: 'ニュースから層へ ／ タグ', title: t.name, home: 'tags.html', actions: [{ href: 'tags.html', label: 'タグの一覧' }] }
  });
}

/* タグの一覧の並び: 付いたノートの数が多い順（同数は内容のタグに持つノートが多い順、語彙の順） */
const tagOrder = (a, b) => b.notes.length + b.pre.length - a.notes.length - a.pre.length || b.notes.length - a.notes.length || T.tags.indexOf(a.t) - T.tags.indexOf(b.t);
/* 札の右の数。読み上げでは「名前（N 件）」になる */
const chipCount = (n) => `<span class="nw-tc"><span class="vh">（</span>${n}<span class="vh"> 件）</span></span>`;
/* タグの一覧の札。数は付いたノートの数（内容と前提の和）で、内訳と別名は title に置く。前提のタグとしてだけ付いたタグは破線 */
const mapChip = (x) => `<a class="chip nw-tag${x.notes.length ? '' : ' p'}" href="tag-${esc(x.t.id)}.html" title="${esc(tagCount(x) + (x.t.alias && x.t.alias.length ? `。別名: ${x.t.alias.join('、')}` : ''))}">${esc(x.t.name)}${chipCount(x.notes.length + x.pre.length)}</a>`;
const MAP_JOIN = { media: 'net' };   // 配信と動画の列は、タグが少ないので通信の列の下に置く
const WAIT_SCENE = 2;   // タグの一覧の「クイズ待ち」の場面の番号（「タグ」の次。タグのページがリンクする）

/* タグの一覧の「タグ」の場面の中身。付いたタグ used を、層の地図の列（layers.js の cols）に分け、列の中は上の層から 1 行ずつ、
   左に層の名前、右に札を並べる。横断も row の大きい方を上にする（関数型は型とメモリ・コンパイラの上の層）。層の中は tagOrder。
   層をまたぐタグ（layer の無いタグ）は、列の下の全幅の帯に置く。
   どちらも、語彙が増えても 1280x688 に収まるための形。層の名前を見出しの行にすると層 1 つごとに 1 行分高くなり、
   層をまたぐタグを 1 つの列にすると、その列だけが伸びる */
function tagMap(used) {
  const by = new Map();
  for (const x of used) {
    const k = x.t.layer || '';
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(x);
  }
  const chips = (xs) => `<p class="nw-tags">${xs.sort(tagOrder).map(mapChip).join('')}</p>`;
  const cols = new Map();
  for (const c of L.cols) {
    const ls = L.layers.filter((l) => l.col === c.id && by.has(l.id)).sort((p, q) => q.row - p.row);
    if (!ls.length) continue;
    const at = cols.has(MAP_JOIN[c.id]) ? MAP_JOIN[c.id] : c.id;
    if (!cols.has(at)) cols.set(at, []);
    // 短い名前で出す層（伝送・リンク・配信・データ構造）は、正式名を .vh で添える（h4 の title は読み上げられない）
    const name = (l) => (l.short ? `<span aria-hidden="true">${esc(l.short)}</span><span class="vh">${esc(l.name)}</span>` : esc(l.name));
    cols.get(at).push(`<h3>${esc(c.name)}</h3>\n${ls.map((l) => `<div class="nw-tlay"><h4${l.short ? ` title="${esc(l.name)}"` : ''}>${name(l)}</h4>${chips(by.get(l.id))}</div>`).join('\n')}`);
  }
  const band = by.has('') ? [`<div class="nw-tcol nw-tband">\n<h3>層をまたぐ</h3>\n${chips(by.get(''))}\n</div>`] : [];
  return `<div class="nw-tmap a-tbl" style="--n: ${Math.max(1, cols.size)}">
${[...cols.values()].map((g) => `<div class="nw-tcol">\n${g.join('\n')}\n</div>`).concat(band).join('\n')}
  </div>`;
}

/* タグの一覧のページ。付いたタグ（層ごと）、クイズ待ち（mazuoboeru を引けたときだけ）、候補（ノートが挙げた語彙に無い語）、語彙の残り */
function tagsPage(xs, notes) {
  const used = xs.filter(tagUsed);
  const rest = xs.filter((x) => !tagUsed(x));
  const cm = new Map();
  for (const n of notes) for (const c of n.candidates) {
    const k = T.key(c);
    if (!cm.has(k)) cm.set(k, { name: c, notes: [] });
    cm.get(k).notes.push(n);
  }
  const cands = [...cm.values()].sort((a, b) => b.notes.length - a.notes.length || (a.notes[0].date < b.notes[0].date ? 1 : a.notes[0].date > b.notes[0].date ? -1 : 0));
  const section = (k, label, h2, chips, inner) => `<!-- ================= ${k} ${esc(label)} ================= -->
<section class="scene sc-nwlist" id="s${k}" data-tab="${esc(label)}" aria-labelledby="h-s${k}">
  <header class="sh a-sh">
    <h2 id="h-s${k}"><span class="n">${k}</span>${esc(h2)}</h2>
    <p class="sh-meta">${chips.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</p>
  </header>
  ${inner}
</section>`;
  const scenes = [{
    k: 1, label: 'タグ', note: used.length ? `付いている ${used.length} 個を、層ごとに` : 'まだ無い',
    html: section(1, 'タグ', 'タグ — 層ごとに、付いたノートの数が多い順', ['下ほど電子に近い層', '数 = 付いたノート', '破線 = 前提のタグとしてだけ付いた'],
      used.length ? tagMap(used) : '<p class="nw-unused a-tbl">まだ無い。</p>')
  }];
  // クイズ待ち: 前提のタグに持つノートがあり、mazuoboeru にクイズが無いタグ。前提にするノートの多い順。mazuoboeru を引けなければ場面を置かない
  const kq = QUIZ ? 1 + scenes.length : 0;
  if (kq && kq !== WAIT_SCENE) throw new Error(`クイズ待ちの場面が ${kq} で、タグのページのリンク（WAIT_SCENE = ${WAIT_SCENE}）と合わない`);
  if (QUIZ) {
    const pre = xs.filter((x) => x.pre.length);
    const wait = pre.filter((x) => !quizzesOf(x.t).length).sort((a, b) => b.pre.length - a.pre.length || T.tags.indexOf(a.t) - T.tags.indexOf(b.t));
    const chs = (t) => (t.layer ? `層: ${esc(L.label(t.layer))}（${layerChapters(t.layer).map((c) => `<a href="../chapters/${esc(c.file)}" title="${esc(c.title)}">第${c.n}章</a>`).join('・')}）` : '層をまたぐ');
    const waitItem = (x) => `<li class="cand"><span><a href="tag-${esc(x.t.id)}.html"><b>${esc(x.t.name)}</b></a><span class="nw-n">前提 ${x.pre.length} 件</span></span><small>${chs(x.t)}。ノート: ${x.pre.map((n) => `<a href="${esc(n.slug)}.html" title="${esc(plain(n.title))}">${esc(n.date)}</a>`).join('・')}</small></li>`;
    if (wait.length > PER_TAGS) throw new Error(`クイズ待ちが ${wait.length} 個あり、1 つの場面（${PER_TAGS} 個）に収まらない。場面を分ける`);
    scenes.push({
      k: kq, label: 'クイズ待ち', note: wait.length ? `${wait.length} 個` : '無い',
      html: section(kq, 'クイズ待ち', 'クイズ待ち — mazuoboeru にクイズが無い前提のタグ', [`前提のタグ ${pre.length} 個のうち ${wait.length} 個`, '前提にするノートの多い順'],
        wait.length ? `<ul class="nw-tlist a-tbl">\n${wait.map(waitItem).join('\n')}\n  </ul>` : '<p class="nw-unused a-tbl">無い。前提のタグには、どれも mazuoboeru のクイズがある。</p>')
    });
  }
  // 候補は札にして、PER_CANDS 個ずつ場面にする。日刊のノートが 1 件ごとに 3 個まで足し、日刊の検査はこのページを測らないので、
  // 1 個に 2 行を使う並べ方では、すぐに場面から溢れるか、場面とタブと構成の行が増え続ける。札は押すと、その語を挙げた新しいノートを開く
  const kc = 1 + scenes.length;
  const cand = (c) => `<a class="chip nw-tag c" href="${esc(c.notes[0].slug)}.html" title="${esc(`ノート ${c.notes.length} 件: ${c.notes.map((n) => n.date).join('・')}`)}">${esc(c.name)}${chipCount(c.notes.length)}</a>`;
  const cc = [];
  for (let i = 0; i < cands.length; i += PER_CANDS) cc.push(cands.slice(i, i + PER_CANDS));
  if (!cc.length) cc.push([]);
  cc.forEach((ys, i) => {
    const k = kc + i, label = '候補' + (cc.length > 1 ? ` ${i + 1}` : '');
    scenes.push({
      k, label, note: !ys.length ? 'まだ無い' : cc.length > 1 ? `${cands.length} 個のうち ${i * PER_CANDS + 1}〜${i * PER_CANDS + ys.length} 個目` : `${cands.length} 個`,
      html: section(k, label, '候補 — ノートが挙げた、語彙に無い語', ['出たノートの数が多い順', '押すと、その語を挙げた新しいノート', '語彙に足すと、そのノートの内容のタグになる'],
        ys.length ? `<p class="nw-tags nw-cands a-tbl">${ys.map(cand).join('')}</p>` : '<p class="nw-unused a-tbl">まだ無い。</p>')
    });
  });
  const kr = 1 + scenes.length;
  scenes.push({
    k: kr, label: '語彙の残り', note: `${rest.length} 個`,
    html: section(kr, '語彙の残り', '語彙の残り — まだどのノートにも付いていないタグ', [`${rest.length} 個`, '語彙の順'],
      `<p class="nw-unused a-tbl">${rest.length ? rest.map((x) => esc(x.t.name)).join('、') : 'なし。'}</p>`)
  });
  const body = `<!-- ================= 表紙 ================= -->
<section class="scene sc-cover on" id="s0" data-tab="表紙" aria-labelledby="h-s0">
  <div class="a-main">
    <p class="eyebrow">ニュースから層へ ／ タグ ／ 語彙 ${T.tags.length} 個</p>
    <h1 id="h-s0">タグ</h1>
    <p class="standfirst">ノートに付けたタグ ${used.length} 個を、層ごとに並べる。${tagAbout}タグの語彙は、mazuoboeru のクイズのタグと kokemusu の石に名前をそろえてある。</p>
    <p class="keys fit-only">${KEYS}タグの名前を押すと、そのタグのページを開く。</p>
  </div>
  <nav class="toc a-toc" aria-labelledby="h-toc">
    <h2 id="h-toc">構成</h2>
    <ol>
      ${scenes.map(tocItem).join('\n      ')}
    </ol>
  </nav>
  <footer class="cover-foot a-foot">
    <nav class="chnav" aria-label="移動"><a class="next" href="#s1" data-go="1">タグ ›</a>${kq ? `<a href="#s${kq}" data-go="${kq}">クイズ待ち</a>` : ''}<a href="#s${kc}" data-go="${kc}">候補</a><a href="index.html">ニュースの一覧</a><a href="../index.html">目次</a></nav>
  </footer>
</section>

${scenes.map((s) => s.html).join('\n\n')}`;
  return page({
    title: 'タグ — ニュースから層へ',
    description: 'tech ニュースのノートに付けたタグ（内容のタグ・前提のタグ）と、語彙に無い候補の一覧。',
    body,
    meta: { eyebrow: 'ニュースから層へ', title: 'タグ', home: 'index.html', actions: [{ href: 'index.html', label: 'ニュースの一覧' }] }
  });
}

/* ---------- ノートのデータ（news/news-data.js） ---------- */
/* 層の地図（assets/news-graph.js）、章の札（engine.js）、目次の表紙の「最新のニュース」が読む。新しい順に 1 行 1 件 */
function dataFile(notes) {
  const rows = notes.map((n) => {
    const o = { slug: n.slug, date: n.date, title: plain(n.title), daily: n.daily, center: n.center, layers: n.layers, scenes: n.sceneKeys, missing: n.missing.map((m) => m.name) };
    if (n.tags.length) o.tags = n.tags.map((t) => t.name);
    if (n.prereqs.length) o.prereqs = n.prereqs.map((t) => t.name);
    if (n.anims.length) o.anim = [...new Set(n.anims.map((a) => a.part))];
    return JSON.stringify(o);
  });
  return `/* このファイルは tools/build-news.mjs が news/ の Markdown から作る（手で直さない）。
   ノートごとに slug・日付・題・日刊か・中心の層・層（assets/layers.js の id。中心が先頭）・リンクしている章の場面（'章-場面'、場面を指さないリンクは '章'）・教材に無い概念、
   タグのあるノートは内容のタグ（tags）と前提のタグ（prereqs。どちらも assets/tags.js の正規の名前）、
   台本のあるノートは使う部品（anim。parts.html?set=anim の「使うノート」が読む） */
window.YT_NEWS = [
${rows.join(',\n')}
];
`;
}

/* ---------- README の一覧の表（印の行の間を作り直す） ---------- */
/* news-list は詳しいノート（日刊でないノート）、news-months は月のページ */
function updateReadme(notes, ms) {
  const file = path.join(NEWS, 'README.md');
  let src = fs.readFileSync(file, 'utf8');
  const put = (name, lines) => {
    const A = `<!-- ${name}:start -->`, B = `<!-- ${name}:end -->`;
    if (!src.includes(A) || !src.includes(B)) { console.warn(`news/README.md に ${name} の印が無いので、その表は書かない`); return; }
    src = src.replace(new RegExp(`${A}[\\s\\S]*?${B}`), () => `${A}\n${lines.join('\n')}\n${B}`);
  };
  put('news-list', ['| ニュースの日付 | ノート | 中心の層 | リンクしている章 |', '|---|---|---|---|',
    ...notes.filter((n) => !n.daily).map((n) => `| ${n.date} | [${n.title}](${n.file}) | ${n.center ? layerName(n.center) : '—'} | ${n.chapters.join('・') || '—'} |`)]);
  put('news-months', ['| 月 | ノート | うち日刊 |', '|---|---|---|',
    ...ms.map((x) => `| [${x.m}](${SITE}news/${x.m}.html) | ${x.notes.length} 件 | ${x.daily} 件 |`)]);
  fs.writeFileSync(file, src);
}

/* ---------- 実行 ---------- */
QUIZ = await loadQuizzes();
const notes = fs.readdirSync(NEWS).filter((f) => /^\d{4}-\d\d-\d\d-[a-z0-9-]+\.md$/.test(f)).sort().reverse().map(readNote);
const ms = byMonth(notes);
const tx = tagIndex(notes), txUsed = tx.filter(tagUsed);
const wanted = new Set(notes.map((n) => n.slug + '.html').concat(ms.map((x) => x.m + '.html'), txUsed.map((x) => `tag-${x.t.id}.html`), 'index.html', 'tags.html'));
for (const f of fs.readdirSync(NEWS)) {
  // ノートを消したり名前を変えたりしたときに残る古いページを消す
  if (f.endsWith('.html') && !wanted.has(f)) { fs.unlinkSync(path.join(NEWS, f)); console.log(`消した: news/${f}`); }
}
notes.forEach((n, i) => {   // notes は新しい順。新しいノートは i - 1、古いノートは i + 1
  fs.writeFileSync(path.join(NEWS, n.slug + '.html'), notePage(n, notes[i - 1], notes[i + 1]));
  console.log(`news/${n.slug}.html: ${n.title} — ${n.daily ? '日刊、' : ''}場面 ${n.scenes.length}、章 ${n.chapters.join('・') || 'なし'}、`
    + `中心の層 ${n.center || 'なし'}${n.pinned.length ? '（layer）' : ''}、層 ${n.layers.join('・') || 'なし'}、教材に無い ${n.missing.length}、`
    + `タグ ${n.tags.map((t) => t.name).join('・') || 'なし'}${n.prereqs.length ? `（前提 ${n.prereqs.map((t) => t.name).join('・')}）` : ''}${n.candidates.length ? `［候補 ${n.candidates.join('・')}］` : ''}、`
    + (n.walk ? `層の歩き ${n.walk.rows.length} 段（場面 ${n.walk.k}: ${n.walk.rows.map((r) => [...new Set(r.l.flatMap((x) => x.ids))].join('+') + (r.l.some((x) => x.n) ? '（近い）' : '') + (r.m.length ? '［無い ' + r.m.length + '］' : '') || '—').join(' → ')}）` : '層の歩き なし（表のまま）')
    + (n.anims.length ? `、動き ${n.anims.map((a) => `場面 ${a.k} ${a.part} ${a.script.steps.length} 段`).join('・')}` : ''));
});
fs.writeFileSync(path.join(NEWS, 'news-data.js'), dataFile(notes));
ms.forEach((x, i) => {   // ms は新しい月から並ぶ。前の月は i + 1、次の月は i - 1
  fs.writeFileSync(path.join(NEWS, x.m + '.html'), monthPage(x, ms[i + 1], ms[i - 1]));
  console.log(`news/${x.m}.html: ${x.notes.length} 件（${monthCount(x)}）`);
});
fs.writeFileSync(path.join(NEWS, 'index.html'), indexPage(notes, ms));
const waitHref = `tags.html#s${WAIT_SCENE}`;
for (const x of txUsed) fs.writeFileSync(path.join(NEWS, `tag-${x.t.id}.html`), tagPage(x, waitHref));
fs.writeFileSync(path.join(NEWS, 'tags.html'), tagsPage(tx, notes));
updateReadme(notes, ms);
const cands = new Set(notes.flatMap((n) => n.candidates.map(T.key)));
if (QUIZ) {
  const pre = tx.filter((x) => x.pre.length), wait = pre.filter((x) => !quizzesOf(x.t).length);
  console.log(`mazuoboeru のクイズ: 前提のタグ ${pre.length} 個のうち ${pre.length - wait.length} 個にある。クイズ待ち ${wait.length} 個（${wait.map((x) => x.t.name).join('・') || 'なし'}）`);
}
console.log(`→ news/index.html（${notes.length} 件、${ms.length} か月分）、news/tags.html（語彙 ${T.tags.length} 個のうち付いている ${txUsed.length} 個、候補 ${cands.size} 個）と news/tag-*.html、news/news-data.js、news/README.md の一覧`);
