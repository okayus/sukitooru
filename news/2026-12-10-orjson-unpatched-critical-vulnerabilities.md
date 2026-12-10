# 直されないまま公表された、Python の JSON ライブラリ orjson の脆弱性（2026-12-10）
<!-- kind: daily -->
<!-- layer: algo -->
<!-- tags: デシリアライズ、データ構造、Python、セキュリティ -->
<!-- prereqs: process、構文解析、パッケージ管理 -->
<!-- tag-candidates: JSON、ハッシュ表 -->
<!-- missing: JWT（JSON Web Token） -->

- 出典: Trail of Bits の記事 [Unpatched critical vulnerabilities in orjson](https://blog.trailofbits.com/2026/12/10/unpatched-critical-vulnerabilities-in-orjson/)（Alexis Challande・William Tan（Trail of Bits）と Predrag Gruevski（OpenAI）、2026-12-10）。見つけて調べた本人の記事。
- 話題: [Hacker News](https://news.ycombinator.com/item?id=50837317) の 15 位（171 点）と [Lobsters](https://lobste.rs/s/ovxbaa) の 4 位（18 点）。どちらも 2026-12-10 20:12 UTC の時点。
- 調べた時点: 2026-12-11。日刊のノート（自動で選んで書いた）。人は確かめていない。orjson は動かさず、PyPI の記録で版の日付を、3.13.0 のソースで鍵のキャッシュの作りを確かめた。

## 要点

Python の JSON ライブラリ orjson で、鍵の文字列を使い回すハッシュ表（第27章 場面3）が衝突した 2 つの鍵を見分けない脆弱性などが、作者が直さないまま公表された。ハッシュの値をぶつけるように選んだ鍵は、前に読んだ別の鍵（記事の例は `admin`）として辞書に入り、正しい署名の JWT の中身でも、別の利用者の要求でも起きる。見つけた Trail of Bits と OpenAI によれば、信頼できない値を JSON に書き出すときにコードを動かせる欠陥もあり、最新の 3.13.0 まで当たる。Trail of Bits は標準の `json` などへ移るよう勧め、移るまでの分岐 meteorjson を 2027-05-31 まで保守する。

## どの層の話か <!-- tab: 層 -->

種類は脆弱性の公表（見つけて調べた本人の記事）で、直した版は出ていない。働くのは実行時で、表の欠陥は、アプリが外から来た JSON を `orjson.loads` で辞書に直すときに起きる。

| 層 | このニュースで起きること | 章と場面 |
|---|---|---|
| JWT のタグ | 記事の例では、サーバーが共通の鍵で作るタグ（HS256）を付けた JWT を発行する。攻撃者は欄の名前の一部か全部を選べるだけで、タグは作らない。届いたトークンのタグは合う | [20章 場面6][20-6] |
| 境界のパース | タグの合った中身を `orjson.loads` で辞書にする。標準の `json.loads` では `{'admin': False, 'group:tkim2bobgfja6gmln7n': True}` だが、orjson では `{'admin': True}` になる | [29章 場面5][29-5] |
| **鍵のキャッシュ** | 64 バイト以下の鍵は、xxh3 の 64 ビットの値で 2048 の置き場を引く。値が等しければ、文字列を比べずに前に作った鍵を返す。ハッシュに秘密の種は混ぜない | [27章 場面3][27-3] |
| プロセスの中の表 | 表はプロセスに 1 つで、`loads` の呼び出しをまたいで残る。前の要求が置いた鍵を、後の別の要求が引く | [9章 場面2][9-2] |
| 依存の依存 | orjson に直接依存するパッケージは約 3,000、間接は約 17,000 で、1 日に約 800 万回ダウンロードされる。記事は、依存の依存に orjson が残るかを `uv tree --invert` で調べる手順を示す | [45章 場面4][45-4] |

## 何が起きたか <!-- tab: 動き -->

後の要求の別の鍵が、前の要求の置いた `admin` に化ける。orjson の鍵のキャッシュは、ハッシュの値がぶつかった 2 つの鍵を見分けない。

```anim seq
title: 別の鍵が `admin` として読まれる
caption: 列はアプリ・`orjson.loads`・鍵のキャッシュで、下へ時間が進む。要求と鍵は記事の例（要求 2 の鍵は途中を略した）。キャッシュの中は orjson 3.13.0 のソースによる。
actor app: アプリ | 同じプロセスで要求を扱う
actor lib: `orjson.loads` | JSON を辞書にする
actor kc: 鍵のキャッシュ | 置き場は 2048
msg m1: app -> lib: 要求 1 `{"admin":false}`
msg m2: lib -> kc: `admin` の xxh3 の値で引く
note n1: kc: 文字列 `admin` を作って置く
msg m3: app -> lib: 要求 2 `{"group:tkim…":true}`
msg m4: lib -> kc: 別の鍵の xxh3 の値で引く
note n2: kc: 同じ値なので `admin` を返す
msg m5: lib -> app: `{'admin': True}`
step: 前の要求が `admin` を置く
`loads` は鍵を Python の文字列にするとき、64 バイト以下なら先にこの表を引く。無ければ文字列を作り、xxh3 の値と組にして置く。表は Rust の `static` で、プロセスに 1 つだけあり、要求をまたいで残る。
show: m1 m2 n1
down: m2 -> 27-algorithm.html#s3: 鍵を xxh3 の値に変えて置き場を引く。鍵から置き場所を計算するのがハッシュ表
down: n1 -> 09-os.html#s2: 表はプロセスに 1 つで、要求をまたいで残る。プロセスは自分のアドレス空間を持つ
step: 値の同じ別の鍵が来る
要求 2 の鍵 `group:tkim2bobgfja6gmln7n` は、記事が示した攻撃者の鍵である。表が比べるのは 64 ビットの値だけで、鍵の文字列は比べないので、置いてあった `admin` を返す。値は公開の既定の種で計算し、記事は狙ってぶつけられると書く。
show: m3 m4 n2
bad: n2
step: 辞書の鍵がすり替わる
返る辞書の鍵は `admin` で、アプリはそれを信じて使う。1 回の `loads` の中でも起き、記事の JWT の例では、後の鍵が前の `admin` の値を `True` で上書きした。標準の `json.loads` は鍵を元のまま返す。
show: m5
bad: m5
down: m5 -> 29-imi.html#s5: 返る辞書を、アプリは信じて使う。外から来たバイトは入口で一度だけ型に作り直す
```

## 中身 <!-- tab: 中身 -->

### 起きたこと

- Trail of Bits は 2026-07-25 に、OpenAI は 08-19 に、別々に見つけた。どちらも試験でコードを動かせた。キャッシュの欠陥は OpenAI の研究者が見つけた。2 つの組は、調べに GPT-5.6・GPT-6・GPT-6 Cyber を使った。
- もう 1 つの種類は、信頼できない値を JSON に書き出すとき（シリアライズ）にコードを動かせる欠陥である。記事は見本のアプリで欠陥の 1 つを突く動画を示すが、この欠陥の仕組みは書いていない。
- 当たるのは最新の 3.13.0、3.12 と 3.11 の全部、少なくとも 3.10.6（2024-07）まで。それより古い版も当たりうるので、記事は版を戻して避けないよう求める。
- CVE は 5 つ。OpenAI の CNA が 10-15 に 3 つ（CVE-2026-111182・111186・111189）、CERT が 11-02 に 2 つ（CVE-2026-120505・120506）を割り当てた。記事は、どれがどの欠陥かを書いていない。

### 直らない経緯

- Trail of Bits は 08-06 から orjson の作者に 2 度知らせ、OpenAI と CERT も連絡を試みた。PSF の Seth Larson は何度も問い合わせたが、返事は 08-26 の 1 度だけで、作者は欠陥を認めず、脅威モデル（何を信頼する前提か）も示さなかった。
- その間に作者は 3.12.0（08-14、コードを書き直した版）と 3.13.0（10-07）を出したが、どちらも直していない。
- Seth Larson が 09-08 に決めた 11-17 の期限（Trail of Bits の連絡から 103 日、OpenAI から 90 日）が過ぎ、2 つの組は 11-23 から一緒に進めて、12-10 に公表した。

### 対策

- 記事は、標準ライブラリの `json` か `pydantic_core` へ移るよう勧める。orjson は標準の `json` の約 10 倍速く、NumPy の型を扱えるので、移りにくい場合がある。すぐ移れないときは、分岐の meteorjson を使う。
- meteorjson は orjson 3.13 と同じ API で、変更は見つけた欠陥の修正（と CI の改善）だけ。信頼の境目を明示した脅威モデルを足した。Trail of Bits は 2027-05-31 まで確かめた脆弱性を直すが、その後の保守も引き継ぎも約束していない。
- 依存の依存に orjson が残り、それを外した版も無いときは、`meteorjson[orjson]` を入れると、import のフックがほかのパッケージの `import orjson` も meteorjson へ向ける。orjson がフックより先に読み込まれると失敗しうる。フックは orjson を消さないので、uv では `exclude-dependencies` で解決から外せる。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | このニュースでの役割 | 章と場面 |
|---|---|---|
| プロセス | 表はプロセスに 1 つあり、同じプロセスが扱う要求どうしで共有される。攻撃者の要求が、別の利用者の要求の読み方を変えうる | [9章 場面2][9-2] |
| 改ざん検出のタグ | JWT（JSON の欄に署名を付けた札。教材に無い）の HS256 は、鍵を持つ側だけが作れるタグを付ける。タグはバイトが発行したときのままだと示すが、どう読まれるかは守らない | [20章 場面6][20-6] |
| ハッシュ表と衝突 | 表に使うハッシュ関数は速さが目的で、衝突は鍵そのものを比べて見分ける。狙ってぶつける攻撃には、秘密の乱数を混ぜたハッシュ関数で備える。orjson の表は、鍵を比べず、秘密も混ぜなかった | [27章 場面3][27-3] |
| 境界でのパース | 外から来たバイトは入口で一度だけ値に直し、中ではそれを信じる。入口の読み手が誤ると、後の確かめは誤った値を信じる | [29章 場面5][29-5] |
| 依存の依存 | パッケージは、書いた依存の依存も取り込む。orjson を直接書いていなくても、依存のどこかにあれば当たる | [45章 場面4][45-4] |

### 出典と確かさ

- Trail of Bits の記事 [Unpatched critical vulnerabilities in orjson](https://blog.trailofbits.com/2026/12/10/unpatched-critical-vulnerabilities-in-orjson/)（2026-12-10）。当たる版、依存の数、2 種類の欠陥、キャッシュの例、知らせた経緯と日付、CVE の番号、勧める対策は、ここから取った。
- 確かめたこと: PyPI の JSON の API で、3.10.6 が 2024-07-02、3.12.0 が 2026-08-14、3.13.0 が 2026-10-07 に上がり、2026-12-10 20 時（UTC）の時点の最新が 3.13.0 であること。3.13.0 の sdist（SHA-256 が PyPI の記録と一致）を動かさずに読み、`src/deserialize/pyobject.rs` が 64 バイト以下の鍵を `xxh3_64`（既定の種）の値で引くこと、`cache.rs` の表が置き場 2048 の直接写像の `static` で、同梱の associative-cache 3.0.1 が 64 ビットの値だけを比べることを見た（GIL を外した CPython の作りでは、鍵はこの表を通らない）。記事の 103 日と 90 日は、GNU coreutils 9.4 の `date` で確かめた。
- 確かめていないこと: 記事の 2 つの鍵の xxh3 の値が等しいことは計算していない（手元に xxhash の道具が無い）。値しか比べないソースと、記事の例の結果から読んだ。書き出す側の欠陥の仕組みと、5 つの CVE の記録は読んでいない（CVE の記録のページは JS で描く）。meteorjson と orjson の GitHub のページは、この実行の環境からは開けなかった（403）。
- 出典どうしの食い違いは見つからなかった。

[9-2]: https://sukitooru.shiraoka.workers.dev/chapters/09-os.html#s2
[20-6]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s6
[27-3]: https://sukitooru.shiraoka.workers.dev/chapters/27-algorithm.html#s3
[29-5]: https://sukitooru.shiraoka.workers.dev/chapters/29-imi.html#s5
[45-4]: https://sukitooru.shiraoka.workers.dev/chapters/45-build.html#s4
