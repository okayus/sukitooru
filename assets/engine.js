/* ============================================================
   透き通る — 共通エンジン (assets/engine.js)

   読み込み方: <head> の中で defer を付けずに読み込む。
     1画面版かどうかの判定（html に .fit を付ける）を本文より前に走らせるため。
   章ページは本文の末尾で YT.chapter({ meta, scenes }) を呼ぶ（docs/authoring.md）。

   提供するもの
     YT.util   clamp / lerp / mod / prog / remap / seq / ease / pulse / cycle / seg / fmt / esc / rich
     YT.svg    el / g / rect / circle / line / path / poly / polygon / text / lines / clear / len / along / place / label / arrow / markers / show / fade
     YT.anim   flow（道に沿って粒を流す）/ wave（正弦波を描く）
     YT.chapter(def)   章の登録。場面の切り替え、段階（ステッパー）、動きの時計をまとめて面倒を見る
     YT.zoom   箱の中を前の章の回路で開く「板」（段階に入ると時間で開く）
     YT.drill  掘り下げ。図の要素に「下の層へ」の印を付け、押すと場面の上に板を重ねて下の層を見せる（板は積める）
     YT.parts  部品（assets/parts/<名前>.js）の登録。部品は値を渡して動かせる小さな場面で、掘り下げの板の中身になる
     window.oneScreen  計測スクリプト用の入口（show / count / ctx / drill）

   埋め込み（?embed=1）: 掘り下げの板の iframe の中で、章の 1 場面だけを出す。上部バー・表紙・まとめ・場面の見出しを
     出さず、1画面版の倍率の下限を外す。‹ › とキーは場面の中の段階だけを動かし、URL と「続きから」を書き換えない。
     段階の変化と印の押下は親へ postMessage で知らせ、親が板を積む（同じオリジンの親子の通知だけを受ける）。

   通しで進む（1画面版）: 上部バー右上の ›（#pg-next）と → は、次の段階、段階の終わりなら次の場面、最後の
     場面（まとめ）なら meta.next の章の場面1（#s1。章の表紙は飛ばす）へ進む。目次では › で第1章の場面1へ。
     ‹（#pg-prev）と ← はその逆（前の場面は最後の段階から。場面1 の最初の段階で ‹ を押すと、表紙を飛ばして
     前の章のまとめ（#last）へ。第1章なら目次へ）。↓↑ は場面ごとに移り、章の端では前後の章へ。
     「自動で進む」も同じ順に進む（段階は本文の長さに応じて 12〜30 秒）。今いる章・場面・段階は localStorage（ytm-last）に残し、
     目次の「続きから」に使う。URL の末尾は #s3（場面3）または #s3.2（場面3 の段階2）。
   縦読み版: URL の末尾（#s3・#s3.2・#last）の場面へ移って開く。画面に最も大きく映る場面（ページの終わりでは最後の場面）を動かし、その場面を「続きから」に残す。
     まとめの下には次の章の導入（meta.next.lead）を出し、表紙の操作の説明（.keys[data-auto]）も埋める。
   章の登録簿（assets/toc.js。章のページは engine.js の前に読む）: 章のページでは、部と章の番号（meta.eyebrow）・表紙の「全 N 章」・
     前後の章（meta.prev・meta.next と次の章の導入）を登録簿の読む順から埋める（章の HTML には書かない）。上部バーの題
     （縦読み版は上端の帯）を押すと、章の一覧の板が開く。見た場面は章ごとに localStorage（ytm-read）に残し、章の一覧の
     「読んだ」「途中」の印にする。「続きから」（ytm-last）と読んだ記録を残すのは章のページだけ。
   層の上下（章のページだけ）: まとめに、この章の層と、その上の層・下の層の札を出す（assets/layers.js は要るときに読む）。
     1画面版は要点の下の空きに収まるときだけ出す。
   明るい・暗い: 既定は OS の設定。上部バーの切り替えのボタン（縦読み版は上端の帯の右端か、ページの右上）で逆の側にし、
     localStorage（ytm-theme）に残す。
   ============================================================ */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };

  /* ---------------------------------------------------------------
     明るい・暗い。localStorage（ytm-theme）に残した側を <html> の data-theme に付ける（無ければ base.css が OS の設定に
     従う）。本文より前に付けるので（engine.js は <head> で読む）、開いた瞬間に色が入れ替わらない。engine.js を読まない
     404.html は、同じ値を自分で読む
     --------------------------------------------------------------- */
  var THEME_KEY = 'ytm-theme', darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  function savedTheme() { try { var t = localStorage.getItem(THEME_KEY); return t === 'light' || t === 'dark' ? t : null; } catch (e) { return null; } }
  function putTheme(t) { if (t) root.setAttribute('data-theme', t); else root.removeAttribute('data-theme'); }
  putTheme(savedTheme());

  /* ---------------------------------------------------------------
     1画面版の判定。幅1216px以上かつ高さ654px以上（拡大率0.76以上）なら .fit。
     舞台は論理 1600〜1920 × 860 で、transform: scale で画面に合わせる。
     --------------------------------------------------------------- */
  var MIN_W = 1600, MAX_W = 1920, BASE_H = 860, MIN_S = 0.76;
  var mq = window.matchMedia('(min-width: ' + Math.ceil(MIN_W * MIN_S) + 'px) and (min-height: ' + Math.ceil(BASE_H * MIN_S) + 'px)');
  /* 埋め込み（掘り下げの板の iframe）。上部バー（48px）と場面の見出し（約 76px）を出さないので、舞台の高さは 736px で
     1画面版の本体と同じ大きさになる。iframe は板の大きさなので、倍率の下限（0.76）は外し、幅 960px 以上なら 1画面版にする */
  var EMBED = /(?:^|&)embed=1(?:&|$)/.test(location.search.slice(1)), EMBED_H = 736;
  if (EMBED) root.classList.add('embed');
  /* このファイルの場所。部品（assets/parts/）と章（chapters/）の場所は、どのページから読んでもここから決める */
  var ENGINE_URL = (document.currentScript && document.currentScript.src) || location.href;
  function urlIn(rel, base) { try { return new URL(rel, base).href; } catch (e) { return rel; } }
  var CHAPTERS_URL = urlIn('../chapters/', ENGINE_URL), PARTS_URL = urlIn('parts/', ENGINE_URL);
  function fit() {
    var vw = root.clientWidth, vh = root.clientHeight;
    if (EMBED && (!vw || !vh)) return root.classList.contains('fit');   // 隠した板の iframe（大きさ 0）では切り替えない
    var on = EMBED ? vw >= 960 && vh >= 420 : mq.matches;
    root.classList.toggle('fit', on);
    if (!on) return false;
    if (!vw || !vh) return true;
    var s = Math.min(vh / (EMBED ? EMBED_H : BASE_H), vw / MIN_W);
    var w = Math.min(MAX_W, vw / s);
    root.style.setProperty('--s', s.toFixed(5));
    root.style.setProperty('--W', w.toFixed(2) + 'px');
    root.style.setProperty('--H', (vh / s).toFixed(2) + 'px');
    root.style.setProperty('--ox', ((vw - w * s) / 2).toFixed(2) + 'px');
    return true;
  }
  window.__fit = fit;
  fit();
  var isFit = function () { return root.classList.contains('fit'); };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------------------------------------------------------
     ユーティリティ
     --------------------------------------------------------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* 説明文の簡易マークアップ → HTML
       [[3|題名]]      場面3へのリンク（3「題名」と表示）
       [[3:2|題名]]    場面3の段階3（0始まりで2）へのリンク
       [[13-ethernet.html#s4|第13章 場面4]]   他の章へのリンク（#s4.2 で段階2 も指せる）。文字はそのまま出す
       `code`          等幅
       **強調**        太字
       {e|電子}        色付きの語（e h p r d x）  */
  function rich(s) {
    s = esc(s);
    s = s.replace(/\[\[(\d\d-[a-z0-9-]+\.html(?:#s\d+(?:\.\d+)?)?)\|([^\]]+)\]\]/g, '<a class="xref" href="$1">$2</a>');
    s = s.replace(/\[\[(\d+)(?::(\d+))?\|([^\]]+)\]\]/g, function (_, n, st, name) {
      return '<a class="xref" href="#s' + n + '" data-go="' + n + '"' + (st ? ' data-step="' + st + '"' : '') + '>' + n + '「' + name + '」</a>';
    });
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/\{(e|h|p|r|d|x)\|([^}]+)\}/g, '<span class="tag $1">$2</span>');
    return s;
  }
  var util = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    mod: function (v, m) { return ((v % m) + m) % m; },
    /* t0 から dur 秒かけて 0→1 になる進み具合（前は0、後は1のまま） */
    prog: function (t, t0, dur) { return util.clamp((t - t0) / dur, 0, 1); },
    ease: {
      inOut: function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; },
      out: function (t) { return 1 - (1 - t) * (1 - t); },
      in: function (t) { return t * t; },
      back: function (t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
    },
    /* period 秒でなめらかに 0→1→0 を繰り返す */
    pulse: function (t, period) { return 0.5 - 0.5 * Math.cos(2 * Math.PI * t / (period || 1)); },
    /* period 秒で 0→1 を繰り返す（鋸波） */
    cycle: function (t, period) { return util.mod(t, period || 1) / (period || 1); },
    /* 0..1 の f を n 個の区間に分けたとき、いまの区間番号 */
    seg: function (f, n) { return Math.min(n - 1, Math.floor(util.clamp(f, 0, 0.999999) * n)); },
    fmt: function (n, d) { return Number(n).toLocaleString('ja-JP', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d == null ? 0 : d }); },
    /* v を [a,b] から [c,d] へ比例で写す（はみ出しは切り詰める） */
    remap: function (v, a, b, c, d) { return c + (d - c) * util.clamp((v - a) / (b - a), 0, 1); },
    /* 時刻 t を、長さ durs[] の区間の列に当てはめる。{ i: いまの区間, f: 区間内の進み 0..1, done: 全部終わった }。
       loop が真なら最後まで行ったら最初に戻る */
    seq: function (t, durs, loop) {
      var total = 0, k;
      for (k = 0; k < durs.length; k++) total += durs[k];
      if (loop) t = util.mod(t, total);
      var acc = 0;
      for (k = 0; k < durs.length; k++) {
        if (t < acc + durs[k]) return { i: k, f: (t - acc) / durs[k], done: false, t: t - acc };
        acc += durs[k];
      }
      return { i: durs.length - 1, f: 1, done: true, t: durs[durs.length - 1] };
    },
    esc: esc,
    rich: rich
  };

  /* ---------------------------------------------------------------
     SVG の部品づくり。属性は {cls: 'f-e w2'} のように書く（class の代わりに cls も可）
     --------------------------------------------------------------- */
  var NS = 'http://www.w3.org/2000/svg';
  function attrs(e, a) {
    if (!a) return e;
    for (var k in a) {
      var v = a[k];
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'cls') e.setAttribute('class', v);
      else if (k === 'style' && typeof v === 'object') { for (var p in v) e.style[p] = v[p]; }
      else e.setAttribute(k, v);
    }
    return e;
  }
  function el(tag, a, parent) {
    var e = document.createElementNS(NS, tag);
    attrs(e, a);
    if (parent) parent.appendChild(e);
    return e;
  }
  function merge(a, b) { var o = {}; for (var k in a) o[k] = a[k]; for (var j in b) o[j] = b[j]; return o; }
  var mkCount = 0;
  var svg = {
    NS: NS,
    el: el,
    attrs: attrs,
    g: function (a, p) { return el('g', a, p); },
    rect: function (x, y, w, h, a, p) { return el('rect', merge({ x: x, y: y, width: w, height: h }, a), p); },
    circle: function (cx, cy, r, a, p) { return el('circle', merge({ cx: cx, cy: cy, r: r }, a), p); },
    line: function (x1, y1, x2, y2, a, p) { return el('line', merge({ x1: x1, y1: y1, x2: x2, y2: y2 }, a), p); },
    path: function (d, a, p) { return el('path', merge({ d: d }, a), p); },
    poly: function (pts, a, p) {
      return el('polyline', merge({ points: pts.map(function (q) { return q[0] + ',' + q[1]; }).join(' ') }, a), p);
    },
    polygon: function (pts, a, p) {
      return el('polygon', merge({ points: pts.map(function (q) { return q[0] + ',' + q[1]; }).join(' ') }, a), p);
    },
    text: function (x, y, s, a, p) { return el('text', merge({ x: x, y: y, text: s }, a), p); },
    /* 複数行の文字。lines は配列、lh は行の高さ */
    lines: function (x, y, lines, a, p, lh) {
      var t = el('text', merge({ x: x, y: y }, a), p);
      lines.forEach(function (s, i) { el('tspan', { x: x, dy: i ? (lh || 15) : 0, text: s }, t); });
      return t;
    },
    clear: function (node) { while (node.firstChild) node.removeChild(node.firstChild); },
    /* 道（path / line / polyline）の長さ。非表示のうちは 0 になることがあるので、使うたびに測り直す */
    len: function (pathEl) {
      if (pathEl.__len) return pathEl.__len;
      var L = 0;
      try { L = pathEl.getTotalLength(); } catch (e) { L = 0; }
      if (L) pathEl.__len = L;
      return L;
    },
    /* 道の上の、始点から f（0..1）の位置の点 */
    along: function (pathEl, f) {
      var L = svg.len(pathEl);
      if (!L) return { x: 0, y: 0 };
      return pathEl.getPointAtLength(util.clamp(f, 0, 1) * L);
    },
    /* 矢印の先端。svg ごとに作り、 markers(svg)('e') のように色を指定して marker-end に渡す */
    markers: function (svgEl) {
      if (svgEl.__mk) return svgEl.__mk;
      var prefix = 'mk' + (++mkCount);
      var defs = el('defs');
      svgEl.insertBefore(defs, svgEl.firstChild);
      ['fg', 'mid', 'dim', 'e', 'h', 'p', 'r', 'd', 'x'].forEach(function (c) {
        var m = el('marker', { id: prefix + '-' + c, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, defs);
        el('path', { d: 'M0,0 L10,5 L0,10 z', cls: 'f-' + c }, m);
      });
      svgEl.__mk = function (c) { return 'url(#' + prefix + '-' + (c || 'fg') + ')'; };
      return svgEl.__mk;
    },
    show: function (node, on) { node.style.display = on ? '' : 'none'; return node; },
    fade: function (node, on) { node.classList.add('fade'); node.classList.toggle('hide', !on); return node; },
    /* 部品（g など）を道の上の f（0..1）の位置へ移す。rotate が真なら進行方向に向ける */
    place: function (node, pathEl, f, rotate) {
      var L = svg.len(pathEl);
      if (!L) return node;
      f = util.clamp(f, 0, 1);
      var p = pathEl.getPointAtLength(f * L);
      var tr = 'translate(' + p.x.toFixed(2) + ',' + p.y.toFixed(2) + ')';
      if (rotate) {
        var q = pathEl.getPointAtLength(Math.min(L, f * L + 1));
        var r = pathEl.getPointAtLength(Math.max(0, f * L - 1));
        tr += ' rotate(' + (Math.atan2(q.y - r.y, q.x - r.x) * 180 / Math.PI).toFixed(1) + ')';
      }
      node.setAttribute('transform', tr);
      return node;
    },
    /* 枠付きの札。中央 (x,y)。opts: { cls: 文字のクラス, box: 枠のクラス, pad, rx, w: 幅を決め打ち } */
    label: function (parent, x, y, text, opts) {
      opts = opts || {};
      var g = el('g', { transform: 'translate(' + x + ',' + y + ')', cls: opts.gcls }, parent);
      var t = el('text', { x: 0, y: 4, text: text, cls: 't-c ' + (opts.cls || 't-sm t-b') }, g);
      var w = opts.w;
      if (!w) {
        try { w = t.getBBox().width; } catch (e) { w = 0; }
        if (!w) w = String(text).length * ((opts.fs || 11) * 0.95);
        w += (opts.pad == null ? 16 : opts.pad);
      }
      var h = opts.h || 22;
      g.insertBefore(el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: opts.rx == null ? 4 : opts.rx, cls: opts.box || 'f-sf s-rule w1' }), t);
      return g;
    },
    /* 矢印。color は markers と同じ名前（fg / e / h …）。attrs で太さなどを足す */
    arrow: function (parent, x1, y1, x2, y2, color, attrs) {
      var owner = parent.ownerSVGElement || parent;
      var mk = svg.markers(owner);
      return el('line', merge({ x1: x1, y1: y1, x2: x2, y2: y2, cls: 's-' + (color || 'fg') + ' w2', 'marker-end': mk(color || 'fg') }, attrs), parent);
    }
  };

  /* ---------------------------------------------------------------
     よく使う動き
     --------------------------------------------------------------- */
  /* 道に沿って粒を流す。update(dt) を毎フレーム呼ぶ。speed は px/秒（負なら逆向き）。
     set('speed', 120) で途中から速さを変えられる。 */
  function flow(pathEl, opts) {
    var o = merge({ count: 8, speed: 60, r: 3.5, cls: 'f-e', parent: null, reverse: false, jitter: 0, fade: false, phase: 0 }, opts || {});
    var parent = o.parent || pathEl.parentNode;
    var g = el('g', { cls: 'flow' }, parent);
    var dots = [], seeds = [];
    for (var i = 0; i < o.count; i++) {
      dots.push(el('circle', { r: o.r, cls: o.cls }, g));
      seeds.push(Math.sin(i * 12.9898 + 78.233));  // -1..1 の疑似乱数（毎回同じ並び）
    }
    var phase = o.phase, L = 0;
    var api = {
      g: g, dots: dots, o: o,
      update: function (dt) {
        if (!L) { L = svg.len(pathEl); if (!L) return; }
        phase = util.mod(phase + (dt || 0) * o.speed / L, 1);
        var n = dots.length;
        for (var k = 0; k < n; k++) {
          var f = util.mod(phase + k / n, 1);
          if (o.reverse) f = 1 - f;
          var p = pathEl.getPointAtLength(f * L);
          var d = dots[k];
          d.setAttribute('cx', (p.x + seeds[k] * o.jitter).toFixed(2));
          d.setAttribute('cy', (p.y + seeds[(k + 3) % n] * o.jitter).toFixed(2));
          if (o.fade) d.style.opacity = Math.sin(Math.PI * f).toFixed(3);
        }
      },
      set: function (k, v) { o[k] = v; if (k === 'r') dots.forEach(function (d) { d.setAttribute('r', v); }); if (k === 'cls') dots.forEach(function (d) { d.setAttribute('class', v); }); return api; },
      show: function (on) { g.style.display = on ? '' : 'none'; return api; },
      reset: function () { L = 0; phase = o.phase; return api; }
    };
    return api;
  }
  /* 正弦波を path に描く。x0..x1 の範囲、中心 y、振幅 amp、波長 lambda（px）、speed は位相の進む速さ（px/秒）。
     env(f) を渡すと、0..1 の位置ごとに振幅を掛ける（減衰や包絡線）。 */
  function wave(pathEl, opts) {
    var o = merge({ x0: 0, x1: 300, y: 0, amp: 20, lambda: 80, speed: 60, samples: 0, env: null, phase: 0 }, opts || {});
    var phase = o.phase;
    var api = {
      o: o,
      get phase() { return phase; },
      update: function (dt) { phase += (dt || 0) * o.speed; api.draw(); },
      draw: function () {
        var n = o.samples || Math.max(24, Math.round((o.x1 - o.x0) / 3));
        var d = '';
        for (var i = 0; i <= n; i++) {
          var x = o.x0 + (o.x1 - o.x0) * i / n;
          var a = o.env ? o.amp * o.env((x - o.x0) / (o.x1 - o.x0)) : o.amp;
          var y = o.y - a * Math.sin(2 * Math.PI * (x - phase) / o.lambda);
          d += (i ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1);
        }
        pathEl.setAttribute('d', d);
      },
      set: function (k, v) { o[k] = v; return api; }
    };
    api.draw();
    return api;
  }
  var anim = { flow: flow, wave: wave };

  /* ---------------------------------------------------------------
     動きの設定（止める・速さ・自動で進む）。この閲覧者の便宜として localStorage に残す
     --------------------------------------------------------------- */
  var motion = { playing: !reduced.matches, speed: 1, auto: false };
  try {
    var saved = JSON.parse(localStorage.getItem('ytm-motion') || 'null');
    if (saved) {
      if (typeof saved.playing === 'boolean' && !reduced.matches) motion.playing = saved.playing;
      if ([0.5, 1, 2].indexOf(Number(saved.speed)) >= 0) motion.speed = Number(saved.speed);
      if (typeof saved.auto === 'boolean') motion.auto = saved.auto;
    }
  } catch (e) { /* 使えなければ既定のまま */ }
  if (EMBED) motion.auto = false;   // 埋め込みは自分では進まない（止める・速さは親から知らせる）
  // 段階（steps）も動き（frame）も持つ場面が無いページ（用語索引・ニュースの一覧・タグ・月のページ）は動かない。上部バーに動きの操作を出さず、
  // 自分では進まず、動きの設定も残さない（ほかのページの「自動で進む」を引き継いで、止める手段の無いまま進まないように）。
  // 用語索引の場面1 のように enterScene だけを持つ定義は、動きに数えない
  var STILL = false;
  function saveMotion() { if (EMBED || STILL) return; try { localStorage.setItem('ytm-motion', JSON.stringify(motion)); } catch (e) { /* 無視 */ } }

  /* ---------------------------------------------------------------
     章の登録と初期化
     --------------------------------------------------------------- */
  var DEF = null, inited = false, ctxs = [], scenes = [], active = null, curScene = 0, STEPPERS = {};
  var ui = {}, LINKS = { next: null, prev: null, isHome: false }, leaving = false;
  // 掘り下げ（YT.drill）の印・板の積み重ね・部品の登録（下の「掘り下げ」の節で使う）
  var MARKS = [], markSeq = 0, stack = [], panelSeq = 0, layer = null, PARTS = {}, partWait = {}, armed = false, skipPop = 0;

  function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }
  function chapter(def) { DEF = def || {}; onReady(init); }
  onReady(function () { if (!DEF) { DEF = {}; init(); } });

  function safe(ctx, fn) {
    try { fn(); }
    catch (err) {
      if (!ctx.__err) {
        ctx.__err = true;
        console.error('[YT] scene ' + ctx.id + ' でエラー:', err);
        if (EMBED) toParent({ type: 'error', msg: 'scene ' + ctx.id + ': ' + (err && err.message ? err.message : err) });
        var p = document.createElement('p');
        p.className = 'anim-err';
        p.textContent = '図の描画でエラー: ' + (err && err.message ? err.message : err);
        (ctx.root.querySelector('.anim-fig') || ctx.root).appendChild(p);
      }
    }
  }

  function init() {
    if (inited) return;
    inited = true;
    fit();
    scenes = $$('section.scene');
    if (!scenes.length) return;
    var meta = DEF.meta = DEF.meta || {};
    STILL = !scenes.some(function (s) { var d = (DEF.scenes || {})[s.id]; return d && ((d.steps && d.steps.length) || d.frame); });
    if (STILL) motion.auto = false;
    tocMeta(meta);
    LINKS = chapterLinks(meta);
    if (EMBED) {
      // 埋め込み: リンクは板の外（ページ全体）で開く。場面の中の data-go だけは iframe の中で場面を移る
      var bt = document.createElement('base');
      bt.target = '_top';
      document.head.appendChild(bt);
      window.addEventListener('message', fromParent);
      window.addEventListener('error', function (e) { toParent({ type: 'error', msg: (e.message || '') + (e.filename ? ' @' + e.filename.split('/').pop() + ':' + e.lineno : '') }); });
    } else {
      buildTopbar(meta);
      buildBand(meta);
      // 章のページ以外は縦読み版の帯が無いので、切り替えをページの右上にも置く（1画面版では base.css が隠す）。
      // body の先頭に置き、Tab の順を見た目の位置（ページの最初）に合わせる
      if (!ui.band) document.body.insertBefore(themeBtn('theme-corner'), document.body.firstChild);
      syncTheme();
      newsChips();
      chapterLayers();
      window.addEventListener('message', fromChild);
    }
    fillAuto(meta);
    ctxs = scenes.map(function (s, i) { return makeCtx(s, i, (DEF.scenes || {})[s.id]); });
    wireNav();
    wireKeys();
    wireHl();
    var m = /^#s(\d+)(?:\.(\d+))?$/.exec(location.hash || '');
    if (m) {
      curScene = Math.min(scenes.length - 1, Number(m[1]));
      if (m[2] && ctxs[curScene] && ctxs[curScene].steps) goStep(ctxs[curScene], Number(m[2]) - 1);
    } else if (location.hash === '#last') curScene = scenes.length - 1;
    else if (EMBED) curScene = Math.min(1, scenes.length - 1);
    showScene(curScene, false);
    if (!isFit()) {
      if ((m || location.hash === '#last') && !EMBED && navType() === 'navigate') landMobile(curScene);
      watchMobile();
    }
    requestAnimationFrame(loop);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { MARKS.forEach(function (mk) { if (mk.badge && mk.badge.style.display !== 'none') placeBadge(mk); }); });
    window.oneScreen = {
      show: function (n) { showScene(n, false); },
      get count() { return scenes.length; },
      get home() { return LINKS.isHome; },   // 目次（今の場所を「続きから」に残さないページ）
      get chapter() { return chapterNo(); },   // 章の番号（章のページでなければ 0。「続きから」と読んだ記録を残すのは章だけ）
      get cur() { var c = ctxs[curScene]; return { scene: curScene, step: c && c.steps ? c.step : 0 }; },   // 今の場面と段階（0 始まり）
      ctx: function (n) { return ctxs[n]; },
      motion: motion,
      drill: drillApi,
      toc: { open: openToc, close: closeToc, get on() { return tocOpen; }, el: function () { return tocEl; } }
    };
    if (EMBED) embedReport();
  }

  /* ---------- 上部バー（1画面版だけに出る） ---------- */
  function buildTopbar(meta) {
    var app = $('.app');
    if (!app) return;
    var bar = $('.topbar', app);
    if (!bar) { bar = document.createElement('header'); bar.className = 'topbar'; app.insertBefore(bar, app.firstChild); }
    var home = meta.home || '../index.html';
    // meta.actions（[{ href, label, sub, go, primary, title, tail }]）があれば、色の凡例の代わりにボタンを並べる（目次とニュースのページで使う）。
    // tail は label の後ろに続く文字で、幅が足りないときも消さない（fitActs）
    var acts = meta.actions && meta.actions.length ? meta.actions : null;
    bar.classList.toggle('still', STILL);
    bar.innerHTML =
      // 章のページの題は、章の一覧の板を開くボタン（板に目次へのリンクがある）。ほかのページは目次（meta.home）へのリンク
      (CH ? '<button type="button" class="brand brand-btn" data-toc-btn aria-haspopup="dialog" aria-expanded="false" aria-controls="chpanel" title="章の一覧を開く（目次・用語索引へも）"><span class="brand-eyebrow"></span><span class="brand-title"></span></button>'
        : '<a class="brand" href="' + esc(home) + '" title="目次へ"><span class="brand-eyebrow"></span><span class="brand-title"></span></a>') +
      '<nav class="tabs" aria-label="場面"></nav>' +
      (acts ? '<nav class="topbar-acts" aria-label="始める"></nav>' : '<p class="topbar-key" aria-label="色の意味"></p>') +
      '<div class="motion" role="group" aria-label="動き">' +
        '<button type="button" class="mo-btn" id="mo-play" aria-pressed="true" title="動きを止める／動かす（スペースキー）"></button>' +
        '<select class="mo-sel" id="mo-speed" aria-label="動きの速さ"><option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option></select>' +
        '<label class="mo-auto" title="段階・場面・章を自動で進める（段階は本文の長さに応じて約 12〜30 秒、表紙とまとめは約 15 秒）"><input type="checkbox" id="mo-auto">自動で進む</label>' +
      '</div>' +
      // 移動はこの ‹ › に集める。› だけ押していけば、段階・場面・章の順に全ページを通せる
      '<div class="pager">' +
        '<button type="button" class="pg" id="pg-prev" title="前へ（←キー）" aria-label="前へ">‹</button>' +
        '<button type="button" class="pg primary" id="pg-next" title="次へ（→キー）" aria-label="次へ">›</button>' +
      '</div>';
    bar.insertBefore(themeBtn(), $('.pager', bar));
    $('.brand-eyebrow', bar).textContent = meta.eyebrow || '';
    $('.brand-title', bar).textContent = meta.title || document.title;
    if (CH) $('.brand-btn', bar).addEventListener('click', toggleToc);
    var tabs = $('.tabs', bar);
    scenes.forEach(function (s, i) {
      var a = document.createElement('a');
      a.className = 'tab';
      a.href = '#' + s.id;
      a.dataset.go = i;
      var label = s.dataset.tab || (i ? '場面' + i : '表紙');
      a.innerHTML = (i ? '<span class="n">' + i + '</span>' : '') + esc(label);
      tabs.appendChild(a);
    });
    if (acts) {
      var actNav = $('.topbar-acts', bar);
      acts.forEach(function (x) {
        var a = document.createElement('a');
        a.className = 'act' + (x.primary ? ' primary' : '');
        a.href = x.href;
        if (x.go !== undefined) a.dataset.go = x.go;
        if (x.title) a.title = x.title;
        a.innerHTML = (x.sub ? '<small>' + esc(x.sub) + '</small> ' : '') +
          (x.tail ? '<span class="act-fold">' + esc(x.label) + '</span><span>' + esc(x.tail) + '</span>' : esc(x.label));
        if (x.tail) { a.classList.add('shrink'); actNav.classList.add('shrink'); }
        actNav.appendChild(a);
      });
    } else {
      $('.topbar-key', bar).innerHTML = legendHtml(meta.legend);
    }
    fitBar();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBar);
    ui.play = $('#mo-play', bar);
    ui.speed = $('#mo-speed', bar);
    ui.auto = $('#mo-auto', bar);
    ui.prev = $('#pg-prev', bar);
    ui.next = $('#pg-next', bar);
    ui.play.addEventListener('click', function () { setPlaying(!motion.playing); });
    ui.speed.value = String(motion.speed);
    ui.speed.addEventListener('change', function () { motion.speed = Number(ui.speed.value) || 1; saveMotion(); drillMotion(); });
    ui.auto.checked = motion.auto;
    ui.auto.addEventListener('change', function () { motion.auto = ui.auto.checked; saveMotion(); if (active) active.ts = 0; });
    syncPlay();
  }
  /* 上部バーを幅に合わせる。凡例を隠すか上部バーからあふれるくらいなら、先に明るい・暗いの切り替えを隠す（選んだ側は
     全ページで同じなので、ほかのページか広い画面で切り替えられる）。日刊のノートはタブが多くて余りが少なく、
     verify.mjs はあふれを失敗にしてノートのプルリクエストを止める */
  function fitBar() {
    var bar = $('.topbar'), t = bar && $('.theme-btn', bar);
    if (!bar) return;
    if (t) t.hidden = false;
    fitActs();
    fitKey();
    if (t && isFit() && (bar.scrollWidth > bar.clientWidth + 1 || $('.topbar-key.folded', bar))) { t.hidden = true; fitActs(); fitKey(); }
  }
  /* tail のあるボタンの label（.act-fold）が切れるなら、切れ端を出さずに label ごと消す。幅が戻れば出す。全文は呼び出し側が title に書く */
  function fitActs() {
    $$('.topbar-acts .act.shrink').forEach(function (a) {
      var f = $('.act-fold', a);
      a.classList.remove('folded');
      if (f && f.scrollWidth > f.clientWidth + 1) a.classList.add('folded');
    });
  }
  /* 色の凡例は、幅が足りないと 2 段に折り返す。それでも上部バーの高さに収まらないか、項目の幅より狭くなったら、隠す
     （場所は空けたまま。右の操作は右端に残る）。幅が戻れば出す。凡例は表紙（.legend[data-auto]）にもある。
     今の場面のタブは太字で幅が変わるので、場面を移るたびにも測る */
  function fitKey() {
    var k = $('.topbar-key');
    if (!k || !isFit()) return;
    k.classList.remove('folded');
    if (k.scrollHeight > k.parentNode.clientHeight || k.scrollWidth > k.clientWidth + 1) k.classList.add('folded');
  }
  function legendHtml(legend) {
    return (legend || []).map(function (l) { return '<span><i class="sw ' + esc(l.c) + '"></i>' + esc(l.label) + '</span>'; }).join('');
  }
  function setPlaying(on) {
    // 埋め込みの中で押した「止める」は親に頼む（親が自分と全部の板に知らせる）
    if (EMBED && window.parent !== window) { toParent({ type: 'key', key: ' ' }); return; }
    motion.playing = on;
    saveMotion();
    syncPlay();
    if (active) settle(active);
    drillMotion();
  }
  function syncPlay() {
    if (ui.play) {
      ui.play.setAttribute('aria-pressed', motion.playing ? 'true' : 'false');
      ui.play.textContent = motion.playing ? '❚❚ 止める' : '▶ 動かす';
    }
    $$('.m-play').forEach(function (b) { b.textContent = motion.playing ? '❚❚' : '▶'; b.setAttribute('aria-pressed', motion.playing ? 'true' : 'false'); });
  }

  /* 明るい・暗いの切り替え。押すと今と逆の表示にし、逆にした先が OS の設定と同じなら、残した値を消して OS に合わせ直す
     （「OS に合わせる」を 3 つめの状態として見せずに元へ戻せるように）。図柄の半分を塗った丸は今の側も行き先も表さないので、
     押すと何が起きるかはボタンの名前（aria-label・title）で言う */
  var THEME_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 1.75a6.25 6.25 0 0 1 0 12.5z" fill="currentColor"/></svg>';
  function isDark() { var t = root.getAttribute('data-theme'); return t ? t === 'dark' : darkMq.matches; }
  function themeBtn(cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'theme-btn' + (cls ? ' ' + cls : '');
    b.innerHTML = THEME_ICON;
    // ポインタで押したらフォーカスを外す。残すと、続けて押したスペースが「動きを止める」でなく色を戻す（wireKeys はボタンの上のスペースを通す）
    b.addEventListener('click', function (e) { toggleTheme(); if (e.detail) b.blur(); });
    return b;
  }
  function toggleTheme() {
    var next = isDark() ? 'light' : 'dark', keep = next === (darkMq.matches ? 'dark' : 'light') ? null : next;
    putTheme(keep);
    try { if (keep) localStorage.setItem(THEME_KEY, keep); else localStorage.removeItem(THEME_KEY); } catch (e) { /* 残せなければ、このページだけ */ }
    syncTheme();
  }
  function syncTheme() {
    var label = isDark() ? '明るい表示にする' : '暗い表示にする';
    $$('.theme-btn').forEach(function (b) { b.setAttribute('aria-label', label); b.title = label; });
  }
  // ほかのタブと掘り下げの板の iframe は、localStorage の変化で合わせる。bfcache から戻ったページに storage イベントが
  // 届くとは限らない（Chrome は届く）ので、戻ったときにも読み直す
  function rereadTheme() { putTheme(savedTheme()); syncTheme(); }
  window.addEventListener('storage', function (e) { if (e.key === THEME_KEY || e.key === null) rereadTheme(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) rereadTheme(); });
  if (darkMq.addEventListener) darkMq.addEventListener('change', syncTheme); else if (darkMq.addListener) darkMq.addListener(syncTheme);

  /* 表紙の操作の説明（1画面版だけに出る。章の HTML には <p class="keys fit-only" data-auto></p> と書く） */
  var KEYS_HTML = '右上の <kbd>›</kbd>（または<kbd>→</kbd>）だけを押していけば、段階・場面・章の順に全ページを通して見られる。章のまとめの次は、次の章の場面1。<kbd>‹</kbd>（<kbd>←</kbd>）で戻り、<kbd>↓</kbd><kbd>↑</kbd>で場面を移り、<kbd>スペース</kbd>で動きを止める。図の大きさや速さは見やすいように誇張してある。';
  /* data-auto の付いた凡例・操作の説明・章の前後リンクを meta から埋める */
  function fillAuto(meta) {
    // 章の表紙の小さい字（「第V部 約束ごと ／ 第19章 ／ 全45章」）は登録簿から
    if (CH) $$('.eyebrow[data-auto]').forEach(function (p) { p.textContent = TOC.eyebrow(CH) + ' ／ 全' + TOC.count + '章'; });
    $$('.legend[data-auto]').forEach(function (p) { p.innerHTML = legendHtml(meta.legend); });
    $$('.keys[data-auto]').forEach(function (p) { p.innerHTML = KEYS_HTML; });
    // 用語索引は「探す」（場面1）から開く
    var glossHref = (meta.home || '../index.html').replace(/index\.html$/, '') + 'glossary.html#s1';
    $$('.chnav[data-auto]').forEach(function (nav) {
      var wrap = !!nav.closest('.sc-wrap'), h = '';
      // 主のボタン（黒）は、表紙では場面1 へ、まとめでは次の章へ。1画面版ではどちらも隠し、移動は上部バーの ‹ › に集める
      if (!wrap && scenes.length > 1) h += '<a class="next" href="#s1" data-go="1">場面1 へ ›</a>';
      if (meta.prev) h += '<a class="prev" href="' + esc(meta.prev.href) + '">‹ <small>前の章</small> ' + esc(meta.prev.title) + '</a>';
      h += '<a class="home" href="' + esc(meta.home || '../index.html') + '">目次</a>';
      if (wrap) h += '<a class="gloss" href="' + esc(glossHref) + '">用語索引</a>';
      if (meta.next) h += '<a class="' + (wrap ? 'next' : 'next-ch') + '" href="' + esc(meta.next.href) + '"><small>次の章</small> ' + esc(meta.next.title) + ' ›</a>';
      nav.innerHTML = h;
      // まとめの下に、次の章の導入（次の章の表紙のリードの 1 文目。meta.next.lead）を出す。通しで進むときは表紙を飛ばすので、
      // 章の境目で「前の章を受ける一文」が消えないようにする
      if (meta.next && meta.next.lead && nav.closest('.sc-wrap')) {
        var num = /(\d+)-[a-z]/.exec(meta.next.href || '');
        var p = document.createElement('p');
        p.className = 'next-lead';
        p.innerHTML = '<small>次の章</small> <b>' + (num ? '第' + Number(num[1]) + '章 ' : '') + esc(meta.next.title) + '</b><span class="lead-text">' + esc(meta.next.lead) + '</span><span class="go">右上の › で進む</span>';
        nav.parentNode.insertBefore(p, nav);
      }
    });
    $$('[data-chapter-title]').forEach(function (e) { e.textContent = meta.title || ''; });
  }

  /* 章のページだけ: 場面の見出しに「この場面のニュース N ›」、まとめの見出しに「この章に関わるニュース N ›」を出す。
     数えるのは、その場面（まとめは章のどこか）にリンクしているノート。1 件ならノートへ、2 件からは層の地図を絞って開く。
     ノートのデータ（news/news-data.js、tools/build-news.mjs が作る）は要るときに読み、読めなければ何も出さない */
  function newsChips() {
    var m = /\/chapters\/(\d\d)-[a-z0-9-]+\.html$/.exec(location.pathname);
    if (!m) return;
    var ch = String(Number(m[1]));
    var put = function () {
      var news = window.YT_NEWS;
      if (!news || !news.length) return;
      scenes.forEach(function (sec) {
        var head = $('.sh', sec), k = Number(sec.id.slice(1)), wrap = sec.classList.contains('sc-wrap');
        if (!head || (!wrap && !(k >= 1))) return;
        var hits = news.filter(function (n) {
          return wrap ? n.scenes.some(function (s) { return s === ch || s.indexOf(ch + '-') === 0; }) : n.scenes.indexOf(ch + '-' + k) >= 0;
        });
        if (!hits.length) return;
        var box = $('.sh-meta', head);
        if (!box) { box = document.createElement('p'); box.className = 'sh-meta'; head.appendChild(box); }
        var a = document.createElement('a');
        a.className = 'chip nw-chip';
        a.href = hits.length === 1 ? '../news/' + hits[0].slug + '.html' : '../news/index.html?' + (wrap ? 'ch=' + ch : 'scene=' + ch + '-' + k) + '#s1';
        a.title = hits.map(function (n) { return n.date + ' ' + n.title; }).join('\n');
        a.textContent = (wrap ? 'この章に関わるニュース ' : 'この場面のニュース ') + hits.length + ' ›';
        box.appendChild(a);
      });
    };
    if (window.YT_NEWS) { put(); return; }
    var s = document.createElement('script');
    s.src = '../news/news-data.js';
    s.onload = put;
    document.head.appendChild(s);
  }

  /* 章のページだけ: まとめに「層の上下」を出す。この章の層（章の既定。まとめの層）と、上の層（この章の層を下に持つ層）・
     下の層（この章の層の down）の札で、札はその層の既定の行き先（home）へのリンク。複数の層を持つ章で、上にも下にも当たる層は
     下に出す。1画面版は要点の下の空きに置き、収まらなければ出さない（縦読み版は用語表の下にいつも出す）。
     層の登録簿（assets/layers.js）は要るときに読み、読めなければ何も出さない */
  var LAY = null;
  function chapterLayers() {
    var sec = $('section.sc-wrap');
    if (!CH || !sec) return;
    var put = function () {
      var L = window.YT_LAYERS, own = L ? L.of(CH.n, 0).filter(function (id) { return L.byId[id]; }) : [];
      if (!own.length || LAY) return;
      var mine = {}, down = [], up = [];
      own.forEach(function (id) { mine[id] = true; });
      own.forEach(function (id) {
        L.byId[id].down.forEach(function (d) { if (!mine[d] && down.indexOf(d) < 0) down.push(d); });
      });
      L.layers.forEach(function (x) {
        if (!mine[x.id] && down.indexOf(x.id) < 0 && x.down.some(function (d) { return mine[d]; })) up.push(x.id);
      });
      // 行き先がこの章の場面なら、ページの中で移る（第12章の「伝送」は場面1）
      var chip = function (id) {
        var x = L.byId[id], p = L.parse(x.home), c = p && TOC.byN[p.ch];
        if (!c) return '';
        var here = c.n === CH.n, sc = p.sc || (here ? 1 : 0);
        return '<a class="lay-c" href="' + esc(here ? '#s' + sc : x.home) + '"' + (here ? ' data-go="' + sc + '"' : '') +
          ' title="' + esc(x.name + ' — 第' + c.n + '章 ' + c.title + (sc ? ' 場面' + sc : '')) + '">' + esc(L.label(id)) +
          ' <small>' + (here ? '場面' + sc : '第' + c.n + '章') + '</small></a>';
      };
      var row = function (k, html) { return '<dt>' + k + '</dt><dd>' + html + '</dd>'; };
      var list = function (ids) { return ids.map(chip).join('') || '<span class="lay-none">なし</span>'; };
      var el = document.createElement('nav');
      el.className = 'ch-lay a-lay';
      el.setAttribute('aria-label', '層の上下');
      el.innerHTML = '<dl>' + row('上の層', list(up)) +
        row('この章', own.map(function (id) {
          // b の title は読み上げられないので、短い名前で出す層は正式名を .vh で添える
          var x = L.byId[id];
          return '<b class="lay-c is-cur" title="' + esc(x.name) + '">' +
            (x.short ? '<span aria-hidden="true">' + esc(x.short) + '</span><span class="vh">' + esc(x.name) + '</span>' : esc(x.name)) + '</b>';
        }).join('')) +
        row('下の層', list(down)) + '</dl>';
      sec.insertBefore(el, $('.a-after', sec));
      LAY = { sec: sec, el: el };
      layFit();
      // 見出し・要点・下の段の高さは、測った後にも変わる（まとめにしか無い字を開いてから読む、見出しにニュースの札が付く）
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(function () { layFit(); });
        ['.a-sh', '.a-text', '.a-after'].forEach(function (q) { var e = $(q, sec); if (e) ro.observe(e); });
      }
    };
    if (window.YT_LAYERS) { put(); return; }
    var s = document.createElement('script');
    s.src = urlIn('layers.js', ENGINE_URL);
    s.onload = put;
    document.head.appendChild(s);
  }
  /* 1画面版では、まとめの左の列の 3 行め（要点の下の残り）に収まるときだけ出す。測れるのは、まとめを開いている間だけ
     （閉じている場面は display: none）なので、場面を移ったとき・画面の大きさが変わったとき・まとめの見出し・要点・下の段の
     高さが変わったときに測り直す */
  function layFit() {
    if (!LAY) return;
    var sec = LAY.sec, el = LAY.el;
    if (isFit() && !sec.classList.contains('on')) return;
    sec.classList.add('has-lay');
    el.hidden = false;
    if (!isFit()) return;
    var rows = getComputedStyle(sec).gridTemplateRows.split(' ').map(parseFloat);
    if (!(el.offsetHeight <= rows[2] + 0.5)) { el.hidden = true; sec.classList.remove('has-lay'); }
  }

  /* ---------------------------------------------------------------
     章の登録簿（assets/toc.js、window.YT_TOC）と章の一覧
     --------------------------------------------------------------- */
  var TOC = null, CH = null;   // 登録簿と、このページの章（章のページでなければ null）
  /* 章のページでは、部と章の番号・前後の章・次の章の導入を登録簿の読む順から決める（章の HTML の meta に書いてあっても登録簿が勝つ） */
  function tocMeta(meta) {
    TOC = window.YT_TOC || null;
    CH = TOC ? TOC.of(location.pathname) : null;
    if (!CH) return;
    var p = TOC.prev(CH), n = TOC.next(CH);
    meta.eyebrow = TOC.eyebrow(CH);
    meta.prev = p ? { href: p.file, title: p.title } : null;
    meta.next = n ? { href: n.file, title: n.title, lead: n.lead } : null;
  }

  /* 読んだ記録（localStorage の ytm-read）。{ 章の番号: { s: 見た場面のビット（場面 k は 1 << k）, n: 場面の数 } }。
     場面1〜最後（まとめ）を全部見た章が「読んだ」、どれかを見た章が「途中」。表紙だけ、まとめだけ（用語索引からの入口）では「読んだ」にならない */
  var READ_KEY = 'ytm-read';
  function readAll() {
    try { var x = JSON.parse(localStorage.getItem(READ_KEY) || 'null'); return x && typeof x === 'object' ? x : {}; } catch (e) { return {}; }
  }
  function readState(r) {
    if (!r || !(r.n > 1) || r.n > 30) return '';
    var need = (1 << r.n) - 2, seen = (r.s | 0) & need;
    return seen === need ? 'read' : seen ? 'part' : '';
  }
  function markSeen() {
    var n = chapterNo();
    if (!n || EMBED || LINKS.isHome) return;
    var all = readAll(), r = all[n] || { s: 0, n: scenes.length }, bit = 1 << curScene;
    if ((r.s & bit) && r.n === scenes.length) return;
    all[n] = { s: (r.s | bit), n: scenes.length };
    try { localStorage.setItem(READ_KEY, JSON.stringify(all)); } catch (e) { /* 無視 */ }
  }
  function readCount(read) {
    var st = { read: 0, part: 0 };
    if (TOC) TOC.chapters.forEach(function (c) { var s = readState(read[c.n]); if (s) st[s]++; });
    return st;
  }
  /* 読んだ数と印の見本（記録が無ければ空） */
  function readKey(read) {
    var st = readCount(read || readAll());
    if (!st.read && !st.part) return '';
    return '<span class="chl-key"><span><i class="chl-mk is-read" aria-hidden="true"></i>読んだ ' + st.read + '</span>' +
      (st.part ? '<span><i class="chl-mk is-part" aria-hidden="true"></i>途中 ' + st.part + '</span>' : '') +
      '<span class="chl-all">全 ' + TOC.count + ' 章</span></span>';
  }
  /* 札を k 列に分ける。読む順のまま、列の高さの最大が最も小さくなる切れ目（札の高さは、見出しと説明で 2.2 行 ＋ 章の数） */
  function splitCols(cards, k) {
    if (cards.length <= k) return cards.map(function (c) { return [c]; });
    var w = cards.map(function (c) { return 2.2 + c.chapters.length; }), best = null;
    (function cut(from, left, acc) {
      if (left === 1) {
        var rs = acc.concat([[from, cards.length]]);
        var m = Math.max.apply(null, rs.map(function (r) { var s = 0; for (var i = r[0]; i < r[1]; i++) s += w[i]; return s; }));
        if (!best || m < best.m - 1e-9) best = { m: m, rs: rs };
        return;
      }
      for (var e = from + 1; e <= cards.length - left + 1; e++) cut(e, left - 1, acc.concat([[from, e]]));
    })(0, k, []);
    return best.rs.map(function (r) { return cards.slice(r[0], r[1]); });
  }
  /* 章の一覧の HTML（目次の場面2 と、章の一覧の板）。段（本編・その先）ごとに 3 列、列に部の札。
     o = { base: 章のファイルの前に付ける道（目次は 'chapters/'）, cur: 今の章の番号, resume: 「続きから」の章の番号, read: readAll() の値 } */
  function tocList(o) {
    o = o || {};
    TOC = TOC || window.YT_TOC || null;
    if (!TOC) return '';
    var read = o.read || readAll(), base = o.base || '';
    return TOC.tiers.map(function (t) {
      var sub = (t.tag ? t.tag + ' ／ ' : '') + TOC.partRange(t.id) + '・' + TOC.range(TOC.inTier(t.id)) + ' ／ ' + t.lead;
      return '<section class="chl-tier" aria-label="' + esc(t.name) + '"><h3 class="chl-h">' + esc(t.name) + '<small>' + esc(sub) + '</small></h3>' +
        splitCols(TOC.cardList(t.id), 3).map(function (col) {
          return '<div class="chl-col">' + col.map(function (cd) {
            return '<section class="chl-card"><h4><span class="n">第' + esc(cd.id) + '部</span>' + esc(cd.name) + '</h4>' +
              (cd.lead ? '<p class="chl-lead">' + esc(cd.lead) + '</p>' : '') + '<ol>' + cd.chapters.map(function (c) {
                var st = readState(read[c.n]), cur = c.n === o.cur, res = !cur && c.n === o.resume;
                var tag = cur ? '今' : res ? '続き' : '', say = (st === 'read' ? '読んだ' : st === 'part' ? '途中' : '') + (tag ? (st ? '・' : '') + (cur ? '今の章' : '続きから') : '');
                return '<li><a class="chl-ch' + (st ? ' is-' + st : '') + (cur ? ' is-cur' : '') + (res ? ' is-resume' : '') + '" href="' + esc(base + c.file) + '"' + (cur ? ' aria-current="page"' : '') + '>' +
                  '<span class="n">' + c.n + '</span><b>' + esc(c.title) + (tag ? '<em class="chl-tag" aria-hidden="true">' + tag + '</em>' : '') + (say ? '<span class="vh">（' + say + '）</span>' : '') + '</b>' +
                  '<small>' + esc(c.sub) + '</small></a></li>';
              }).join('') + '</ol></section>';
          }).join('') + '</div>';
        }).join('') + '</section>';
    }).join('');
  }

  /* ---------- 章の一覧の板（章のページ。上部バーの題か、縦読み版の帯で開く） ----------
     1画面版は上部バーの下に重ね、縦読み版は画面いっぱい（この章の場面の一覧も出す）。Esc・閉じる・場面や段階を移ると閉じる。
     開いている間は、場面を動かさず「自動で進む」も止める */
  var tocEl = null, tocOpen = false, tocBack = null;
  function buildToc() {
    if (tocEl) return tocEl;
    var home = (DEF.meta || {}).home || '../index.html', dir = home.replace(/index\.html$/, '');
    tocEl = document.createElement('section');
    tocEl.className = 'chpanel';
    tocEl.id = 'chpanel';
    tocEl.hidden = true;
    tocEl.tabIndex = -1;
    tocEl.setAttribute('role', 'dialog');
    tocEl.setAttribute('aria-modal', 'true');
    tocEl.setAttribute('aria-labelledby', 'chpanel-t');
    tocEl.innerHTML =
      '<header class="chp-head">' +
        '<h2 id="chpanel-t">章の一覧</h2><p class="chp-stat"></p>' +
        '<nav class="chp-links" aria-label="ほかのページ"><a href="' + esc(home) + '">目次</a><a href="' + esc(dir + 'glossary.html#s1') + '">用語索引</a><a href="' + esc(dir + 'news/index.html') + '">ニュースから層へ</a></nav>' +
        '<button type="button" class="chp-close">閉じる<span class="chp-esc">（Esc）</span></button>' +
      '</header>' +
      '<div class="chp-body">' +
        '<section class="chp-scenes" aria-labelledby="chp-sc-t"><h3 class="chp-sub" id="chp-sc-t"></h3><ol></ol></section>' +
        '<div class="chl"></div>' +
      '</div>';
    tocEl.querySelector('.chp-close').addEventListener('click', function () { closeToc(); });
    ($('.app') || document.body).appendChild(tocEl);
    return tocEl;
  }
  function renderToc() {
    var read = readAll(), r = read[CH.n];
    tocEl.querySelector('.chp-stat').innerHTML = readKey(read);
    tocEl.querySelector('.chl').innerHTML = tocList({ cur: CH.n, read: read });
    tocEl.querySelector('.chp-sub').textContent = '第' + CH.n + '章 ' + CH.title + ' の場面';
    tocEl.querySelector('.chp-scenes ol').innerHTML = scenes.map(function (s, i) {
      var seen = r && i < 31 && (r.s & (1 << i)), now = i === curScene;
      return '<li><a href="#' + s.id + '" data-go="' + i + '" class="' + (now ? 'is-cur' : '') + (seen ? ' is-seen' : '') + '"' + (now ? ' aria-current="true"' : '') + '>' +
        '<span class="n">' + (i || '') + '</span>' + esc(i ? sceneTitle(s) || s.dataset.tab || '場面' + i : '表紙') +
        (seen ? '<small class="chp-seen">見た</small>' : '') + '</a></li>';
    }).join('');
  }
  function openToc() {
    if (!CH || EMBED || tocOpen) return;
    buildToc();
    renderToc();
    tocBack = document.activeElement;
    tocOpen = true;
    tocEl.hidden = false;
    root.classList.add('toc-on');
    scenes.forEach(function (s) { s.inert = true; });
    if (layer) layer.inert = true;
    syncTocBtn();
    tocEl.querySelector('.chp-body').scrollTop = 0;
    tocEl.focus({ preventScroll: true });
  }
  /* quiet なら、開く前のボタンにフォーカスを戻さない（場面へ移るとき） */
  function closeToc(quiet) {
    if (!tocOpen) return;
    tocOpen = false;
    tocEl.hidden = true;
    root.classList.remove('toc-on');
    if (!stack.length) scenes.forEach(function (s) { s.inert = false; });
    if (layer) layer.inert = false;
    syncTocBtn();
    if (!quiet && tocBack && tocBack.isConnected) { try { tocBack.focus({ preventScroll: true }); } catch (e) { /* 無視 */ } }
  }
  function toggleToc() { if (tocOpen) closeToc(); else openToc(); }
  function syncTocBtn() { $$('[data-toc-btn]').forEach(function (b) { b.setAttribute('aria-expanded', tocOpen ? 'true' : 'false'); }); }

  /* ---------- 縦読み版の帯（章のページ） ----------
     画面の上端に貼り付く細い帯。章の番号と題、今の場面を出し、押すと章の一覧の板（この章の場面の一覧も）を開く。
     1画面版と埋め込みでは出さない（base.css）。帯の高さの分、場面の移り先を下げる（.has-band .scene の scroll-margin-top と bandH） */
  function buildBand(meta) {
    var app = $('.app');
    if (!CH || !app) return;
    var b = document.createElement('div');
    b.className = 'mband';
    b.innerHTML = '<button type="button" class="mb-btn" data-toc-btn aria-haspopup="dialog" aria-expanded="false" aria-controls="chpanel" title="章の一覧と、この章の場面">' +
      '<span class="mb-ch">第' + CH.n + '章</span><b class="mb-title"></b><span class="mb-sc"></span><span class="mb-more" aria-hidden="true">▾</span></button>';
    $('.mb-title', b).textContent = meta.title || CH.title;
    $('.mb-btn', b).addEventListener('click', toggleToc);
    b.appendChild(themeBtn());
    app.insertBefore(b, app.firstChild);
    ui.band = b;
    root.classList.add('has-band');
  }
  function syncBand() {
    if (!ui.band) return;
    var s = scenes[curScene];
    $('.mb-sc', ui.band).textContent = curScene ? curScene + ' ' + (s.dataset.tab || '') : '表紙';
  }
  function bandH() { return ui.band && !isFit() ? ui.band.getBoundingClientRect().height : 0; }

  /* ---------- 場面ごとの文脈（ctx） ---------- */
  function makeCtx(sec, i, def) {
    def = def || {};
    var ctx = {
      id: sec.id, index: i, root: sec, def: def,
      svg: sec.querySelector('svg[data-anim]') || sec.querySelector('.anim-fig svg') || sec.querySelector('figure svg') || sec.querySelector('svg'),
      steps: (def.steps && def.steps.length) ? def.steps : null,
      step: 0, t: 0, ts: 0, state: {}, ready: false, ui: null,
      $: function (s) { return sec.querySelector(s); },
      $$: function (s) { return $$(s, sec); },
      goStep: function (n) { goStep(ctx, n); },
      next: function () { goStep(ctx, ctx.step + 1); },
      prev: function () { goStep(ctx, ctx.step - 1); },
      /* 図を描き直す（止めているときにも1回だけ frame を呼ぶ） */
      settle: function () { settle(ctx); }
    };
    if (ctx.steps) {
      buildStepper(ctx);
      STEPPERS[i] = { step: function (d) { goStep(ctx, ctx.step + d); }, goStep: function (n) { goStep(ctx, n); } };
    }
    return ctx;
  }

  function buildStepper(ctx) {
    var sec = ctx.root;
    var slot = sec.querySelector('.narr-slot');
    var panel = document.createElement('div');
    panel.className = (slot ? slot.className.replace(/\bnarr-slot\b/, '') : 'a-panel') + ' panel';
    panel.innerHTML =
      '<div class="narr" aria-live="polite"><p class="where"></p><h3></h3><p class="txt"></p></div>' +
      '<div class="drill-list" hidden></div>' +   // この段階の掘り下げの印の一覧（YT.drill。縦読み版でも出す）
      '<div class="ctrls">' +
        '<button type="button" class="btn st-reset">最初から</button>' +
        '<button type="button" class="btn st-prev">← 前へ</button>' +
        '<span class="counter st-count"></span>' +
        '<button type="button" class="btn primary st-next" data-measure="next">次へ →</button>' +
        '<span class="hint">右上の › か →キーで進む</span>' +
      '</div>';
    if (slot) slot.replaceWith(panel);
    else {
      var left = sec.querySelector('.a-left') || sec;
      var lead = left.querySelector('.a-lead');
      if (lead && lead.nextSibling) left.insertBefore(panel, lead.nextSibling); else left.appendChild(panel);
    }
    var mbar = document.createElement('div');
    mbar.className = 'mbar a-mbar';
    mbar.setAttribute('role', 'group');
    mbar.setAttribute('aria-label', '一歩ずつ進める');
    mbar.innerHTML =
      '<button type="button" class="btn m-reset">最初から</button>' +
      '<button type="button" class="btn arrow m-prev" aria-label="前へ">←</button>' +
      '<p class="mnow"><span class="counter m-count"></span><span class="mtitle"></span></p>' +
      '<button type="button" class="btn m-play" aria-label="動きを止める／動かす" aria-pressed="true">❚❚</button>' +
      '<button type="button" class="btn primary arrow m-next" aria-label="次へ">→</button>';
    sec.appendChild(mbar);
    ctx.ui = {
      where: panel.querySelector('.where'), title: panel.querySelector('h3'), text: panel.querySelector('.txt'), drill: panel.querySelector('.drill-list'),
      count: panel.querySelector('.st-count'), prev: panel.querySelector('.st-prev'), next: panel.querySelector('.st-next'), reset: panel.querySelector('.st-reset'),
      mcount: mbar.querySelector('.m-count'), mtitle: mbar.querySelector('.mtitle'), mprev: mbar.querySelector('.m-prev'), mnext: mbar.querySelector('.m-next'), mreset: mbar.querySelector('.m-reset'), mplay: mbar.querySelector('.m-play')
    };
    ctx.ui.next.addEventListener('click', ctx.next);
    ctx.ui.prev.addEventListener('click', ctx.prev);
    ctx.ui.reset.addEventListener('click', function () { goStep(ctx, 0); });
    ctx.ui.mnext.addEventListener('click', ctx.next);
    ctx.ui.mprev.addEventListener('click', ctx.prev);
    ctx.ui.mreset.addEventListener('click', function () { goStep(ctx, 0); });
    ctx.ui.mplay.addEventListener('click', function () { setPlaying(!motion.playing); });
    renderStepText(ctx);
  }

  function renderStepText(ctx) {
    var st = ctx.steps[ctx.step], u = ctx.ui, n = ctx.steps.length;
    u.where.textContent = st.where || '';
    u.title.textContent = st.title || '';
    u.text.innerHTML = rich(st.text || '');
    var count = (ctx.step + 1) + ' / ' + n;
    u.count.textContent = count;
    u.mcount.textContent = count;
    u.mtitle.textContent = st.title || '';
    var first = ctx.step === 0, last = ctx.step === n - 1;
    u.prev.disabled = first; u.mprev.disabled = first;
    u.next.disabled = last; u.mnext.disabled = last;
    if (ctx.index === curScene) syncPager();
  }

  function goStep(ctx, n) {
    if (!ctx.steps) return;
    n = util.clamp(n, 0, ctx.steps.length - 1);
    var prevIdx = ctx.step;
    if (stack.length && ctx.index === curScene && n !== prevIdx) drillClose(0);   // 段階が変わると掘り下げの板を全部閉じる
    if (tocOpen && inited && ctx.index === curScene && n !== prevIdx) closeToc(true);   // 章の一覧の板も
    ctx.step = n;
    ctx.ts = 0;
    renderStepText(ctx);
    if (ctx.ready) { enterStep(ctx, prevIdx); renderMarks(ctx); }
    if (inited && ctx.index === curScene) { syncHash(); rememberPlace(); if (EMBED) embedReport(); }
  }
  /* 1画面版では URL の末尾を今の場面と段階にする（#s3 ＝ 場面3 の最初の段階、#s3.2 ＝ 場面3 の段階2）。
     ‹ › やキーで移っても、再読み込み・共有で同じ所に戻れる。履歴は増やさない */
  function hashFor(n) {
    var c = ctxs[n];
    return '#' + scenes[n].id + (c && c.steps && c.step > 0 ? '.' + (c.step + 1) : '');
  }
  function syncHash() {
    if (EMBED || !isFit() || !history.replaceState) return;
    var h = hashFor(curScene);
    if (location.hash !== h) history.replaceState(null, '', h);
  }
  function enterStep(ctx, prevIdx) {
    var st = ctx.steps[ctx.step];
    safe(ctx, function () {
      if (st.enter) st.enter(ctx, prevIdx);
      if (ctx.def.onStep) ctx.def.onStep(ctx, ctx.step, prevIdx);
    });
    settle(ctx);
  }
  function ensureSetup(ctx) {
    if (ctx.ready) return;
    ctx.ready = true;
    safe(ctx, function () { if (ctx.def.setup) ctx.def.setup(ctx); });
    if (ctx.steps) enterStep(ctx, -1);
    renderMarks(ctx);
  }
  function settle(ctx) {
    if (!ctx.ready || !ctx.def.frame) return;
    safe(ctx, function () { ctx.def.frame(ctx, ctx.t, 0); });
  }
  function activate(ctx) {
    if (active === ctx) return;
    if (active && active.def.leave) safe(active, function () { active.def.leave(active); });
    active = ctx;
    if (!ctx) return;
    ensureSetup(ctx);
    if (ctx.def.enterScene) safe(ctx, function () { ctx.def.enterScene(ctx); });
    ctx.ts = 0;
    settle(ctx);
  }

  /* 「自動で進む」で 1 段階に留まる秒数。段階の dur → 章の stepDur → 本文の字数から（8 秒 ＋ 0.1 秒×字数、12〜30 秒） */
  function stepWait(ctx) {
    var st = ctx.steps[ctx.step];
    if (st.dur) return st.dur;
    if (DEF.stepDur) return DEF.stepDur;
    var plain = String(st.text || '').replace(/\{[ehprdx]\|([^}]+)\}/g, '$1').replace(/\[\[(?:\d+(?::\d+)?|\d\d-[a-z0-9-]+\.html(?:#s\d+(?:\.\d+)?)?)\|([^\]]+)\]\]/g, '$1').replace(/\*\*|`/g, '');
    var n = Array.from ? Array.from(plain).length : plain.length;
    return util.clamp(8 + 0.1 * n, 12, 30);
  }

  /* ---------- 動きの時計 ---------- */
  var last = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    var dt = last ? (now - last) / 1000 : 0;
    last = now;
    if (tocOpen) return;   // 章の一覧の板が開いている間は、場面を動かさず「自動で進む」も止める
    if (dt > 0.1) dt = 0.1;
    dt *= motion.speed;
    // 掘り下げの板が開いている間は、下の場面を動かさず「自動で進む」も止める。動かすのは一番上の板の部品だけ
    // （埋め込みの板は iframe の中のエンジンが自分で動かす）
    if (stack.length) {
      var top = stack[stack.length - 1], pc = top.ctx;
      if (pc && pc.ready && motion.playing && !document.hidden && !leaving && pc.def.frame) {
        pc.t += dt;
        pc.ts += dt;
        safe(pc, function () { pc.def.frame(pc, pc.t, dt); });
      }
      return;
    }
    var ctx = active;
    if (!ctx || !motion.playing || document.hidden || leaving) return;
    ctx.t += dt;
    ctx.ts += dt;
    if (ctx.def.frame) safe(ctx, function () { ctx.def.frame(ctx, ctx.t, dt); });
    if (!motion.auto) return;
    if (isFit()) {
      // 段階は stepDur（既定 10 秒）、段階の無い場面（表紙・まとめ）は def.dur か stillDur（既定 15 秒）ごとに進む
      var wait = ctx.steps ? stepWait(ctx) : (ctx.def.dur || DEF.stillDur || 15);
      if (ctx.ts >= wait) { ctx.ts = 0; goNext(); }
    } else if (ctx.steps && ctx.step < ctx.steps.length - 1) {
      if (ctx.ts >= stepWait(ctx)) ctx.next();
    }
  }

  /* ---------- 通しで進む（段階 → 場面 → 章） ---------- */
  function chapterLinks(meta) {
    var home = meta.home || '../index.html', isHome = false;
    try { isHome = new URL(home, location.href).pathname === location.pathname; } catch (e) { /* 無視 */ }
    return {
      isHome: isHome,
      // 次の章は場面1 から（章の表紙は飛ばす。meta.next.href に # があればそのまま）。kind は › の題に出す行き先の呼び名
      next: meta.next ? { href: /#/.test(meta.next.href) ? meta.next.href : meta.next.href + '#s1', title: meta.next.title || '', kind: meta.next.kind || '次の章' } : null,
      // 前の章はまとめ（最後の場面）から。前の章が無ければ目次の表紙へ（目次そのものなら前は無い）
      prev: meta.prev ? { href: meta.prev.href + '#last', title: meta.prev.title || '', kind: meta.prev.kind || '前の章' } : (isHome ? null : { href: home, title: '目次', home: true })
    };
  }
  function leaveTo(href) {
    if (leaving) return;
    leaving = true;
    location.href = href;
  }
  /* d 場面だけ移る。章の端を越えるときは前後の章へ。toLastStep なら移った先の場面は最後の段階から */
  function goScene(d, toLastStep) {
    var n = curScene + d;
    if (n >= 0 && n < scenes.length) {
      var c = ctxs[n];
      if (toLastStep && c && c.steps) goStep(c, c.steps.length - 1);
      showScene(n, true);
      return true;
    }
    var to = d > 0 ? LINKS.next : LINKS.prev;
    if (to) { leaveTo(to.href); return true; }
    return false;
  }
  function goNext() {
    if (stack.length) return drillStep(1);   // 板が開いている間は、› と → は一番上の板の段階を進める
    if (EMBED) { var e = ctxs[curScene]; if (e && e.steps) goStep(e, e.step + 1); return true; }   // 埋め込みは場面の中だけ
    if (LINKS.isHome && LINKS.next) { leaveTo(LINKS.next.href); return true; }   // 目次では › で第1章の場面1へ
    var c = ctxs[curScene];
    if (c && c.steps && c.step < c.steps.length - 1) { goStep(c, c.step + 1); return true; }
    return goScene(1, false);
  }
  function goPrev() {
    if (stack.length) return drillStep(-1);
    if (EMBED) { var e = ctxs[curScene]; if (e && e.steps) goStep(e, e.step - 1); return true; }
    var c = ctxs[curScene];
    if (c && c.steps && c.step > 0) { goStep(c, c.step - 1); return true; }
    // 場面1 の最初では、› で来たときと逆に、表紙を飛ばして前の章のまとめへ（前の章が無ければ目次へ）
    if (curScene <= 1 && LINKS.prev && !LINKS.isHome) { leaveTo(LINKS.prev.href); return true; }
    return goScene(-1, true);
  }
  /* 今いる章と場面を残す（目次の「続きから」に使う）。残すのは章のページだけ（用語索引やニュースを開いても「続きから」は消えない）。
     見た場面も読んだ記録に足す */
  function rememberPlace() {
    if (LINKS.isHome || EMBED || !chapterNo()) return;
    markSeen();
    var meta = DEF.meta || {};
    var c = ctxs[curScene];
    try { localStorage.setItem('ytm-last', JSON.stringify({ path: location.pathname, scene: curScene, step: c && c.steps ? c.step : 0, title: meta.title || document.title, eyebrow: meta.eyebrow || '' })); } catch (e) { /* 無視 */ }
  }

  /* ---------- 場面の切り替え ---------- */
  function syncNav() {
    var was = $('.tabs [aria-current]');
    $$('.tabs [data-go]').forEach(function (t) {
      if (Number(t.dataset.go) === curScene) t.setAttribute('aria-current', 'true');
      else t.removeAttribute('aria-current');
    });
    if (was !== $('.tabs [aria-current]')) fitBar();
    syncPager();
    syncBand();
  }
  /* 上部バーの ‹ ›: 押すとどこへ移るかを題（ツールチップ）に出す。最後の章の最後では › を押せない */
  function syncPager() {
    if (!ui.next) return;
    if (stack.length) {
      // 板が開いている間: ‹ › は一番上の板の段階を動かす（端では押せない）
      var tp = drillTopStep();
      ui.prev.disabled = !tp || tp.step <= 0;
      ui.next.disabled = !tp || tp.step >= tp.n - 1;
      ui.prev.title = '板の前の段階へ（←キー）';
      ui.next.title = '板の次の段階へ（→キー）。板を閉じるのは Esc';
      return;
    }
    var c = ctxs[curScene], n = scenes.length;
    var atStart = LINKS.isHome ? curScene === 0 : (curScene <= 1 && !(c && c.steps && c.step > 0));
    var atEnd = LINKS.isHome ? !!LINKS.next : (curScene === n - 1 && !(c && c.steps && c.step < c.steps.length - 1));
    ui.prev.disabled = atStart && !LINKS.prev && (LINKS.isHome || curScene === 0);
    ui.prev.title = atStart && LINKS.prev ? (LINKS.prev.home ? '目次へ（←キー）' : LINKS.prev.kind + 'へ：' + LINKS.prev.title + '（←キー）') : '前へ（←キー）';
    ui.next.disabled = atEnd && !LINKS.next;
    ui.next.title = atEnd ? (LINKS.next ? (LINKS.isHome ? '第1章から通して見る：' : LINKS.next.kind + 'へ：') + LINKS.next.title + '（→キー）' : 'おわり') : '次へ（→キー）';
  }
  function showScene(n, move) {
    n = Math.max(0, Math.min(scenes.length - 1, n));
    var changed = n !== curScene;
    if (tocOpen) closeToc(true);   // 場面を移る・選び直すと章の一覧の板を閉じる
    if (stack.length && (changed || move)) drillClose(0);   // 場面を移る・選び直すと掘り下げの板を全部閉じる
    curScene = n;
    scenes.forEach(function (s, i) {
      s.classList.toggle('on', i === n);
      s.classList.remove('enter');
    });
    if (isFit()) {
      if (changed && move && !reduced.matches) { void scenes[n].offsetWidth; scenes[n].classList.add('enter'); }
      scenes[n].scrollTop = 0;
      activate(ctxs[n]);
      if (LAY && scenes[n] === LAY.sec) layFit();
    } else if (move) {
      // 縦読み版は一度に移り、上の場面の高さが変わっても上端（帯の下）に合わせ直す。なめらかに送ると、途中の場面の図の組み立てで
      // 送り先がずれ、通り過ぎた場面も「見た」に数える
      landMobile(n);
      if (!pickRaf) pickRaf = requestAnimationFrame(pickMobile);
    }
    syncNav();
    // 1画面版では URL の末尾も今の場面と段階にする（‹ › や キーで移っても、再読み込みで同じ所に戻れる）
    if (changed || /^#(last|s\d+\.\d+)$/.test(location.hash)) syncHash();
    rememberPlace();
    if (changed && ctxs[n] && ctxs[n].def.resize) safe(ctxs[n], function () { ctxs[n].def.resize(ctxs[n]); });
    if (EMBED && changed && inited) embedReport();
  }

  function wireNav() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-go]');
      if (!a) return;
      e.preventDefault();
      var n = Number(a.dataset.go);
      if (a.dataset.step !== undefined && STEPPERS[n]) STEPPERS[n].goStep(Number(a.dataset.step));
      showScene(n, true);
      if (isFit()) syncHash(); else if (history.replaceState && !EMBED) history.replaceState(null, '', '#' + scenes[n].id);
    });
    if (ui.prev) ui.prev.addEventListener('click', function () { goPrev(); });
    if (ui.next) ui.next.addEventListener('click', function () { goNext(); });

    var wasFit = isFit(), raf = 0;
    function relayout() {
      raf = 0;
      fit();
      fitBar();
      var f = isFit();
      if (f !== wasFit) {
        wasFit = f;
        if (f) { window.scrollTo(0, 0); showScene(curScene, false); }
        else { scenes.forEach(function (s) { s.classList.remove('enter'); }); scenes[curScene].scrollIntoView({ block: 'start' }); watchMobile(); }
      }
      layFit();
      if (active && active.def.resize) safe(active, function () { active.def.resize(active); });
    }
    window.addEventListener('resize', function () { if (!raf) raf = requestAnimationFrame(relayout); });
    window.addEventListener('hashchange', function () {
      var m = /^#s(\d+)(?:\.(\d+))?$/.exec(location.hash || '');
      if (m) {
        var n = Math.min(scenes.length - 1, Number(m[1]));
        if (m[2] && ctxs[n] && ctxs[n].steps) goStep(ctxs[n], Number(m[2]) - 1);
        showScene(n, true);
      } else if (location.hash === '#last') showScene(scenes.length - 1, true);
    });
  }

  /* 縦読み版: 画面に最も大きく映っている（画面の中の高さが最も大きい）場面を動かし、「続きから」にも残す。
     ページの終わりまで来たら、最後の場面にする（短い最後の場面は、最も大きく映ることがない）。URL の場面へ移っている間（landing）は、
     読者が動かすまでその場面のままにする（短い場面へ移ると、下の場面の方が大きく映る）。
     画面に入った場面は、いちばん大きく映る前に図を組み立てておく（空の箱を見せない） */
  var mobileWatch = false, pickRaf = 0, landing = null;
  function pickMobile() {
    pickRaf = 0;
    if (isFit()) return;
    if (landing) landing.check();
    var best = landing ? landing.n : mostVisible();
    if (best < 0 || (best === curScene && active === ctxs[best])) return;
    curScene = best;
    activate(ctxs[best]);
    rememberPlace();
  }
  function mostVisible() {
    var vh = window.innerHeight || root.clientHeight, y = window.pageYOffset, best = -1, most = 0, last = scenes.length - 1, top = bandH();
    scenes.forEach(function (s, i) {
      var r = s.getBoundingClientRect(), h = Math.min(r.bottom, vh) - Math.max(r.top, top);
      if (h > most + 0.5) { most = h; best = i; }
    });
    var lr = scenes[last].getBoundingClientRect();
    if (y > 0 && y >= root.scrollHeight - vh - 2 && lr.top < vh && lr.bottom > 0) best = last;
    return best;
  }
  function watchMobile() {
    if (!mobileWatch) {
      mobileWatch = true;
      window.addEventListener('scroll', function () { if (!pickRaf) pickRaf = requestAnimationFrame(pickMobile); }, { passive: true });
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) { var c = ctxs[scenes.indexOf(en.target)]; if (c && !c.ready) { ensureSetup(c); settle(c); } }
          });
        });
        scenes.forEach(function (s) { io.observe(s); });
      }
    }
    if (!pickRaf) pickRaf = requestAnimationFrame(pickMobile);
  }
  /* ページの開き方（navigate・reload・back_forward）。再読み込みと戻るでは、ブラウザが前のスクロール位置に戻す */
  function navType() {
    try {
      var nv = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nv && nv.type) return nv.type;
      var t = performance.navigation && performance.navigation.type;
      return t === 1 ? 'reload' : t === 2 ? 'back_forward' : 'navigate';
    } catch (e) { return 'navigate'; }
  }
  /* 縦読み版で URL が場面を指す（#s3・#s3.2・#last）とき、その場面の上端へ移る。ブラウザは id の無い #s3.2 と #last では移らない。
     ページの中で場面へ移るとき（showScene。構成・まとめ・章の一覧の板のリンク、URL の末尾の書き換え）も、ここで移る。
     文字の読み込み・画面に入った図の組み立て・ニュースの札で上の場面の高さが変わるので、読者が動かすまで（長くて 10 秒）
     上端に合わせ直す。スクロールの位置が合わせた所から動いていて、場面も上端から外れていれば、読者が動かしたとみてやめる
     （スクロールのたびにも確かめる。スクロールバーを引くときは wheel などが来ない）。上端は、章のページでは帯（buildBand）の下 */
  function landMobile(n) {
    if (landing) landing.stop();   // 前の移動のイベントと ResizeObserver を外す
    var target = scenes[n], lastY = null, lastTop = 0, ro = null, done = false, me = { n: n, check: function () { if (moved()) stop(); }, stop: stop };
    var topOf = function () { return target.getBoundingClientRect().top - bandH(); };
    var evs = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    function stop() {
      if (done) return;
      done = true;
      if (landing === me) landing = null;
      evs.forEach(function (t) { window.removeEventListener(t, stop, true); });
      if (ro) ro.disconnect();
    }
    /* 読者が動かすと、場面はスクロールとほぼ同じ量だけ逆の向きに動く（合わせた時からの場面の位置の変化 dt ≈ −ds）。上の場面の高さが
       変わってブラウザがスクロールを補ったとき（scroll anchoring）は、場面は補いの基準とのずれの分しか動かないので、合わせ直す。基準は
       帯の下に隠れた上の場面の要素のこともあり、そのときは基準と場面の間の高さの変化の分だけ、どちらの向きにもずれる。
       位置そのものでなく変化で比べるのは、ページの終わりの短い場面は上端まで届かず、合わせた後も画面の中ほどに残るため */
    function moved() {
      if (lastY === null) return false;
      var ds = window.pageYOffset - lastY, dt = topOf() - lastTop;
      return Math.abs(ds) > 2 && Math.abs(dt + ds) <= Math.abs(ds) / 2;
    }
    function align() {
      if (landing !== me) return;
      if (isFit() || moved()) { stop(); return; }
      var top = topOf();
      if (Math.abs(top) > 1) window.scrollTo(0, Math.round(window.pageYOffset + top));
      lastY = window.pageYOffset;
      lastTop = topOf();
    }
    landing = me;
    evs.forEach(function (t) { window.addEventListener(t, stop, { capture: true, passive: true }); });
    if ('ResizeObserver' in window) { ro = new ResizeObserver(function () { align(); }); ro.observe(target.parentNode); }
    align();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(align);
    if (document.readyState !== 'complete') window.addEventListener('load', align, { once: true });
    setTimeout(stop, 10000);
  }

  /* ---------- キー操作 ---------- */
  function wireKeys() {
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target, k = e.key;
      // 章の一覧の板が開いている間は、Esc で閉じるだけ（ほかのキーは板の中のリンクとボタンに使う）
      if (tocOpen) {
        if (k === 'Escape') { closeToc(); e.preventDefault(); }
        return;
      }
      // Esc は掘り下げの板を 1 段閉じる（埋め込みの中で押したときは親に頼む）
      if (k === 'Escape') {
        if (EMBED) { toParent({ type: 'key', key: 'Escape' }); e.preventDefault(); }
        else if (stack.length) { drillClose(stack.length - 1); e.preventDefault(); }
        return;
      }
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t.tagName))) {
        if (!(t.tagName === 'BUTTON' && /^Arrow|^Page/.test(e.key))) return;
      }
      if (k === ' ' && !e.shiftKey) { setPlaying(!motion.playing); e.preventDefault(); return; }
      if (e.shiftKey) return;
      if (EMBED || stack.length) {
        // 埋め込みと、板が開いている間は、←→ で段階だけを動かす（場面・章は移らない）
        if (k === 'ArrowRight') goNext();
        else if (k === 'ArrowLeft') goPrev();
        else return;
        e.preventDefault();
        return;
      }
      if (isFit()) {
        if (k === 'ArrowDown' || k === 'PageDown') goScene(1, false);
        else if (k === 'ArrowUp' || k === 'PageUp') goScene(-1, false);
        else if (k === 'ArrowRight') goNext();
        else if (k === 'ArrowLeft') goPrev();
        else if (k === 'Home') showScene(0, true);
        else if (k === 'End') showScene(scenes.length - 1, true);
        else return;
        e.preventDefault();
      } else if (k === 'ArrowRight' || k === 'ArrowLeft') {
        var sc = t && t.closest && t.closest('.scene');
        var n = sc ? scenes.indexOf(sc) : curScene;
        if (STEPPERS[n]) { STEPPERS[n].step(k === 'ArrowRight' ? 1 : -1); e.preventDefault(); }
      }
    });
  }

  /* ---------- 段落と図の対応（data-hl） ---------- */
  function wireHl() {
    $$('[data-hl]').forEach(function (src) {
      var sel = src.dataset.hl;
      var set = function (on) {
        $$(sel).forEach(function (e) { e.classList.toggle('lit', on); });
        src.classList.toggle('lit-src', on);
      };
      src.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') set(true); });
      src.addEventListener('pointerleave', function () { set(false); });
    });
  }

  /* ---------------------------------------------------------------
     ズーム：図の箱の中を、前の章の回路で開く「板」（第6章で始めた型。使い方は docs/authoring.md §4・§5）
     板は箱の位置から 0.7 秒で図いっぱい（PANEL）に広がる。開いている間は元の図（base）を消し、
     動きを止めている人には、段階に入った時点で開き切った姿を出す
     --------------------------------------------------------------- */
  var PANEL = { x: 30, y: 56, w: 900, h: 478 };
  var zoom = {
    PANEL: PANEL,
    /* 値の箱（0 / 1 / '?'）。set(v) で中身と色が変わる */
    bit: function (parent, x, y, w, h, fs) {
      var g = el('g', { transform: 'translate(' + x + ',' + y + ')' }, parent);
      var r = svg.rect(-w / 2, -h / 2, w, h, { rx: 4, cls: 'f-in s-rule w1' }, g);
      var t = svg.text(0, Math.round(fs * 0.36), '0', { cls: 't-c t-mono t-b t-dim', style: { fontSize: fs + 'px' } }, g);
      var api = { g: g, v: 0, set: function (v) {
        api.v = v; t.textContent = String(v);
        var q = v === '?' ? ['f-x-soft s-x w1', 't-x'] : (v === 1 ? ['f-h-soft s-h w15', 't-h'] : ['f-in s-rule w1', 't-dim']);
        r.setAttribute('class', q[0]); t.setAttribute('class', 't-c t-mono t-b ' + q[1]); return api;
      } };
      return api;
    },
    /* 板の見出し（題・説明・元の章へのリンク） */
    title: function (g, title, sub, href, linkText) {
      var t = svg.text(46, 82, title, { cls: 't-b t-lg' }, g);
      var s = svg.text(46, 100, sub, { cls: 't-xs t-dim' }, g);
      var a = el('a', { href: href, cls: 'zlink' }, g);
      svg.text(914, 82, linkText + ' を開く ↗', { cls: 't-end t-xs t-dim' }, a);
      return { t: t, s: s };
    },
    /* 板の置き場。add(name, build) で板を作り（build(g) は { frame(u, settled), … } を返す）、apply(z) で開閉を描く。
       base は開いている間に消す図の部品（.fade を付けた要素は 0.35 秒遅れるので、付けていない親で包む） */
    make: function (svgEl, base) {
      var cue = svg.rect(0, 0, 10, 10, { rx: 8, cls: 'f-none s-x w2', style: { display: 'none' } }, svgEl);
      var layer = el('g', { style: { display: 'none' } }, svgEl);
      var panels = {};
      var cx0 = PANEL.x + PANEL.w / 2, cy0 = PANEL.y + PANEL.h / 2;
      return {
        add: function (name, build) {
          var g = el('g', { style: { display: 'none' } }, layer);
          svg.rect(PANEL.x, PANEL.y, PANEL.w, PANEL.h, { rx: 10, cls: 'f-sf s-x w15' }, g);
          panels[name] = { g: g, api: build(g) };
          return panels[name].api;
        },
        panel: function (name) { return panels[name].api; },
        /* z が無いか z.f = 0 なら閉じる（z.src があれば出どころの箱に合図の枠を出す）。0 < f ≤ 1 で箱から板へ広がる */
        apply: function (z) {
          var k;
          // 板が開いている間は、元の図に付けた掘り下げの印（YT.drill）を出さない（base.css の .zoom-open）
          svgEl.classList.toggle('zoom-open', !!(z && z.f > 0));
          if (!z || z.f <= 0) {
            layer.style.display = 'none';
            base.forEach(function (n) { n.style.opacity = ''; });
            if (z && z.src) {
              var p = 3 + 3 * util.pulse(z.t || 0, 0.8);
              cue.style.display = '';
              attrs(cue, { x: z.src.x - p, y: z.src.y - p, width: z.src.w + 2 * p, height: z.src.h + 2 * p });
            } else cue.style.display = 'none';
            return;
          }
          cue.style.display = 'none';
          layer.style.display = '';
          var f = Math.min(1, z.f), src = z.src;
          for (k in panels) panels[k].g.style.display = k === z.name ? '' : 'none';
          var P = panels[z.name].g;
          var s = util.lerp(Math.min(src.w / PANEL.w, src.h / PANEL.h), 1, f);
          var cx = util.lerp(src.x + src.w / 2, cx0, f), cy = util.lerp(src.y + src.h / 2, cy0, f);
          P.setAttribute('transform', 'translate(' + cx.toFixed(1) + ',' + cy.toFixed(1) + ') scale(' + s.toFixed(4) + ') translate(' + (-cx0) + ',' + (-cy0) + ')');
          P.style.opacity = f < 1 ? (0.25 + 0.75 * f).toFixed(3) : '';
          base.forEach(function (n) { n.style.opacity = f >= 1 ? '0' : (1 - f).toFixed(3); });
        }
      };
    },
    /* 段階に入って t0 秒後に開く板（0.7 秒で開き切る）。動きを止めているときは、最初から開き切った姿（settled） */
    one: function (ctx, name, src, t0) {
      if (!motion.playing) return { name: name, src: src, f: 1, u: 99, settled: true };
      return { name: name, src: src, f: util.ease.out(util.prog(ctx.ts, t0, 0.7)), u: Math.max(0, ctx.ts - t0 - 0.7), settled: false, t: ctx.ts };
    },
    /* 毎フレーム: 開閉を描き、開いていれば板の frame(u, settled) を呼ぶ（u は開き切ってからの秒） */
    run: function (Z, z) { Z.apply(z); if (z && z.f > 0) Z.panel(z.name).frame(z.u, !!z.settled); }
  };

  /* ---------------------------------------------------------------
     掘り下げ（YT.drill）：図の要素に「下の層へ」の印を付け、押すと場面の上に板を重ねて下の層を見せる。
     板の中身は、部品（assets/parts/<名前>.js。YT.parts.define で登録した小さな場面）か、下の章の場面の埋め込み
     （?embed=1 の iframe）。板は積み重なり、Esc で 1 段ずつ戻る。段階や場面が変わると全部閉じる。
     埋め込みの中の印は親に頼み、親が板を積む（板はいつも一番外のページに置く）。設計は docs/layers-plan.md §3 P2、
     書き方は docs/authoring.md「掘り下げ」
     --------------------------------------------------------------- */
  var TO_RE = /^(\d\d)-[a-z0-9-]+\.html(?:#s(\d+)(?:\.(\d+))?)?$/;
  function parseTo(to) {
    var m = TO_RE.exec(String(to || ''));
    return m ? { file: String(to).split('#')[0], ch: Number(m[1]), sc: m[2] ? Number(m[2]) : 0, st: m[3] ? Number(m[3]) : 0 } : null;
  }
  /* 印を付けた要素の場面（章の場面の ctx か、板の中の部品の ctx） */
  function hostOf(node) {
    var pn = node && node.closest && node.closest('.drill-panel');
    if (pn && pn.__ctx) return pn.__ctx;
    var sec = node && node.closest && node.closest('section.scene');
    var i = sec ? scenes.indexOf(sec) : -1;
    return i >= 0 ? ctxs[i] : null;
  }
  /* 印の行き先の名前（一覧と読み上げに使う）。short は一覧の札（段階を省く） */
  function markTarget(o, short) {
    if (o.part) {
      var d = PARTS[o.part];
      return (d && d.def.title ? d.def.title : '部品') + (o.step && !short ? ' 段階' + o.step : '');
    }
    var p = parseTo(o.to);
    return p ? '第' + p.ch + '章 場面' + p.sc + (p.st && !short ? ' 段階' + p.st : '') : String(o.to || '');
  }
  function plainMark(o) {
    return { to: o.to || null, part: o.part || null, step: o.step || 0, params: o.params || null, bridge: o.bridge || '', label: o.label || '' };
  }
  /* 印を付ける。o = { to: '07-shuuhen.html#s3.4' | part: '名前', step: 部品の段階（1 始まり）, params, bridge: つなぎの一文（60 字まで）,
     label: 上の要素の名前（一覧に出す）, steps: [印を出す段階（1 始まり）。省くと全段階], at: [x, y]（札の位置。省くと要素の右上） } */
  function addMark(host, node, o) {
    o = o || {};
    if (!host || !node) { console.error('[YT] 掘り下げの印: 場面の中の要素に付ける', o.to || o.part); return null; }
    if (!o.part && !parseTo(o.to)) { console.error('[YT] 掘り下げの印: 行き先の書き方が正しくない', o.to); return null; }
    var m = { id: 'dm' + (++markSeq), el: node, o: o, host: host, badge: null };
    (host.marks || (host.marks = [])).push(m);
    MARKS.push(m);
    var svgEl = node.ownerSVGElement || (node.tagName === 'svg' ? node : null);
    if (svgEl) {
      var lay = svgEl.__drillLay || (svgEl.__drillLay = el('g', { cls: 'drill-badges' }, svgEl));
      var b = el('g', { cls: 'drill-badge', tabindex: 0, role: 'button', style: { display: 'none' } }, lay);
      el('rect', { x: -13, y: -11, width: 26, height: 22, rx: 5 }, b);
      el('text', { x: 0, y: 5, text: '↓' }, b);
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openMark(m, b); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openMark(m, b); } });
      m.badge = b;
    }
    if (o.part) loadPart(o.part).then(function () { renderMarks(host); }, function () { /* 開くときに知らせる */ });
    renderMarks(host);
    return m;
  }
  /* 札を要素の右上（o.at があればそこ）に置く。図の外へは出さない。測れなければ false */
  function placeBadge(m) {
    var b = m.badge, svgEl = b && b.ownerSVGElement;
    if (!svgEl) return false;
    var x, y;
    if (m.o.at) { x = m.o.at[0]; y = m.o.at[1]; }
    else {
      try {
        var bb = m.el.getBBox(), a = svgEl.getScreenCTM(), c = m.el.getScreenCTM();
        if (!a || !c || !(bb.width + bb.height > 0)) return false;
        var pt = svgEl.createSVGPoint();
        pt.x = bb.x + bb.width; pt.y = bb.y;
        pt = pt.matrixTransform(a.inverse().multiply(c));
        x = pt.x + 6; y = pt.y - 4;
      } catch (e) { return false; }
    }
    var vb = svgEl.viewBox && svgEl.viewBox.baseVal, W = (vb && vb.width) || 960, H = (vb && vb.height) || 560;
    b.setAttribute('transform', 'translate(' + util.clamp(x, 15, W - 15).toFixed(1) + ',' + util.clamp(y, 13, H - 13).toFixed(1) + ')');
    return true;
  }
  /* いまの段階の印だけを出し、説明欄の下の一覧を作り直す */
  function renderMarks(host) {
    if (!host || !host.marks) return;
    var no = (host.steps ? host.step : 0) + 1;
    var vis = host.marks.filter(function (m) { return !m.o.steps || m.o.steps.indexOf(no) >= 0; });
    host.marks.forEach(function (m) {
      if (!m.badge) return;
      var on = vis.indexOf(m) >= 0 && placeBadge(m);
      m.badge.style.display = on ? '' : 'none';
      m.badge.setAttribute('aria-label', '掘り下げ：' + (m.o.label ? m.o.label + ' → ' : '') + markTarget(m.o));
    });
    if (vis.length && vis[0].badge) { var lay = vis[0].badge.parentNode; lay.parentNode.appendChild(lay); }   // 札はいつも図の一番上
    var list = host.ui && host.ui.drill;
    if (!list) return;
    list.innerHTML = '';
    list.hidden = !vis.length;
    if (!vis.length) return;
    var hd = document.createElement('span');
    hd.className = 'dl-head';
    hd.textContent = '下の層へ';
    list.appendChild(hd);
    vis.forEach(function (m) {
      var bt = document.createElement('button');
      bt.type = 'button';
      bt.className = 'drill-item';
      bt.innerHTML = '<span class="dl-arrow" aria-hidden="true">↓</span>' + (m.o.label ? '<span class="dl-label">' + esc(m.o.label) + '</span><span class="dl-to">' : '<span class="dl-to solo">') + esc(markTarget(m.o, true)) + '</span>';
      bt.title = (m.o.bridge ? m.o.bridge + '\n' : '') + '→ ' + markTarget(m.o);
      bt.addEventListener('click', function () { openMark(m, m.badge && m.badge.style.display !== 'none' ? m.badge : bt, bt); });
      list.appendChild(bt);
    });
  }
  /* 印を押した。埋め込みの中なら親に頼む。from は広がり始める位置の要素、back は閉じた後に戻すフォーカス */
  function openMark(m, from, back) {
    var r = (from || m.el).getBoundingClientRect();
    if (EMBED && window.parent !== window) { toParent({ type: 'open', mark: plainMark(m.o), rect: { x: r.left, y: r.top, w: r.width, h: r.height } }); return; }
    var depth = m.host && m.host.__depth != null ? m.host.__depth + 1 : 0;
    drillOpen(plainMark(m.o), { x: r.left, y: r.top, w: r.width, h: r.height }, depth, back || from);
  }

  /* ---------- 板 ---------- */
  function ensureLayer() {
    if (layer) return layer;
    layer = document.createElement('div');
    layer.className = 'drill-layer';
    layer.hidden = true;
    ($('.scenes') || document.body).appendChild(layer);
    return layer;
  }
  function chapterNo() { var m = /(?:^|\/)(\d\d)-[a-z0-9-]+\.html$/.exec(location.pathname); return m ? Number(m[1]) : 0; }
  function sceneTitle(sec) { var h = sec && sec.querySelector('.sh h2'); if (!h) return ''; var c = h.cloneNode(true); var n = c.querySelector('.n'); if (n) n.remove(); return c.textContent.replace(/\s+/g, ' ').trim(); }
  function baseLabel(short) {
    var ch = chapterNo(), t = short ? '' : sceneTitle(scenes[curScene]);
    return (ch ? '第' + ch + '章 ' : '') + '場面' + curScene + (t ? ' ' + t : '');
  }
  function panelLabel(p, short) {
    if (p.kind === 'part') { var d = PARTS[p.o.part]; return d && d.def.title ? d.def.title : p.o.part; }
    var s = p.state, t = parseTo(p.o.to);
    if (s) return '第' + s.ch + '章 場面' + s.scene + (short || !s.sceneTitle ? '' : ' ' + s.sceneTitle);
    return t ? '第' + t.ch + '章 場面' + t.sc : '';
  }
  function panelHref(p) {
    if (p.kind === 'part') { var d = PARTS[p.o.part]; return d && d.def.home ? urlIn(d.def.home, CHAPTERS_URL) : null; }
    var s = p.state, t = parseTo(p.o.to);
    if (s) return urlIn(s.file + '#s' + s.scene + (s.step > 0 ? '.' + (s.step + 1) : ''), CHAPTERS_URL);
    return t ? urlIn(p.o.to, CHAPTERS_URL) : null;
  }
  /* 板の上端: 道筋（押すとその深さまで戻る）・つなぎの一文・章を開く・閉じる */
  function syncHead(p, k) {
    var nav = p.el.querySelector('.dp-crumbs');
    nav.innerHTML = '';
    var add = function (label, depth) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'dp-crumb';
      b.textContent = label;
      b.title = depth < 0 ? '掘り下げを全部閉じて、この場面に戻る' : 'ここまで戻る';
      b.addEventListener('click', function () { drillClose(depth + 1); });
      nav.appendChild(b);
      var sp = document.createElement('span');
      sp.className = 'dp-sep';
      sp.setAttribute('aria-hidden', 'true');
      sp.textContent = '›';
      nav.appendChild(sp);
    };
    add(baseLabel(k > 0), -1);
    for (var j = 0; j < k; j++) add(panelLabel(stack[j], true), j);
    var cur = document.createElement('b');
    cur.id = p.el.id + '-t';
    cur.className = 'dp-cur';
    cur.textContent = panelLabel(p, false) + (p.kind === 'part' ? '（部品）' : '');
    nav.appendChild(cur);
    nav.scrollLeft = nav.scrollWidth;   // 縦読み版の 1 行の道筋は、いまの板（右端）を見せる
    p.el.querySelector('.dp-bridge').textContent = p.o.bridge || '';
    var a = p.el.querySelector('.dp-open'), href = panelHref(p);
    if (href) { a.href = href; a.hidden = false; } else a.hidden = true;
  }
  function syncHeads() { stack.forEach(syncHead); }
  function buildPanel(p) {
    var sec = document.createElement('section');
    sec.className = 'drill-panel ' + (p.kind === 'part' ? 'dp-part' : 'dp-frame');
    sec.id = 'dp' + (++panelSeq);
    sec.setAttribute('role', 'dialog');
    sec.setAttribute('aria-modal', 'true');
    sec.setAttribute('aria-labelledby', sec.id + '-t');
    sec.tabIndex = -1;
    sec.innerHTML =
      '<header class="dp-head">' +
        '<nav class="dp-crumbs" aria-label="掘り下げの道筋"></nav>' +
        '<div class="dp-acts"><a class="dp-open" href="#">章を開く ↗</a><button type="button" class="dp-close">閉じる<span class="dp-esc">（Esc）</span></button></div>' +
        '<p class="dp-bridge"></p>' +
      '</header>' +
      '<div class="dp-body"></div>';
    sec.querySelector('.dp-close').addEventListener('click', function () { drillClose(stack.indexOf(p)); });
    var body = sec.querySelector('.dp-body');
    if (p.kind === 'part') {
      body.innerHTML =
        '<div class="dp-left">' +
          '<div class="panel">' +
            '<div class="narr" aria-live="polite"><p class="where"></p><h3></h3><p class="txt"></p></div>' +
            '<div class="drill-list" hidden></div>' +
            '<div class="dp-ctrls"><button type="button" class="btn dp-prev">← 前へ</button><span class="counter"></span><button type="button" class="btn primary dp-next">次へ →</button></div>' +
          '</div>' +
          '<p class="note dp-note"></p>' +
        '</div>' +
        '<figure class="anim-fig dp-fig"><div class="fig-scroll" data-scroll-x><svg viewBox="0 0 960 560" role="img"></svg></div><figcaption></figcaption></figure>';
    } else {
      var f = document.createElement('iframe');
      var t = parseTo(p.o.to);
      f.className = 'dp-iframe';
      f.title = t ? '第' + t.ch + '章 場面' + t.sc + ' の埋め込み' : '章の埋め込み';
      var parts = String(p.o.to).split('#');
      f.src = urlIn(parts[0], CHAPTERS_URL) + '?embed=1' + (parts[1] ? '#' + parts[1] : '');
      body.appendChild(f);
      p.frame = f;
    }
    return sec;
  }
  /* 板を開く。o は印（plainMark）、rect は広がり始める位置（画面の座標）、depth は積む深さ（0 が一番下） */
  function drillOpen(o, rect, depth, back) {
    if (EMBED) return;
    if (!o.part && !parseTo(o.to)) { console.error('[YT] 掘り下げ: 行き先が正しくない', o.to); return; }
    ensureLayer();
    if (stack.length > depth) drillClose(depth, true);
    var p = { o: o, depth: stack.length, kind: o.part ? 'part' : 'frame', ready: false, state: null, back: back || document.activeElement, ctx: null, frame: null };
    p.el = buildPanel(p);
    layer.appendChild(p.el);
    stack.push(p);
    armHistory();
    layer.hidden = false;
    root.classList.add('drill-on');
    scenes.forEach(function (s) { s.inert = true; });
    syncHeads();
    syncPager();
    growFrom(p, rect);
    if (p.kind === 'part') {
      loadPart(o.part).then(function (d) { if (stack.indexOf(p) >= 0) mountPart(p, d); }, function (err) {
        console.error('[YT] 掘り下げ: ' + (err && err.message ? err.message : err));
        p.el.querySelector('.dp-body').insertAdjacentHTML('beforeend', '<p class="anim-err">部品を読み込めない: ' + esc(o.part) + '</p>');
      });
    } else {
      var fr = p.el.querySelector('.dp-iframe');
      fr.addEventListener('load', function () { if (stack[stack.length - 1] === p) fr.focus({ preventScroll: true }); });
    }
  }
  /* 印の位置から板いっぱいへ広げる（YT.zoom と同じ動き）。広がり切ったら下の板を隠す */
  function growFrom(p, rect) {
    var below = stack.slice(0, stack.length - 1);
    var done = function () { below.forEach(function (q) { if (stack.indexOf(q) >= 0) q.el.hidden = true; }); p.el.style.transform = ''; p.el.style.opacity = ''; p.el.style.transition = ''; };
    if (!rect || !motion.playing || reduced.matches || !isFit()) { done(); if (p.kind === 'part') p.el.focus({ preventScroll: true }); return; }
    var L = p.el.getBoundingClientRect(), s = L.width / (p.el.offsetWidth || L.width) || 1;
    var w = rect.w / s, h = rect.h / s, W = p.el.offsetWidth, H = p.el.offsetHeight;
    var k = Math.max(0.02, Math.min(w / W, h / H));
    var cx = (rect.x + rect.w / 2 - L.left) / s, cy = (rect.y + rect.h / 2 - L.top) / s;
    p.el.style.transformOrigin = '0 0';
    p.el.style.transition = 'none';
    p.el.style.transform = 'translate(' + (cx - W * k / 2).toFixed(1) + 'px,' + (cy - H * k / 2).toFixed(1) + 'px) scale(' + k.toFixed(4) + ')';
    p.el.style.opacity = '0.25';
    void p.el.offsetWidth;
    p.el.style.transition = 'transform 0.45s cubic-bezier(.2,.7,.2,1), opacity 0.3s ease-out';
    p.el.style.transform = 'none';
    p.el.style.opacity = '1';
    var fin = false;
    var end = function () { if (fin) return; fin = true; done(); if (p.kind === 'part') p.el.focus({ preventScroll: true }); };
    p.el.addEventListener('transitionend', function te(e) { if (e.target === p.el && e.propertyName === 'transform') { p.el.removeEventListener('transitionend', te); end(); } });
    setTimeout(end, 600);
  }
  /* depth より上の板を全部閉じる（0 で全部）。quiet ならフォーカスを戻さない */
  function drillClose(depth, quiet) {
    depth = Math.max(0, depth || 0);
    if (stack.length <= depth) return;
    var gone = stack.splice(depth);
    gone.forEach(function (p) {
      if (p.ctx && p.ctx.def.leave) safe(p.ctx, function () { p.ctx.def.leave(p.ctx); });
      p.el.remove();
    });
    var top = stack[stack.length - 1];
    if (top) { top.el.hidden = false; if (top.kind === 'part' && top.ctx) settleP(top.ctx); }
    else {
      layer.hidden = true;
      root.classList.remove('drill-on');
      scenes.forEach(function (s) { s.inert = false; });
      if (active) settle(active);
      disarmHistory();
    }
    syncHeads();
    syncPager();
    if (!quiet) {
      var b = gone[0].back;
      if (b && b.isConnected && b.getClientRects().length) { try { b.focus({ preventScroll: true }); } catch (e) { /* 無視 */ } }
      else if (top) (top.frame || top.el).focus({ preventScroll: true });
    }
  }
  function drillTopStep() {
    var p = stack[stack.length - 1];
    if (!p) return null;
    if (p.ctx && p.ctx.steps) return { step: p.ctx.step, n: p.ctx.steps.length };
    if (p.state) return { step: p.state.step, n: p.state.n };
    return null;
  }
  function drillStep(d) {
    var p = stack[stack.length - 1];
    if (!p) return false;
    if (p.ctx) partStep(p.ctx, p.ctx.step + d);
    else if (p.frame) toChild(p.frame, { type: 'step', d: d });
    return true;
  }
  /* 止める・速さを板に知らせる */
  function drillMotion() {
    stack.forEach(function (p) {
      if (p.ctx) settleP(p.ctx);
      if (p.frame) toChild(p.frame, { type: 'motion', playing: motion.playing, speed: motion.speed });
    });
  }

  /* ---------- 部品 ---------- */
  function loadPart(name) {
    if (PARTS[name]) return Promise.resolve(PARTS[name]);
    if (partWait[name]) return partWait[name];
    if (!/^[a-z0-9-]+$/.test(String(name))) return Promise.reject(new Error('部品の名前が正しくない: ' + name));
    partWait[name] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = PARTS_URL + name + '.js';
      s.onload = function () { if (PARTS[name]) res(PARTS[name]); else rej(new Error('部品 ' + name + ' が YT.parts.define を呼んでいない')); };
      s.onerror = function () { rej(new Error('部品 ' + name + ' を読み込めない（assets/parts/' + name + '.js）')); };
      document.head.appendChild(s);
    });
    partWait[name].catch(function (err) { console.error('[YT] ' + (err && err.message ? err.message : err)); });
    return partWait[name];
  }
  var parts = {
    /* 部品を登録する（assets/parts/<名前>.js の中で呼ぶ）。def = { title, layer, home: '06-cpu.html#s3', caption, note,
       steps: [ { title, text, where } ] か (params) => [...], setup(ctx), onStep(ctx, i, prev), frame(ctx, t, dt), leave(ctx) }。
       ctx は章の場面と同じ形（svg・steps・step・t・ts・state・goStep…）に、params（印から渡す値）と mark(el, o)（部品の中の印）を足したもの */
    define: function (name, def) { PARTS[name] = { name: name, def: def || {} }; },
    get: function (name) { return PARTS[name] || null; },
    load: loadPart
  };
  function mountPart(p, d) {
    var def = d.def, o = p.o, sec = p.el;
    var steps = typeof def.steps === 'function' ? def.steps(o.params || {}) : def.steps;
    var pc = {
      id: 'part:' + o.part, part: o.part, root: sec, svg: sec.querySelector('.dp-fig svg'), def: def, params: o.params || {},
      steps: steps && steps.length ? steps : null, step: 0, t: 0, ts: 0, state: {}, ready: false, marks: [], __depth: p.depth,
      ui: { where: sec.querySelector('.narr .where'), title: sec.querySelector('.narr h3'), text: sec.querySelector('.narr .txt'), drill: sec.querySelector('.drill-list'),
        count: sec.querySelector('.dp-ctrls .counter'), prev: sec.querySelector('.dp-prev'), next: sec.querySelector('.dp-next') },
      $: function (s) { return sec.querySelector(s); },
      $$: function (s) { return $$(s, sec); }
    };
    pc.goStep = function (n) { partStep(pc, n); };
    pc.next = function () { partStep(pc, pc.step + 1); };
    pc.prev = function () { partStep(pc, pc.step - 1); };
    pc.settle = function () { settleP(pc); };
    pc.mark = function (node, mo) { return addMark(pc, node, mo); };
    sec.__ctx = pc;
    p.ctx = pc;
    if (def.title) pc.svg.setAttribute('aria-label', def.title);
    sec.querySelector('.dp-fig figcaption').textContent = def.caption || '';
    var note = sec.querySelector('.dp-note');
    note.innerHTML = def.note ? rich(def.note) : '';
    note.hidden = !def.note;
    pc.ui.prev.addEventListener('click', pc.prev);
    pc.ui.next.addEventListener('click', pc.next);
    safe(pc, function () { if (def.setup) def.setup(pc); });
    pc.ready = true;
    partStep(pc, o.step ? o.step - 1 : 0, true);
    p.ready = true;
    sec.dataset.ready = '1';
    syncHeads();
  }
  function partStep(pc, n, first) {
    var N = pc.steps ? pc.steps.length : 1;
    n = util.clamp(n, 0, N - 1);
    if (!first && n === pc.step) return;
    var prev = first ? -1 : pc.step;
    pc.step = n;
    pc.ts = 0;
    var st = pc.steps ? pc.steps[n] : {}, u = pc.ui;
    u.where.textContent = st.where || '';
    u.title.textContent = st.title || '';
    u.text.innerHTML = rich(st.text || '');
    u.count.textContent = (n + 1) + ' / ' + N;
    u.prev.disabled = n === 0;
    u.next.disabled = n === N - 1;
    if (pc.ready) {
      safe(pc, function () { if (st.enter) st.enter(pc, prev); if (pc.def.onStep) pc.def.onStep(pc, n, prev); });
      settleP(pc);
      renderMarks(pc);
    }
    if (stack.length && stack[stack.length - 1].ctx === pc) syncPager();
  }
  function settleP(pc) {
    if (!pc.ready || !pc.def.frame) return;
    safe(pc, function () { pc.def.frame(pc, pc.t, 0); });
  }

  /* ---------- 埋め込みと親の通知（同じオリジンの親子だけ） ---------- */
  var ORIGIN = location.origin && location.origin !== 'null' ? location.origin : '*';
  function okOrigin(e) { return e.origin === location.origin || (ORIGIN === '*' && e.origin === 'null'); }
  function toParent(msg) {
    if (!EMBED || window.parent === window) return;
    msg.yt = 'drill';
    try { window.parent.postMessage(msg, ORIGIN); } catch (e) { /* 無視 */ }
  }
  function toChild(frame, msg) {
    msg.yt = 'drill';
    try { frame.contentWindow.postMessage(msg, ORIGIN); } catch (e) { /* 無視 */ }
  }
  /* 埋め込みの側: いまの章・場面・段階を親に知らせる（道筋・章を開く・‹ › の可否に使う） */
  function embedReport() {
    var c = ctxs[curScene], meta = DEF.meta || {};
    toParent({ type: 'state', ch: chapterNo(), chTitle: meta.title || '', file: (/[^/]+$/.exec(location.pathname) || [''])[0], scene: curScene,
      sceneTitle: sceneTitle(scenes[curScene]), step: c && c.steps ? c.step : 0, n: c && c.steps ? c.steps.length : 1, stepTitle: c && c.steps ? c.steps[c.step].title || '' : '' });
  }
  function fromParent(e) {
    var d = e.data;
    if (!d || d.yt !== 'drill' || e.source !== window.parent || !okOrigin(e)) return;
    if (d.type === 'step') { var c = ctxs[curScene]; if (c && c.steps) goStep(c, c.step + (d.d > 0 ? 1 : -1)); }
    else if (d.type === 'motion') {
      motion.playing = !!d.playing;
      if ([0, 0.5, 1, 2].indexOf(Number(d.speed)) >= 0) motion.speed = Number(d.speed);
      syncPlay();
      if (active) settle(active);
    }
  }
  /* 縦読み版では、板が開いている間だけ履歴を 1 つ積み、ブラウザの「戻る」（スマートフォンの戻る操作）で板を 1 段閉じる
     （まだ板が残れば積み直す）。1画面版は URL の末尾を書き換えて履歴を増やさない方針なので積まない（閉じるのは Esc・閉じる・道筋）。
     閉じるボタンなどで全部閉じたときは、積んだ分を自分で戻す（その popstate は skipPop で読み飛ばす） */
  function armHistory() {
    if (EMBED || armed || isFit()) return;
    try { history.pushState({ ytDrill: 1 }, ''); armed = true; } catch (e) { /* 無視 */ }
  }
  function disarmHistory() {
    if (!armed) return;
    armed = false;
    skipPop++;
    try { history.back(); } catch (e) { skipPop--; }
  }
  window.addEventListener('popstate', function () {
    if (EMBED) return;
    if (skipPop > 0) { skipPop--; return; }
    if (!armed) return;
    armed = false;
    if (stack.length) { drillClose(stack.length - 1); if (stack.length) armHistory(); }
  });
  /* 一番外のページの側: 板の iframe からの通知 */
  function fromChild(e) {
    var d = e.data;
    if (!d || d.yt !== 'drill' || !okOrigin(e)) return;
    var k = -1;
    stack.forEach(function (p, j) { if (p.frame && p.frame.contentWindow === e.source) k = j; });
    if (k < 0) return;
    var p = stack[k];
    if (d.type === 'state') {
      p.state = { ch: Number(d.ch) || 0, chTitle: String(d.chTitle || ''), file: String(d.file || ''), scene: Number(d.scene) || 0, sceneTitle: String(d.sceneTitle || ''), step: Number(d.step) || 0, n: Number(d.n) || 1, stepTitle: String(d.stepTitle || '') };
      if (!parseTo(p.state.file)) p.state.file = String(p.o.to).split('#')[0];
      if (!p.ready) { p.ready = true; p.el.dataset.ready = '1'; }
      if (k < stack.length - 1) drillClose(k + 1, true);   // 下の板の段階が変わったら、その上は閉じる
      syncHeads();
      if (k === stack.length - 1) syncPager();
    } else if (d.type === 'open' && d.mark && k === stack.length - 1) {
      var fr = p.frame.getBoundingClientRect(), s = fr.width / (p.frame.clientWidth || fr.width) || 1, r = d.rect || {};
      drillOpen(plainMark(d.mark), { x: fr.left + (Number(r.x) || 0) * s, y: fr.top + (Number(r.y) || 0) * s, w: (Number(r.w) || 0) * s, h: (Number(r.h) || 0) * s }, k + 1, p.frame);
    } else if (d.type === 'key') {
      if (d.key === 'Escape') drillClose(stack.length - 1);
      else if (d.key === ' ') setPlaying(!motion.playing);
    } else if (d.type === 'error') {
      console.error('[YT] 埋め込み ' + p.o.to + ' でエラー: ' + String(d.msg || '').slice(0, 300));
    }
  }

  /* 計測（tools/verify.mjs --drill）と章のスクリプトから使う入口 */
  var drillApi = {
    /* 場面 n（省くといま）の印。steps は印を出す段階（1 始まり、null は全段階） */
    marks: function (n) {
      var c = n == null ? ctxs[curScene] : ctxs[n];
      return ((c && c.marks) || []).map(function (m) { return { id: m.id, to: m.o.to || null, part: m.o.part || null, step: m.o.step || 0, steps: m.o.steps || null, label: m.o.label || '', bridge: m.o.bridge || '', shown: !!(m.badge && m.badge.style.display !== 'none') }; });
    },
    /* 印 id を開く（板の中の部品の印も） */
    open: function (id) { var m = MARKS.filter(function (x) { return x.id === id; })[0]; if (m) openMark(m, m.badge && m.badge.style.display !== 'none' ? m.badge : m.el); return !!m; },
    close: function (depth) { drillClose(depth || 0, true); },
    stack: function () { return stack.map(function (p) { return { kind: p.kind, part: p.o.part, to: p.o.to, ready: !!p.ready, state: p.state, step: p.ctx ? p.ctx.step : (p.state ? p.state.step : null), n: p.ctx && p.ctx.steps ? p.ctx.steps.length : (p.state ? p.state.n : null), label: panelLabel(p, false) }; }); },
    /* 一番上の板の部品の ctx（無ければ null）と、板の iframe */
    top: function () { var p = stack[stack.length - 1]; return p && p.ctx ? p.ctx : null; },
    frame: function () { var p = stack[stack.length - 1]; return p && p.frame ? p.frame : null; },
    panel: function () { var p = stack[stack.length - 1]; return p ? p.el : null; }
  };
  var drill = {
    /* 図の要素 el に印を付ける（章の場面の setup か、部品の setup の中で）。o は addMark の説明 */
    mark: function (node, o) { return addMark(hostOf(node), node, o); },
    open: function (o) { drillOpen(plainMark(o || {}), null, stack.length); },
    close: function () { drillClose(0); }
  };

  /* 章の一覧（目次の場面2 が使う）。list(o) は tocList、key() は読んだ数と印の見本、read() は読んだ記録、state(r) は記録 1 章の状態 */
  var toc = { list: tocList, key: readKey, read: readAll, state: readState, open: openToc, close: closeToc };

  window.YT = { util: util, svg: svg, anim: anim, zoom: zoom, drill: drill, parts: parts, chapter: chapter, motion: motion, rich: rich, esc: esc, toc: toc };
})();
