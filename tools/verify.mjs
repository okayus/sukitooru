#!/usr/bin/env node
/* ============================================================
   章ページの自動検証 (tools/verify.mjs)

   ヘッドレスの Chrome を DevTools Protocol で動かし、ページを開いて
     ・JS のエラー（読み込み時の構文エラー、各場面・各段階で起きた例外、console.error）
     ・読み込みに失敗した資源（CSS / JS のパス違いなど）
     ・1画面版で各場面（全段階）が舞台に収まっているか（縦・横のはみ出し、余り。まとめの層の上下は収まるときだけ出る札なので
       余りに数えず、出したかを出す）
     ・1画面版の上部バー（題・タブ・凡例かボタン・動き・‹ ›）が、どの場面でもバーの中に収まっているか（凡例を隠したときは注記）
     ・縦読み版（390×844）で横スクロールが出ないか、場面から横にはみ出す要素がないか
     ・縦読み版で URL の場面（#sN.K と #last）を開くとその場面へ移るか（章のページでは上端の帯の下へ）、スクロールで場面を移ると
       「続きから」（ytm-last。章のページだけが残す）が変わるか
     ・章のページの章の一覧の板: 1画面版で上部バーの題から開き、板に収まるか（余り）、今の章に印があるか、Esc で閉じるか。
       縦読み版で上端の帯が出ていて、帯から開いた板に、この章の全場面が並ぶか
     ・リンクが切れていないか（同じサイトの .html と #id。まだ作っていない章へのリンクは件数だけ出す）
     ・時刻送り: 各場面の各段階で、時刻を 0〜20 秒まで進めて frame を呼び、途中で例外が出ないか
     ・図の要素に、どの CSS にも無いクラス（f-/s-/t-/w… の綴り違いなど）が付いていないか（付いていると色や線が描かれない）
       （段階に入って数秒後にだけ起きる例外は、段階を順に押すだけでは見つからないため）
   を測る。one-screen-artifact スキルの measure.js と同じ基準。

   使い方:
     node tools/verify.mjs chapters/01-denshi.html [chapters/02-...html ...]
     node tools/verify.mjs 'parts.html?part=encap&via=quic'   部品の見本を 1 つだけ（問い合わせの残りは部品に渡す値）
       --sizes all      4つの幅で測る（既定は 1920x880 と 1280x688 の2つ）
       --shots DIR      1920x880 の各場面と縦読み版の写真を DIR に置く
       --no-phone       縦読み版の検査を省く
       --no-steps       段階を進めずに測る
       --all-steps      --shots のとき、段階のある場面は全段階の写真を撮る
       --dark           ダークモード（prefers-color-scheme: dark）で測る・撮る
       --nav            段階を飛んで移ったときの見た目を、順に進めたときと比べる（onStep が差分で書かれていないか）
                        違いは「注意」として出し、失敗にはしない（乱数で動く部品があると違いが出ることがある）
       --overlap        各段階で時刻を 15 秒まで進めながら 0.25 秒ごとに、止まっている文字どうしの重なりと、図の外へ出た文字を調べる
                        （動く札が最初の位置や止まる位置で箱の題を隠す誤りは、段階に入った直後の写真だけでは見落とす）。注意だけで、失敗にはしない
       --drill          掘り下げの印（YT.drill）を 1 つずつ開き、板が出るか（部品は読み込めたか、埋め込みは段階の通知が来たか）、
                        JS のエラー（iframe の中も）、板の中のはみ出し（埋め込みは全段階）、縦読み版の板の横はみ出しを調べる。
                        部品の板は、部品の中の印も開き、時刻送り・段階の行き来・文字の重なり（--nav / --overlap と同じ）を通す。
                        --shots と一緒なら、開いた板（1920x880 と縦読み版）と部品の全段階を撮る
       --base URL       手元で配らず、配信先（例 https://sukitooru.shiraoka.workers.dev/）のページを測る。
                        同じサイトへのリンクは配信先に問い合わせ、200 で返るかを確かめる。ページかリンクの行き先が転送されたら失敗にする
                        （Workers の静的アセットは設定しだいで /x.html を /x へ転送し、engine.js の章の判定が外れる）
   終了コード: エラーかはみ出しがあれば 1
   ============================================================ */
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = { sizes: 'two', shots: null, phone: true, steps: true, allSteps: false, dark: false, nav: false, overlap: false, drill: false, base: null, pages: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--sizes') opt.sizes = args[++i];
  else if (a === '--base') opt.base = args[++i].replace(/\/?$/, '/');
  else if (a === '--shots') opt.shots = path.resolve(args[++i]);
  else if (a === '--no-phone') opt.phone = false;
  else if (a === '--no-steps') opt.steps = false;
  else if (a === '--all-steps') opt.allSteps = true;
  else if (a === '--dark') opt.dark = true;
  else if (a === '--nav') opt.nav = true;
  else if (a === '--overlap') opt.overlap = true;
  else if (a === '--drill') opt.drill = true;
  else opt.pages.push(a);
}
if (!opt.pages.length) { console.error('usage: node tools/verify.mjs [--sizes all] [--shots DIR] <page.html>...'); process.exit(2); }
const DESKTOP = opt.sizes === 'all' ? [[1920, 880], [1536, 730], [1366, 657], [1280, 688]] : [[1920, 880], [1280, 688]];
const PHONE = [390, 844];
/* ページの指定に問い合わせ（parts.html?part=encap&via=quic）を付けてよい。ファイルの比べ・写真の名前は問い合わせを外して使う */
const pageFile = (p) => p.split('?')[0];
/* 写真の名前。問い合わせが長いとき（parts.html?part=seq&src=<台本>）は 40 字で切り、残りの代わりにハッシュを付ける（名前が長すぎると書けない） */
const pageStem = (p) => { const [f, q] = p.split('?'); const s = q ? q.replace(/[^A-Za-z0-9-]+/g, '-') : ''; return path.basename(f, '.html') + (s ? '-' + (s.length > 48 ? s.slice(0, 40) + '-' + crypto.createHash('sha1').update(q).digest('hex').slice(0, 8) : s) : ''); };

/* ---------- 静的配信（プロジェクトのルート） ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer({ maxHeaderSize: 131072 }, (req, res) => {   // 長い問い合わせ（台本の src=）も受ける
      const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let p = path.normalize(path.join(ROOT, u));
      if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
      fs.readFile(p, (err, data) => {
        if (err) { res.writeHead(404); return res.end('not found'); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ port: srv.address().port, close: () => srv.close() }));
  });
}

/* ---------- Chrome の起動 ---------- */
function launchChrome() {
  return new Promise((resolve, reject) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ytm-chrome-'));
    const bin = process.env.CHROME || 'google-chrome';
    const ps = spawn(bin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--disable-extensions', '--mute-audio',
      '--remote-debugging-port=0', '--user-data-dir=' + dir, '--window-size=1920,1080', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    // プロファイルは Chrome が終わってから消す。kill() の Promise を待たずに process.exit すると /tmp に残る
    const gone = new Promise((res) => ps.on('exit', () => {
      try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch (e) { console.error('Chrome のプロファイルを消せない: ' + e.message); }
      res();
    }));
    const kill = () => { ps.kill(); setTimeout(() => ps.kill('SIGKILL'), 5000).unref(); return gone; };
    // timeout などで止められたときも Chrome を止めてプロファイルを消す（親を失った Chrome が残り続けないように）
    for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.once(sig, () => { kill().then(() => process.exit(128 + os.constants.signals[sig])); });
    let buf = '', done = false;
    const timer = setTimeout(() => { if (!done) { done = true; kill().then(() => reject(new Error('Chrome が起動しない: ' + buf.slice(-400)))); } }, 15000);
    ps.stderr.on('data', (d) => {
      buf += d;
      const m = /DevTools listening on (ws:\/\/\S+)/.exec(buf);
      if (m && !done) { done = true; clearTimeout(timer); resolve({ ws: m[1], kill }); }
    });
    ps.on('exit', () => { if (!done) { done = true; clearTimeout(timer); reject(new Error('Chrome が終了した: ' + buf.slice(-400))); } });
  });
}

/* ---------- DevTools Protocol の小さなクライアント ---------- */
class CDP {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); this.handlers = []; }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.addEventListener('open', () => resolve());
      this.ws.addEventListener('error', (e) => reject(e));
      // Chrome が落ちて接続が切れたら、待っている呼び出しを失敗させる（道具が待ち続けないように）
      this.ws.addEventListener('close', () => { for (const p of this.pending.values()) p.rej(new Error('DevTools の接続が切れた')); this.pending.clear(); });
      this.ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message)); else res(msg.result);
        } else if (msg.method) {
          this.handlers.forEach((h) => h(msg));
        }
      });
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    if (this.ws.readyState !== 1) return Promise.reject(new Error('DevTools の接続が切れた'));
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  on(fn) { this.handlers.push(fn); }
  close() { try { this.ws.close(); } catch (e) { /* ignore */ } }
}

/* ---------- ページの中で動かす計測（one-screen-artifact の measure.js と同じ基準） ---------- */
const HOOK = `(() => {
  window.__errs = [];
  window.__pos = '読み込み';
  const push = (kind, msg) => { if (window.__errs.length < 40) window.__errs.push({ kind, pos: window.__pos, msg: String(msg).slice(0, 300) }); };
  const ce = console.error.bind(console);
  console.error = (...a) => { push('console.error', a.map((x) => (x && x.stack) ? x.stack.split('\\n').slice(0, 2).join(' ') : (typeof x === 'object' ? JSON.stringify(x) : x)).join(' ')); ce(...a); };
  window.addEventListener('error', (e) => push('error', (e.message || '') + (e.filename ? ' @' + e.filename.split('/').pop() + ':' + e.lineno : '')));
  window.addEventListener('unhandledrejection', (e) => push('unhandledrejection', e.reason && e.reason.message || e.reason));
})();`;

const MEASURE_DESKTOP = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const root = document.documentElement;
  const cs = getComputedStyle(root);
  const scenes = [...document.querySelectorAll('section.scene')];
  const res = { fit: root.classList.contains('fit'), s: cs.getPropertyValue('--s').trim(), W: cs.getPropertyValue('--W').trim(), H: cs.getPropertyValue('--H').trim(), scenes: [] };
  if (!scenes.length) { res.plain = true; res.over = root.scrollHeight - root.clientHeight; res.overX = root.scrollWidth - root.clientWidth; return res; }
  if (!res.fit) return res;
  const show = async (i) => {
    const tab = document.querySelector('.tabs [data-go="' + i + '"]');
    if (tab) tab.click(); else if (window.oneScreen) window.oneScreen.show(i);
    await wait(80);
  };
  // 上部バー: 中の要素がバーの外へ出ていないか（舞台の論理 px で 2px まで許す）。今の場面のタブは太字で幅が変わるので場面ごとに測る
  const bs = Number(res.s) || 1, barProbs = new Map(), folded = new Set();
  const barCheck = (id) => {
    const bar = document.querySelector('.topbar');
    if (!bar) return;
    const br = bar.getBoundingClientRect(), outs = [];
    if (bar.scrollWidth > bar.clientWidth + 2) barProbs.set('バーが横に ' + (bar.scrollWidth - bar.clientWidth) + 'px あふれる', id);
    for (const el of bar.querySelectorAll('*')) {
      if (outs.some((o) => o.contains(el))) continue;   // 出た要素の中身は数えない
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const dy = Math.max(br.top - r.top, r.bottom - br.bottom) / bs, dx = Math.max(br.left - r.left, r.right - br.right) / bs;
      if (dy <= 2 && dx <= 2) continue;
      outs.push(el);
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/)[0] : '';
      const key = el.tagName.toLowerCase() + (cls ? '.' + cls : '') + '「' + el.textContent.trim().slice(0, 12) + '」が' + (dy > 2 ? '縦に ' + Math.round(dy) + 'px' : '') + (dx > 2 ? '横に ' + Math.round(dx) + 'px' : '') + ' 出る';
      if (!barProbs.has(key)) barProbs.set(key, id);
    }
    if (document.querySelector('.topbar-key.folded')) folded.add(id);
  };
  const gauge = (s) => {
    const avail = s.clientHeight;
    const over = s.scrollHeight - s.clientHeight;
    const overX = s.scrollWidth - s.clientWidth;
    // まとめの層の上下（engine.js の layFit）は、要点の下に収まるときだけ出る札なので、余りには数えない
    const lay = s.querySelector('.ch-lay:not([hidden])');
    if (lay) { lay.hidden = true; s.classList.remove('has-lay'); }
    s.style.bottom = 'auto';
    const natural = s.offsetHeight;
    s.style.bottom = '';
    if (lay) { lay.hidden = false; s.classList.add('has-lay'); }
    return { over, overX, slack: Math.round(avail - natural) };
  };
  for (let i = 0; i < scenes.length; i++) {
    window.__pos = scenes[i].id;
    await show(i);
    const s = scenes[i];
    barCheck(s.id || 'scene' + i);
    const lay = s.querySelector('.ch-lay');
    if (lay) res.lay = !lay.hidden;
    let worst = { ...gauge(s), at: '' };
    const next = s.querySelector('[data-measure="next"]');
    const info = { steps: 0, hasDef: !!(window.oneScreen && window.oneScreen.ctx && window.oneScreen.ctx(i) && (window.oneScreen.ctx(i).def.frame || window.oneScreen.ctx(i).def.setup || window.oneScreen.ctx(i).steps)) };
    if (next && STEPS) {
      const variants = [...s.querySelectorAll('[data-measure="variant"]')];
      const runs = variants.length ? variants : [null];
      for (const v of runs) {
        if (v) { v.click(); await wait(40); }
        for (let k = 0; k < 80; k++) {
          window.__pos = s.id + ' 段階' + (k + 1);
          const g = gauge(s);
          if (g.slack < worst.slack || g.over > worst.over || g.overX > worst.overX) worst = { ...g, at: (v ? v.textContent.trim().slice(0, 14) + ' ' : '') + '段階' + (k + 1) };
          info.steps = k + 1;
          if (next.disabled) break;
          next.click();
          await wait(45);
        }
        const reset = s.querySelector('.st-reset'); if (reset) reset.click();
      }
      if (runs[0]) runs[0].click();
    }
    res.scenes.push({ i, id: s.id || 'scene' + i, tab: s.dataset.tab || '', ...worst, ...info });
  }
  await show(0);
  res.bar = { probs: [...barProbs].map(([p, id]) => p + '（' + id + '）'), folded: [...folded] };
  // 章の一覧の板（章のページ）: 上部バーの題を押して開き、中身が板に収まるか（余りは論理の px）、章の説明が「…」で切れる数、今の章の印、Esc で閉じるか
  const tb = document.querySelector('.topbar [data-toc-btn]');
  if (tb && window.oneScreen && window.oneScreen.toc) {
    tb.click();
    await wait(60);
    const el = window.oneScreen.toc.el(), body = el && el.querySelector('.chp-body'), chl = body && body.querySelector('.chl');
    if (el && !el.hidden && chl && chl.children.length) {
      const stage = document.querySelector('.app').getBoundingClientRect(), pr = el.getBoundingClientRect(), br = body.getBoundingClientRect(), cr = chl.getBoundingClientRect();
      res.toc = {
        over: body.scrollHeight - body.clientHeight,
        slack: Math.round((br.bottom - cr.bottom) / bs - parseFloat(getComputedStyle(body).paddingBottom)),
        out: pr.bottom > stage.bottom + 1 || pr.right > stage.right + 1 || pr.left < stage.left - 1,
        cut: [...el.querySelectorAll('.chl-ch small')].filter((x) => x.scrollWidth > x.clientWidth + 1).length,
        cur: el.querySelectorAll('.chl-ch.is-cur').length
      };
    } else res.toc = { missing: true };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(30);
    res.toc.closed = !window.oneScreen.toc.on && el && el.hidden;
  }
  return res;
})()`;

const MEASURE_PHONE = `(() => {
  const de = document.documentElement;
  const skip = (el) => el.closest('thead, .mbar, .sr, [data-scroll-x], .fig-scroll, .tbl-wrap > *, .topbar');
  const scenes = [...document.querySelectorAll('section.scene')];
  const boxes = scenes.length ? scenes : [document.body];
  const out = [];
  for (const s of boxes) {
    const r = s.getBoundingClientRect();
    for (const el of s.querySelectorAll('*')) {
      if (skip(el)) continue;
      const b = el.getBoundingClientRect();
      if (b.width && (b.right > r.right + 0.5 || b.left < r.left - 0.5)) {
        const cls = typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal) || '';
        out.push((s.id || 'body') + ' ' + el.tagName.toLowerCase() + (cls ? '.' + cls.trim().split(/\\s+/).slice(0, 3).join('.') : '') + ' ' + Math.round(b.left) + '..' + Math.round(b.right));
        if (out.length >= 12) break;
      }
    }
    if (out.length >= 12) break;
  }
  return { fit: de.classList.contains('fit'), hscroll: de.scrollWidth - de.clientWidth, over: out, scenes: scenes.length };
})()`;

/* 縦読み版の移動: URL の末尾（#sN.K か #last）で開いたページが、その場面の上端に着いて、文字の読み込みや図の組み立ての後も
   そこに留まるか（ページの終わりで止まるときは、場面が画面の中から始まればよい）。「続きから」（ytm-last）がその場面・段階か。
   続けて別の場面までスクロールし、「続きから」が画面に最も大きく映る場面（ページの終わりでは最後の場面。engine.js と同じ決め方）に変わるか。目次（oneScreen.home）は「続きから」を残さない */
const LAND = `(async () => {
  const w = (ms) => new Promise((r) => setTimeout(r, ms));
  const sc = [...document.querySelectorAll('section.scene')];
  const m = /^#s(\\d+)(?:\\.(\\d+))?$/.exec(location.hash), i = m ? Number(m[1]) : sc.length - 1, k = m && m[2] ? Number(m[2]) : 1;
  // 章のページの上端の帯（.mband）の下が、場面の着く所
  const band = document.querySelector('.mband'), bh = band && getComputedStyle(band).display !== 'none' ? band.getBoundingClientRect().height : 0;
  const off = () => {
    const top = sc[i].getBoundingClientRect().top - bh, rest = document.documentElement.scrollHeight - innerHeight - scrollY;
    return Math.abs(top) <= 2 || (rest <= 2 && top > 0 && top < innerHeight) ? 0 : Math.round(top);
  };
  let d = off();
  for (let t = 0; t < 30 && d; t++) { await w(100); d = off(); }
  await w(800);
  const os = window.oneScreen;
  const res = { i, k, off: off(), home: !!(os && os.home), chapter: !!(os && os.chapter) };
  // 「続きから」（ytm-last）を残すのは章のページだけ。ほかのページは今の場面（oneScreen.cur）で確かめ、ytm-last を書いていないことも見る
  const stored = () => { const x = JSON.parse(localStorage.getItem('ytm-last') || 'null'); return x && x.path === location.pathname ? x : null; };
  const last = () => res.chapter ? stored() : (os && os.cur ? os.cur : null);
  const l1 = last();
  res.last = l1 ? l1.scene + '.' + (l1.step + 1) : '';
  const j = i === 1 ? 2 : 1;
  sc[j].scrollIntoView({ block: 'start' });
  await w(400);
  let best = -1, most = 0;
  sc.forEach((s, n) => { const r = s.getBoundingClientRect(), h = Math.min(r.bottom, innerHeight) - Math.max(r.top, bh); if (h > most + 0.5) { most = h; best = n; } });
  const lr = sc[sc.length - 1].getBoundingClientRect();
  if (scrollY > 0 && scrollY >= document.documentElement.scrollHeight - innerHeight - 2 && lr.top < innerHeight && lr.bottom > 0) best = sc.length - 1;
  const l2 = last();
  res.best = best;
  res.after = l2 ? l2.scene : -1;
  res.wrote = !res.chapter && !!stored();
  return res;
})()`;

/* 時刻送り: 各場面の各段階で ts を 0.05 秒刻みで 20 秒まで進めて frame を直接呼ぶ。
   章によっては YT.motion.playing を見て、止めているときは決まった姿を描く。両方の分岐を通すため、
   止めたときと、動いているが速さ 0（エンジンの時計は進まず、時刻はここで進める）のときの 2 回回す */
const SWEEP = `(async () => {
  const os = window.__os || window.oneScreen;
  if (!os) return [];
  if (os.motion && os.motion.playing) { const b = document.querySelector('#mo-play'); if (b) b.click(); else os.motion.playing = false; }
  const DT = 0.05, K = 400, out = [];
  for (const play of [false, true]) {
  if (os.motion) { os.motion.playing = play; os.motion.speed = play ? 0 : 1; }
  for (let i = 0; i < os.count; i++) {
    const ctx = os.ctx(i);
    if (!ctx || !ctx.def || !ctx.def.frame) continue;
    os.show(i);
    await new Promise((r) => setTimeout(r, 20));
    const N = ctx.steps ? ctx.steps.length : 1;
    for (let s = 0; s < N; s++) {
      window.__pos = ctx.id + (ctx.steps ? ' 段階' + (s + 1) : '') + ' 時刻送り' + (play ? '（動かして）' : '（止めて）');
      if (ctx.steps) ctx.goStep(s);
      const t0 = ctx.t;
      let k = 1;
      try {
        for (; k <= K; k++) { ctx.ts = k * DT; ctx.t = t0 + k * DT; ctx.def.frame(ctx, ctx.t, DT); }
        ctx.def.frame(ctx, ctx.t, 0);
      } catch (e) {
        out.push(ctx.id + (ctx.steps ? ' 段階' + (s + 1) : '') + ' ' + (k * DT).toFixed(2) + '秒' + (play ? '（動かして）' : '（止めて）') + ': ' + ((e && e.message) || e));
      }
    }
    if (ctx.steps) ctx.goStep(0);
  }
  }
  if (os.motion) { os.motion.playing = false; os.motion.speed = 1; }
  return out;
})()`;

/* 段階の行き来: 順に進めたときの見た目と、別の段階から飛んできたときの見た目を比べる。
   見た目は、表示の有無（hide クラス・display・opacity の指定）と文字だけで要約する（位置は乱数や積算で変わるので比べない） */
const NAV = `(async () => {
  const os = window.__os || window.oneScreen;
  if (!os) return [];
  if (os.motion && os.motion.playing) { const b = document.querySelector('#mo-play'); if (b) b.click(); else os.motion.playing = false; }
  const out = [];
  const hidden = (e, root) => { for (let a = e; a && a !== root; a = a.parentNode) { if (a.classList && a.classList.contains('hide')) return true; const st = a.style; if (st && (st.display === 'none' || st.visibility === 'hidden' || (st.opacity !== '' && Number(st.opacity) < 0.02))) return true; } return false; };
  // 見えている要素だけを順に並べて比べる（隠れた要素は見た目に出ないので数えない）。文字は中身も比べる
  const sum = (ctx) => { const root = ctx.svg; if (!root) return []; return [...root.querySelectorAll('*')].filter((e) => !e.closest('defs') && !hidden(e, root)).map((e) => e.tagName + (e.tagName === 'text' ? '「' + e.textContent.slice(0, 40) + '」' : '') + (e.id ? '#' + e.id : '')); };
  const draw = (ctx, s) => { ctx.goStep(s); ctx.ts = 0; ctx.def.frame && ctx.def.frame(ctx, ctx.t, 0); };
  for (let i = 0; i < os.count; i++) {
    const ctx = os.ctx(i);
    if (!ctx || !ctx.steps || ctx.steps.length < 2) continue;
    os.show(i);
    await new Promise((r) => setTimeout(r, 20));
    const N = ctx.steps.length, seq = [];
    try {
      for (let s = 0; s < N; s++) { draw(ctx, s); seq.push(sum(ctx)); }
      for (let s = 0; s < N; s++) {
        for (const from of [...new Set([N - 1, 0, s + 1, s - 2].filter((f) => f >= 0 && f < N && f !== s && f !== s - 1))]) {
          draw(ctx, from); ctx.ts = 3; ctx.def.frame && ctx.def.frame(ctx, ctx.t + 3, 0.05);
          draw(ctx, s);
          const now = sum(ctx), a = seq[s];
          let q = 0; while (q < a.length && q < now.length && a[q] === now[q]) q++;
          if (q === a.length && q === now.length) continue;
          const what = a.length !== now.length ? '見えている要素 ' + a.length + ' 個 → ' + now.length + ' 個' : '見えている要素が違う';
          out.push(ctx.id + ' 段階' + (s + 1) + '（段階' + (from + 1) + 'から）: ' + what + '。最初の違い: ' + (a[q] || '（無い）') + ' → ' + (now[q] || '（無い）'));
        }
      }
    } catch (e) { out.push(ctx.id + ': 比べる途中で例外 ' + ((e && e.message) || e)); }
    ctx.goStep(0);
  }
  return out;
})()`;

/* 文字の重なり（--overlap）: 各場面の各段階で ts を 0.05 秒刻みに 15 秒まで進めて frame を呼び、0.25 秒ごとに
   見えている文字の枠を測る。拾うのは、止まっている（前の測定から動いていない、または段階の始め）文字どうしの重なりのうち
     ・どちらかが段階のどこかで動く文字（動く札が、最初の位置か止まる位置でほかの文字を隠す）
     ・どちらも動かない文字で、下の文字が上に描いた物に全部は隠されていないもの（文字に文字が重なって読めない）
   と、止まっている「動く四角」（塗りのある rect。札の下地など）が、それより下に描いた文字の 25% 以上を覆うもの、
   図（svg）の外へ 2px より出た文字。通り過ぎる途中の重なりは拾わない。
   止まって見える時刻を拾うのは、動きを止めた人と動きを減らす設定の人には、段階の始めの見た目がそのまま残るため。
   止めたとき（章によっては決まった姿を描く）と、動いているが速さ 0 のとき（時刻はここで進める）の 2 回調べる */
const OVERLAP = `(async () => {
  const os = window.__os || window.oneScreen;
  if (!os) return [];
  if (os.motion && os.motion.playing) { const b = document.querySelector('#mo-play'); if (b) b.click(); else os.motion.playing = false; }
  const off = (a) => { const st = a.style; if (st && (st.display === 'none' || st.visibility === 'hidden' || (st.opacity !== '' && Number(st.opacity) < 0.02))) return true; if (!a.getAttribute) return false; const o = a.getAttribute('opacity'); return a.getAttribute('display') === 'none' || a.getAttribute('visibility') === 'hidden' || (o !== null && Number(o) < 0.02); };
  const hidden = (e, root) => { for (let a = e; a && a !== root; a = a.parentNode) { if ((a.classList && a.classList.contains('hide')) || off(a)) return true; } return false; };
  const name = (e) => '「' + e.textContent.trim().slice(0, 22) + '」';
  const same = (r, q) => q && Math.abs(r.left - q.left) < 0.5 && Math.abs(r.top - q.top) < 0.5 && Math.abs(r.width - q.width) < 0.5;
  // 下の文字 L が、上に描いた物に全部隠されているか（枠の中の 5 点で一番上の要素を見る）
  const covered = (L) => { const r = L.getBoundingClientRect(); return [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]].every(([fx, fy]) => { const el = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); return el && el !== L && !L.contains(el); }); };
  const out = [], seen = new Set();
  const DT = 0.05, K = 300, EVERY = 5;
  for (const play of [true, false]) {
  if (os.motion) { os.motion.playing = play; os.motion.speed = play ? 0 : 1; }
  for (let i = 0; i < os.count && out.length < 80; i++) {
    const ctx = os.ctx(i);
    if (!ctx || !ctx.svg) continue;
    os.show(i);
    await new Promise((r) => setTimeout(r, 30));
    const N = ctx.steps ? ctx.steps.length : 1;
    try {
      for (let s = 0; s < N; s++) {
        if (ctx.steps) ctx.goStep(s);
        const t0 = ctx.t, KK = ctx.def && ctx.def.frame ? K : 0;
        const first = new Map(), moved = new Set(), prev = new Map(), found = [];
        const firstR = new Map(), movedR = new Set(), prevR = new Map();
        for (let k = 0; k <= KK; k++) {
          if (k > 0) { ctx.ts = k * DT; ctx.t = t0 + k * DT; ctx.def.frame(ctx, ctx.t, DT); }
          if (k % EVERY) continue;
          // 図の外かどうかは viewBox の枠で見る（svg 要素の枠は viewBox より広いことがあり、外へ出た文字を見落とす）
          let fr = ctx.svg.getBoundingClientRect();
          const vb = ctx.svg.viewBox && ctx.svg.viewBox.baseVal, m = ctx.svg.getScreenCTM();
          if (vb && vb.width && m) { const p0 = new DOMPoint(vb.x, vb.y).matrixTransform(m), p1 = new DOMPoint(vb.x + vb.width, vb.y + vb.height).matrixTransform(m); fr = { left: Math.min(p0.x, p1.x), top: Math.min(p0.y, p1.y), right: Math.max(p0.x, p1.x), bottom: Math.max(p0.y, p1.y) }; }
          const bx = [...ctx.svg.querySelectorAll('text')].filter((e) => e.textContent.trim() && !hidden(e, ctx.svg) && !e.closest('.drill-badge')).map((e) => ({ e, r: e.getBoundingClientRect() })).filter((b) => b.r.width > 0.5 && b.r.height > 0.5);
          // 掘り下げの印の札（x の枠と ↓。いつも図の一番上に描く）が、止まっている文字を隠していないか・札どうしが重なっていないか
          const bd = [...ctx.svg.querySelectorAll('.drill-badge')].filter((g) => g.style.display !== 'none').map((g) => ({ g, r: g.getBoundingClientRect() })).filter((b) => b.r.width > 2);
          for (let a = 0; a < bd.length; a++) {
            const R = bd[a].r;
            for (const T of bx) {
              if (k > 0 && !same(T.r, prev.get(T.e))) continue;
              const w = Math.min(T.r.right, R.right) - Math.max(T.r.left, R.left), h = Math.min(T.r.bottom, R.bottom) - Math.max(T.r.top, R.top);
              // 長い札の端の 1 文字だけを隠すこともあるので、面積の 1 割に届かなくても、幅 4px 以上で文字の高さの 3 割以上を覆えば拾う
              if (w > 3 && h > 3 && (w * h >= 0.1 * T.r.width * T.r.height || h >= 0.3 * T.r.height)) found.push({ k, a: T.e, badge: true });
            }
            for (let b = a + 1; b < bd.length; b++) {
              const Q = bd[b].r, w = Math.min(Q.right, R.right) - Math.max(Q.left, R.left), h = Math.min(Q.bottom, R.bottom) - Math.max(Q.top, R.top);
              if (w > 1 && h > 1) found.push({ k, a: bd[a].g, b: bd[b].g, badges: true });
            }
          }
          bx.forEach((b) => { const f = first.get(b.e); if (!f) first.set(b.e, b.r); else if (!same(b.r, f)) moved.add(b.e); });
          const still = (b) => k === 0 || same(b.r, prev.get(b.e));
          for (let a = 0; a < bx.length; a++) {
            const A = bx[a].r;
            const ox = Math.max(fr.left - A.left, A.right - fr.right), oy = Math.max(fr.top - A.top, A.bottom - fr.bottom);
            if ((ox > 2 || oy > 2) && still(bx[a])) found.push({ k, out: Math.round(Math.max(ox, oy)), a: bx[a].e });
            for (let b = a + 1; b < bx.length; b++) {
              const B = bx[b].r;
              const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
              const row = bx[a].e.closest('[data-mrow]'), lim = row && row === bx[b].e.closest('[data-mrow]') ? 0.4 : 0.15;   // 式（algo-math.js）の同じ行で隣り合う字は、斜体の張り出しで枠が触れる
              if (w <= 1 || h <= 1 || w * h < lim * Math.min(A.width * A.height, B.width * B.height)) continue;
              if (!still(bx[a]) || !still(bx[b])) continue;
              // 文書の順で後の要素が上に描かれる
              const lowA = !!(bx[a].e.compareDocumentPosition(bx[b].e) & Node.DOCUMENT_POSITION_FOLLOWING);
              found.push({ k, a: bx[a].e, b: bx[b].e, cov: covered(lowA ? bx[a].e : bx[b].e) });
            }
          }
          // 塗りのある四角（札の下地など）。動く四角が止まっている所で、下に描いた文字を隠していないか
          const rs = [...ctx.svg.querySelectorAll('rect')].filter((e) => / f-(?!none)/.test(' ' + (e.getAttribute('class') || '')) && !hidden(e, ctx.svg)).map((e) => ({ e, r: e.getBoundingClientRect() })).filter((b) => b.r.width > 2 && b.r.height > 2);
          rs.forEach((b) => { const f = firstR.get(b.e); if (!f) firstR.set(b.e, b.r); else if (!same(b.r, f)) movedR.add(b.e); });
          for (const R of rs) {
            if (!(k === 0 || same(R.r, prevR.get(R.e)))) continue;
            for (const T of bx) {
              if (!still(T) || R.e.parentNode.contains(T.e)) continue;
              const A = T.r, B = R.r;
              const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
              if (w <= 1 || h <= 1 || w * h < 0.25 * A.width * A.height) continue;
              if (!(T.e.compareDocumentPosition(R.e) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;   // 四角が文字より下なら隠さない
              found.push({ k, a: T.e, rect: R.e });
            }
          }
          rs.forEach((b) => prevR.set(b.e, b.r));
          bx.forEach((b) => prev.set(b.e, b.r));
        }
        const where = (k) => ctx.id + (ctx.steps ? ' 段階' + (s + 1) : '') + (play ? ' ' + (k * DT).toFixed(2) + '秒' : '（止めたとき）');
        for (const f of found) {
          const key = ctx.id + s + '|' + f.a.textContent + '|' + (f.b ? f.b.textContent : 'out');   // 動かして見つけたものは、止めたときにもう一度は出さない
          if (seen.has(key)) continue;
          if (f.out) { seen.add(key); out.push(where(f.k) + ': ' + name(f.a) + 'が図の外へ ' + f.out + 'px'); continue; }
          const lab = (g) => '「' + ((g.getAttribute('aria-label') || '').replace(/^掘り下げ：/, '').slice(0, 24)) + '」';
          if (f.badge) { const bk = ctx.id + s + '|' + f.a.textContent + '|badge'; if (seen.has(bk)) continue; seen.add(bk); out.push(where(f.k) + ': 掘り下げの印の札が' + name(f.a) + 'を隠す（at で札を空いた所へ）'); continue; }
          if (f.badges) { const bk = ctx.id + s + '|badges|' + lab(f.a) + lab(f.b); if (seen.has(bk)) continue; seen.add(bk); out.push(where(f.k) + ': 掘り下げの印の札どうしが重なる ' + lab(f.a) + '・' + lab(f.b)); continue; }
          if (f.rect) {
            if (!movedR.has(f.rect)) continue;   // 動かない板が覆うのは図の作り
            const lt = f.rect.parentNode.querySelector('text');
            const rkey = ctx.id + s + '|' + f.a.textContent + '|rect|' + (lt ? lt.textContent : '');
            if (seen.has(rkey)) continue;
            seen.add(rkey);
            out.push(where(f.k) + ': ' + name(f.a) + 'が' + (lt && lt.textContent.trim() ? name(lt) + 'の' : '動く') + '札の四角に隠れる' + (f.k === 0 ? '（最初の位置）' : '（止まる位置）'));
            continue;
          }
          const mv = moved.has(f.a) || moved.has(f.b);
          if (!mv && f.cov) continue;   // 動かない板が下の文字を覆っている（図の作り）
          seen.add(key);
          out.push(where(f.k) + ': ' + name(f.a) + 'と' + name(f.b) + (mv ? (f.k === 0 ? '（動く札の最初の位置）' : '（動く札の止まる位置）') : '（動かない文字どうし）'));
        }
      }
    } catch (e) { out.push(ctx.id + ': 調べる途中で例外 ' + ((e && e.message) || e)); }
    if (ctx.steps) ctx.goStep(0);
  }
  }
  if (os.motion) { os.motion.playing = false; os.motion.speed = 1; }
  return out;
})()`;

/* 掘り下げ（--drill）: ページの中に置く手伝い。list で全場面・全段階の印を集め（出るはずの札が出ているかも見る）、
   open で印を 1 つ開いて板の準備を待ち、measure で板の中のはみ出しと iframe の中の JS のエラーを測る */
const DRILL_HELP = `(() => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const os = window.oneScreen;
  const D = window.__drill = {};
  const fitp = () => document.documentElement.classList.contains('fit');
  D.list = async () => {
    const out = [], seen = new Set(), probs = [];
    if (!os || !os.drill) return { out, probs };
    const secs = [...document.querySelectorAll('section.scene')];
    for (let i = 0; i < os.count; i++) {
      os.show(i); await wait(60);
      if (!fitp() && secs[i]) { secs[i].scrollIntoView({ block: 'start' }); await wait(200); }   // 縦読み版は画面に入った場面から組み立てる
      const c = os.ctx(i); if (!c) continue;
      const N = c.steps ? c.steps.length : 1;
      for (let s = 0; s < N; s++) {
        if (c.steps) { c.goStep(s); await wait(20); }
        for (const m of os.drill.marks(i)) {
          const vis = !m.steps || m.steps.indexOf(s + 1) >= 0;
          if (vis && !m.shown) probs.push(c.id + ' 段階' + (s + 1) + ' 印「' + (m.label || m.to || m.part) + '」の札が出ない（要素の位置を測れない。at で書く）');
          if (vis && !seen.has(m.id)) { seen.add(m.id); out.push({ i, s, id: m.id, sid: c.id, label: m.label, to: m.to, part: m.part, step: m.step }); }
        }
      }
      if (c.steps) c.goStep(0);
    }
    return { out, probs };
  };
  const ready = async () => {
    let st = [];
    for (let k = 0; k < 80; k++) { st = os.drill.stack(); if (st.length && st[st.length - 1].ready) break; await wait(100); }
    const top = st[st.length - 1];
    if (!top) return '板が開かない';
    if (!top.ready) return '板の準備ができない（' + (top.part ? '部品 ' + top.part + ' を読めない' : '埋め込みから段階の通知が来ない') + '）';
    await wait(350);
    return '';
  };
  D.open = async (i, s, id) => {
    os.drill.close(0);
    os.show(i); await wait(40);
    const c = os.ctx(i); if (c && c.steps) { c.goStep(s); await wait(30); }
    if (!os.drill.open(id)) return { err: '印が見つからない' };
    const e = await ready();
    return e ? { err: e } : D.measure();
  };
  D.partMarks = () => { const c = os.drill.top(); return c ? (c.marks || []).map((m) => ({ id: m.id, label: m.o.label || '', to: m.o.to || null, part: m.o.part || null, steps: m.o.steps || null })) : []; };
  D.openInPart = async (id, steps) => {
    const c = os.drill.top(); if (!c) return { err: '部品の板が無い' };
    if (steps && steps.length && c.steps) { c.goStep(steps[0] - 1); await wait(30); }
    if (!os.drill.open(id)) return { err: '印が見つからない' };
    const e = await ready();
    const r = e ? { err: e } : D.measure();
    os.drill.close(1);
    return r;
  };
  D.measure = async () => {
    const p = os.drill.panel(), r = { kind: '', over: [], errs: [], note: '' };
    if (!p) return { err: '板が無い' };
    const body = p.querySelector('.dp-body'), f = os.drill.frame();
    const pr = p.getBoundingClientRect();
    if (pr.width < 50 || pr.height < 50) r.over.push('板が小さい ' + Math.round(pr.width) + 'x' + Math.round(pr.height));
    if (f) {
      r.kind = 'frame';
      try {
        const d = f.contentDocument, w = f.contentWindow, ifit = d.documentElement.classList.contains('fit');
        r.note = (ifit ? '1画面版 倍率 ' + Number(getComputedStyle(d.documentElement).getPropertyValue('--s')).toFixed(3) : '縦読み版');
        const sc = d.querySelector('section.scene.on'), c = w.oneScreen && w.oneScreen.ctx([...d.querySelectorAll('section.scene')].indexOf(sc));
        const N = c && c.steps ? c.steps.length : 1, s0 = c && c.steps ? c.step : 0;
        for (let k = 0; k < N; k++) {
          if (c && c.steps) { c.goStep(k); await wait(30); }
          if (ifit) { const oy = sc.scrollHeight - sc.clientHeight, ox = sc.scrollWidth - sc.clientWidth; if (oy > 0 || ox > 0) r.over.push('埋め込みの場面 段階' + (k + 1) + (oy > 0 ? ' 縦' + oy + 'px' : '') + (ox > 0 ? ' 横' + ox + 'px' : '')); }
          else { const hx = d.documentElement.scrollWidth - d.documentElement.clientWidth; if (hx > 0) r.over.push('埋め込み 段階' + (k + 1) + ' 横スクロール ' + hx + 'px'); }
        }
        if (c && c.steps) { c.goStep(s0); await wait(30); }
        (w.__errs || []).forEach((e) => r.errs.push('iframe ' + e.pos + ': [' + e.kind + '] ' + e.msg));
      } catch (e) { r.errs.push('iframe を測れない: ' + e.message); }
    } else {
      r.kind = 'part';
      const c = os.drill.top(), N = c && c.steps ? c.steps.length : 1, s0 = c ? c.step : 0;
      for (let k = 0; k < N; k++) {
        if (c && c.steps) { c.goStep(k); await wait(20); }
        if (fitp()) {
          const oy = body.scrollHeight - body.clientHeight, ox = body.scrollWidth - body.clientWidth;
          if (oy > 0 || ox > 0) r.over.push('部品の板 段階' + (k + 1) + (oy > 0 ? ' 縦' + oy + 'px' : '') + (ox > 0 ? ' 横' + ox + 'px' : ''));
          const L = p.querySelector('.dp-left'), bb = body.getBoundingClientRect();
          if (L && L.getBoundingClientRect().bottom > bb.bottom + 1) r.over.push('部品の説明の列 段階' + (k + 1) + ' が板の下へ ' + Math.round(L.getBoundingClientRect().bottom - bb.bottom) + 'px');
        } else {
          for (const e of body.querySelectorAll('*')) { if (e.closest('.fig-scroll')) continue; const b = e.getBoundingClientRect(); if (b.width && b.right > pr.right + 0.5) { r.over.push('部品の板 段階' + (k + 1) + ' 横にはみ出す ' + e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]); break; } }
        }
      }
      if (c && c.steps) c.goStep(s0);
    }
    if (!fitp()) { const vr = [window.innerWidth, window.innerHeight]; if (Math.abs(pr.width - vr[0]) > 2 || Math.abs(pr.height - vr[1]) > 2) r.over.push('縦読み版の板が画面を覆わない ' + Math.round(pr.width) + 'x' + Math.round(pr.height)); }
    return r;
  };
  D.close = () => { os.drill.close(0); return 1; };
  return 1;
})()`;

/* 未定義のクラス: 図の要素に付いた f-/s-/t-/w… の語のうち、読み込んだ CSS のどこにも無いもの */
const CLASSES = `(() => {
  const known = new Set();
  const walk = (rs) => { for (const r of rs) { if (r.selectorText) (r.selectorText.match(/\\.[A-Za-z][\\w-]*/g) || []).forEach((c) => known.add(c.slice(1))); if (r.cssRules) walk(r.cssRules); } };
  for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; } walk(rs); }
  const vocab = /^(f|s|t)-[\\w-]+$|^w\\d+$|^dash\\d?$|^round$|^glow$|^code-sm$/;
  const miss = {};
  document.querySelectorAll('svg *').forEach((e) => { const c = e.getAttribute('class'); if (!c) return; c.split(/\\s+/).forEach((t) => { if (t && vocab.test(t) && !known.has(t)) miss[t] = (miss[t] || 0) + 1; }); });
  return miss;
})()`;

/* --base のとき、同じサイトのリンクの行き先を配信先に問い合わせる。転送は追わない。URL ごとに 1 回 */
const remoteCache = new Map();
function remote(u) {
  if (!remoteCache.has(u)) {
    remoteCache.set(u, fetch(u, { redirect: 'manual' }).then(
      async (r) => ({ status: r.status, to: r.headers.get('location'), text: r.status === 200 ? await r.text() : '' }),
      (e) => ({ status: 0, to: null, text: '', err: e.message })));
  }
  return remoteCache.get(u);
}

/* ---------- 1ページを測る ---------- */
async function checkPage(cdp, sid, base, page, report) {
  const url = base + page.replace(/\\/g, '/');
  const netErrors = [];
  const methods = new Map();   // HEAD の 404（目次ページの存在確認）は数えない
  const onEvent = (msg) => {
    if (msg.sessionId !== sid) return;
    if (msg.method === 'Network.requestWillBeSent') methods.set(msg.params.requestId, msg.params.request.method);
    if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400 && !/favicon/.test(msg.params.response.url) && methods.get(msg.params.requestId) !== 'HEAD') netErrors.push(msg.params.response.status + ' ' + msg.params.response.url.replace(base, ''));
    if (msg.method === 'Network.loadingFailed' && !msg.params.canceled) netErrors.push('失敗 ' + (msg.params.errorText || '') + ' ' + (msg.params.type || ''));
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      const text = (d.exception && d.exception.description) || d.text || '';
      netErrors.push('例外(読み込み時) ' + text.split('\n')[0].slice(0, 200) + (d.url ? ' @' + d.url.split('/').pop() + ':' + d.lineNumber : ''));
    }
  };
  cdp.on(onEvent);
  const ev = (expr, awaitP = false) => cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: awaitP, returnByValue: true }, sid).then((r) => {
    if (r.exceptionDetails) throw new Error('計測スクリプトのエラー: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  });
  // hash（'#s3.2' など）を付けて開くときは、同じ文書の中の移動にならないよう、いったん about:blank を開く
  const load = async (w, h, mobile, hash) => {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile: !!mobile }, sid);
    if (hash) { await cdp.send('Page.navigate', { url: 'about:blank' }, sid); await new Promise((r) => setTimeout(r, 150)); }
    const loaded = new Promise((resolve) => {
      const h2 = (msg) => { if (msg.sessionId === sid && msg.method === 'Page.loadEventFired') { resolve(); } };
      cdp.on(h2);
      setTimeout(resolve, 8000);
    });
    await cdp.send('Page.navigate', { url: url + (hash || '') }, sid);
    await loaded;
    await ev('document.fonts.ready.then(() => true)', true).catch(() => {});
    await new Promise((r) => setTimeout(r, 350));
  };

  const lines = [];
  let bad = false;
  const allErrs = [];
  for (const [w, h] of DESKTOP) {
    await load(w, h, false);
    if (opt.base && w === DESKTOP[0][0]) {
      // 比べるのは、サーバーが返した文書の URL（転送の後の URL）。location.href はページの JS が history.replaceState で変える
      // （assets/kokemusu.js が ?kokemusu= を外す）
      const here = await ev("performance.getEntriesByType('navigation')[0].name");
      if (here.split('#')[0] !== url.split('#')[0]) { bad = true; lines.push('  転送された: ' + url.replace(base, '') + ' → ' + here.replace(base, '')); }
    }
    const r = await ev(MEASURE_DESKTOP.replace('STEPS', opt.steps ? 'true' : 'false'), true);
    const errs = await ev('window.__errs');
    errs.forEach((e) => allErrs.push(w + 'x' + h + ' ' + e.pos + ': [' + e.kind + '] ' + e.msg));
    if (r.plain) {
      const over = r.over > 0 || r.overX > 0;
      if (over) bad = true;
      lines.push(`  ${w}x${h}  場面なしのページ: ` + (over ? `はみ出し 縦${r.over}px 横${r.overX}px` : 'はみ出しなし'));
      continue;
    }
    if (!r.fit) { lines.push(`  ${w}x${h}  1画面版になっていない（html に .fit が付いていない）`); bad = true; continue; }
    const overs = r.scenes.filter((x) => x.over > 0 || x.overX > 0);
    if (overs.length) bad = true;
    const tight = r.scenes.reduce((a, x) => (x.slack < a.slack ? x : a), r.scenes[0]);
    lines.push(`  ${w}x${h}  拡大率 ${Number(r.s).toFixed(3)}  舞台 ${Math.round(parseFloat(r.W))}x${Math.round(parseFloat(r.H))}  ` +
      (overs.length ? 'はみ出し: ' + overs.map((x) => `${x.id} 縦${x.over}px${x.overX > 0 ? ' 横' + x.overX + 'px' : ''}${x.at ? '（' + x.at + '）' : ''}`).join('、') : 'はみ出しなし') +
      `  ／ 最も余裕のない場面: ${tight.id}（余り ${tight.slack}px${tight.at ? '、' + tight.at : ''}）` +
      (r.lay === undefined ? '' : `  ／ まとめの層の上下: ${r.lay ? '出す' : '収まらないので出さない'}`));
    if (r.bar && r.bar.probs.length) { bad = true; lines.push(`  ${w}x${h}  上部バーのはみ出し: ` + r.bar.probs.join('、')); }
    if (r.bar && r.bar.folded.length) lines.push(`  ${w}x${h}  注記: 上部バーの凡例を隠した（幅が足りない。${r.bar.folded.length === r.scenes.length ? '全場面' : r.bar.folded.join('・')}）`);
    if (r.toc) {
      const t = r.toc, probs = [];
      if (t.missing) probs.push('題を押しても開かない');
      else {
        if (t.over > 0 || t.slack < 0) probs.push('中身が板からはみ出す（縦 ' + Math.max(t.over, -t.slack) + 'px）');
        if (t.out) probs.push('板が舞台からはみ出す');
        if (t.cur !== 1) probs.push('今の章の印が ' + t.cur + ' 個');
      }
      if (!t.closed) probs.push('Esc で閉じない');
      if (probs.length) { bad = true; lines.push(`  ${w}x${h}  章の一覧の板: ` + probs.join('、')); }
      else lines.push(`  ${w}x${h}  章の一覧の板: 収まる（余り ${t.slack}px、説明が「…」で切れる章 ${t.cut} 個）`);
    }
    if (w === DESKTOP[0][0]) {
      lines.push('  場面: ' + r.scenes.map((x) => `${x.id}${x.tab ? '「' + x.tab + '」' : ''}${x.steps ? ' 段階' + x.steps : ''}${x.hasDef ? '' : '（動き無し）'}`).join('  '));
    }
  }
  // リンク: 同じサイトの .html が在るか、#id の行き先が在るか。まだ作っていない章（chapters/NN-*.html）へのリンクは切れとして数えず、件数だけ出す
  const hrefs = await ev('[...new Set([...document.querySelectorAll("a[href]")].map((a) => new URL(a.getAttribute("href"), document.baseURI).href))]');   // SVG の <a> は href が文字列でない
  const broken = [], todo = [];
  for (const h of hrefs) {
    if (!h.startsWith(base)) continue;
    const u = new URL(h);
    let rel, self, text;
    if (opt.base) {
      rel = decodeURIComponent(u.pathname.slice(new URL(base).pathname.length));
      const r = await remote(u.origin + u.pathname);
      if (r.status !== 200) {
        if (r.status === 404 && /^chapters\/\d\d-[a-z0-9-]+\.html$/.test(rel)) todo.push(rel + u.hash);
        else broken.push(rel + u.hash + '（' + (r.status || r.err) + (r.to ? ' → ' + r.to : '') + '）');
        continue;
      }
      self = u.pathname === new URL(url).pathname;
      text = () => r.text;
    } else {
      let file = path.join(ROOT, decodeURIComponent(u.pathname));
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      rel = path.relative(ROOT, file);
      if (!fs.existsSync(file)) { (/^chapters\/\d\d-[a-z0-9-]+\.html$/.test(rel) ? todo : broken).push(rel + u.hash); continue; }
      self = file === path.join(ROOT, pageFile(page));
      text = () => fs.readFileSync(file, 'utf8');
    }
    if (u.hash.length > 1) {
      const id = decodeURIComponent(u.hash.slice(1)).replace(/^(s\d+)\.\d+$/, '$1');   // #s4.2（場面4 の段階2）は場面の id で確かめる
      const found = self ? await ev('!!document.getElementById(' + JSON.stringify(id) + ')') : text().includes('id="' + id + '"');
      if (!found) broken.push(rel + u.hash + '（行き先の id が無い）');
    }
  }
  if (broken.length) { bad = true; lines.push('  リンク切れ ' + broken.length + '件: ' + broken.join(' ／ ')); }
  else lines.push('  リンク切れ: なし' + (todo.length ? '（まだ無い章へのリンク ' + todo.length + '件: ' + todo.sort().map((x) => x.replace(/^chapters\//, '')).join(' ') + '）' : ''));
  // 時刻送り（例外は JS のエラーとして数える）と、段階の行き来（--nav のとき。注意だけ）
  if (opt.steps) {
    const sw = await ev(SWEEP, true);
    sw.forEach((e) => allErrs.push('sweep 時刻送り ' + e));
    lines.push('  時刻送り（各段階 20 秒）: ' + (sw.length ? '例外 ' + sw.length + '件' : '例外なし'));
    // 時刻送りで全場面・全段階を通した後なので、段階の途中で作られる要素も数えられる
    const miss = Object.entries(await ev(CLASSES));
    if (miss.length) bad = true;
    lines.push('  未定義のクラス: ' + (miss.length ? miss.map(([k, n]) => k + '（' + n + '）').join(' ') + ' — base.css にも章の style にも無い' : 'なし'));
    (await ev('window.__errs')).forEach((e) => allErrs.push('sweep ' + e.pos + ': [' + e.kind + '] ' + e.msg));   // onStep などがエンジン経由で出した console.error
    if (opt.nav) {
      // 基準（初めて順に進めたときの見た目）を取るため、読み込み直してから比べる
      await load(DESKTOP[0][0], DESKTOP[0][1], false);
      const nv = await ev(NAV, true);
      lines.push('  段階の行き来: ' + (nv.length ? '注意 ' + nv.length + '件（順に進めたときと見た目が違う）' : '違いなし'));
      nv.slice(0, 12).forEach((e) => lines.push('    - ' + e));
      (await ev('window.__errs')).forEach((e) => allErrs.push('nav ' + e.pos + ': [' + e.kind + '] ' + e.msg));
    }
    if (opt.overlap) {
      await load(DESKTOP[0][0], DESKTOP[0][1], false);
      const ov = await ev(OVERLAP, true);
      lines.push('  文字の重なり（各段階 15 秒）: ' + (ov.length ? '注意 ' + ov.length + '件（写真か tools/shot.mjs で確かめる）' : 'なし'));
      ov.slice(0, 40).forEach((e) => lines.push('    - ' + e));
      (await ev('window.__errs')).forEach((e) => allErrs.push('overlap ' + e.pos + ': [' + e.kind + '] ' + e.msg));
    }
  }
  // 掘り下げ（--drill）: 印を 1 つずつ開いて板を調べる。部品は時刻送り・段階の行き来・文字の重なりも
  if (opt.drill) {
    const stem = pageStem(page);
    const fmt = (o) => (o.sid ? o.sid + ' 段階' + (o.s + 1) + ' ' : '') + '印「' + (o.label || '') + '」→ ' + (o.part ? '部品 ' + o.part + (o.step ? ' 段階' + o.step : '') : o.to);
    const partDone = new Set();
    let opened = 0, kinds = { part: 0, frame: 0 }, none = false;
    const sizes = [...DESKTOP.map(([w, h]) => [w, h, false]), ...(opt.phone ? [[PHONE[0], PHONE[1], true]] : [])];
    for (const [w, h, mobile] of sizes) {
      await load(w, h, mobile);
      await ev(DRILL_HELP);
      const { out: marks, probs } = await ev('window.__drill.list()', true);
      if (w === DESKTOP[0][0] && !mobile) {
        probs.forEach((x) => { bad = true; lines.push('  掘り下げ: ' + x); });
        if (!marks.length) { lines.push('  掘り下げ: 印なし'); none = true; break; }
      }
      for (const m of marks) {
        const r = await ev(`window.__drill.open(${m.i}, ${m.s}, ${JSON.stringify(m.id)})`, true);
        const tag = (mobile ? w + 'x' + h + ' ' : w + 'x' + h + ' ') + fmt(m);
        if (r.err) { bad = true; lines.push('  掘り下げ ✗ ' + tag + ': ' + r.err); continue; }
        if (w === DESKTOP[0][0] && !mobile) { opened++; kinds[r.kind]++; }
        if (r.over.length) { bad = true; lines.push('  掘り下げ ✗ ' + tag + ': はみ出し ' + r.over.join('、')); }
        r.errs.forEach((e) => allErrs.push('drill ' + e));
        if (opt.shots && (w === DESKTOP[0][0] || mobile)) {
          fs.mkdirSync(opt.shots, { recursive: true });
          const sh = await cdp.send('Page.captureScreenshot', { format: 'png' }, sid);
          fs.writeFileSync(path.join(opt.shots, `${stem}-drill${mobile ? '-phone' : ''}${opt.dark ? '-dark' : ''}-${m.sid}-step${m.s + 1}-${m.id}-${m.part || m.to.replace(/\.html.*$/, '')}.png`), Buffer.from(sh.data, 'base64'));
        }
        // 部品の板: 部品の中の印も開く。部品ごとに 1 回、時刻送り・段階の行き来・文字の重なりを通し、全段階を撮る
        if (r.kind === 'part' && !mobile && w === DESKTOP[0][0] && !partDone.has(m.part)) {
          partDone.add(m.part);
          for (const pm of await ev('window.__drill.partMarks()')) {
            const r2 = await ev(`window.__drill.openInPart(${JSON.stringify(pm.id)}, ${JSON.stringify(pm.steps)})`, true);
            const t2 = '部品 ' + m.part + ' の印「' + pm.label + '」→ ' + (pm.part ? '部品 ' + pm.part : pm.to);
            if (r2.err) { bad = true; lines.push('  掘り下げ ✗ ' + t2 + ': ' + r2.err); }
            else { if (r2.over.length) { bad = true; lines.push('  掘り下げ ✗ ' + t2 + ': はみ出し ' + r2.over.join('、')); } r2.errs.forEach((e) => allErrs.push('drill ' + e)); }
          }
          await ev('window.__os = { count: 1, ctx: () => oneScreen.drill.top(), show: () => {}, motion: oneScreen.motion }; 1');
          const sw = await ev(SWEEP, true);
          sw.forEach((e) => allErrs.push('部品 ' + m.part + ' 時刻送り ' + e));
          const nv = await ev(NAV, true);
          const ov = await ev(OVERLAP, true);
          await ev('window.__os = null; 1');
          lines.push('  部品 ' + m.part + ': 時刻送り ' + (sw.length ? '例外 ' + sw.length + '件' : '例外なし') + ' ／ 段階の行き来 ' + (nv.length ? '注意 ' + nv.length + '件' : '違いなし') + ' ／ 文字の重なり ' + (ov.length ? '注意 ' + ov.length + '件' : 'なし'));
          nv.concat(ov).slice(0, 20).forEach((e) => lines.push('    - ' + e));
          if (opt.shots) {
            const N = await ev('(() => { const c = oneScreen.drill.top(); return c && c.steps ? c.steps.length : 1; })()');
            for (let k = 0; k < N; k++) {
              await ev(`(() => { const c = oneScreen.drill.top(); oneScreen.motion.playing = false; c.goStep(${k}); return 1; })()`);
              await new Promise((r2) => setTimeout(r2, 400));
              const sh = await cdp.send('Page.captureScreenshot', { format: 'png' }, sid);
              fs.writeFileSync(path.join(opt.shots, `part-${m.part}${opt.dark ? '-dark' : ''}-step${k + 1}.png`), Buffer.from(sh.data, 'base64'));
            }
          }
        }
        await ev('window.__drill.close()');
      }
    }
    if (!none) lines.push(`  掘り下げ: 印 ${opened} 個を開いた（部品 ${kinds.part}・章の埋め込み ${kinds.frame}）、${sizes.length} つの大きさで`);
    (await ev('window.__errs')).forEach((e) => allErrs.push('drill ' + e.pos + ': [' + e.kind + '] ' + e.msg));
  }
  // 写真（1920x880 の各場面）
  if (opt.shots) {
    fs.mkdirSync(opt.shots, { recursive: true });
    await load(DESKTOP[0][0], DESKTOP[0][1], false);
    const count = await ev('document.querySelectorAll("section.scene").length');
    const stem = pageStem(page);
    for (let i = 0; i < Math.max(1, count); i++) {
      if (count) { await ev(`(() => { const t = document.querySelector('.tabs [data-go="${i}"]'); if (t) t.click(); else if (window.oneScreen) window.oneScreen.show(${i}); return 1; })()`); await new Promise((r) => setTimeout(r, 700)); }
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, sid);
      fs.writeFileSync(path.join(opt.shots, `${stem}-desktop${opt.dark ? '-dark' : ''}-s${i}.png`), Buffer.from(shot.data, 'base64'));
      if (opt.allSteps) {
        for (let k = 2; k <= 40; k++) {
          const more = await ev(`(() => { const s = document.querySelectorAll('section.scene')[${i}]; const b = s && s.querySelector('[data-measure="next"]'); if (!b || b.disabled) return false; b.click(); return true; })()`);
          if (!more) break;
          await new Promise((r) => setTimeout(r, 700));
          const sh = await cdp.send('Page.captureScreenshot', { format: 'png' }, sid);
          fs.writeFileSync(path.join(opt.shots, `${stem}-desktop${opt.dark ? '-dark' : ''}-s${i}-step${k}.png`), Buffer.from(sh.data, 'base64'));
        }
      }
    }
  }
  // 縦読み版
  if (opt.phone) {
    await load(PHONE[0], PHONE[1], true);
    // 縦読み版は画面に入った場面から図を組み立てるので、全場面を一度スクロールして通す
    await ev(`(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)); for (const s of document.querySelectorAll('section.scene')) { s.scrollIntoView({ block: 'start' }); await w(120); } window.scrollTo(0, 0); await w(200); return 1; })()`, true);
    const ph = await ev(MEASURE_PHONE);
    const errs = await ev('window.__errs');
    errs.forEach((e) => allErrs.push('phone ' + e.pos + ': [' + e.kind + '] ' + e.msg));
    if (ph.fit || ph.hscroll > 0 || ph.over.length) bad = true;
    lines.push(`  ${PHONE[0]}x${PHONE[1]}  ${ph.fit ? '1画面版のまま（縦読み版に切り替わっていない）' : '縦読み版'}  横スクロール ${ph.hscroll > 0 ? ph.hscroll + 'px 出る' : 'なし'}  場面からはみ出す要素 ${ph.over.length ? ph.over.length + '個: ' + ph.over.join(' ／ ') : 'なし'}`);
    // 章のページの上端の帯: 出ているか、押すと開く板に、この章の全場面が並ぶか、閉じられるか
    const band = await ev(`(async () => {
      const os = window.oneScreen, b = document.querySelector('.mband .mb-btn');
      if (!os || !os.chapter) return null;
      if (!b || getComputedStyle(b.parentNode).display === 'none') return { missing: true };
      const r = b.parentNode.getBoundingClientRect(), label = [...b.children].map((x) => x.textContent.trim()).filter(Boolean).join(' ');
      b.click();
      await new Promise((ok) => setTimeout(ok, 60));
      const el = os.toc.el(), items = el && !el.hidden ? el.querySelectorAll('.chp-scenes li').length : 0, chapters = el ? el.querySelectorAll('.chl-ch').length : 0;
      el.querySelector('.chp-close').click();
      await new Promise((ok) => setTimeout(ok, 30));
      return { h: Math.round(r.height), label, items, scenes: os.count, chapters, closed: !os.toc.on };
    })()`, true);
    if (band) {
      const probs = [];
      if (band.missing) probs.push('出ていない');
      else {
        if (band.items !== band.scenes) probs.push('板の場面の一覧が ' + band.items + ' 個（場面は ' + band.scenes + '）');
        if (!band.chapters) probs.push('板に章の一覧が無い');
        if (!band.closed) probs.push('閉じるで閉じない');
      }
      if (probs.length) { bad = true; lines.push('  縦読み版の帯: ' + probs.join('、')); }
      else lines.push(`  縦読み版の帯: 「${band.label}」（高さ ${band.h}px）。板に場面 ${band.items} 個と章 ${band.chapters} 個`);
    }
    if (opt.shots) {
      // 場面ごとに1枚（全体を1枚にすると長い章では 6000px で切れる）。場面の無いページは全体を1枚
      // 下端に貼り付く操作バー（.mbar、sticky）と上端の帯（.mband）は、画面の外の場面を撮ると場面に写り込むので、撮る間だけ元の位置に置く
      await ev(`(() => { const st = document.createElement('style'); st.id = '__shot'; st.textContent = '.mbar, .mband { position: static !important; }'; document.head.appendChild(st); return 1; })()`);
      const rects = await ev(`[...document.querySelectorAll('section.scene')].map((s) => { const r = s.getBoundingClientRect(); return [Math.round(r.top + scrollY), Math.ceil(r.height)]; })`);
      if (!rects.length) rects.push([0, await ev('document.documentElement.scrollHeight')]);
      // 画面の外まで1枚で撮る（captureBeyondViewport）と、画面外の図の文字や図形が描かれずに抜けることがある。
      // 縦読み版は幅だけで決まり高さに依存しないので、場面ごとに画面の高さを場面に合わせ、先頭まで送ってから画面内として撮る
      for (let i = 0; i < rects.length; i++) {
        const [y, h] = rects[i];
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: PHONE[0], height: Math.max(PHONE[1], Math.min(h, 6000)), deviceScaleFactor: 2, mobile: true }, sid);
        await ev(`(async () => { window.scrollTo(0, ${y}); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise((r) => setTimeout(r, 300)); return 1; })()`, true);
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y, width: PHONE[0], height: Math.min(h, 6000), scale: 1 } }, sid);
        fs.writeFileSync(path.join(opt.shots, `${pageStem(page)}-phone${opt.dark ? '-dark' : ''}${rects.length > 1 ? '-s' + i : ''}.png`), Buffer.from(shot.data, 'base64'));
      }
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: PHONE[0], height: PHONE[1], deviceScaleFactor: 2, mobile: true }, sid);
    }
    // 縦読み版の移動（場面が 3 つ以上のページ）: 中ほどの場面の段階2（段階が無ければ場面だけ）と #last で開く
    const plan = await ev(`(() => { const os = window.oneScreen; if (!os || os.count < 3) return null; const i = Math.min(3, os.count - 2), c = os.ctx(i); return { i, k: c && c.steps && c.steps.length > 1 ? 2 : 0 }; })()`);
    if (plan) {
      const probs = [], oks = [];
      let home = false, chapterPage = false;
      for (const hash of ['#s' + plan.i + (plan.k ? '.' + plan.k : ''), '#last']) {
        await load(PHONE[0], PHONE[1], true, hash);
        const r = await ev(LAND, true);
        (await ev('window.__errs')).forEach((e) => allErrs.push('phone ' + hash + ' ' + e.pos + ': [' + e.kind + '] ' + e.msg));
        home = r.home;
        chapterPage = r.chapter;
        if (r.off) probs.push(hash + ' で開いても場面' + r.i + ' へ移らない（場面の上端まで ' + r.off + 'px）');
        else oks.push(hash + ' → 場面' + r.i);
        if (!r.home && r.last !== r.i + '.' + r.k) probs.push(hash + ' で開いた後の' + (r.chapter ? '「続きから」' : '今の場面') + 'が場面' + r.i + ' 段階' + r.k + ' でない（' + (r.last ? '場面' + r.last.replace('.', ' 段階') : '残っていない') + '）');
        if (!r.home && r.after !== r.best) probs.push(hash + ' の後に場面' + r.best + ' までスクロールしても' + (r.chapter ? '「続きから」' : '今の場面') + 'が場面' + r.best + ' にならない（' + (r.after < 0 ? '残っていない' : '場面' + r.after) + '）');
        if (r.wrote) probs.push(hash + ' で開いた章でないページが「続きから」（ytm-last）を書いた');
      }
      if (probs.length) { bad = true; lines.push('  縦読み版の移動: ' + probs.join(' ／ ')); }
      else lines.push('  縦読み版の移動: ' + oks.join('、') + (home ? '（目次は「続きから」を残さない）' : chapterPage ? '。スクロールで「続きから」も移る' : '。スクロールで今の場面も移る（「続きから」は章のページだけが残す）'));
    }
  }
  const uniq = [...new Set(allErrs.map((e) => e.replace(/^\S+ /, '')))];
  if (netErrors.length) { bad = true; lines.push('  読み込みの問題: ' + [...new Set(netErrors)].join(' ／ ')); }
  if (uniq.length) { bad = true; lines.push('  JS のエラー ' + uniq.length + '件:'); uniq.slice(0, 12).forEach((e) => lines.push('    - ' + e)); }
  else if (!netErrors.length) lines.push('  JS のエラー: なし');
  report.push((bad ? '✗ ' : '✓ ') + page);
  report.push(...lines);
  return !bad;
}

/* ---------- main ---------- */
const server = opt.base ? null : await serve();
const base = opt.base || `http://127.0.0.1:${server.port}/`;
let chrome;
let ok = true;
try {
  chrome = await launchChrome();
  const cdp = new CDP(chrome.ws);
  await cdp.connect();
  for (const page of opt.pages) {
    const rel = path.relative(ROOT, path.resolve(page));
    if (rel.startsWith('..')) { console.log('✗ ' + page + '  プロジェクトの外のファイルは測れない'); ok = false; continue; }
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId: sid } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sid);
    await cdp.send('Runtime.enable', {}, sid);
    await cdp.send('Network.enable', {}, sid);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: HOOK }, sid);
    if (opt.dark) await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }, sid);
    const report = [];
    try {
      const good = await checkPage(cdp, sid, base, rel, report);
      if (!good) ok = false;
    } catch (e) {
      ok = false;
      report.push('✗ ' + rel + '  計測が失敗: ' + e.message);
    }
    console.log(report.join('\n'));
    await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
  }
  cdp.close();
} finally {
  if (chrome) await chrome.kill();
  if (server) server.close();
}
process.exit(ok ? 0 : 1);
