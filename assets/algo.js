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
     pointer(親, 札, o)            箱の下に置く ▲ と札（添字の変数）。at(x, y)・show(on)・label(札)
     range(親, 箱の列, o)          箱の l 番〜r 番を囲む括弧と、両端の名前（left・right）。set(l, r)
     vars(親, x, y, 名前の列, o)   変数の名前と値の表。set(値, 変わった名前の列)
     term(親, x, y, w, h, 題, o)   標準入力・標準出力の箱。set(文字)・read(読んだ語の数, 読んでいる語)・tok(i)
     card(親, w, h, 名前, o)       値の札（探す値・暫定の値）。at(x, y)・val(v)・box(クラス)・show(on)
     say(親, x, y, w, h, 題, o)    その行でしたことを、具体的な値で書く欄。set(文字)。o.lines で 2 行以上（\n で改行）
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
    const ok = String(got) === String(want);
    if (!ok) console.error('[algo] ' + label + ': 追跡の出力 ' + JSON.stringify(got) + ' が例の出力 ' + JSON.stringify(want) + ' と違う');
    return ok;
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
     prev は、場面に見せる事象の列で cur の 1 つ前（列の最初なら cur 自身）。段階の事象が無いときは to の姿で止まる。
     o.manual が真の場面は、図の下に「1 つずつ進める」帯（1 つ戻る・何番めか・1 つ進む・続きを流す）を出す。押すと流れを止め、
     事象を 1 つずつ手で送る（Shift + ← →でも）。段階の端を越えると前後の段階へ移る。ほかの方法で段階を移るか、
     「続きを流す」「最初から」を押すと、流れに戻る。手で送っている間は ctx.ts を 0 に保つ（「自動で進む」で先へ行かない） */
  let CUR = null;   // 今の場面の「1 つずつ進める」（Shift + ← →の行き先）
  document.addEventListener('keydown', (e) => {
    if (!CUR || e.defaultPrevented || !e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    CUR(e.key === 'ArrowRight' ? 1 : -1);
    e.preventDefault();
  });
  function scene(o) {
    const per = o.per || 0.9;
    let man = null, bar = null;   // man: 手で送っているときの { step, j（段階の事象の列での番号。-1 は最初の事象の前の姿）, t0（移り変わりを始めた時刻） }
    const now = () => (window.performance ? performance.now() : Date.now());
    /* 流れているときに、今どの事象まで見せ終えたか（-1 は、まだ最初の事象の前） */
    const autoJ = (ctx) => {
      const st = ctx.steps[ctx.step], L = st.list;
      if (!L.length) return -1;
      if (!Y.motion.playing) return L.length - 1;
      const x = (ctx.ts - LEAD) / (st.per || per);
      return x < 0 ? -1 : Math.min(L.length - 1, Math.floor(x));
    };
    const curJ = (ctx) => (man && man.step === ctx.step ? man.j : autoJ(ctx));
    function move(ctx, d) {
      const L = ctx.steps[ctx.step].list, j = curJ(ctx) + d, n = ctx.steps.length;
      if (j >= L.length) {
        if (ctx.step >= n - 1) return;
        man = { step: ctx.step + 1, j: ctx.steps[ctx.step + 1].list.length ? 0 : -1, t0: now() };
        ctx.goStep(ctx.step + 1);
        return;
      }
      if (j < 0 && ctx.step > 0) {
        man = { step: ctx.step - 1, j: ctx.steps[ctx.step - 1].list.length - 1, t0: -1e12 };
        ctx.goStep(ctx.step - 1);
        return;
      }
      if (j < -1) return;
      man = { step: ctx.step, j, t0: d > 0 ? now() : -1e12 };   // 戻るときは、移り変わりを見せずに前の姿にする
      ctx.settle();
    }
    function run(ctx) {
      const j = man && man.step === ctx.step ? man.j : -1, st = ctx.steps[ctx.step];
      man = null;
      ctx.ts = j < 0 ? 0 : LEAD + (j + 1) * (st.per || per);
      if (!Y.motion.playing && ctx.ui && ctx.ui.mplay) ctx.ui.mplay.click();   // 動きを止めていたら動かす（engine の setPlaying）
      else ctx.settle();
    }
    function buildBar(ctx) {
      const fig = ctx.svg && ctx.svg.closest('figure');
      if (!fig || bar) return;
      const el = document.createElement('div');
      el.className = 'al-step';
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', '1 つずつ進める');
      el.innerHTML = '<button type="button" class="btn al-back" title="Shift + ←">‹ 1 つ戻る</button>' +
        '<span class="counter al-count" aria-live="off"></span>' +
        '<button type="button" class="btn al-fwd" title="Shift + →">1 つ進む ›</button>' +
        '<button type="button" class="btn al-run">▶ 続きを流す</button>';
      fig.insertBefore(el, fig.querySelector('figcaption'));
      bar = { el, back: el.querySelector('.al-back'), fwd: el.querySelector('.al-fwd'), run: el.querySelector('.al-run'), count: el.querySelector('.al-count') };
      bar.back.addEventListener('click', () => move(ctx, -1));
      bar.fwd.addEventListener('click', () => move(ctx, 1));
      bar.run.addEventListener('click', () => run(ctx));
      // 「最初から」は流れに戻す（engine の goStep(0) の後に呼ばれる）
      if (ctx.ui) [ctx.ui.reset, ctx.ui.mreset].forEach((b) => { if (b) b.addEventListener('click', () => { man = null; ctx.ts = 0; ctx.settle(); }); });
    }
    function syncBar(ctx) {
      if (!bar) return;
      const L = ctx.steps[ctx.step].list, j = curJ(ctx);
      const txt = L.length ? (j + 1) + ' / ' + L.length : '—';
      if (bar.count.textContent !== txt) bar.count.textContent = txt;
      bar.back.disabled = ctx.step === 0 && j < 0;
      bar.fwd.disabled = ctx.step >= ctx.steps.length - 1 && j >= L.length - 1;
      bar.run.disabled = !man && Y.motion.playing;
      bar.el.classList.toggle('on', !!man);
    }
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
      enterScene(ctx) { CUR = o.manual ? (d) => move(ctx, d) : null; },
      setup(ctx) {
        if (o.manual) buildBar(ctx);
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
        if (man && man.step !== ctx.step) man = null;   // ほかの方法で段階を移ったら、流れに戻る
        if (man) ctx.ts = 0;
        if (!L.length) { k = st.end; j = -1; f = 1; }
        else if (man) {
          j = Math.max(0, man.j); k = L[j];
          f = man.j < 0 ? 0 : !Y.motion.playing ? 1 : U.ease.inOut(U.clamp((now() - man.t0) / 1000 * (Y.motion.speed || 1) / (p_ * MOVE), 0, 1));
        }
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
        syncBar(ctx);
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
  /* src は src() の戻り値。o: { show: [[from, to], …]（省くと全部）, title, lh（行の高さ）, cls（字の大きさ）, ncls（行番号の字）,
       headGap・tailGap（false で、show の前・後ろを省いた印の「…」の行を出さない。板が 1 行ぶん低くなる）,
       bottom（板の下端がこの y を超えたら console.error。「…」の行と折り返しの行の分も高さに入るので、行数だけでは決まらない） }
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
    show.forEach(([a, b], i) => {
      if (a > prevEnd + 1 && !(i === 0 && o.headGap === false)) rows.push({ gap: true });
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
    if (o.bottom != null && y + h > o.bottom) console.error('[algo] A.code「' + (o.title || '') + '」: 板の下端 ' + Math.round(y + h) + ' が ' + o.bottom + ' を超える');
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
  /* 同じコードの、見せる行の違う板を何枚か同じ位置に重ね、照らす行に合わせて切り替える（長いコードを、場面を分けずに見せる）。
     o は code と同じ（title・cls・lh・bottom など）に、boards: { 名前: show } か [show, …]。show の代わりに { show, headGap, tailGap } も書ける。
     at(ln) は、ln を見せている板に切り替えて照らす（今の板に ln があれば今の板のまま。どの板にも無ければ console.error）。
     at(ln, 名前) は板を決めて照らし、view(名前) は照らさずに切り替える。h は板の高さの最大で、1 枚ずつの高さは boards[名前].h */
  function codes(parent, x, y, w, sc, o) {
    o = o || {};
    const g = S.g({}, parent), B = {}, src0 = o.boards || [null];
    Object.keys(src0).forEach((k) => {
      const b = src0[k], bo = b && !Array.isArray(b) ? b : { show: b };
      B[k] = code(g, x, y, w, sc, Object.assign({}, o, { show: bo.show || null, headGap: bo.headGap == null ? o.headGap : bo.headGap, tailGap: bo.tailGap == null ? o.tailGap : bo.tailGap }));
    });
    const keys = Object.keys(B);
    const api = {
      g, boards: B, key: keys[0], h: Math.max(...keys.map((k) => B[k].h)),
      view(k) {
        if (!B[k]) { console.error('[algo] A.codes: 板 ' + k + ' が無い'); return api; }
        api.key = k;
        keys.forEach((q) => { B[q].g.style.display = q === k ? '' : 'none'; });
        return api;
      },
      /* ln を見せている板の名前（今の板を先に見る）。どの板にも無ければ null */
      find(ln) { return ln == null ? null : B[api.key].y(ln) != null ? api.key : keys.find((k) => B[k].y(ln) != null) || null; },
      at(ln, k) {
        const kk = k != null ? k : ln == null ? api.key : api.find(ln);
        if (kk == null) { console.error('[algo] A.codes: ' + ln + ' 行めはどの板にも無い'); B[api.key].at(null); return api; }
        api.view(kk);
        if (ln != null && B[kk] && B[kk].y(ln) == null) console.error('[algo] A.codes: ' + ln + ' 行めが板 ' + kk + ' に無い');
        if (B[kk]) B[kk].at(ln);
        return api;
      },
      y(ln) { const k = api.find(ln); return k == null ? null : B[k].y(ln); },
      mid(ln) { const k = api.find(ln); return k == null ? null : B[k].mid(ln); }
    };
    api.view(api.key);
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
  /* o: { up（false で ▼ にして箱の上に置く）, cls（名前の字。既定 t-sm） }。label(s) で名前を書き換える（top = 3 のように値を添えるとき） */
  function pointer(parent, label, o) {
    o = o || {};
    const g = S.g({}, parent), fc = o.cls || 't-sm', cls = 't-c t-mono t-x t-b ' + fc;
    let t;
    if (o.up === false) {
      S.path('M0,0 L-6,-10 L6,-10 Z', { cls: 'f-x' }, g);
      t = S.text(0, -15, label, { cls }, g);
    } else {
      S.path('M0,0 L-6,10 L6,10 Z', { cls: 'f-x' }, g);
      t = S.text(0, 13 + (FS[fc] || 11), label, { cls }, g);   // 字が大きくなっても ▲ に重ならない（t-sm で 24）
    }
    const api = {
      g,
      at(px, py) { g.setAttribute('transform', 'translate(' + px.toFixed(1) + ',' + py.toFixed(1) + ')'); return api; },
      show(on) { g.style.display = on ? '' : 'none'; return api; },
      label(s) { s = s == null ? '' : String(s); if (t.textContent !== s) t.textContent = s; return api; }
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
      /* vals: { キー: 見せる文字 }（undefined は空欄）。hot: 変わった（照らす）キーの列。空欄になった変数（有効範囲を出た変数）は照らさない */
      set(vals, hot) {
        for (const k in rows) {
          const v = vals[k];
          rows[k].t.textContent = v === undefined || v === null ? '' : String(v);
          const on = !!(hot && hot.indexOf(k) >= 0) && rows[k].t.textContent !== '';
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
  /* o: { cls（字。既定 t-md）, lines（行の数。既定 1） }。1 行なら字は欄の下端から 15 の所（y + h − 15）。
     lines が 2 以上なら、set の文字を \n で分け、題のすぐ下から行の間を字の大きさの 1.55 倍（t-md で 19、t-lg で 23）にして置く。
     2 行の欄の高さは t-md で 63 以上、t-lg で 69 以上。足りないときと、文字の行が lines を超えるときは console.error */
  function say(parent, x, y, w, h, title, o) {
    o = o || {};
    const g = S.g({}, parent), fc = o.cls || 't-md', fs = FS[fc] || 12.5, n = Math.max(1, o.lines || 1), lh = Math.round(fs * 1.55);
    S.rect(x, y, w, h, { rx: 6, cls: 'f-sf s-rule w1' }, g);
    S.text(x + 10, y + 16, title, { cls: 't-xs t-dim' }, g);
    const top = Math.round(20 + fs * 1.16), T = [];   // 2 行以上の 1 行めの基線。かなの上端が題の字の下端（y + 19）より下に来る
    for (let k = 0; k < n; k++) T.push(S.text(x + 12, n > 1 ? y + top + k * lh : y + h - 15, '', { cls: 't-mono pre ' + fc }, g));
    const need = top + (n - 1) * lh + 9;
    if (n > 1 && h < need) console.error('[algo] A.say「' + title + '」: ' + n + ' 行には高さ ' + h + ' が足りない（' + need + ' 以上）');
    const api = {
      g,
      set(s) {
        s = s || '';
        const L = n > 1 ? String(s).split('\n') : [s];
        if (L.length > n) console.error('[algo] A.say「' + title + '」: ' + L.length + ' 行は欄の ' + n + ' 行を超える: ' + s);
        T.forEach((t, k) => { const u = L[k] || ''; if (t.textContent !== u) t.textContent = u; });
        return api;
      }
    };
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
        const w = mw(s, fs) + 14, px = U.lerp(x1, x2, f), py = U.lerp(y1, y2, f) - Math.sin(Math.PI * f) * (o.arc == null ? 30 : o.arc);
        S.attrs(r, { x: px - w / 2, y: py - 13, width: w, height: 26 });
        S.attrs(t, { x: px, y: py + fs * 0.35 });
        t.textContent = s;
        return api;
      }
    };
    return api;
  }

  /* ---------- 矢印の組（箱どうし・表のマスどうしを結ぶ。弧にもできる） ---------- */
  /* set(list) で全部を引き直す（中身が前と同じなら何もしない）。list の項目:
       { x1, y1, x2, y2, c（色。x・d・mid・dim・fg。省くと x）, bend（弧のふくらみ px。進む向きの左が正。0 で直線）,
         p1・p2（始点・終点を縮める px。箱の縁で止めるとき）, label（弧の真ん中の字）, dash（破線） } */
  const TCLS = { x: 't-x', d: 't-d', mid: 't-mid', dim: 't-dim', fg: '' };
  function links(parent) {
    const g = S.g({}, parent);
    let key = null;
    const toward = (px, py, qx, qy, d) => {
      const L = Math.hypot(qx - px, qy - py) || 1;
      return [px + (qx - px) / L * d, py + (qy - py) / L * d];
    };
    const api = {
      g,
      set(list) {
        list = list || [];
        const k = JSON.stringify(list);
        if (k === key) return api;
        key = k;
        S.clear(g);
        if (!list.length) return api;
        const mk = S.markers(g.ownerSVGElement);
        list.forEach((a) => {
          const c = a.c || 'x', bend = a.bend || 0;
          const L = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) || 1, ux = (a.x2 - a.x1) / L, uy = (a.y2 - a.y1) / L;
          const mx = (a.x1 + a.x2) / 2 + uy * bend, my = (a.y1 + a.y2) / 2 - ux * bend;
          const s = toward(a.x1, a.y1, mx, my, a.p1 || 0), e = toward(a.x2, a.y2, mx, my, a.p2 || 0);
          const d = bend ? 'M' + s[0].toFixed(1) + ',' + s[1].toFixed(1) + ' Q' + mx.toFixed(1) + ',' + my.toFixed(1) + ' ' + e[0].toFixed(1) + ',' + e[1].toFixed(1)
            : 'M' + s[0].toFixed(1) + ',' + s[1].toFixed(1) + ' L' + e[0].toFixed(1) + ',' + e[1].toFixed(1);
          const at = { cls: 'f-none w2 s-' + c, 'marker-end': mk(c) };
          if (a.dash) at['stroke-dasharray'] = '5 4';
          S.path(d, at, g);
          if (a.label != null) {
            // 2 次ベジエの t = 0.5 の点（直線なら中点）の少し外側
            const lx = bend ? (s[0] + 2 * mx + e[0]) / 4 + uy * 10 * Math.sign(bend) : (s[0] + e[0]) / 2 + uy * 10;
            const ly = bend ? (s[1] + 2 * my + e[1]) / 4 - ux * 10 * Math.sign(bend) : (s[1] + e[1]) / 2 - ux * 10;
            S.text(lx, ly + 4, String(a.label), { cls: 't-c t-sm t-mono ' + (TCLS[c] || '') }, g);
          }
        });
        return api;
      }
    };
    return api;
  }

  /* ---------- 連結リスト（ノードの箱と、next・prev の矢印） ---------- */
  /* list(親, pos, o)。pos は { id: [x, y] }（箱の左上。id をそのまま名前の欄に書く。pos の順に重ねる）。
       o: { nw（名前の欄の幅）, pw（ポインタの欄の幅）, h, prev（真なら prev の欄も持つ双方向の箱）, ncls（名前の字）,
            side: { id: 'top' | 'bottom' | 'left' | 'right' }（札を置く側。既定 top）,
            loop: 'above' | 'below'（自分を指す next の輪の側。prev の輪は反対の側。既定 above）,
            route(a, b, which, P, Q)（矢印の道すじを変える。A.links の項目を返す。null なら既定の道すじ。P・Q は box の値） }
     箱は [prev |] name | next の欄。ポインタの欄は、行き先があれば黒丸（矢印の出どころ）、NULL なら斜線、undefined なら空。
     既定の道すじ: 同じ行で next が右へ・prev が左へは真っすぐ（双方向なら next は相手の縁の上寄り、prev は下寄りに着く）。
       同じ行で逆へ戻るのは、next が上・prev が下の弧で相手の名前の欄へ。同じ列で next が下へ・prev が上へは真っすぐ、
       逆へ戻るのは next が右・prev が左の弧。行も列も違えば、相手の名前の欄の上か下の縁へ真っすぐ。
       名前の欄の上の縁に着く矢印は欄の左寄り（名前の欄の幅の 1/4）、下の縁に着く矢印は右寄りに着く（真ん中の札と重ならない）。
       同じ行（列）で、間に見せている箱があれば、真っすぐの代わりに戻るときと同じ側の弧で越す（削除の途中で、外す箱を貫かない）。
     set(st, st0, f): st の姿を描く。st0（1 つ前の姿）と f（0→1）を渡すと、行き先が変わった矢印を x の色にして f = 0.5 で付け替える
       （前と後がどちらも直線なら、矢の先をすべらせる）。箱と字と札は、f < 0.5 なら st0、それからは st の姿。
       st: { show: 見せる id の列, next: { id: 行き先の id | null }, prev: { … }（双方向のとき）, kind: { id: 印 },
             label: { id: 名前の欄の字 }, tags: { id: 札の字（v・p など。箱を指す変数） }, field: { id: 'name' | 'next' | 'prev' か、その列 }（照らす欄）,
             flabel: 欄の名前（prev・name・next）を箱の上に書く id の列, dim: 薄くして矢印を破線にする id の列（たどれなくなった箱）,
             hot: x の色にする矢印 [[id, 'next' | 'prev'], …], extra: 足す矢印（A.links の項目）の列 }
     box(id) は箱の { x, y, w, h }、dot(id, which) はポインタの欄の黒丸の [x, y]、nameX(id) は名前の欄の真ん中の x、route(a, b, which) は既定の道すじ */
  function list(parent, pos, o) {
    o = Object.assign({ nw: 100, pw: 28, h: 36, prev: false, ncls: 't-lg', side: {}, loop: 'above', route: null }, o || {});
    const ids = Object.keys(pos), two = !!o.prev, PW = o.pw, NW = o.nw, H = o.h, W = NW + PW * (two ? 2 : 1), fs = FS[o.ncls] || 15;
    const box = (id) => ({ x: pos[id][0], y: pos[id][1], w: W, h: H });
    const nameX = (id) => pos[id][0] + (two ? PW : 0) + NW / 2;
    const dot = (id, which) => [which === 'prev' ? pos[id][0] + PW / 2 : pos[id][0] + W - PW / 2, pos[id][1] + H / 2];
    const g = S.g({}, parent), NG = S.g({}, g), N = {};
    ids.forEach((id) => {
      const b = box(id), n = S.g({}, NG), px = b.x + W - PW;
      const r = S.rect(b.x, b.y, W, H, { rx: 4, cls: CELL[''][0] }, n);
      const ov = {
        name: S.rect(b.x + (two ? PW : 0), b.y, NW, H, { rx: 4, cls: 'f-x-soft s-x w2' }, n),
        next: S.rect(px, b.y, PW, H, { rx: 4, cls: 'f-x-soft s-x w2' }, n)
      };
      if (two) ov.prev = S.rect(b.x, b.y, PW, H, { rx: 4, cls: 'f-x-soft s-x w2' }, n);
      S.line(px, b.y + 3, px, b.y + H - 3, { cls: 's-rule w1' }, n);
      if (two) S.line(b.x + PW, b.y + 3, b.x + PW, b.y + H - 3, { cls: 's-rule w1' }, n);
      const t = S.text(nameX(id), b.y + H / 2 + fs * 0.36, id, { cls: 't-c t-mono ' + o.ncls }, n);
      const ptr = {};
      (two ? ['next', 'prev'] : ['next']).forEach((w) => {
        const d = dot(id, w), x0 = w === 'prev' ? b.x : px;
        ptr[w] = { dot: S.circle(d[0], d[1], 3.5, { cls: 'f-fg' }, n), nul: S.line(x0 + 6, b.y + H - 6, x0 + PW - 6, b.y + 6, { cls: 's-mid w15' }, n) };
      });
      const fl = S.g({}, n);
      if (two) S.text(b.x + PW / 2, b.y - 7, 'prev', { cls: 't-c t-mono t-sm t-mid' }, fl);
      S.text(nameX(id), b.y - 7, 'name', { cls: 't-c t-mono t-sm t-mid' }, fl);
      S.text(px + PW / 2, b.y - 7, 'next', { cls: 't-c t-mono t-sm t-mid' }, fl);
      N[id] = { n, r, t, ov, ptr, fl };
    });
    const L = links(g), TG = S.g({}, g), TAG = {};
    ids.forEach((id) => {
      const b = box(id), side = o.side[id] || 'top', tg = S.g({}, TG), cx = nameX(id), cls = 't-mono t-sm t-x t-b ';
      let tx;
      if (side === 'left') { S.path('M' + (b.x - 3) + ',' + (b.y + H / 2) + ' l-9,-5 l0,10 z', { cls: 'f-x' }, tg); tx = S.text(b.x - 16, b.y + H / 2 + 4, '', { cls: cls + 't-end' }, tg); }
      else if (side === 'right') { S.path('M' + (b.x + W + 3) + ',' + (b.y + H / 2) + ' l9,-5 l0,10 z', { cls: 'f-x' }, tg); tx = S.text(b.x + W + 16, b.y + H / 2 + 4, '', { cls: cls }, tg); }
      else if (side === 'bottom') { S.path('M' + cx + ',' + (b.y + H + 3) + ' l-5,9 l10,0 z', { cls: 'f-x' }, tg); tx = S.text(cx, b.y + H + 25, '', { cls: cls + 't-c' }, tg); }
      else { S.path('M' + cx + ',' + (b.y - 3) + ' l-5,-9 l10,0 z', { cls: 'f-x' }, tg); tx = S.text(cx, b.y - 17, '', { cls: cls + 't-c' }, tg); }
      tg.style.display = 'none';
      TAG[id] = { g: tg, tx };
    });
    const sgn = (v) => (v < 0 ? -1 : 1);
    let shown = ids;   // 最後の set の show。同じ行（列）の間に箱があるかを見るのに使う
    const across = (a, b, row) => shown.some((id) => id !== a && id !== b && pos[id] &&
      (row ? Math.abs(pos[id][1] - pos[a][1]) < 4 && (pos[id][0] - pos[a][0]) * (pos[id][0] - pos[b][0]) < 0
           : Math.abs(pos[id][0] - pos[a][0]) < 4 && (pos[id][1] - pos[a][1]) * (pos[id][1] - pos[b][1]) < 0));
    /* 既定の道すじ。bend の向きは A.links の約束（進む向きの左が正）から、ふくらませたい側で決める */
    function route(a, b, which) {
      if (o.route) { const r = o.route(a, b, which, box(a), box(b)); if (r) return r; }
      const P = box(a), Q = box(b), nx = which !== 'prev', d = dot(a, which), qx = nameX(b);
      if (a === b) {   // 自分を指す: 黒丸の真上（真下）から、名前の欄の黒丸の側の上（下）の縁へ戻る輪
        const up = nx === (o.loop !== 'below'), yy = up ? P.y : P.y + H, ex = qx + (nx ? 1 : -1) * NW / 4, dir = sgn(ex - d[0]);
        return { x1: d[0], y1: yy, x2: ex, y2: yy, bend: (up ? 1 : -1) * dir * 46, p1: 0, p2: 0 };
      }
      const topX = qx - NW / 4, botX = qx + NW / 4;   // 上の縁・下の縁に着く所
      if (Math.abs(Q.y - P.y) < 4) {   // 同じ行
        if ((nx ? Q.x > P.x : Q.x < P.x) && !across(a, b, true)) {
          const ey = Q.y + H / 2 + (two ? (nx ? -0.2 : 0.2) * H : 0);
          return { x1: d[0], y1: d[1], x2: nx ? Q.x - 3 : Q.x + W + 3, y2: ey, bend: 0, p1: 4, p2: 0 };
        }
        const ex = nx ? topX : botX, dir = sgn(ex - d[0]), amt = U.clamp(Math.abs(ex - d[0]) * 0.14, 72 + H / 2, 130);   // 弧の頂きが、間の箱の上（下）の札より外を通る
        return { x1: d[0], y1: d[1], x2: ex, y2: nx ? Q.y - 3 : Q.y + H + 3, bend: (nx ? 1 : -1) * dir * amt, p1: 4, p2: 0 };
      }
      if (Math.abs(Q.x - P.x) < 4) {   // 同じ列
        if ((nx ? Q.y > P.y : Q.y < P.y) && !across(a, b, false)) return { x1: d[0], y1: d[1], x2: d[0], y2: nx ? Q.y - 3 : Q.y + H + 3, bend: 0, p1: 4, p2: 0 };
        const dir = sgn(Q.y - P.y), amt = U.clamp(Math.abs(Q.y - P.y) * 0.25, 50, 110);
        const ey = Q.y + H / 2 + (two ? (nx ? -0.2 : 0.2) * H : 0);
        return { x1: d[0], y1: d[1], x2: nx ? Q.x + W + 3 : Q.x - 3, y2: ey, bend: (nx ? 1 : -1) * dir * amt, p1: 4, p2: 0 };
      }
      return Q.y > P.y ? { x1: d[0], y1: d[1], x2: topX, y2: Q.y - 3, bend: 0, p1: 4, p2: 0 } : { x1: d[0], y1: d[1], x2: botX, y2: Q.y + H + 3, bend: 0, p1: 4, p2: 0 };
    }
    /* a の which が t0 から t1 へ付け替わる途中。どちらも直線なら矢の先をすべらせ、弧を含むなら半ばで切り替える */
    function slide(a, which, t0, t1, f) {
      const r0 = route(a, t0, which), r1 = route(a, t1, which);
      if (r0.bend || r1.bend) return Object.assign({ c: 'x' }, f < 0.5 ? r0 : r1);
      return Object.assign({ c: 'x' }, r1, { x2: U.lerp(r0.x2, r1.x2, f), y2: U.lerp(r0.y2, r1.y2, f) });
    }
    const PTRS = two ? ['next', 'prev'] : ['next'];
    const api = {
      g, links: L, box, dot, nameX, route,
      set(st, st0, f) {
        if (!st0 || f == null) { st0 = st; f = 1; }
        const s = f >= 0.5 ? st : st0, show = s.show || [], dim = new Set(s.dim || []);
        shown = show;
        const hot = new Set((s.hot || []).map((h) => h[0] + ' ' + h[1]));
        ids.forEach((id) => {
          const v = N[id], on = show.indexOf(id) >= 0, tt = s.tags && s.tags[id];
          v.n.style.display = on ? '' : 'none';
          TAG[id].g.style.display = on && tt ? '' : 'none';
          if (tt && TAG[id].tx.textContent !== String(tt)) TAG[id].tx.textContent = String(tt);
          if (!on) return;
          const k = (s.kind && s.kind[id]) || (dim.has(id) ? 'dim' : ''), c = CELL[k] || CELL[''];
          v.r.setAttribute('class', c[0]);
          v.t.setAttribute('class', 't-c t-mono ' + o.ncls + (c[1] ? ' ' + c[1] : ''));
          const lb = s.label && s.label[id] != null ? String(s.label[id]) : id;
          if (v.t.textContent !== lb) v.t.textContent = lb;
          PTRS.forEach((w) => {
            const t = (s[w] || {})[id];
            v.ptr[w].dot.style.display = t != null ? '' : 'none';
            v.ptr[w].nul.style.display = t === null ? '' : 'none';
          });
          const fd = [].concat((s.field && s.field[id]) || []);
          for (const w in v.ov) v.ov[w].style.display = fd.indexOf(w) >= 0 ? '' : 'none';
          v.fl.style.display = s.flabel && s.flabel.indexOf(id) >= 0 ? '' : 'none';
        });
        const out = [];
        show.forEach((id) => PTRS.forEach((w) => {
          const t = (s[w] || {})[id];
          if (t == null || show.indexOf(t) < 0) return;
          const t0 = (st0[w] || {})[id], t1 = (st[w] || {})[id], chg = st0 !== st && t0 !== t1;
          if (chg && t0 != null && t1 != null && f > 0 && f < 1) { out.push(slide(id, w, t0, t1, f)); return; }
          const isHot = (chg && f >= 0.5) || hot.has(id + ' ' + w), gone = !isHot && dim.has(id);
          out.push(Object.assign({ c: isHot ? 'x' : gone ? 'dim' : 'mid' }, route(id, t, w), gone ? { dash: true } : null));
        }));
        L.set(out.concat(s.extra || []));
        return api;
      }
    };
    return api;
  }

  /* ---------- 2 次元の表（dp の表・距離の表） ---------- */
  /* rows × cols のマス。マスの印は cells と同じ（'' / cur / hit / done / dim / empty）。
     o: { w, h, gap, rowNames（行の名前の配列）, colNames（列の名前の配列）, rowTitle・colTitle（行・列の見出し）, cls（値の字）, hcls（名前の字） } */
  function grid(parent, x, y, rows, cols, o) {
    o = Object.assign({ w: 44, h: 32, gap: 3, rowNames: null, colNames: null, rowTitle: '', colTitle: '', cls: 't-md', hcls: 't-xs t-mid t-mono' }, o || {});
    const g = S.g({}, parent), R = [], T = [];
    const left = (j) => x + j * (o.w + o.gap), top = (i) => y + i * (o.h + o.gap);
    for (let i = 0; i < rows; i++) {
      R.push([]); T.push([]);
      for (let j = 0; j < cols; j++) {
        R[i].push(S.rect(left(j), top(i), o.w, o.h, { rx: 3, cls: CELL[''][0] }, g));
        T[i].push(S.text(left(j) + o.w / 2, top(i) + o.h / 2 + (FS[o.cls] || 12.5) * 0.36, '', { cls: 't-c t-mono ' + o.cls }, g));
      }
    }
    if (o.colNames) o.colNames.forEach((s, j) => S.text(left(j) + o.w / 2, y - 7, String(s), { cls: 't-c ' + o.hcls }, g));
    if (o.rowNames) o.rowNames.forEach((s, i) => S.text(x - 8, top(i) + o.h / 2 + 4, String(s), { cls: 't-end ' + o.hcls }, g));
    /* 列の見出しは、列の名前の字の大きさの分だけ上に置く（hcls が t-xs なら y − 24。t-lg で 24 のままだと字が重なった） */
    const hfs = Math.max(0, ...o.hcls.split(/\s+/).map((c) => FS[c] || 0)) || FS['t-xs'];
    if (o.colTitle) S.text(x + (cols * (o.w + o.gap) - o.gap) / 2, y - 14 - hfs, o.colTitle, { cls: 't-c t-sm t-mid' }, g);
    if (o.rowTitle) S.text(x - 8, y - 7, o.rowTitle, { cls: 't-end t-sm t-mid' }, g);
    const api = {
      g, rows, cols, x, y, w: o.w, h: o.h, R, T,
      width: cols * (o.w + o.gap) - o.gap, height: rows * (o.h + o.gap) - o.gap,
      cx: (j) => left(j) + o.w / 2,
      cy: (i) => top(i) + o.h / 2,
      val(i, j, v) { const s = v == null ? '' : String(v); if (T[i][j].textContent !== s) T[i][j].textContent = s; return api; },
      /* m[i][j] を全部のマスに書く（m の無い所は空欄） */
      vals(m) { for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) api.val(i, j, m && m[i] ? m[i][j] : null); return api; },
      mark(i, j, kind) {
        const c = CELL[kind || ''] || CELL[''];
        R[i][j].setAttribute('class', c[0]);
        T[i][j].setAttribute('class', 't-c t-mono ' + o.cls + (c[1] ? ' ' + c[1] : ''));
        return api;
      },
      /* 全部のマスを同じ印にする（段階の描き直しの始めに） */
      markAll(kind) { for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) api.mark(i, j, kind); return api; }
    };
    return api;
  }

  /* ---------- 呼び出しのスタック（再帰の呼び出しを下から積む） ---------- */
  /* (x, yBottom) が一番下のフレームの左下。o: { fh（フレームの高さ）, gap, w は引数, cls（式の字）, ncls（名前の字）, max（見せる段の数） }
     set(list): 下（最初の呼び出し）から上へ [{ name: 'func(3)', note: '3 + func(2) = 3 + ?', kind }]。
     kind: '' = 呼んだ先の戻りを待っている、cur = 今動いている、ret = 値を返す（データの色）。段が max を超えたら、下をまとめて「…」の 1 段にする */
  function frames(parent, x, yBottom, w, o) {
    o = Object.assign({ fh: 44, gap: 6, cls: 't-md', ncls: 't-sm', max: 8 }, o || {});
    const g = S.g({}, parent);
    let key = null;
    const BOX = { '': 'f-sf s-rule w15', cur: 'f-x-soft s-x w2', ret: 'f-d-soft s-d w2', dim: 'f-in s-soft w1' };
    const api = {
      g,
      /* k 段め（下から 0）のフレームの上端の y */
      top: (k) => yBottom - (k + 1) * o.fh - k * o.gap,
      set(list) {
        list = list || [];
        const k = JSON.stringify(list);
        if (k === key) return api;
        key = k;
        S.clear(g);
        let L = list;
        if (L.length > o.max) {
          const skip = L.length - o.max + 1;
          L = [{ name: '…（下に ' + skip + ' 段）', kind: 'dim' }].concat(L.slice(skip));
        }
        L.forEach((f, i) => {
          const y = api.top(i), kind = f.kind || '';
          S.rect(x, y, w, o.fh, { rx: 5, cls: BOX[kind] || BOX[''] }, g);
          S.text(x + 10, y + (f.note ? 17 : o.fh / 2 + 4), f.name, { cls: 't-mono t-b ' + o.ncls + (kind === 'dim' ? ' t-dim' : '') }, g);
          if (f.note) S.text(x + 10, y + o.fh - 10, f.note, { cls: 't-mono pre ' + o.cls + (kind === 'ret' ? ' t-d t-b' : '') }, g);
        });
        return api;
      }
    };
    return api;
  }

  /* ---------- 木（再帰の呼び出しの木・ヒープ・Union-Find の森・根付き木） ---------- */
  /* nodes: [{ id, parent（親の id。根は null）, label, sub（節の下の小さい字） }]。子の並びは nodes の順。根が複数なら森として左から並べる。
     (x, y) が一番上の段の左、幅 w の中に葉を等間隔に置き、親を子の真ん中に置く。
     o: { dy（段の間）, r（丸の半径。字が収まらなければ角丸の箱になる）, cls（字）, scls（sub の字）, maxGap（葉の間の上限）,
          heap（真なら id を配列の添字とみなし、完全二分木の位置に置く）, arrows（'up' で子から親へ、'down' で親から子へ矢印）,
          subPos（sub を置く所。'below'（既定）か 'right'。子が真下に 1 つだけの節では、below だと辺と重なる） }
     set(map, def): map[id] = { kind, show, label, sub, ekind（親への辺の印）, elabel（親への辺の字） }。map に無い id は def（省くと {}）。
     build(nodes) で形を変える（Union-Find の併合など。形が前と同じなら何もしない） */
  const EDGE = { '': ['s-mid w15', 'mid', 't-mid'], cur: ['s-x w2', 'x', 't-x t-b'], hit: ['s-d w2', 'd', 't-d t-b'], done: ['s-fg w15', 'fg', ''], dim: ['s-soft w1', 'dim', 't-dim'] };
  function tree(parent, x, y, w, nodes, o) {
    o = Object.assign({ dy: 64, r: 16, cls: 't-md', scls: 't-xs t-mid t-mono', maxGap: 90, heap: false, arrows: null, subPos: 'below' }, o || {});
    const g = S.g({}, parent);
    let key = null, P = new Map();
    const api = {
      g,
      pos(id) { const p = P.get(id); return p ? [p.x, p.y] : null; },
      build(list) {
        const k = JSON.stringify(list.map((n) => [n.id, n.parent, n.label]));
        if (k === key) return api;
        key = k;
        S.clear(g);
        P = new Map();
        const T = new Map();
        list.forEach((n) => T.set(n.id, { n, kids: [] }));
        const roots = [];
        list.forEach((n) => { const t = T.get(n.id); if (n.parent == null || !T.has(n.parent)) roots.push(t); else T.get(n.parent).kids.push(t); });
        let leaves = 0;
        const walk = (t, d) => {
          t.d = d;
          if (!t.kids.length) t.slot = leaves++;
          else { t.kids.forEach((c) => walk(c, d + 1)); t.slot = (t.kids[0].slot + t.kids[t.kids.length - 1].slot) / 2; }
        };
        roots.forEach((t) => walk(t, 0));
        const gap = Math.min(o.maxGap, w / Math.max(1, leaves));
        const x0 = x + (w - gap * leaves) / 2 + gap / 2;
        T.forEach((t, id) => {
          let px, d = t.d;
          if (o.heap) { d = Math.floor(Math.log2(id + 1)); px = x + w * (id + 1 - Math.pow(2, d) + 0.5) / Math.pow(2, d); }
          else px = x0 + t.slot * gap;
          P.set(id, { x: px, y: y + o.r + d * o.dy, t });
        });
        const EG = S.g({}, g), NG = S.g({}, g);
        const mk = o.arrows ? S.markers(g.ownerSVGElement) : null;
        P.forEach((p, id) => {
          const n = p.t.n, lab = n.label == null ? String(id) : String(n.label);
          const fs = FS[o.cls] || 12.5, bw = Math.max(o.r * 2, mw(lab, fs, true) + 14);
          p.hw = bw / 2;
          // 印の色（f-x-soft など）は透けるので、下に地の色の形を敷いて、辺が字の上に見えないようにする
          const shp = (cls) => bw > o.r * 2 ? S.rect(p.x - bw / 2, p.y - o.r, bw, o.r * 2, { rx: o.r * 0.7, cls }, NG) : S.circle(p.x, p.y, o.r, { cls }, NG);
          p.back = shp('f-sf');
          p.shape = shp(CELL[''][0]);
          p.text = S.text(p.x, p.y + fs * 0.36, lab, { cls: 't-c t-mono ' + o.cls }, NG);
          p.sub = o.subPos === 'right' ? S.text(p.x + bw / 2 + 6, p.y + 4, '', { cls: o.scls }, NG) : S.text(p.x, p.y + o.r + 13, '', { cls: 't-c ' + o.scls }, NG);
          p.scls = o.subPos === 'right' ? o.scls : 't-c ' + o.scls;
          p.lab = lab;
          const q = n.parent != null ? P.get(n.parent) : null;
          if (q) {
            p.edge = S.line(q.x, q.y, p.x, p.y, { cls: 'f-none ' + EDGE[''][0] }, EG);
            if (mk) {
              // 丸（箱）の縁で止める
              const [ax, ay, bx, by] = o.arrows === 'up' ? [p.x, p.y, q.x, q.y] : [q.x, q.y, p.x, p.y];
              const L = Math.hypot(bx - ax, by - ay) || 1, rr = o.r + 3;
              S.attrs(p.edge, { x1: ax + (bx - ax) / L * rr, y1: ay + (by - ay) / L * rr, x2: bx - (bx - ax) / L * rr, y2: by - (by - ay) / L * rr, 'marker-end': mk('mid') });
            }
            p.elab = S.text((p.x + q.x) / 2 + (p.x >= q.x ? 8 : -8), (p.y + q.y) / 2, '', { cls: 't-sm t-mono ' + (p.x >= q.x ? '' : 't-end') }, EG);
          }
        });
        return api;
      },
      set(map, def) {
        map = map || {};
        P.forEach((p, id) => {
          const s = Object.assign({}, def || {}, map[id] || {});
          const on = s.show !== false;
          p.back.style.display = p.shape.style.display = p.text.style.display = p.sub.style.display = on ? '' : 'none';
          if (p.edge) { p.edge.style.display = on ? '' : 'none'; p.elab.style.display = on ? '' : 'none'; }
          if (!on) return;
          const c = CELL[s.kind || ''] || CELL[''];
          p.shape.setAttribute('class', c[0]);
          p.text.setAttribute('class', 't-c t-mono ' + o.cls + (c[1] ? ' ' + c[1] : ''));
          const lab = s.label == null ? p.lab : String(s.label);
          if (p.text.textContent !== lab) p.text.textContent = lab;
          const sub = s.sub == null ? '' : String(s.sub);
          if (p.sub.textContent !== sub) p.sub.textContent = sub;
          if (p.edge) {
            const e = EDGE[s.ekind || ''] || EDGE[''];
            p.edge.setAttribute('class', 'f-none ' + e[0]);
            if (o.arrows) p.edge.setAttribute('marker-end', S.markers(g.ownerSVGElement)(e[1]));
            const el = s.elabel == null ? '' : String(s.elabel);
            if (p.elab.textContent !== el) p.elab.textContent = el;
            p.elab.setAttribute('class', 't-sm t-mono ' + e[2] + (p.x >= P.get(p.t.n.parent).x ? '' : ' t-end'));
          }
        });
        return api;
      }
    };
    api.build(nodes);
    return api;
  }

  /* ---------- グラフ（頂点と辺。頂点の位置はページが決める） ---------- */
  /* o: { nodes: [{ id, x, y, label }], edges: [{ u, v, w（重みの字）, dir（向きを持つか。省くと o.directed） }], r（頂点の半径）,
          directed, cls（頂点の字）, wcls（重みの字）, scls（頂点の横の字） }
     u→v と v→u の辺が両方あれば、2 本を弧にして離す。頂点・辺の印は cells と同じ名前（'' / cur / hit / done / dim）。
     set({ nodes: { id: { kind, sub, label } }, edges: { 添字: { kind, w } } }) で全部を描き直す（書いていない頂点・辺は既定の姿）。
     sub は頂点のそばに書く小さい字（距離・訪問の順など）。置く所は nodes の sp（'below'（既定）・'above'・'left'・'right'）で選び、
     sx・sy でさらにずらせる（辺と重なる頂点で使う）。subCls は sub の字に足すクラス。
     tags({ s: 0, t: 5 }) は、頂点に札（始点の s・終点の t など。データの色の太字）を添える。書いていない札は消え、set では変わらない。
     置く所は nodes の tp（'above'（既定）・'below'・'left'・'right'）と tx・ty、字の大きさは o.tcls */
  function graph(parent, o) {
    o = Object.assign({ nodes: [], edges: [], r: 18, directed: false, cls: 't-md', wcls: 't-sm', scls: 't-sm', tcls: 't-md' }, o || {});
    const g = S.g({}, parent), EG = S.g({}, g), NG = S.g({}, g), TG = S.g({}, g), TAG = new Map();
    const mk = S.markers(g.ownerSVGElement);
    const N = new Map();
    o.nodes.forEach((n) => N.set(n.id, n));
    const has = new Set(o.edges.map((e) => e.u + '>' + e.v));
    const E = o.edges.map((e) => {
      const a = N.get(e.u), b = N.get(e.v), dir = e.dir == null ? o.directed : e.dir;
      const bend = dir && has.has(e.v + '>' + e.u) ? 16 : 0;
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      const mx = (a.x + b.x) / 2 + uy * bend, my = (a.y + b.y) / 2 - ux * bend;
      const toward = (px, py, d) => { const l = Math.hypot(mx - px, my - py) || 1; return [px + (mx - px) / l * d, py + (my - py) / l * d]; };
      const s = toward(a.x, a.y, o.r + 2), t = toward(b.x, b.y, o.r + (dir ? 4 : 2));
      const d = bend ? 'M' + s[0] + ',' + s[1] + ' Q' + mx + ',' + my + ' ' + t[0] + ',' + t[1] : 'M' + s[0] + ',' + s[1] + ' L' + t[0] + ',' + t[1];
      const path = S.path(d, { cls: 'f-none ' + EDGE[''][0] }, EG);
      if (dir) path.setAttribute('marker-end', mk(EDGE[''][1]));
      let wt = null, wb = null;
      if (e.w != null) {
        // 重みの字は辺の真ん中から左（進む向きに対して）へ少し離し、下に地の色の箱を敷いて線と重ならないようにする
        const side = bend ? 1 : 1;
        const lx = (bend ? (s[0] + 2 * mx + t[0]) / 4 : (s[0] + t[0]) / 2) + uy * 11 * side;
        const ly = (bend ? (s[1] + 2 * my + t[1]) / 4 : (s[1] + t[1]) / 2) - ux * 11 * side;
        const fs = FS[o.wcls] || 11;
        wb = S.rect(lx - 9, ly - fs * 0.75, 18, fs * 1.5, { rx: 3, cls: 'f-bg' }, EG);
        wt = S.text(lx, ly + fs * 0.36, String(e.w), { cls: 't-c t-mono ' + o.wcls + ' ' + EDGE[''][2] }, EG);
        const bw = mw(String(e.w), fs, true) + 8;
        S.attrs(wb, { x: lx - bw / 2, width: bw });
      }
      return { e, dir, path, wt, wb };
    });
    const V = new Map();
    o.nodes.forEach((n) => {
      const fs = FS[o.cls] || 12.5;
      S.circle(n.x, n.y, o.r, { cls: 'f-sf' }, NG);   // 透ける印の色の下に敷く地の色
      const c = S.circle(n.x, n.y, o.r, { cls: CELL[''][0] }, NG);
      const t = S.text(n.x, n.y + fs * 0.36, n.label == null ? String(n.id) : String(n.label), { cls: 't-c t-mono ' + o.cls }, NG);
      const sp = n.sp || 'below', sfs = FS[o.scls] || 11;
      const sx = n.x + (n.sx || 0) + (sp === 'left' ? -o.r - 6 : sp === 'right' ? o.r + 6 : 0);
      const sy = n.y + (n.sy || 0) + (sp === 'above' ? -o.r - 7 : sp === 'below' ? o.r + sfs + 4 : sfs * 0.36);
      const sal = sp === 'left' ? 't-end' : sp === 'right' ? '' : 't-c';
      const s = S.text(sx, sy, '', { cls: sal + ' t-mono ' + o.scls }, NG);
      V.set(n.id, { n, c, t, s, sal });
    });
    const api = {
      g,
      pos(id) { const n = N.get(id); return n ? [n.x, n.y] : null; },
      /* 辺の添字（edges の並び）。u と v の辺（向きの無い辺はどちら向きでも）を探す。無ければ -1 */
      edge(u, v) { return E.findIndex((x) => (x.e.u === u && x.e.v === v) || (!x.dir && x.e.u === v && x.e.v === u)); },
      tags(m) {
        m = m || {};
        TAG.forEach((el, k) => { if (m[k] == null) el.style.display = 'none'; });
        Object.keys(m).forEach((k) => {
          if (m[k] == null) return;
          const n = N.get(m[k]);
          if (!n) { console.error('[algo] A.graph の札 ' + k + ': 頂点 ' + m[k] + ' が無い'); return; }
          if (!TAG.has(k)) TAG.set(k, S.text(0, 0, k, {}, TG));
          const el = TAG.get(k), tp = n.tp || 'above', fs = FS[o.tcls] || 12.5;
          S.attrs(el, {
            x: n.x + (n.tx || 0) + (tp === 'left' ? -o.r - 6 : tp === 'right' ? o.r + 6 : 0),
            y: n.y + (n.ty || 0) + (tp === 'above' ? -o.r - 6 : tp === 'below' ? o.r + fs + 4 : fs * 0.36)
          });
          el.setAttribute('class', (tp === 'left' ? 't-end' : tp === 'right' ? '' : 't-c') + ' t-mono t-d t-b ' + o.tcls);
          el.style.display = '';
        });
        return api;
      },
      set(st) {
        st = st || {};
        const ns = st.nodes || {}, es = st.edges || {};
        V.forEach((v, id) => {
          const s = ns[id] || {}, c = CELL[s.kind || ''] || CELL[''];
          v.c.setAttribute('class', c[0]);
          v.t.setAttribute('class', 't-c t-mono ' + o.cls + (c[1] ? ' ' + c[1] : ''));
          const lab = s.label == null ? (v.n.label == null ? String(id) : String(v.n.label)) : String(s.label);
          if (v.t.textContent !== lab) v.t.textContent = lab;
          const sub = s.sub == null ? '' : String(s.sub);
          if (v.s.textContent !== sub) v.s.textContent = sub;
          v.s.setAttribute('class', v.sal + ' t-mono ' + o.scls + (s.subCls ? ' ' + s.subCls : ''));
        });
        E.forEach((x, i) => {
          const s = es[i] || {}, k = EDGE[s.kind || ''] || EDGE[''];
          x.path.setAttribute('class', 'f-none ' + k[0]);
          if (x.dir) x.path.setAttribute('marker-end', mk(k[1]));
          if (x.wt) {
            const w = s.w == null ? String(x.e.w) : String(s.w);
            if (x.wt.textContent !== w) {
              x.wt.textContent = w;
              const bw = mw(w, FS[o.wcls] || 11, true) + 8, cx = +x.wt.getAttribute('x');
              S.attrs(x.wb, { x: cx - bw / 2, width: bw });
            }
            x.wt.setAttribute('class', 't-c t-mono ' + o.wcls + ' ' + k[2]);
          }
        });
        return api;
      }
    };
    api.set({});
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

  window.YT_ALGO = { src, cases, caseOf, cin, trace, check, changed, scene, narrow, mw, FS, code, codes, cells, pointer, range, vars, term, card, say, flyer, links, list, grid, frames, tree, graph, meta, nav, page, LEAD, MOVE };
})();
