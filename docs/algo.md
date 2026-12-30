# アルゴリズムのページの書き方

`algo/` は、大槻兼資『問題解決力を鍛える!アルゴリズムとデータ構造』（講談社）のサンプルコード（[drken1215/book_algorithm_solution](https://github.com/drken1215/book_algorithm_solution) の `codes/`、CC0）を、例の入力で 1 行ずつ動かして見せるページ集である。章ではないので、`assets/toc.js`・`assets/layers.js` には載せない。章の場面・段階・1画面版・縦読み版の仕組み（`assets/engine.js`）はそのまま使い、アルゴリズムのページに共通の部品を `assets/algo.js` に置く。手本は `algo/linear-search.html`（入力を読むコード）と `algo/binary-search.html`（入力を読まず、関数を何度も呼ぶコード）。

## 1. ファイルと登録簿

| ファイル | 役割 |
|---|---|
| `algo/index.html` | 一覧。本の章ごとに、ページと扱うコードの番号・題を並べる（登録簿から作る） |
| `algo/<slug>.html` | 1 アルゴリズム 1 ページ。本のコード 1〜5 個を扱う |
| `assets/algo-list.js` | 登録簿。本の章とコードの題（リポジトリの README のもの）、ページの並び・slug・扱うコード・公開（`ready`） |
| `assets/algo.js` | 共通部品（`window.YT_ALGO`）。追跡、場面、コードの板、箱の列など |
| `assets/algo-math.js` | 数式の部品（`A.math`・`A.proof`・`A.quick`・`A.fade`）。式を使うページだけが、algo.js の後に読む（§6「数式」） |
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
| 理由（任意） | sc-anim | その方法が正しい理由。図と式を並べ、式の項を例の値で読む（`algo/kruskal.html` の場面5〜7、`algo/bellman-ford.html` の場面6〜8） |
| まとめ | sc-wrap | 要点（場面へのリンク付き）と用語表、`nav[data-algo-nav]` |

- 文章の字数の目安と書き方は章と同じ（`docs/authoring.md` §6。段階 90〜160 字、リード 70〜110 字、補足 90〜140 字）。本の文章は使わず、説明は自分で書く。
- 段階の `where` には、その段階が扱うコードの行（「14〜15 行め」）か、手の操作の区切り（「a[3]」「無いとき」）を書く。
- 図の説明（figcaption・aria-label）と本文に「右の」「左の」を書かない。スマートフォンでは図を縦長に組み替える（§5）ので、左右が上下に変わる。

## 3. 本のコードと例

```html
<!-- 本のコード（tools/algocheck.mjs --write がリポジトリのファイルで埋める） -->
<script type="text/plain" id="src-6-1" data-code="6.1"></script>
<script type="application/json" id="algo-cases">
[
  { "id": "6.1", "code": "6.1", "in": "", "out": "3\n0\n7\n-1\n-1\n-1\n" }
]
</script>
```

- 本のリポジトリは `node tools/algobook.mjs` が `.cache/book_algorithm_solution/` に clone する（.gitignore で外し、配らない）。読む用の UTF-8 の写しは `.cache/book-utf8/code_N_M.cpp`、行番号つきで見るなら `node tools/algobook.mjs --show 4.9`。
- コードは手で写さない。空の `<script type="text/plain" data-code>` を置き、`node tools/algocheck.mjs --write algo/<slug>.html` で埋める（clone のファイルは EUC-JP なので、道具が読み替える。`--repo` を省くと `.cache` の clone を使う）。手で写すと、空白だけの行の空白が落ちて、リポジトリのファイルと違ってしまう。
- 例の `in` は標準入力に渡す文字、`out` は本のコードの標準出力そのもの（末尾の改行も含む）。`algocheck.mjs` が g++ でコンパイルして確かめる。ページに載せるコードには、少なくとも 1 つの例を付ける。
- main の無いコード（関数や構造体だけのもの。4.1・4.5・5.2・6.2・8.2・8.3・8.5・11.1・11.2・14.1）は、例に `pre`・`post`（コードの前と後ろに足す #include や main）を書いて動かす（`{ "id": "4.1", "code": "4.1", "pre": "#include <iostream>\nusing namespace std;\n", "post": "int main() { cout << func(5) << endl; }\n", "in": "", "out": "15\n" }`）。中身の無い関数を含む 6.2 のように動かせないものは `compileOnly: true` にして、コンパイルできることだけを確かめる。足した main はページに載せない。
- 何も出力しないコード（2.1・2.2・10.3・10.4・12.1〜12.5・13.2）は、例の `out` が空になる。関数を持つもの（並べ替えの関数、dfs）は、`pre` に `#define main book_main\n`、`post` に `#undef main\n` と関数を呼んで結果を出す main を書くと、関数の結果も確かめられる（`{ "id": "12.1-f", "code": "12.1", "pre": "#define main book_main\n", "post": "#undef main\nint main() { vector<int> a = {4, 1, 3, 5, 2}; InsertionSort(a); for (int x : a) cout << x << ' '; cout << endl; }\n", "in": "", "out": "1 2 3 4 5 \n" }`）。追跡の側は、並べ替えた配列などを `A.check` で比べる。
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

- `T.ev(行, 状態を変える関数, 印)` は、その行を実行した直後の状態の写しを積む。印（`op` など）は、図が何を描くか（飛ぶ札、比べる箱）と、手の場面で見せる事象を選ぶのに使う。印の名前に `i`・`line`・`s` は使わない（事象の番号・行・状態の写しを上書きする）。
- 1 行で 2 つのこと（比べてから代入する、など）をするなら、同じ行の事象を 2 つ積む（`if (a[i] < min_value) min_value = a[i];` は比べる事象と書き換える事象）。
- for 文の頭は 1 回ごとに 1 事象（`int i = 0` か `++i` と、`i < N` の判定）。ループを出るときの判定も事象にする（`op: 'exit'`）。
- 変数の有効範囲を守る。ループの中で宣言した変数は条件を見る事象で消し、関数から戻ったら関数の中の変数を消す（`binary-search.html`）。
- 最後に `A.check` で、追跡の標準出力を例の `out` と比べる。違えば console.error になり、`verify.mjs` が JS のエラーとして拾う。図に出さない例（3.1 の No の例など）も、追跡を走らせて比べる。

## 5. 場面

```js
const s3 = A.scene({ manual: true,           // 図の下に「1 つずつ進める」帯を出す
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
- `manual: true` の場面は、図の下に「1 つずつ進める」帯（1 つ戻る・段階の中の何番めか・1 つ進む・続きを流す）が出る。押すと流れが止まり、事象を 1 つずつ手で送れる（Shift + ← → でも）。段階の端を越えると前後の段階へ移り、手で送ったまま続く。「続きを流す」「最初から」を押すか、ほかの方法で段階を移ると流れに戻る。帯は図の高さを 30px ほど使うので、付けたら verify.mjs ではみ出しを確かめる。公開している全ページの全場面に付けてあり、新しいページにも付ける。
- `info.st` は段階のオブジェクトで、段階に書いた独自の印（`q: true`、`case` など）を読める。
- 段階の長さ（「自動で進む」の秒数）は、事象を見せ終えて 3 秒と、本文の字数からの秒数の長い方。`--overlap` は各段階を 15 秒まで調べるので、1 段階の事象は 15 秒以内に見せ終える（多い段階は `per` を小さくする）。

## 6. 部品と配置

| 部品 | 中身 |
|---|---|
| `A.code(親, x, y, w, src, o)` | 行番号つきのコードの板。`at(行)` で照らす。`o.show` で見せる行の範囲（`[[5, 28]]`）。省いた所には「…」の行が 1 行入る（先頭の「…」は `o.headGap: false`、末尾の「…」は `o.tailGap: false` で消せる）。板に収まらない行は折り返す（続きの行の行番号の位置に ↪）。`o.bottom` を渡すと、板の下端がその y を超えたとき console.error を出す（「…」と折り返しの行も高さに入るので、行数だけでは決まらない） |
| `A.codes(親, x, y, w, src, o)` | 同じコードの、見せる行の違う板を何枚か同じ位置に重ねて切り替える（長いコードを、場面を分けずに見せる）。`o` は A.code と同じに、`o.boards`（`{ 名前: show }` か `[show, …]`。show の代わりに `{ show, headGap, tailGap }` も書ける）。`at(行)` はその行を見せている板に切り替えて照らす（今の板にあれば今の板のまま。どの板にも無ければ console.error）。同じ行を 2 枚以上の板に出すと、前の段階の板に左右され、段階へ直に飛んだときと違う板になりうる。そのときは `at(行, 名前)` で板を決める。`at(行, 名前)` で板を決め、`view(名前)` は照らさずに切り替える。`h` は板の高さの最大（縦長の図の高さに使う）、今の板の名前は `key` |
| `A.cells(親, x, y, n, o)` | 値の箱の列。`val(i, v)`・`vals(配列)`・`mark(i, 種類)`。種類は `cur`（今の操作）・`hit`（見つけた・答え）・`done`（比べ終えた）・`dim`（範囲の外・捨てた）・`''` |
| `A.pointer(親, 名前, o)` | 箱の下の ▲ と添字の名前。`at(x, y)`・`label(名前)`（`top = 3` のように値を添えて書き換える）。`o.up: false` で ▼ にして箱の上に置く。`o.cls` で名前の字（既定 `t-sm`） |
| `A.range(親, 箱の列, o)` | 箱の l〜r 番を囲む括弧と、両端の名前（left・right）。`set(l, r)` |
| `A.vars(親, x, y, 名前, o)` | 変数の表。`set(値, 変わった名前)` で、変わった変数を照らす（空欄になった変数は照らさない） |
| `A.term(親, x, y, w, h, 題, o)` | 標準入力・標準出力の箱。`read(読んだ語の数, 読んでいる語)` で、読んだ語を薄く、読んでいる語を照らす |
| `A.card(親, w, h, 名前, o)` | 値の札（探す値・暫定の値）。箱の上を動く |
| `A.say(親, x, y, w, h, 題, o)` | 「この行でしたこと」の欄。`o.lines: 2` で 2 行（`set` の文字を `\n` で分ける。欄の高さは `t-md` で 63 以上、`t-lg` で 69 以上。足りないときと、行が多すぎるときは console.error）。`o.cls` で字 |
| `A.flyer(親, o)` | 語が箱へ飛ぶ札（`f` が 0 か 1 のときは隠れる） |
| `A.links(親)` | 矢印の組。`set([{ x1, y1, x2, y2, c, bend, p1, p2, label }])` で全部を引き直す。`c` は色（x・d・mid・dim・fg）、`bend` で弧、`p1`・`p2` で両端を箱の縁まで縮める。dp の遷移、値の出どころ |
| `A.list(親, pos, o)` | 連結リスト。`pos` は `{ id: [x, y] }`（箱の左上。id を名前の欄に書く）、`o` は `{ nw, pw, h, prev, side, loop, route }`。`prev: true` で prev の欄も持つ双方向の箱。`set(今の姿, 1 つ前の姿, f)` に `{ show, next, prev, kind, label, tags, field, flabel, dim, hot, extra }` を渡すと箱と矢印を描き直し、行き先が変わった矢印を x の色で付け替える。矢印の道すじは箱の位置から決まる（同じ行・同じ列・それ以外。間に箱があれば弧で越す）。合わない所は `o.route` で変える |
| `A.grid(親, x, y, 行, 列, o)` | 2 次元の表（dp の表・距離の表）。`val(i, j, v)`・`vals(2 次元配列)`・`mark(i, j, 種類)`・`markAll(種類)`、マスの中心は `cx(j)`・`cy(i)`。`o.rowNames`・`colNames`・`colTitle` |
| `A.frames(親, x, 一番下の y, 幅, o)` | 呼び出しのスタック。`set([{ name, note, kind }])`（下から上へ）。kind は `''`（戻りを待つ）・`cur`（動いている）・`ret`（値を返す）。note を書くなら段の高さ o.fh は 44 以上（小さいと名前と note が重なる） |
| `A.tree(親, x, y, 幅, 節, o)` | 根付き木・森。節は `{ id, parent, label }`。`set(map, 既定)` で節ごとの `kind`・`show`・`sub`（節のそばの字）・`ekind`・`elabel`（親への辺）。`o.heap`（添字で完全二分木の位置）、`o.arrows: 'up'`（子から親への矢印。Union-Find）、`o.subPos: 'right'`、`build(節)` で形を変える |
| `A.graph(親, o)` | グラフ。`o.nodes`（`{ id, x, y, label, sp }`。位置はページが決める）・`o.edges`（`{ u, v, w, dir }`）・`o.directed`。`set({ nodes: { id: { kind, label, sub, subCls } }, edges: { 添字: { kind, w } } })`（`sub` は頂点の脇の字、`subCls` はその字に足すクラス）、辺の添字は `edge(u, v)`。逆向きの辺が両方あれば弧にして離す。`tags({ s: 0, t: 5 })` は頂点に札（始点・終点など）を添える（書いていない札は消え、`set` では変わらない。置く所は nodes の `tp`（`above`（既定）・`below`・`left`・`right`）と `tx`・`ty`、字の大きさは `o.tcls`） |
| `A.math(親, o)` | 数式の板（`assets/algo-math.js`）。式を組み、項を照らして注を付け、図の値を式へ飛ばし、式を変形する。下の「数式」 |

部品の使い方の見本は `docs/algo-parts.html`（配らない。`node tools/verify.mjs --nav --overlap docs/algo-parts.html` で部品の試験にもなる）。部品を直したら、これと公開しているページを verify.mjs にかける。ページの中だけで使う図（2 次元の点、ビット列、区間など）は、ページの `<script>` に書く。

- 1画面版の図は viewBox 960×560。コードの場面は、左（x 14〜456）に箱と変数、右（x 466、幅 488）にコードの板を置く。コードの字は `t-lg`（15px）、行の高さは 18〜21。板に収まるのは折り返しと「…」の行を含めて約 26 行（行の高さ 18 なら 28 行）なので、行の多いコードは `show` で見せる範囲を選ぶ（1〜4 行めの #include などを省く。30 行を超えるコードは、場面ごとに今の関数だけ、main だけ、のように分ける）。
- `tall: true` の場面は、スマートフォンの幅（699px 以下）で `setup(ctx, true)` が呼ばれる。幅 500 の viewBox で上に箱と変数、下にコードを並べ、`viewBox` の高さを中身に合わせて決める（`binary-search.html` の `LAY`）。幅が境目をまたぐと描き直す。手の場面と入力と出力の場面は横長のままでよい（狭い画面では図の箱の中だけ横にスクロールする）。横長のままだと主な箱や値が画面の外に出るなら、その場面も `tall: true` にする（`loop-count.html` の場面1・2・6）。
- 色は章と同じ約束（`docs/authoring.md` の色）。データ（値・見つけた所・答え）は d、今の操作・変わった所（照らした行、比べている箱、変わった変数）は x。

### 数式

記法と、`draw` に渡す姿（`rows`・`hot`・`note`・`from`）は `assets/algo-math.js` の先頭のコメントにある。見本は `docs/algo-parts.html` の場面7、証明の場面での使い方は `algo/kruskal.html` の場面5〜7 と `algo/bellman-ford.html` の場面6〜8。

- ページの head に、書体 `&family=IBM+Plex+Serif:ital@0;1` と、algo.js の後の `algo-math.js` を足す。
- 式の値は、追跡やグラフから求めた値で組み立て、式が例で成り立つことを `A.check` で確かめる。kruskal.html は、全域木 55 通りのすべてで、場面5 の性質と条件 B を調べている。bellman-ford.html は、使う値がポテンシャルかどうかを 9 本の辺のすべてで調べている。
- 追跡は `A.proof(図の姿の初め, 1 つの事象だけの図の姿)` で作り、`add({ rows, keep, hot, note, from, 図の姿 }, 名前)` で進める。`rows` と図の姿は次の事象へ引き継ぎ、`hot`・`note`・`from` は引き継がない。照らす所と注を、書いた事象だけで見せるためである。
- 足すと途中の項が消える変形は、消える組を `cut`（打ち消しの線）に書き、足した行に `bar`（足し算の線）を引く。残る項は `from: { 'SUM.y': '=T2.y' }` で元の行から飛ばす（bellman-ford.html の場面6 段階4）。
- 図の辺の印は、印の無い線を下に敷いたまま、重ねて入れ替える。前の印を消してから次の印を現すと、辺が一瞬消える。字は重なると読めないので、消してから現す（bellman-ford.html の `mkNet`）。
- 注を読む時間が要るので、注のある事象は 1.6 秒以上にする。事象が短い段階では、同じ注を続く事象にも書いて出したままにする（kruskal.html の場面6 段階1）。移り変わりまで間延びしないよう、`f` は `A.quick(f, per)` で、0.9 秒で終わる進み具合に直してから渡す。
- 差集合の ∖ は本文の書体に無い。集合から辺を除く式は `T − e` と書く。
- `verify.mjs --overlap` は、同じ行の字どうしを、枠が 4 割以上重なったときだけ拾う。斜体の字は、隣の字の枠まで張り出すためである。
- `algo-math.js` を直したら、`docs/algo-parts.html`・`algo/kruskal.html`・`algo/bellman-ford.html` を verify.mjs にかける。

## 7. 検証

```bash
node tools/algobook.mjs                         # 本のコードの clone と読む用の写しを .cache/ に置く（初めの 1 回）
node tools/algocheck.mjs algo/<slug>.html        # 載せたコードとリポジトリのファイル、例の出力（引数を省くと公開している全ページ）
node tools/lencheck.mjs algo/<slug>.html         # リード・補足・段階の本文の字数の上限
node tools/verify.mjs --nav --overlap algo/<slug>.html algo/index.html
node tools/verify.mjs --shots /tmp/shots --all-steps algo/<slug>.html   # 1920×880 の全段階と縦読み版の写真
node tools/shot.mjs algo/<slug>.html --scene 3 --step 2 --at 0,2,5 --out /tmp/at --size 1280x688   # 小さい画面でコードの字が読めるか
```

- `verify.mjs` は、追跡の出力と例の出力の食い違い（`[algo] …` の console.error）も JS のエラーとして拾う。
- コードの板の字の大きさは、1280×688 の写真と縦読み版の写真で確かめる。
- 配信先では `/algo/` が一覧を返す（`_redirects`）。配る範囲は `.assetsignore` の `!/algo/`。

## 8. 章の中で使う

第30章「エミュレータの外側」は、6 場面の図をこの部品で動かしている（[log/2026-12-27-gbemu-step.md](log/2026-12-27-gbemu-step.md)）。`assets/algo.js`・`assets/algo.css` を変えたら、第30章も `verify.mjs --nav --overlap` で確かめる。

- 章の HTML に、`../assets/algo.css` を base.css の後、`../assets/algo.js` を engine.js の後に足す。使うのは `A.trace`・`A.scene`・`A.say`・`A.check`・`A.mw` で、`A.meta()`・`A.nav()` は使わない。章の `meta` と登録簿は、ほかの章と同じ。
- `A.code` は C++ の予約語で色を付ける。ほかの言語のコードは、章の中に板を持つ（第30章の `codeBoards` は、Rust の予約語で色を付け、関数を呼ぶと別のファイルの板に切り替える）。
- 行・変数の値・「この行でしたこと」が枠からはみ出すと、第30章は `[ch30] …` を console.error に出す。`verify.mjs` が JS のエラーとして拾う。
- コードの引用は `algocheck.mjs` の対象外。行番号と本文は、元のリポジトリと別に比べる。
