/* ============================================================
   アルゴリズムのページの共通部品 (assets/algo.js)

   algo/<slug>.html が engine.js・algo-list.js の後に読む。window.YT_ALGO を作る。書き方は docs/algo.md。

   ページの作り
     ・本のコードは <script type="text/plain" id="src-3-1" data-code="3.1"> にファイルのまま置く（src() で読む）。
       例の入力と出力は <script type="application/json" id="algo-cases"> に置く（cases() で読む）。
       tools/algocheck.mjs が、コードをリポジトリのファイルと比べ、g++ でコンパイルして例の入力で動かし、出力を確かめる。
     ・コードを 1 行ずつ写した JS（追跡、trace()）で例の入力をたどり、行ごとの「事象」を積む。事象は、その行を実行した
       直後の変数と図の状態の写し（s）と行番号（line）。最後の出力を check() で例の出力と比べ、違えば console.error に出す
       （tools/verify.mjs が JS のエラーとして拾う）。
     ・場面は scene() で作る。段階は事象の範囲を受け持ち、段階に入ると範囲の事象を per 秒ずつ順に見せる（動きを止めて
       いるときは範囲の最後の姿）。描くのは場面の draw(ctx, cur, prev, f, info) で、cur・prev は今と 1 つ前の事象、
       f は 0→1 の移り具合。draw は cur・prev・f だけから全部を決める（engine の onStep と同じく、差分で描かない）。

   部品（SVG。座標は viewBox 960×560 の中）
     code(親, x, y, w, src, o)     行番号つきのコードの板。at(行) で照らす。o.show は見せる行の範囲 [[from, to], …]
     cells(親, x, y, n, o)         値の箱の列（配列）。cx(i)・val(i, v)・mark(i, 'cur' | 'hit' | 'done' | 'dim' | '')
     pointer(親, 札)               箱の下に置く ▲ と札（添字の変数）。at(x, y)・show(on)
     range(親, 箱の列, o)          箱の l 番〜r 番を囲む括弧と、両端の名前（left・right）。set(l, r)
     vars(親, x, y, 名前の列, o)   変数の名前と値の表。set(値, 変わった名前の列)
     term(親, x, y, w, h, 題, o)   標準入力・標準出力の箱。set(文字)・read(読んだ語の数, 読んでいる語)・tok(i)
     card(親, w, h, 名前, o)       値の札（探す値・暫定の値）。at(x, y)・val(v)・box(クラス)・show(on)
     say(親, x, y, w, h, 題)       その行でしたことを、具体的な値で書く欄。set(文字)
     flyer(親)                     語が箱へ飛ぶ札。at(文字, x1, y1, x2, y2, f)（f が 0 か 1 のときは隠す）
   ============================================================ */
(function () {
  'use strict';
  const Y = window.YT, U = Y.util, S = Y.svg;
  const LIST = window.YT_ALGO_LIST || null;

  /* ---------- 本のコードと例 ---------- */
  /* <script type="text/plain" id="..."> の中身を行に分ける（先頭と末尾の改行 1 つは外す）。lines[0] が 1 行め */
  function src(id) {
    const el = document.getElementById(id);
    if (!el) throw new Error('コード ' + id + ' が無い');
    const text = el.textContent.replace(/^\n/, '').replace(/\n$/, '');
    return { id, code: el.dataset.code || '', file: el.dataset.file || '', lines: text.split('\n'), text };
  }
  let CASES = null;
  function cases() {
    if (CASES) return CASES;
    const el = document.getElementById('algo-cases');
    CASES = el ? JSON.parse(el.textContent) : [];
    return CASES;
  }
  function caseOf(id) {
    const c = cases().filter((x) => x.id === id)[0];
    if (!c) throw new Error('例 ' + id + ' が無い');
    return c;
  }

  /* cin の代わり。空白と改行で区切った語を前から読む。k は読んだ語の数 */
  function cin(text) {
    const toks = String(text).split(/\s+/).filter(Boolean);
    const r = {
      toks, k: 0,
      str() { if (r.k >= toks.length) throw new Error('入力が尽きた'); return toks[r.k++]; },
      int() { const s = r.str(); if (!/^-?\d+$/.test(s)) throw new Error('整数でない語: ' + s); return Number(s); }
    };
    return r;
  }

  /* ---------- 追跡 ---------- */
  const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
  let traceSeq = 0;
  /* init は状態の初め（変数と図の状態）。0 番の事象（line: null、何も実行していない）を置いて始める */
  function trace(init) {
    const s = clone(init || {}), evs = [], tags = { start: 0 };
    const T = {
      id: ++traceSeq, s, evs, tags,
      /* line の行を実行した。fn(s) で状態を変えてから写しを積む。extra は事象に付ける印（op など） */
      ev(line, fn, extra) {
        if (fn) fn(s);
        const e = Object.assign({ i: evs.length, line: line == null ? null : line, s: clone(s) }, extra || {});
        evs.push(e);
        return e;
      },
      /* 直前の事象に名前を付ける（段階の to・from に使う） */
      tag(name) { tags[name] = evs.length - 1; return T; },
      at(x) {
        if (typeof x === 'number') return x;
        if (!(x in tags)) throw new Error('事象の名前 ' + x + ' が無い');
        return tags[x];
      },
      get last() { return evs[evs.length - 1]; }
    };
    T.ev(null);
    return T;
  }
  /* 追跡の出力と例の出力を比べる（ずれたら、図が本のコードと違う動きをしている） */
  function check(label, got, want) {
    if (String(got) !== String(want)) console.error('[algo] ' + label + ': 追跡の出力 ' + JSON.stringify(got) + ' が例の出力 ' + JSON.stringify(want) + ' と違う');
    return got === want;
  }
  /* 2 つの状態で値が変わった名前 */
  function changed(a, b, keys) {
    if (!a || !b) return [];
    return keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  }

  /* スマートフォンの幅（base.css の @media (max-width: 699px) と同じ境目）。図を縦長に組み替える場面が使う */
  const NARROW = window.matchMedia ? window.matchMedia('(max-width: 699px)') : null;
  const narrow = () => !!(NARROW && NARROW.matches);

  /* ---------- 場面（段階ごとに事象を順に見せる） ---------- */
  /* 段階 1 つに留まる秒数（「自動で進む」）。事象を見せ終えてから 3 秒と、本文の字数から（engine の stepWait と同じ式）の長い方 */
  function durOf(st, n, per) {
    const plain = String(st.text || '').replace(/\{[ehprdx]\|([^}]+)\}/g, '$1').replace(/\[\[[^|\]]+\|([^\]]+)\]\]/g, '$1').replace(/\*\*|`/g, '');
    const read = U.clamp(8 + 0.1 * Array.from(plain).length, 12, 30);
    return Math.max(read, Math.ceil(LEAD + n * per + 3));
  }
  const LEAD = 0.3;   // 段階に入ってから最初の事象が動き出すまでの秒（前の姿を一度見せる）
  const MOVE = 0.7;   // 1 つの事象の持ち時間のうち、移り変わりに使う割合（残りは止まって見せる）
  /* o: { trace, per, only(ev), steps: [{ title, text, where, to, from, trace, only, per }], setup(ctx), draw(ctx, cur, prev, f, info) }
     段階の to は、その段階で最後に見せる事象（番号か tag の名前）。from は最初に見せる事象で、省くと同じ追跡の前の段階の
     to の次から（場面の最初の段階なら 1 番から）。only は場面に見せる事象を選ぶ（例: 手で解く場面では、比べる事象だけ）。
     prev は、場面に見せる事象の列で cur の 1 つ前（列の最初なら cur 自身）。段階の事象が無いときは to の姿で止まる */
  function scene(o) {
    const per = o.per || 0.9;
    const last = {};
    const seqCache = new Map();
    const seqOf = (T, only) => {
      const key = T.id + ':' + (only ? (only.__k || (only.__k = Math.random().toString(36).slice(2))) : '');
      if (!seqCache.has(key)) seqCache.set(key, T.evs.map((e, k) => k).filter((k) => !only || only(T.evs[k], k)));
      return seqCache.get(key);
    };
    const steps = o.steps.map((s0) => {
      const T = s0.trace || o.trace, only = s0.only || o.only || null;
      const prevEnd = last[T.id] == null ? 0 : last[T.id];
      const end = s0.to == null ? Math.max(prevEnd, 0) : T.at(s0.to);
      const from = s0.from != null ? T.at(s0.from) : prevEnd + 1;
      const seq = seqOf(T, only);
      const list = seq.filter((k) => k >= from && k <= end);
      last[T.id] = Math.max(end, prevEnd);
      const st = Object.assign({}, s0, { T, list, end, seq });
      if (!st.dur) st.dur = durOf(st, list.length, s0.per || per);
      return st;
    });
    return {
      steps,
      /* o.tall が真の場面は、スマートフォンの幅（narrow()）では縦長の図にする。o.setup(ctx, tall) が tall に合わせて
         viewBox を決めて描く。幅が境目をまたいだら描き直す */
      setup(ctx) {
        if (!o.setup) return;
        const build = () => {
          const tall = !!o.tall && narrow();
          S.clear(ctx.svg);
          delete ctx.svg.__mk;   // 矢印の先端の defs も消えたので、YT.svg.markers に作り直させる
          ctx.svg.classList.toggle('narrow-ok', tall);
          ctx.svg.classList.toggle('al-tall', tall);
          ctx.svg.setAttribute('viewBox', '0 0 960 560');
          o.setup(ctx, tall);
        };
        build();
        if (o.tall && NARROW) NARROW.addEventListener('change', () => { build(); ctx.settle(); });
      },
      frame(ctx) {
        const st = ctx.steps[ctx.step], L = st.list, T = st.T, p_ = st.per || per;
        let k, j, f;
        if (!L.length) { k = st.end; j = -1; f = 1; }
        else if (!Y.motion.playing) { j = L.length - 1; k = L[j]; f = 1; }
        else {
          const x = (ctx.ts - LEAD) / p_;
          if (x < 0) { j = 0; f = 0; }
          else if (x >= L.length) { j = L.length - 1; f = 1; }
          else { j = Math.floor(x); f = U.ease.inOut(U.clamp((x - j) / MOVE, 0, 1)); }
          k = L[j];
        }
        // 1 つ前の事象: この場面で見せる事象の列での 1 つ前（段階の最初の事象なら、段階に入る前の姿）
        const at = st.seq.indexOf(k);
        const p = at > 0 ? st.seq[at - 1] : k;
        o.draw(ctx, T.evs[k], T.evs[p], f, { j, n: L.length, k, p, T, st, done: f >= 1 && (j === L.length - 1 || j < 0) });
      }
    };
  }

  /* 字の大きさのクラスと px（base.css と同じ） */
  const FS = { 't-xs': 10, 't-sm': 11, 't-md': 12.5, 't-lg': 15, 't-xl': 19, 't-xxl': 26 };

  /* ---------- 文字の幅の見積もり（等幅は 0.6em、全角は 1em。書体の読み込みを待たずに置くため） ---------- */
  function mw(s, fs, mono) {
    let w = 0;
    for (const ch of String(s)) w += /[\u0000-ÿ]/.test(ch) ? (mono === false ? 0.56 : 0.6) : 1;
    return w * fs;
  }

  /* ---------- コードの板 ---------- */
  const KW = /\b(int|long|bool|double|float|char|void|auto|const|return|if|else|for|while|do|break|continue|struct|class|template|typename|using|namespace|true|false|new|delete|static|unsigned|typedef|operator|size_t)\b/g;
  /* 1 行を色の付いた片 { t: 文字, c: クラス } に分ける。予約語は太字、// から後ろと # の行は薄い色、"…" は中間の色 */
  function cppTokens(s) {
    if (/^\s*#/.test(s)) return [{ t: s, c: 't-dim' }];
    let ci = -1, inStr = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"' && s[i - 1] !== '\\') inStr = !inStr;
      if (!inStr && c === '/' && s[i + 1] === '/') { ci = i; break; }
    }
    const code = ci >= 0 ? s.slice(0, ci) : s, cm = ci >= 0 ? s.slice(ci) : '';
    const re = new RegExp(KW.source + '|"(?:[^"\\\\]|\\\\.)*"', 'g');
    const out = [];
    let last = 0, m;
    while ((m = re.exec(code))) {
      if (m.index > last) out.push({ t: code.slice(last, m.index), c: '' });
      out.push({ t: m[0], c: m[0][0] === '"' ? 't-mid' : 't-b' });
      last = m.index + m[0].length;
    }
    if (last < code.length) out.push({ t: code.slice(last), c: '' });
    if (cm) out.push({ t: cm, c: 't-dim' });
    return out;
  }
  /* 片の列を幅 maxW（px）で折り返す。空白の所で折り、空白の無い長い片（日本語のコメントなど）は字の途中で折る。
     続きの行は cont（その行の字下げ ＋ 2 字）から始める。戻り値は行ごとの片の列 */
  function wrapTokens(tokens, maxW, fs, cont) {
    const rows = [[]];
    let w = 0;
    const put = (t, c) => { const r = rows[rows.length - 1], q = r[r.length - 1]; if (q && q.c === c) q.t += t; else r.push({ t, c }); w += mw(t, fs); };
    const nl = () => { rows.push([]); w = 0; if (cont) put(cont, ''); };
    for (const tk of tokens) {
      for (const piece of tk.t.split(/(\s+)/)) {
        if (!piece) continue;
        const pw = mw(piece, fs);
        if (w + pw <= maxW) { put(piece, tk.c); continue; }
        if (/^\s+$/.test(piece)) { nl(); continue; }   // 折り目の空白は落とす
        if (pw <= maxW - mw(cont, fs) && w > mw(cont, fs)) { nl(); put(piece, tk.c); continue; }
        for (const ch of piece) { if (w + mw(ch, fs) > maxW && w > mw(cont, fs)) nl(); put(ch, tk.c); }
      }
    }
    return rows;
  }
  /* 字下げを半分（4 字 → 2 字）に詰める */
  const squeeze = (s) => s.replace(/^( +)/, (sp) => ' '.repeat(Math.ceil(sp.length / 2)));
  /* src は src() の戻り値。o: { show: [[from, to], …]（省くと全部）, title, lh（行の高さ）, cls（字の大きさ）, ncls（行番号の字） }
     板の幅に収まらない行は折り返す（行番号は最初の行にだけ付け、照らすときは折り返した行をまとめて照らす） */
  function code(parent, x, y, w, sc, o) {
    o = o || {};
    const lh = o.lh || 18, cls = o.cls || 't-md', fs = FS[cls] || 12.5, pad = 8, nw = fs > 13 ? 26 : 24;
    const ncls = o.ncls || (fs > 13 ? 't-sm' : 't-xs');
    const show = o.show || [[1, sc.lines.length]];
    const tx = x + pad + nw + 8, maxW = x + w - 6 - tx;
    const rows = [];      // { gap } か { ln, first, parts }
    const span = new Map();   // 行番号 → [最初の行, 行の数]
    let prevEnd = 0;
    show.forEach(([a, b]) => {
      if (a > prevEnd + 1) rows.push({ gap: true });
      for (let ln = a; ln <= b; ln++) {
        const line = squeeze(sc.lines[ln - 1] || '');
        const cont = ' '.repeat((/^ */.exec(line)[0].length) + 2);
        const parts = wrapTokens(cppTokens(line), maxW, fs, cont);
        span.set(ln, [rows.length, parts.length]);
        parts.forEach((pt, k) => rows.push({ ln, first: k === 0, parts: pt }));
      }
      prevEnd = b;
    });
    if (prevEnd < sc.lines.length && o.tailGap !== false) rows.push({ gap: true });
    const head = o.title ? 22 : 0;
    const h = pad * 2 + head + rows.length * lh;
    const g = S.g({}, parent);
    S.rect(x, y, w, h, { rx: 6, cls: 'f-sf s-rule w1' }, g);
    if (o.title) S.text(x + pad + 2, y + pad + 12, o.title, { cls: 't-xs t-dim t-mono' }, g);
    const y0 = y + pad + head;
    const band = S.rect(x + 3, y0, w - 6, lh, { rx: 3, cls: 'f-x-soft' }, g);
    const bar = S.rect(x + 3, y0, 3, lh, { cls: 'f-x' }, g);
    band.style.display = 'none'; bar.style.display = 'none';
    rows.forEach((r, k) => {
      const by = y0 + k * lh + lh / 2 + fs * 0.36;
      if (r.gap) { S.text(tx, by, '…', { cls: 't-sm t-dim' }, g); return; }
      if (r.first) S.text(x + pad + nw, by, String(r.ln), { cls: ncls + ' t-dim t-mono t-end' }, g);
      else S.text(x + pad + nw, by, '↪', { cls: ncls + ' t-dim t-end' }, g);
      const t = S.text(tx, by, '', { cls: 't-mono pre ' + cls }, g);
      r.parts.forEach((pt) => S.el('tspan', { text: pt.t, cls: pt.c || null }, t));
    });
    const api = {
      g, h, rows,
      /* 行 ln の上端の y と、折り返しを含めた高さ（見せていない行なら null） */
      y(ln) { const sp = span.get(ln); return sp ? y0 + sp[0] * lh : null; },
      mid(ln) { const sp = span.get(ln); return sp ? y0 + (sp[0] + sp[1] / 2) * lh : null; },
      /* ln の行を照らす（null で消す） */
      at(ln) {
        const sp = ln == null ? null : span.get(ln);
        band.style.display = sp ? '' : 'none';
        bar.style.display = sp ? '' : 'none';
        if (sp) {
          S.attrs(band, { y: y0 + sp[0] * lh, height: sp[1] * lh });
          S.attrs(bar, { y: y0 + sp[0] * lh, height: sp[1] * lh });
        }
        return api;
      }
    };
    return api;
  }

  /* ---------- 値の箱の列 ---------- */
  const CELL = {
    '': ['f-sf s-rule w15', ''],
    cur: ['f-x-soft s-x w2', 't-b'],
    hit: ['f-d-soft s-d w2', 't-b'],
    done: ['f-in s-rule w15', 't-dim'],
    dim: ['f-in s-soft w1', 't-dim'],
    empty: ['f-in s-soft w1', 't-dim']
  };
  /* o: { w, h, gap, idx（添字を下に書く）, name（左に書く名前）, cls（値の字の大きさ）, idxCls（添字の字）, ncls（名前の字） } */
  function cells(parent, x, y, n, o) {
    o = Object.assign({ w: 60, h: 44, gap: 8, idx: true, name: null, cls: 't-lg', idxCls: 't-xs t-dim t-mono', ncls: 't-md' }, o || {});
    const g = S.g({}, parent), R = [], T = [], I = [];
    const left = (i) => x + i * (o.w + o.gap);
    for (let i = 0; i < n; i++) {
      R.push(S.rect(left(i), y, o.w, o.h, { rx: 4, cls: CELL[''][0] }, g));
      T.push(S.text(left(i) + o.w / 2, y + o.h / 2 + (FS[o.cls] || 15) * 0.36, '', { cls: 't-c t-mono ' + o.cls }, g));
      if (o.idx) I.push(S.text(left(i) + o.w / 2, y + o.h + 15, String(i), { cls: 't-c ' + o.idxCls }, g));
    }
    if (o.name) S.text(x - 10, y + o.h / 2 + (FS[o.ncls] || 12.5) * 0.36, o.name, { cls: 't-end t-mono t-mid ' + o.ncls }, g);
    const api = {
      g, n, x, y, w: o.w, h: o.h, R, T, I,
      cx: (i) => left(i) + o.w / 2,
      val(i, v) { T[i].textContent = v == null ? '' : String(v); return api; },
      vals(arr) { for (let i = 0; i < n; i++) api.val(i, arr[i]); return api; },
      mark(i, kind) {
        const c = CELL[kind || ''] || CELL[''];
        R[i].setAttribute('class', c[0]);
        T[i].setAttribute('class', 't-c t-mono ' + o.cls + (c[1] ? ' ' + c[1] : ''));
        return api;
      }
    };
    return api;
  }

  /* ---------- 添字の札（▲ と名前） ---------- */
  function pointer(parent, label, o) {
    o = o || {};
    const g = S.g({}, parent);
    if (o.up === false) {
      S.path('M0,0 L-6,-10 L6,-10 Z', { cls: 'f-x' }, g);
      S.text(0, -15, label, { cls: 't-c t-mono t-sm t-x t-b' }, g);
    } else {
      S.path('M0,0 L-6,10 L6,10 Z', { cls: 'f-x' }, g);
      S.text(0, 24, label, { cls: 't-c t-mono t-sm t-x t-b' }, g);
    }
    const api = {
      g,
      at(px, py) { g.setAttribute('transform', 'translate(' + px.toFixed(1) + ',' + py.toFixed(1) + ')'); return api; },
      show(on) { g.style.display = on ? '' : 'none'; return api; }
    };
    return api;
  }

  /* ---------- 範囲の括弧（箱の列の l 番〜r 番。両端に left・right などの名前） ---------- */
  /* o: { y（線の高さ。省くと箱の上 12px）, down（箱の下に置く）, ln・rn（両端の名前）, cls（線の色のクラス） } */
  function range(parent, C, o) {
    o = Object.assign({ down: false, ln: 'left', rn: 'right', cls: 's-x' }, o || {});
    const y = o.y != null ? o.y : o.down ? C.y + C.h + 22 : C.y - 12;
    const tick = o.down ? -7 : 7, ty = o.down ? y + 16 : y - 6;
    const g = S.g({}, parent);
    const p = S.path('', { cls: 'f-none w15 ' + o.cls }, g);
    const lt = S.text(0, ty, o.ln, { cls: 't-sm t-mono t-x' }, g);
    const rt = S.text(0, ty, o.rn, { cls: 't-sm t-mono t-x t-end' }, g);
    const api = {
      g,
      /* l〜r を囲む（l > r か null なら隠す）。l と r が同じなら名前を 1 つにまとめる */
      set(l, r) {
        const on = l != null && r != null && l <= r;
        g.style.display = on ? '' : 'none';
        if (!on) return api;
        const x1 = C.cx(l) - C.w / 2, x2 = C.cx(r) + C.w / 2;
        p.setAttribute('d', 'M' + x1 + ',' + (y + tick) + ' L' + x1 + ',' + y + ' L' + x2 + ',' + y + ' L' + x2 + ',' + (y + tick));
        if (l === r) {
          S.attrs(lt, { x: (x1 + x2) / 2, text: o.ln + ' = ' + o.rn, class: 't-sm t-mono t-x t-c' });
          rt.style.display = 'none';
        } else {
          S.attrs(lt, { x: x1, text: o.ln, class: 't-sm t-mono t-x' });
          S.attrs(rt, { x: x2 });
          rt.style.display = '';
        }
        return api;
      }
    };
    return api;
  }

  /* ---------- 変数の表 ---------- */
  /* names: ['N', ['ai', 'a[i]'], …]（[キー, 見せる名前]。null は 1 つ空ける）。o: { cols, cw（1 列の幅）, nw（名前の幅）, h, gy, gx, cls（値の字）, ncls（名前の字） } */
  function vars(parent, x, y, names, o) {
    o = Object.assign({ cols: 1, cw: 200, nw: 70, h: 26, gy: 6, gx: 16, cls: 't-md', ncls: 't-sm' }, o || {});
    const g = S.g({}, parent), rows = {};
    names.forEach((nm, i) => {
      if (!nm) return;
      const key = typeof nm === 'string' ? nm : nm[0], label = typeof nm === 'string' ? nm : nm[1];
      const c = i % o.cols, r = Math.floor(i / o.cols);
      const bx = x + c * (o.cw + o.gx), by = y + r * (o.h + o.gy);
      S.text(bx + o.nw - 8, by + o.h / 2 + (FS[o.ncls] || 11) * 0.36, label, { cls: 't-end t-mono t-mid ' + o.ncls }, g);
      const box = S.rect(bx + o.nw, by, o.cw - o.nw, o.h, { rx: 4, cls: 'f-sf s-rule w1' }, g);
      const t = S.text(bx + o.nw + 9, by + o.h / 2 + (FS[o.cls] || 12.5) * 0.36, '', { cls: 't-mono ' + o.cls }, g);
      rows[key] = { box, t, cx: bx + o.nw + (o.cw - o.nw) / 2, cy: by + o.h / 2 };
    });
    const api = {
      g, rows,
      /* 値の箱の中心（飛ぶ札の行き先） */
      center(k) { const r = rows[k]; return r ? [r.cx, r.cy] : null; },
      /* vals: { キー: 見せる文字 }（undefined は空欄）。hot: 変わった（照らす）キーの列 */
      set(vals, hot) {
        for (const k in rows) {
          const v = vals[k];
          rows[k].t.textContent = v === undefined || v === null ? '' : String(v);
          const on = !!(hot && hot.indexOf(k) >= 0);
          rows[k].box.setAttribute('class', on ? 'f-x-soft s-x w15' : 'f-sf s-rule w1');
          rows[k].t.setAttribute('class', 't-mono ' + o.cls + (on ? ' t-b' : ''));
        }
        return api;
      }
    };
    return api;
  }

  /* ---------- 標準入力・標準出力の箱 ---------- */
  /* o: { cls（字の大きさ）, fs（cls の px）, lh } */
  function term(parent, x, y, w, h, title, o) {
    o = o || {};
    const cls = o.cls || 't-lg', fs = o.fs || 15, lh = o.lh || Math.round(fs * 1.5);
    const g = S.g({}, parent);
    S.rect(x, y, w, h, { rx: 6, cls: 'f-in s-rule w1' }, g);
    const tt = S.text(x + 10, y + 16, title, { cls: 't-xs t-dim' }, g);
    const body = S.g({}, g);
    const x0 = x + 12, y0 = y + 22 + fs;
    let text = null, toks = [];
    const api = {
      g, x, y, w, h,
      title(s) { if (tt.textContent !== s) tt.textContent = s; return api; },
      set(s) {
        s = s == null ? '' : String(s);
        if (s === text) return api;
        text = s;
        S.clear(body);
        toks = [];
        s.replace(/\n$/, '').split('\n').forEach((line, li) => {
          if (!line) return;
          const t = S.text(x0, y0 + li * lh, '', { cls: 't-mono pre ' + cls }, body);
          let col = 0;
          line.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            const sp = S.el('tspan', { text: part }, t);
            if (/\S/.test(part)) toks.push({ el: sp, s: part, x: x0 + col * fs * 0.6, w: part.length * fs * 0.6, y: y0 + li * lh });
            col += part.length;
          });
        });
        return api;
      },
      /* k 語を読み終えた（薄くする）。cur 番めの語を照らす（-1 で無し） */
      read(k, cur) {
        toks.forEach((t, i) => t.el.setAttribute('class', i === cur ? 't-x t-b' : i < k ? 't-dim' : ''));
        return api;
      },
      tok: (i) => toks[i],
      get count() { return toks.length; }
    };
    return api;
  }

  /* ---------- 値の札（探す値・暫定の値など。箱の上を動く） ---------- */
  /* 中心を at(x, y) で置く。label は札の上に書く名前 */
  function card(parent, w, h, label, o) {
    o = o || {};
    const cls = o.cls || 't-xl';
    const g = S.g({}, parent);
    const r = S.rect(-w / 2, -h / 2, w, h, { rx: 6, cls: 'f-sf s-mid w15' }, g);
    const t = S.text(0, FS[cls] * 0.36, '', { cls: 't-c t-mono t-b ' + cls }, g);
    const l = label ? S.text(0, -h / 2 - 7, label, { cls: 't-c t-mono ' + (o.lcls || 't-sm t-mid') }, g) : null;
    const api = {
      g, r, t, l,
      at(px, py) { g.setAttribute('transform', 'translate(' + px.toFixed(1) + ',' + py.toFixed(1) + ')'); return api; },
      val(v) { const s = v == null ? '' : String(v); if (t.textContent !== s) t.textContent = s; return api; },
      box(c) { r.setAttribute('class', c || 'f-sf s-mid w15'); return api; },
      show(on) { g.style.display = on ? '' : 'none'; return api; }
    };
    return api;
  }

  /* ---------- 今の行で起きたこと（具体的な値での計算） ---------- */
  function say(parent, x, y, w, h, title, o) {
    o = o || {};
    const g = S.g({}, parent);
    S.rect(x, y, w, h, { rx: 6, cls: 'f-sf s-rule w1' }, g);
    S.text(x + 10, y + 16, title, { cls: 't-xs t-dim' }, g);
    const t = S.text(x + 12, y + h - 15, '', { cls: 't-mono pre ' + (o.cls || 't-md') }, g);
    const api = { g, set(s) { s = s || ''; if (t.textContent !== s) t.textContent = s; return api; } };
    return api;
  }

  /* ---------- 飛ぶ札（語が箱へ移る） ---------- */
  function flyer(parent, o) {
    o = o || {};
    const cls = o.cls || 't-lg';
    const g = S.g({}, parent);
    const r = S.rect(0, 0, 10, 24, { rx: 4, cls: 'f-sf s-x w15' }, g);
    const t = S.text(0, 0, '', { cls: 't-c t-mono t-b t-x ' + cls }, g);
    g.style.display = 'none';
    const api = {
      g,
      /* 中心 (x1, y1) から (x2, y2) へ f だけ進んだ所に s を置く。f が 0 か 1 なら隠す（止まっている札が下の字を隠さない） */
      at(s, x1, y1, x2, y2, f) {
        if (!(f > 0 && f < 1) || s == null) { g.style.display = 'none'; return api; }
        g.style.display = '';
        const fs = FS[cls] || 15;
        const w = mw(s, fs) + 14, px = U.lerp(x1, x2, f), py = U.lerp(y1, y2, f) - Math.sin(Math.PI * f) * (o.arc || 30);
        S.attrs(r, { x: px - w / 2, y: py - 13, width: w, height: 26 });
        S.attrs(t, { x: px, y: py + fs * 0.35 });
        t.textContent = s;
        return api;
      }
    };
    return api;
  }

  /* ---------- 上部バー・表紙・まとめの移動 ---------- */
  const page = () => (LIST ? LIST.of(location.pathname) : null);
  /* YT.chapter に渡す meta。前後は登録簿の公開しているページの読む順 */
  function meta(o) {
    o = o || {};
    const p = page();
    const m = {
      title: o.title || (p ? p.title : document.title),
      eyebrow: o.eyebrow || (p ? LIST.short(p) : 'アルゴリズム'),
      home: 'index.html',
      legend: o.legend || [{ c: 'd', label: 'データ（値）' }, { c: 'x', label: '今の操作・変わった所' }]
    };
    const pv = p && LIST.prev(p), nx = p && LIST.next(p);
    if (pv) m.prev = { href: pv.slug + '.html', title: pv.title, kind: '前のアルゴリズム' };
    if (nx) m.next = { href: nx.slug + '.html', title: nx.title, kind: '次のアルゴリズム' };
    return m;
  }
  /* 表紙の小さい字（.eyebrow[data-algo]）と nav[data-algo-nav] を埋める。表紙（sc-cover の中）の nav には「場面1 へ」も置く。
     まとめの nav の前には、次のページの 1 行を出す */
  function nav() {
    const p = page(), esc = Y.esc;
    if (p) document.querySelectorAll('.eyebrow[data-algo]').forEach((el) => { el.textContent = LIST.eyebrow(p); });
    const pv = p && LIST.prev(p), nx = p && LIST.next(p);
    document.querySelectorAll('nav[data-algo-nav]').forEach((el) => {
      const cover = !!el.closest('.sc-cover');
      let h = '';
      if (cover) h += '<a class="next" href="#s1" data-go="1">場面1 へ ›</a>';
      if (pv) h += '<a class="prev" href="' + esc(pv.slug) + '.html">‹ <small>前のアルゴリズム</small> ' + esc(pv.title) + '</a>';
      h += '<a href="index.html">アルゴリズムの一覧</a><a href="../index.html">目次</a>';
      if (nx) h += '<a class="' + (cover ? 'next-ch' : 'next') + '" href="' + esc(nx.slug) + '.html"><small>次のアルゴリズム</small> ' + esc(nx.title) + ' ›</a>';
      el.innerHTML = h;
      if (!cover && nx && !el.previousElementSibling?.classList.contains('next-lead')) {
        const q = document.createElement('p');
        q.className = 'next-lead';
        q.innerHTML = '<small>次のアルゴリズム</small> <b>' + esc(nx.title) + '</b><span class="lead-text">' + esc(nx.sub || '') + '</span><span class="go">右上の › で進む</span>';
        el.parentNode.insertBefore(q, el);
      }
    });
  }

  window.YT_ALGO = { src, cases, caseOf, cin, trace, check, changed, scene, narrow, mw, FS, code, cells, pointer, range, vars, term, card, say, flyer, meta, nav, page, LEAD, MOVE };
})();
