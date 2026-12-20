# アルゴリズムのページの書き方

`algo/` は、大槻兼資『問題解決力を鍛える!アルゴリズムとデータ構造』（講談社）のサンプルコード（[drken1215/book_algorithm_solution](https://github.com/drken1215/book_algorithm_solution) の `codes/`、CC0）を、例の入力で 1 行ずつ動かして見せるページ集である。章ではないので、`assets/toc.js`・`assets/layers.js` には載せない。章の場面・段階・1画面版・縦読み版の仕組み（`assets/engine.js`）はそのまま使い、アルゴリズムのページに共通の部品を `assets/algo.js` に置く。手本は `algo/linear-search.html`（入力を読むコード）と `algo/binary-search.html`（入力を読まず、関数を何度も呼ぶコード）。

## 1. ファイルと登録簿

| ファイル | 役割 |
|---|---|
| `algo/index.html` | 一覧。本の章ごとに、ページと扱うコードの番号・題を並べる（登録簿から作る） |
| `algo/<slug>.html` | 1 アルゴリズム 1 ページ。本のコード 1〜5 個を扱う |
| `assets/algo-list.js` | 登録簿。本の章とコードの題（リポジトリの README のもの）、ページの並び・slug・扱うコード・公開（`ready`） |
| `assets/algo.js` | 共通部品（`window.YT_ALGO`）。追跡、場面、コードの板、箱の列など |
| `assets/algo.css` | アルゴリズムのページと一覧だけのスタイル |
| `tools/algocheck.mjs` | 載せたコードを g++ で動かして例の出力と比べ、リポジトリのファイルとも比べる |

- ページの並びは登録簿の `pages` の順（本の順）。`ready: true` のページだけが、一覧のリンクと、上部バーの前後の移動（‹ ›）に入る。ページを足したら `ready` を真にし、一覧に出す 1 行の説明（`sub`）を書く。
- ファイル名を `NN-` で始めない（engine.js が章のページと取り違える）。
- 上部バーの小さい字は `LIST.short`（「アルゴリズム ／ 本の第6章」）、表紙の小さい字は `LIST.eyebrow`（本の章の題とコードの番号）。どちらも `A.meta()` と `A.nav()` が埋める。

## 2. 場面の並び

どのページも、先に具体的な値で問題と手の操作をつかみ、それからコードに進む。

| 場面 | 型 | 中身 |
|---|---|---|
| 表紙 | sc-cover | 題、リード、構成、`nav[data-algo-nav]`、出典の行（`.al-src`） |
| 入力と出力 | sc-anim | 例の入力（標準入力の語がどの変数に入るか）と、本のコードが出す出力。入力の形の説明はここ |
| 手で解く | sc-anim | コードを見ずに、同じ入力に人が行う操作（比べる・印を付ける・捨てる・入れ替える）。追跡から操作の事象だけを選んで見せる |
| コードにする | sc-anim | 本のコードを 1 行ずつ。照らした行、その行の後の箱と変数、「この行でしたこと」（式を例の値で書き下したもの） |
| 変える（任意） | sc-anim | 同じ考えのほかのコード（3.2・3.3 のように出すものや工夫が違うもの） |
| まとめ | sc-wrap | 要点（場面へのリンク付き）と用語表、`nav[data-algo-nav]` |

- 文章の字数の目安と書き方は章と同じ（`docs/authoring.md` §6。段階 90〜160 字、リード 70〜110 字、補足 90〜140 字）。本の文章は使わず、説明は自分で書く。
- 段階の `where` には、その段階が扱うコードの行（「14〜15 行め」）か、手の操作の区切り（「a[3]」「無いとき」）を書く。
- 図の説明（figcaption・aria-label）と本文に「右の」「左の」を書かない。スマートフォンでは図を縦長に組み替える（§5）ので、左右が上下に変わる。

## 3. 本のコードと例

```html
<!-- 本のコード（tools/algocheck.mjs --repo DIR --write がリポジトリのファイルで埋める） -->
<script type="text/plain" id="src-6-1" data-code="6.1"></script>
<script type="application/json" id="algo-cases">
[
  { "id": "6.1", "code": "6.1", "in": "", "out": "3\n0\n7\n-1\n-1\n-1\n" }
]
</script>
```

- コードは手で写さない。空の `<script type="text/plain" data-code>` を置き、`node tools/algocheck.mjs --repo DIR --write algo/<slug>.html` で埋める（リポジトリのファイルは EUC-JP なので、道具が読み替える）。手で写すと、空白だけの行の空白が落ちて、リポジトリのファイルと違ってしまう。
- 例の `in` は標準入力に渡す文字、`out` は本のコードの標準出力そのもの（末尾の改行も含む）。`algocheck.mjs` が g++ でコンパイルして確かめる。ページに載せるコードには、少なくとも 1 つの例を付ける。
- 入力を読まないコード（6.1 など）は、配列や呼び出しをページの JS に書き写さず、載せたコードから正規表現で読む（`binary-search.html` の `ARR`・`CALLS`）。値の出どころを 1 つにするため。
- 例の値は、操作が見て分かるように選ぶ（見つかる位置が真ん中より後ろ、見つからない例も 1 つ、など）。

## 4. 追跡（コードを写した JS）

本のコードを 1 行ずつ JS に写し、行を実行するたびに「事象」を積む。図はこの事象の列を描くだけで、自分では計算しない。

```js
const T = A.trace({ k: 0, N: null, a: [], i: null, out: '' });   // 状態の初め
T.ev(8, (s) => { s.N = io.int(); s.k = io.k; }, { op: 'read', to: 'N', tok: 0 });   // 8 行めを実行した
T.tag('read');                                                      // 直前の事象に名前（段階の to に使う）
A.check('code 3.1（例 3.1-yes）', T.s.out, A.caseOf('3.1-yes').out);  // 出力が例と違えば console.error
```

- `T.ev(行, 状態を変える関数, 印)` は、その行を実行した直後の状態の写しを積む。印（`op` など）は、図が何を描くか（飛ぶ札、比べる箱）と、手の場面で見せる事象を選ぶのに使う。
- 1 行で 2 つのこと（比べてから代入する、など）をするなら、同じ行の事象を 2 つ積む（`if (a[i] < min_value) min_value = a[i];` は比べる事象と書き換える事象）。
- for 文の頭は 1 回ごとに 1 事象（`int i = 0` か `++i` と、`i < N` の判定）。ループを出るときの判定も事象にする（`op: 'exit'`）。
- 変数の有効範囲を守る。ループの中で宣言した変数は条件を見る事象で消し、関数から戻ったら関数の中の変数を消す（`binary-search.html`）。
- 最後に `A.check` で、追跡の標準出力を例の `out` と比べる。違えば console.error になり、`verify.mjs` が JS のエラーとして拾う。図に出さない例（3.1 の No の例など）も、追跡を走らせて比べる。

## 5. 場面

```js
const s3 = A.scene({
  trace: T1, per: 0.9,                       // per: 1 事象の秒数（段階ごとに per で変えられる）
  only: (e) => e.op === 'cmp',              // 省くと全部の事象。手の場面は操作の事象だけにする
  tall: true,                                // スマートフォンでは縦長の図に組み替える
  steps: [
    { where: '7〜10 行め', title: '入力を読む', to: 'read', text: '…' },
    { where: '別の入力', title: '…', trace: T2n, case: A.caseOf('3.2-no'), from: 'init', to: 'out', per: 0.5, text: '…' }
  ],
  setup(ctx, tall) { ctx.state.V = setupCode(ctx, tall); },
  draw(ctx, cur, prev, f, info) { drawCode(ctx.state.V, cur, prev, f); }
});
YT.chapter({ meta: A.meta(), scenes: { s1, s2, s3 } });
A.nav();
```

- 段階は事象の範囲を受け持つ。`to` はその段階で最後に見せる事象（番号か `tag` の名前）、`from` は最初に見せる事象で、省くと前の段階の `to` の次から。段階に入ると範囲の事象を `per` 秒ずつ順に見せ、動きを止めているときは範囲の最後の姿を見せる。段階に事象が無ければ（`to` が前と同じ）、その姿で止まる。
- `draw(ctx, cur, prev, f, info)` は、今の事象 `cur`、1 つ前の事象 `prev`（`only` で選んだ列での 1 つ前。列の最初なら `cur` 自身）、移り具合 `f`（0→1）だけから全部を描く。差分で描かない（`verify.mjs --nav` が、段階を飛んだときと順に進めたときの見た目を比べる）。
- 値を切り替える時点をそろえる: 多くの事象は `f ≥ 0.5` で `cur` の状態に、語が箱へ飛ぶ事象は `f = 1` で切り替える。照らす行は `f = 0` から `cur` の行。
- `info.st` は段階のオブジェクトで、段階に書いた独自の印（`q: true`、`case` など）を読める。
- 段階の長さ（「自動で進む」の秒数）は、事象を見せ終えて 3 秒と、本文の字数からの秒数の長い方。`--overlap` は各段階を 15 秒まで調べるので、1 段階の事象は 15 秒以内に見せ終える（多い段階は `per` を小さくする）。

## 6. 部品と配置

| 部品 | 中身 |
|---|---|
| `A.code(親, x, y, w, src, o)` | 行番号つきのコードの板。`at(行)` で照らす。`o.show` で見せる行の範囲（`[[5, 28]]`）。板に収まらない行は折り返す（続きの行の行番号の位置に ↪） |
| `A.cells(親, x, y, n, o)` | 値の箱の列。`val(i, v)`・`vals(配列)`・`mark(i, 種類)`。種類は `cur`（今の操作）・`hit`（見つけた・答え）・`done`（比べ終えた）・`dim`（範囲の外・捨てた）・`''` |
| `A.pointer(親, 名前)` | 箱の下の ▲ と添字の名前。`at(x, y)` |
| `A.range(親, 箱の列, o)` | 箱の l〜r 番を囲む括弧と、両端の名前（left・right）。`set(l, r)` |
| `A.vars(親, x, y, 名前, o)` | 変数の表。`set(値, 変わった名前)` で、変わった変数を照らす |
| `A.term(親, x, y, w, h, 題, o)` | 標準入力・標準出力の箱。`read(読んだ語の数, 読んでいる語)` で、読んだ語を薄く、読んでいる語を照らす |
| `A.card(親, w, h, 名前, o)` | 値の札（探す値・暫定の値）。箱の上を動く |
| `A.say(親, x, y, w, h, 題, o)` | 「この行でしたこと」の欄 |
| `A.flyer(親, o)` | 語が箱へ飛ぶ札（`f` が 0 か 1 のときは隠れる） |

- 1画面版の図は viewBox 960×560。コードの場面は、左（x 14〜456）に箱と変数、右（x 466、幅 488）にコードの板を置く。コードの字は `t-lg`（15px）、行の高さは 18〜21。行の多いコードは `show` で 1〜4 行め（#include など）を省いて高さを収める。
- `tall: true` の場面は、スマートフォンの幅（699px 以下）で `setup(ctx, true)` が呼ばれる。幅 500 の viewBox で上に箱と変数、下にコードを並べ、`viewBox` の高さを中身に合わせて決める（`binary-search.html` の `LAY`）。幅が境目をまたぐと描き直す。手の場面と入力と出力の場面は横長のまま（狭い画面では図の箱の中だけ横にスクロールする）。
- 色は章と同じ約束（`docs/authoring.md` の色）。データ（値・見つけた所・答え）は d、今の操作・変わった所（照らした行、比べている箱、変わった変数）は x。

## 7. 検証

```bash
git clone --depth 1 https://github.com/drken1215/book_algorithm_solution /path/to/book_algorithm_solution   # 本のコード。このリポジトリの外に置く
node tools/algocheck.mjs --repo /path/to/book_algorithm_solution   # 載せたコードとリポジトリのファイル、例の出力
node tools/verify.mjs --nav --overlap algo/<slug>.html algo/index.html
node tools/verify.mjs --shots /tmp/shots --all-steps algo/<slug>.html   # 1920×880 の全段階と縦読み版の写真
node tools/shot.mjs algo/<slug>.html --scene 3 --step 2 --at 0,2,5 --out /tmp/at --size 1280x688   # 小さい画面でコードの字が読めるか
```

- `verify.mjs` は、追跡の出力と例の出力の食い違い（`[algo] …` の console.error）も JS のエラーとして拾う。
- コードの板の字の大きさは、1280×688 の写真と縦読み版の写真で確かめる。
- 配信先では `/algo/` が一覧を返す（`_redirects`）。配る範囲は `.assetsignore` の `!/algo/`。
