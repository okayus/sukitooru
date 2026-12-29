# 透き通る

「インターネットで YouTube の動画が見られるまで」に起きていることを、電線の中の電子の動きから画面の画素まで、
途中を飛ばさずにアニメーションで追う学習教材。ブラウザだけで動く（ビルド不要、依存ライブラリなし）。

## 開き方

公開版は https://sukitooru.shiraoka.workers.dev/ （Cloudflare Workers の静的アセット。main に push すると Workers Builds が配り直す）。
手元では次のように配信する。ニュースのページ（`news/*.html`・`news/news-data.js`）はコミットしていないので、先に作る。

```bash
node tools/build-news.mjs # news/*.md からニュースのページを作る
tools/serve.sh            # http://127.0.0.1:8766/ で配信
# ブラウザで http://127.0.0.1:8766/index.html を開く
tools/serve.sh stop
```

`index.html` をファイルとして直接開いても動く（Web フォントだけはオフラインだと代替書体になる）。

## 構成

```
index.html            目次。全体の地図と47章の一覧
glossary.html         用語索引。全章の用語表を 1 か所に（部ごとの一覧・検索・同じ語の別の意味）
parts.html            部品の見本。掘り下げの板に出る部品（assets/parts/*.js）を 1 つずつ見る。?set=anim はニュースの台本の部品
chapters/NN-*.html    章ごとのページ（表紙＋動く場面6つ＋まとめ）
assets/base.css       共通スタイル（1画面版／縦読み版、SVG 用の色クラス）
assets/engine.js      共通エンジン（場面の切り替え、段階、動きの時計、SVG の部品、章の一覧の板と読んだ印、縦読み版の帯）
assets/toc.js         章の登録簿（部・章・題・一覧の説明・読む順。エンジン・目次・用語索引・build-news・build-glossary が読む）
assets/glossary-data.js  用語索引のデータ（tools/build-glossary.mjs が全章の用語表から作る）
assets/parts/*.js     部品。下の層の仕組みを、上の章の例の値のまま動かす小さな場面（掘り下げの板の中身）と、
                      ニュースの台本を描く部品（seq・mem・stack・boxes・tree・timeline）
assets/anim-script.js  ニュースの台本（```anim）の読み方と検査（build-news.mjs・news-pr-check.mjs・parts.html が使う）
assets/anim.js        台本の部品の共通の道具と、ニュースのページの動きの場面の組み立て
docs/plan.md          全47章の計画と進捗
docs/authoring.md     章の書き方（エンジンの API、場面の型、高さの予算、検証）
tools/verify.mjs      ヘッドレス Chrome で JS エラー・はみ出し・リンク切れを測る
tools/shot.mjs        場面・段階・時刻を指定して写真を撮る（動く札の止まる位置の確認）
tools/build-glossary.mjs  用語索引のデータを作り直す（章の用語表を直したら走らせる）
tools/build-parts.mjs  部品の見本の「使う所」を章の印から作り直す（部品の印を足したら走らせる）
news/                 ニュースから層へ。tech ニュースを章・場面に結びつけたノート（*.md が元。*.html と news-data.js は build-news.mjs が作り、コミットしない）。
                      ノートの台本（```anim）は動きの場面になる（書き方は news/README.md）
tools/build-news.mjs  news/*.md からページと一覧を作る（ノートを足したり直したりしたら走らせる）
algo/                 アルゴリズムを動かして読む。本のサンプルコードを例の入力で 1 行ずつ動かすページ（index.html が一覧。書き方は docs/algo.md）
assets/algo-list.js   アルゴリズムのページの登録簿（本の章とコードの題、ページの並び、公開）
assets/algo.js        アルゴリズムのページの共通部品（追跡、場面、コードの板、箱の列、変数の表）。algo.css はそのスタイル
assets/algo-math.js   数式の部品（式を組み、項を照らし、値を飛ばす）。式を使うアルゴリズムのページだけが読む
tools/algobook.mjs    本のサンプルコードを .cache/ に clone し、読む用の UTF-8 の写しを作る（--show 4.9 で行番号つきで出す）
tools/algocheck.mjs   アルゴリズムのページに載せた本のコードを g++ で動かして例の出力と比べ、.cache/ の clone とも比べる（--write で埋める）
docs/algo-parts.html  アルゴリズムのページの共通部品（表・矢印・呼び出しのスタック・木・グラフ）の見本と試験台（配らない）
tools/lencheck.mjs    本文の字数の目安（段階 160・リード 110・補足 140）を超える所を出す
tools/xrefcheck.mjs   他の章へのリンク（[[NN-名前.html#sK.J|…]] と href）の行き先の章・場面・段階が在るかを確かめる
tools/sync-lead.mjs   登録簿の lead（次の章の導入）を各章の表紙のリードから作り直す
tools/toccheck.mjs    登録簿と章のファイル・目次・用語索引の食い違い（題、読む順、次の章、章の数）を探す
tools/serve.sh        ローカル配信
```

## 見方

- デスクトップ（幅1216px以上）では1画面版。上部バー右上の <kbd>›</kbd>（または <kbd>→</kbd>）だけを押していけば、目次から第1章の場面1へ、
  そこから 1 段階ずつ、章のまとめの次は次の章の場面1へと、第43章の最後まで全ページを通して見られる（<kbd>‹</kbd>・<kbd>←</kbd> で戻る）。
  <kbd>↑</kbd><kbd>↓</kbd> と上部のタブは場面ごとに移る。<kbd>スペース</kbd> で動きを止める／動かす。
  「自動で進む」を入れると、段階は本文の長さに応じて約 12〜30 秒、表紙とまとめは約 15 秒ごとに、章もまたいで最後まで進む。目次の上部バーの「最初から通して見る」「続きから」から始められる。
  URL の末尾は今の場面と段階（<code>#s3</code>、<code>#s3.2</code>）に書き換わるので、再読み込みや共有で同じ所に戻れる。各章のまとめの下には次の章の導入が出る。
  章の上部バーの題を押すと章の一覧の板が開き、別の章へ 1 回で移れる。読んだ章と途中の章には印が付く（このブラウザの localStorage に残る）。
- 用語は <code>glossary.html</code>（用語索引）で探せる。各章のまとめと目次から開ける。
- 図の角の ↓ の札を押すと、場面の上に板が重なり、一つ下の層を見せる（Esc で 1 段ずつ戻る）。板に出る部品は <code>parts.html</code>（部品の見本）で 1 つずつ見られる。ニュースのノートの動きの場面を描く部品は <code>parts.html?set=anim</code>。
- スマートフォンでは縦に読む。段階の操作は画面の下端に、章の番号・題・今の場面は上端の帯に出る。帯を押すと、この章の場面の一覧と章の一覧が開く。
- 動きを減らす設定（prefers-reduced-motion）のときは止まった状態で始まり、「動かす」で動く。

## 検証

```bash
node tools/verify.mjs --nav --overlap chapters/01-denshi.html     # 1章を測る（段階の行き来と文字の重なりも）
node tools/verify.mjs --sizes all --shots /tmp/shots --all-steps chapters/*.html
node tools/shot.mjs chapters/14-router.html --scene 4 --step 2 --at 0,3 --out /tmp/at   # 時刻を指定して撮る
node tools/algobook.mjs && node tools/algocheck.mjs   # アルゴリズムのページのコードと例の出力
```
