/* ============================================================
   数式の部品 (assets/algo-math.js)

   式を図の中で動かすアルゴリズムのページだけが、algo.js の後に読む。window.YT_ALGO に math（式の板）・proof（式の場面の追跡）・
   quick（移り変わりの進み具合）・fade（不透明度）を足す。見本は docs/algo-parts.html の「数式」、使い方は docs/algo.md の「数式」。

   式は短い記法の文字列で書く。空白は区切りで、記号の両側の空きは記号の種類から決まる。
     w(e) = min_{f ∈ C} w(f)            1 文字の英字は変数（斜体）、min・max は関数の名前。_{…} は min・max では真下、変数では右下
     T' = T − e + f                     ' はプライム。引き算は −（U+2212）で書く。式の頭や ≤・( の後ろの − は、負の符号として詰める
     C = {(u, v) ∈ E | u ∈ X}           { } は集合の括弧、| は条件の縦棒
     すべての全域木 S で ~ w(T) ≤ w(S)     かなと漢字は、式の字より小さい文。~ は 1 字分の空き
     "1 は 0 の 3 日後まで"                 "…" は、数字や英字もそのまま文の書体で書く
     [we|w(e)]  [we.x|w(e)]  [.dim|…]   組。名前（照らす・飛ばす・隠すときに指す）と色（d・x・mid・dim）

   式の板 math(親, o) は、式の行を決めた位置に置く。o: {
       slots: { 行の名前: [x, y（基線）, 字の大きさ] },
       box: [左端, 右端]（注がはみ出さない範囲。行で変わるなら、行の名前を受け取って返す関数）,
       tint: { 変数: 色 }（T はいつも d、のように、色の決まった変数）,
       at(印) → [x, y]（from の印を図の座標に直す関数。グラフの辺の重みの位置など） }
     draw(cur, prev, q) は、前の姿 prev から今の姿 cur へ q（0→1）だけ進んだ所を描く。姿は {
       rows: { 行の名前: 式 か { s: 式, hide: [見せない組], dim: 真なら薄く, box: 真なら枠で囲む, cap: 行の上の小さい題,
                                cut: [打ち消しの線を引く組], bar: 行の上に引く横線の長さ（足し算の線）,
                                under: 行（同じ名前の組と、組の外の同じ順番の字を、その行の真下にそろえる。式の下に例の値を並べる）,
                                at: 置き場の名前（行の名前と違う slots に置く。前の姿と置き場が変われば、行ごと動く） } },
       hot: ['行.組' か '行', …]（照らす所）,
       note: { at: '行.組', s: 注の式 }（照らした所の真下に、線でつないで書く。\n で 2 行）,
       from: { '行.組': 印 か '=行.組' }（その組が初めて現れるとき、印の所か、式のほかの組の所から飛んでくる） }
     同じ行・同じ組の中で、同じ字の同じ順番のものは同じ字とみなす。位置が変われば動き、無くなれば消え、新しければ現れる。
     hide の組は、場所だけを取って見せない（式を先に組んでおき、読む順に見せる）。
   cur・prev・q だけから全部を決める（algo.js の scene の draw と同じ約束）。

   字の幅は canvas で測る。書体が後から届いたら測り直して描き直すので、代わりの書体で決めた位置は残らない。
   ============================================================ */
(function () {
  'use strict';
  const Y = window.YT, U = Y.util, S = Y.svg, A = window.YT_ALGO;

  /* ---------- 書体と幅 ---------- */
  /* クラス（algo.css）ごとの書体。変数は斜体のセリフ、関数の名前と括弧は立体のセリフ、例の値は等幅、記号と文は本文の書体 */
  const FACE = { 'm-i': ['italic 400', '--math'], 'm-r': ['400', '--math'], 'm-n': ['400', '--mono'], 'm-s': ['400', '--sans'] };
  const WID = new Map(), BOARDS = new Set();
  let cv = null, gen = 0;   // gen: 書体が届いた回数（変わったら組み直す）
  function width(cls, s, size) {
    const k = cls + s;
    if (!WID.has(k)) {
      const [style, name] = FACE[cls];
      if (!cv) cv = document.createElement('canvas').getContext('2d');
      cv.font = style + ' 100px ' + (getComputedStyle(document.documentElement).getPropertyValue(name).trim() || 'serif');
      WID.set(k, cv.measureText(s).width / 100);
    }
    return WID.get(k) * size;
  }
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', () => { gen++; WID.clear(); BOARDS.forEach((b) => b.again()); });
  }

  /* ---------- 記法を読む ---------- */
  const KIND = {
    '=': 'rel', '<': 'rel', '>': 'rel', '≤': 'rel', '≥': 'rel', '≠': 'rel', '∈': 'rel', '∉': 'rel', '⊂': 'rel', '⇒': 'rel', '⇔': 'rel', '→': 'rel', '|': 'rel',
    '+': 'bin', '−': 'bin', '∪': 'bin', '∩': 'bin', '×': 'bin', ',': 'punct', '(': 'open', ')': 'close', '{': 'open', '}': 'close',
    '∀': 'ord', '∃': 'ord', '∅': 'ord', '…': 'ord', '✓': 'mark', '✗': 'mark'
  };
  const SERIF = '=<>(){}|,+−';   // セリフの書体で書く記号。ほか（∈・≤・⇒ など）は本文の書体で書く
  const TEXT = new RegExp('^[^\\u0000-\\u007f' + Object.keys(KIND).filter((c) => c > '\u007f').join('') + ']+');
  const PARSED = new Map();
  /* 字 { k: 種類, s: 文字, c: 書体のクラス, v: 変数の名前, prime, sub, lim } と、組 { k: 'grp', id, col, body } の入れ子にする */
  function parse(src) {
    if (PARSED.has(src)) return PARSED.get(src);
    let i = 0;
    const bad = (m) => { throw new Error('式「' + src + '」の ' + (i + 1) + ' 字め: ' + m); };
    const script = () => { i++; if (src[i] === '{') { i++; return seq('}'); } return [atom()]; };
    const atom = () => {
      const c = src[i], rest = src.slice(i);
      let m;
      if ((m = /^\[([\w-]*)(?:\.(\w+))?\|/.exec(rest))) { i += m[0].length; return { k: 'grp', id: m[1], col: m[2] || '', body: seq(']') }; }
      if ((m = /^[A-Za-z]+/.exec(rest))) {
        const s = m[0];
        i += s.length;
        if (s === 'min' || s === 'max') { const n = { k: 'op', s, c: 'm-r' }; if (src[i] === '_') n.lim = script(); return n; }
        if (s.length > 1) return { k: 'txt', s, c: 'm-s' };
        const n = { k: 'ord', s, c: 'm-i', v: s, prime: 0 };
        while (src[i] === "'") { n.prime++; i++; }
        if (src[i] === '_') n.sub = script();
        return n;
      }
      if ((m = /^\d+(?:\.\d+)?/.exec(rest))) { i += m[0].length; return { k: 'ord', s: m[0], c: 'm-n' }; }
      if ((m = /^"([^"]+)"/.exec(rest))) { i += m[0].length; return { k: 'txt', s: m[1], c: 'm-s' }; }
      if (KIND[c]) { i++; return { k: KIND[c], s: c, c: SERIF.indexOf(c) >= 0 ? 'm-r' : 'm-s' }; }
      if (c === '~') { i++; return { k: 'sp' }; }
      if ((m = TEXT.exec(rest))) { i += m[0].length; return { k: 'txt', s: m[0], c: 'm-s' }; }
      return bad(c === undefined ? '式が途中で終わっている' : '読めない字 ' + c);
    };
    const seq = (end) => {
      const out = [];
      for (;;) {
        while (src[i] === ' ') i++;
        if (i >= src.length) return end ? bad(end + ' が無い') : out;
        if (src[i] === end) { i++; return out; }
        out.push(atom());
      }
    };
    PARSED.set(src, seq(null));
    return PARSED.get(src);
  }

  /* ---------- 組む ---------- */
  /* 種類 a の字と b の字の間の空き（字の大きさに対する比）。添字の中は半分ほどに詰める */
  function gap(a, b, small) {
    if (!a || a === 'sp' || b === 'sp') return 0;
    const either = (k) => a === k || b === k;
    const g = either('rel') ? 0.3 : either('bin') ? 0.24 : b === 'punct' || b === 'close' || a === 'open' ? 0 : a === 'punct' ? 0.26
      : either('mark') ? 0.4 : either('txt') ? 0.24 : either('op') ? 0.2 : 0;
    return small ? g * 0.45 : g;
  }
  /* 式を、左端と基線を原点にして組む。o: { tint, txt（文の字の大きさの、式の字に対する比） }
     戻り値は { runs: [{ key, s, c, size, x, y, w, gs（入っている組。内側が先）, col }], box: { 組の名前: 枠 }（'' は行の全体）, w } */
  function layout(src, size, o) {
    const tint = (o && o.tint) || {}, txt = (o && o.txt) || 0.74;
    const runs = [], box = {}, count = {};
    let last = null, ch = '', dry = false;   // last・ch: 直前の字の種類と文字（組の境目はまたいで見る）。dry: 幅だけを測る
    const put = (s, c, sz, x, y, gs, col) => {
      const w = width(c, s, sz);
      if (dry) return x + w;
      const id = (gs[0] || '') + ':' + s;
      count[id] = (count[id] || 0) + 1;
      runs.push({ key: id + '#' + count[id], s, c, size: sz, x, y, w, gs, col });
      gs.concat('').forEach((g) => {
        const b = box[g] || (box[g] = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
        b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + w); b.y0 = Math.min(b.y0, y - 0.76 * sz); b.y1 = Math.max(b.y1, y + 0.24 * sz);
      });
      return x + w;
    };
    const go = (nodes, sz, x, y, gs, col, small) => {
      for (const n of nodes) {
        if (n.k === 'grp') { x = go(n.body, sz, x, y, n.id ? [n.id].concat(gs) : gs, n.col || col, small); continue; }
        if (n.k === 'sp') { x += sz * 0.9; last = 'sp'; continue; }
        const kind = n.s === '−' && (!last || /^(rel|bin|open|punct|sp)$/.test(last)) ? 'ord' : n.k;   // 項の頭の − は、負の符号
        if (!/[、。（「]$/.test(ch) && !/^[、。）」]/.test(n.s)) x += gap(last, kind, small) * sz;   // 句読点と括弧は、字の中に空きを持つ
        if (n.v === 'f' && last === 'open') x += sz * 0.07;   // 斜体の f は、下が左へ、上が右へ張り出す
        const cl = col || (n.v && tint[n.v]) || '';
        if (n.lim) {   // min・max の真下の添字。広いほうの幅を取り、真ん中をそろえる
          const w = width(n.c, n.s, sz), was = dry;
          dry = true; last = null;
          const lw = go(n.lim, sz * 0.66, 0, 0, gs, col, true), W = Math.max(w, lw);
          dry = was; last = null;
          put(n.s, n.c, sz, x + (W - w) / 2, y, gs, cl);
          go(n.lim, sz * 0.66, x + (W - lw) / 2, y + sz * 0.95, gs, col, true);
          x += W;
        } else {
          x = put(n.s, n.c, n.k === 'txt' ? sz * txt : sz, x, y, gs, cl);
          if (n.v === 'f') x += sz * 0.1;
          for (let p = 0; p < n.prime; p++) x = put('′', 'm-r', sz, x, y, gs, cl);
          if (n.sub) { last = null; x = go(n.sub, sz * 0.66, x, y + sz * 0.22, gs, cl, true); }
        }
        last = kind;
        ch = n.s;
      }
      return x;
    };
    const w = go(parse(src), size, 0, 0, [], '', false);
    return { runs, box, w };
  }

  /* ---------- 式の板 ---------- */
  function math(parent, o) {
    o = Object.assign({ slots: {}, box: null, tint: null, at: null, note: 14 }, o || {});
    const g = S.g({}, parent), HG = S.g({}, g), TG = S.g({}, g), NG = S.g({}, g);   // 下から、照らす枠・式の字・注と題
    const LAY = new Map();
    let key = null, items = [], args = null, seenGen = gen;
    const rowOf = (m, id) => { const r = m.rows && m.rows[id]; return r == null ? null : typeof r === 'string' ? { s: r } : r; };
    const slot = (m, id) => { const k = rowOf(m, id).at || id; if (!o.slots[k]) throw new Error('式の行 ' + k + ' の置き場（slots）が無い'); return o.slots[k]; };
    /* 姿 m での行 id を組んだもの。無ければ null */
    function lay(m, id) {
      const r = rowOf(m, id);
      if (!r) return null;
      const [x, , size] = slot(m, id), ref = r.under ? lay(m, r.under) : null, dx = ref ? slot(m, r.under)[0] - x : 0;
      const k = [size, r.s, ref ? dx + r.under + rowOf(m, r.under).s : ''].join('|');
      if (!LAY.has(k)) LAY.set(k, ref ? align(layout(r.s, size, o), ref, dx) : layout(r.s, size, o));
      return LAY.get(k);
    }
    /* L の組と字を、ref の同じ名前の組・組の外の同じ順番の字の真下へずらす。dx は 2 つの行の左端の差 */
    function align(L, ref, dx) {
      const top = (r) => r.gs[r.gs.length - 1], free = ref.runs.filter((r) => !r.gs.length);
      const by = {};
      let n = 0;
      L.runs.forEach((r) => {
        const q = top(r);
        if (q == null) { const t = free[n++]; if (t) r.x = t.x + t.w / 2 - r.w / 2 + dx; return; }
        if (!(q in by)) by[q] = ref.box[q] ? (ref.box[q].x0 + ref.box[q].x1 - L.box[q].x0 - L.box[q].x1) / 2 + dx : 0;
        r.x += by[q];
      });
      const box = {};
      L.runs.forEach((r) => r.gs.concat('').forEach((q) => { const b = box[q] || (box[q] = Object.assign({}, L.box[q], { x0: Infinity, x1: -Infinity })); b.x0 = Math.min(b.x0, r.x); b.x1 = Math.max(b.x1, r.x + r.w); }));
      L.box = box;
      return L;
    }
    /* 姿 m での '行.組'（か '行'）の枠。図の座標。無ければ null */
    function boxOf(m, ref) {
      const [id, q] = ref.split('.'), L = lay(m, id);
      if (!L) return null;
      const [x, y] = slot(m, id), b = L.box[q || ''];
      return b ? { x0: x + b.x0, x1: x + b.x1, y0: y + b.y0, y1: y + b.y1 } : null;
    }
    const mid = (b) => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    const show = fade;
    const OUT = (q) => Math.max(0, 1 - 2 * q), IN = (q) => Math.max(0, 2 * q - 1);   // 消えるものは前半、現れるものは後半（重なって読めない間を作らない）
    const glyph = (r, p) => { const t = S.text(0, 0, r.s, { cls: r.c }, p); t.style.fontSize = r.size.toFixed(2) + 'px'; return t; };
    const place = (e, r, x, y, op, col) => {
      show(e, op);
      S.attrs(e, { x: x.toFixed(2), y: y.toFixed(2) });
      e.setAttribute('class', r.c + (col ? ' t-' + col : ''));
    };

    function buildRow(id, cur, prev) {
      const rc = rowOf(cur, id), rp = rowOf(prev, id), Lc = lay(cur, id), Lp = lay(prev, id);
      const [xp, yp] = slot(rp ? prev : cur, id), [x, y] = slot(rc ? cur : prev, id);   // 前の姿と今の姿での、行の左端と基線
      const vis = (r) => (n) => !(r.hide && n.gs.some((q) => r.hide.indexOf(q) >= 0));
      const col = (m, n) => ((m.hot || []).some((h) => { const [r, q] = h.split('.'); return r === id && (!q || n.gs.indexOf(q) >= 0); }) ? 'x' : n.col);
      const oc = rc && rc.dim ? 0.3 : 1, op = rp && rp.dim ? 0.3 : 1;
      // 中身が替わった組は、組の真ん中を追って動く
      const drift = (La, Lb, n) => { for (const q of n.gs) if (La.box[q] && Lb.box[q]) { const a = mid(La.box[q]), b = mid(Lb.box[q]); return [b[0] - a[0], b[1] - a[1]]; } return [0, 0]; };
      const go = xp - x, down = yp - y;
      const old = new Map(Lp ? Lp.runs.filter(vis(rp)).map((n) => [n.key, n]) : []);
      const RG = S.g({ 'data-mrow': id }, TG);   // 式の 1 行。verify.mjs --overlap が、同じ行の字どうしかを見分ける
      if (Lc) Lc.runs.filter(vis(rc)).forEach((n) => {
        const e = glyph(n, RG), c = col(cur, n), b = old.get(n.key);
        if (b) {
          const c0 = col(prev, b);
          old.delete(n.key);
          items.push((q) => {
            place(e, n, U.lerp(xp + b.x, x + n.x, q), U.lerp(yp + b.y, y + n.y, q), U.lerp(op, oc, q), q >= 0.5 ? c : c0);
            if (b.size !== n.size) e.style.fontSize = U.lerp(b.size, n.size, q).toFixed(2) + 'px';
          });
          return;
        }
        const gid = n.gs.find((q) => cur.from && cur.from[id + '.' + q] != null);
        if (gid) {
          const ref = cur.from[id + '.' + gid], m = mid(Lc.box[gid]);
          const p = ref[0] === '=' ? mid(boxOf(cur, ref.slice(1)) || boxOf(prev, ref.slice(1))) : o.at(ref), dx = p[0] - x - m[0], dy = p[1] - y - m[1];
          items.push((q) => place(e, n, x + n.x + dx * (1 - q), y + n.y + dy * (1 - q), Math.min(1, q * 6) * oc, c));
        } else {
          const [dx, dy] = Lp ? drift(Lc, Lp, n) : [0, 0];
          items.push((q) => place(e, n, x + n.x + (go + dx) * (1 - q), y + n.y + (down + dy) * (1 - q), IN(q) * oc, c));
        }
      });
      old.forEach((n) => {
        const e = glyph(n, RG), c = col(prev, n), [dx, dy] = Lc ? drift(Lp, Lc, n) : [0, 0];
        items.push((q) => place(e, n, xp + n.x + (dx - go) * q, yp + n.y + (dy - down) * q, OUT(q) * op, c));
      });
      // 行の上の小さい題と、囲む枠
      const cc = rc && rc.cap, cp = rp && rp.cap;
      const still = Lc && Lp && !go && !down;
      const title = (m, c) => { const [tx, ty, size] = slot(m, id), pad = rowOf(m, id).box ? 12 : 0, t = S.text(tx - pad, ty - size * 0.86 - 9 - pad * 0.8, c, { cls: 't-dim' }, NG); t.style.fontSize = o.note * 0.93 + 'px'; return t; };
      if (cc) { const t = title(cur, cc); items.push((q) => show(t, still && cc === cp ? 1 : IN(q))); }
      if (cp && !(still && cp === cc)) { const t = title(prev, cp); items.push((q) => show(t, OUT(q))); }
      const frame = (m) => { const b = boxOf(m, id); return S.rect(b.x0 - 12, b.y0 - 8, b.x1 - b.x0 + 24, b.y1 - b.y0 + 16, { rx: 6, cls: 'f-none s-fg w15' }, HG); };
      const bc = rc && rc.box, bp = rp && rp.box, stay = still && bc && bp && rp.s === rc.s;
      if (bc) { const e = frame(cur); items.push((q) => show(e, stay ? 1 : IN(q))); }
      if (bp && !stay) { const e = frame(prev); items.push((q) => show(e, OUT(q))); }
      // 足し算の線と、打ち消しの線。新しい線は端から伸び、外れた線は消える
      const rule = (m, r) => { const [tx, ty, size] = slot(m, id); return [tx - 4, ty - size * 0.76 - 11, tx - 4 + r.bar, ty - size * 0.76 - 11]; };
      const slash = (m, g) => { const b = boxOf(m, id + '.' + g); if (!b) throw new Error('打ち消す所 ' + id + '.' + g + ' が式に無い'); return [b.x0 - 3, b.y1 - 5, b.x1 + 3, b.y0 + 5]; };
      const lines = (m, r) => (!r ? [] : (r.bar ? [['bar', rule(m, r), 's-fg w15']] : []).concat((r.cut || []).map((g) => [g, slash(m, g), 's-x w2'])));
      const lc = lines(cur, rc), lp = lines(prev, rp);
      lc.forEach(([name, [x1, y1, x2, y2], cls]) => {
        const e = S.line(x1, y1, x2, y2, { cls }, NG), a = lp.find((l) => l[0] === name);
        if (a) items.push((q) => S.attrs(e, { x1: U.lerp(a[1][0], x1, q), y1: U.lerp(a[1][1], y1, q), x2: U.lerp(a[1][2], x2, q), y2: U.lerp(a[1][3], y2, q) }));
        else items.push((q) => { show(e, q > 0 ? 1 : 0); S.attrs(e, { x2: U.lerp(x1, x2, q), y2: U.lerp(y1, y2, q) }); });
      });
      lp.filter((l) => !lc.some((k) => k[0] === l[0])).forEach(([, [x1, y1, x2, y2], cls]) => { const e = S.line(x1, y1, x2, y2, { cls }, NG); items.push((q) => show(e, OUT(q))); });
    }
    /* 照らす枠。続けて照らす所は動かさず、新しい所は現れ、外れた所は消える */
    function buildHot(cur, prev) {
      const hc = cur.hot || [], hp = prev.hot || [];
      const rect = (b) => S.rect(b.x0 - 5, b.y0 - 4, b.x1 - b.x0 + 10, b.y1 - b.y0 + 8, { rx: 5, cls: 'f-x-soft' }, HG);
      hc.forEach((h) => {
        const b = boxOf(cur, h), a = hp.indexOf(h) >= 0 ? boxOf(prev, h) : null;
        if (!b) throw new Error('照らす所 ' + h + ' が式に無い');
        const e = rect(b);
        if (a) items.push((q) => { const k = (p) => U.lerp(a[p], b[p], q); S.attrs(e, { x: k('x0') - 5, y: k('y0') - 4, width: k('x1') - k('x0') + 10, height: k('y1') - k('y0') + 8 }); });
        else items.push((q) => show(e, q));
      });
      hp.filter((h) => hc.indexOf(h) < 0).forEach((h) => { const e = rect(boxOf(prev, h)); items.push((q) => show(e, 1 - q)); });
    }
    /* 注。照らした所から線を下ろし、行の下（min・max の添字より下）に短い文を書く */
    function note(m, fade) {
      const n = m.note, b = boxOf(m, n.at);
      if (!b) throw new Error('注の行き先 ' + n.at + ' が式に無い');
      const G = S.g({ 'data-mrow': 'note' }, NG), cx = (b.x0 + b.x1) / 2, top = boxOf(m, n.at.split('.')[0]).y1 + 4;
      const L = n.s.split('\n').map((s) => layout(s, o.note, { tint: o.tint, txt: 0.93 })), w = Math.max(...L.map((l) => l.w));
      const lim = typeof o.box === 'function' ? o.box(n.at.split('.')[0]) : o.box || [-Infinity, Infinity];
      if (w > lim[1] - lim[0]) console.error('[algo] 式の注「' + n.s + '」の幅 ' + Math.round(w) + ' が板の幅 ' + Math.round(lim[1] - lim[0]) + ' を超える');
      const x = U.clamp(cx - w / 2, lim[0], Math.max(lim[0], lim[1] - w));
      S.line(cx, b.y1 + 4, cx, top + 8, { cls: 's-x w15' }, G);
      L.forEach((l, k) => l.runs.forEach((r) => place(glyph(r, G), r, x + r.x, top + 23 + k * o.note * 1.45 + r.y, 1, r.col || 'mid')));
      items.push((q) => show(G, fade(q)));
    }
    function build(cur, prev) {
      [HG, TG, NG].forEach(S.clear);
      items = [];
      Object.keys(Object.assign({}, prev.rows, cur.rows)).forEach((id) => { if (rowOf(cur, id) || rowOf(prev, id)) buildRow(id, cur, prev); });
      buildHot(cur, prev);
      const same = JSON.stringify(cur.note || null) === JSON.stringify(prev.note || null);
      if (cur.note) note(cur, same ? () => 1 : IN);
      if (prev.note && !same) note(prev, OUT);
    }
    const api = {
      g, boxOf,
      draw(cur, prev, q) {
        prev = prev || cur;
        args = [cur, prev, q];
        if (seenGen !== gen) { seenGen = gen; LAY.clear(); key = null; }
        const k = JSON.stringify([cur, prev]);
        if (k !== key) { key = k; build(cur, prev); }
        items.forEach((f) => f(q));
        return api;
      },
      /* 書体が届いた後に、同じ姿を組み直す */
      again() { if (!g.isConnected) BOARDS.delete(api); else if (args) api.draw(...args); }
    };
    BOARDS.add(api);
    return api;
  }

  /* ---------- 式の場面の追跡 ---------- */
  /* init は、式のほかに図が使う姿（グラフ・数直線など）の初め。add(o, 名前) は、前の姿に重ねて 1 つ進め、名前があれば付ける。o: {
       rows: { 行の名前: 式の行（null で消す） }, keep: [残す行]（書くと、ほかの行を消してから rows を足す）,
       hot, note: [照らす所, 注の式], from,
       図の姿の名前: 前の姿に重ねる中身（init の値がオブジェクトのとき）か、置き換える値（それ以外） }
     hot・note・from と、once に書いた図の中身（照らす頂点など）は、書いた事象だけで見せる */
  function proof(init, once) {
    const T = A.trace(Object.assign({ rows: {}, hot: [], note: null, from: {} }, init));
    T.add = (o, tag) => {
      T.ev(null, (s) => {
        if (o.keep) Object.keys(s.rows).forEach((k) => { if (o.keep.indexOf(k) < 0) delete s.rows[k]; });
        Object.keys(init || {}).forEach((k) => { if (init[k] && typeof init[k] === 'object') Object.assign(s[k], once, o[k]); else if (k in o) s[k] = o[k]; });
        Object.assign(s.rows, o.rows);
        Object.assign(s, { hot: o.hot || [], note: o.note ? { at: o.note[0], s: o.note[1] } : null, from: o.from || {} });
      }, { op: 'step' });
      if (tag) T.tag(tag);
    };
    return T;
  }
  /* 式を読む時間を取るため、1 つの事象を長くしても、移り変わりは 0.9 秒までに終える。scene の f から元の時刻の割合に戻して、短い時間で 0→1 にする */
  function quick(f, per) {
    const u = f < 0.5 ? Math.sqrt(f / 2) : 1 - Math.sqrt((1 - f) / 2);
    return U.ease.inOut(U.clamp(u * Math.max(1, per * A.MOVE / 0.9), 0, 1));
  }
  /* 不透明度。ほぼ 0 なら外す */
  function fade(e, op) {
    e.style.display = op > 0.02 ? '' : 'none';
    e.style.opacity = op >= 1 ? '' : op.toFixed(3);
  }

  Object.assign(A, { math, proof, quick, fade });
})();
