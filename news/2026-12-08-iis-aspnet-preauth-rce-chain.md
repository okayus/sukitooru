# IIS と ASP.NET で、認証なしの 1 つの GET がコードを動かせた脆弱性（2026-12-08）
<!-- kind: daily -->
<!-- layer: http -->
<!-- tags: リモートコード実行、Webサーバー、URL、コンパイラ、セキュリティ -->
<!-- prereqs: kernel、Cookie -->
<!-- tag-candidates: IIS、ASP.NET、パストラバーサル -->
<!-- missing: Web アプリの枠組み（Rails・Sinatra）、パストラバーサル -->

- 出典: Searchlight Cyber の勧告 [NemesIIS](https://www.slcyber.io/research/nemesiis)（2026-12-08）と、詳細の記事 [NemesIIS: The Path to RCE in Microsoft IIS](https://www.slcyber.io/research/nemesiis-writeup)（Adam Kues、2026-12-09）。どちらも見つけて調べた本人の記事。
- 話題: [Lobsters](https://lobste.rs/s/dqqbh4) の 7 位（10 点、2026-12-09 20:07 UTC の時点）。
- 調べた時点: 2026-12-10。日刊のノート（自動で選んで書いた）。人は確かめていない。要求の `%E2%80%9D` と `%E2%80%A8` が、UTF-8 の U+201D（右の二重引用符）と U+2028（行の区切り）であることを確かめた。

## 要点

Web サーバーが要求の対象（第21章 場面1）をパスとクエリに切り分ける所のずれから始まる、認証なしの 1 つの GET でサーバーにコードを動かさせる脆弱性の連鎖である。IIS の書き換えが切れ目を誤り、ASP.NET はそのずれに欺かれてパスの検査を通し、Web のルートの外の `.aspx` を開く。そのページを VB のソースに変えるとき、ファイル名に入れた曲がった引用符で文字列が閉じ、残りがコードとして走る。見つけた Searchlight Cyber によれば、Windows Server 2012〜2025 の IIS で ASP.NET Framework を有効にした既定の構成が当たり、アプリを置いていなくてもよい。Microsoft は 2026-12-08 の更新で直した（CVE-2026-142748）。

## どの層の話か <!-- tab: 層 -->

種類は脆弱性の公表と修正（見つけた本人の勧告と、技術の詳細の記事）で、働くのは実行時、IIS が要求を受けて ASP.NET のページを探し、初めてコンパイルするときである。メモリを壊さず、論理の誤りだけでつながる（勧告）。

| 層 | このニュースで起きること | 章と場面 |
|---|---|---|
| 要求の対象 | 攻撃は GET 1 つ。対象のパスに、cookieless の印 `(X(A))`、曲がった引用符で始まる VB のコード、さかのぼる `...` の並び、`..?\..\..` を詰める | [21章 場面1][21-1] |
| カーネルの HTTP の処理 | 要求はまずカーネルの HTTP.sys が読み、構造に直して IIS に渡す。パスのさかのぼりは確かめるが、`?` より後ろはクエリと見て調べない | [9章 場面1][9-1] |
| **パスとクエリの切れ目** | cookieless の印を除いてパスを書き直す IIS の側のコードは、最初の `?` の位置を覚えた後で、`..` の分だけ出力を戻す。覚えた位置は戻さないので切れ目がずれ、クエリにあった `\..\..` がパスに入る | [31章 場面4][31-4] |
| ファイルのパスの検査 | ASP.NET の古いパスの扱いは `...` を `..` と読む。パスが 260 文字以上か `:` を含むと、検査は `\..\` しか探さない。ずれを使って `:` を持ち込み、Web のルートの外の `.aspx` を開く | 教材に無い（パストラバーサル）。近いのは [31章 場面4][31-4] |
| 生成したソース | ASP.NET はページを VB のソースに変え、正規化する前のファイル名を `#ExternalSource("…")` の引用符の間にそのまま書く | [44章 場面1][44-1] |
| 字句解析 | ASP.NET は `"` を含むファイル名を拒むが、VB のコンパイラは `“ ”` や全角の `＂` も引用符と読み、U+2028 を改行と読む。ファイル名の残りがコードになる | [28章 場面1][28-1] |

## 何が起きたか <!-- tab: 動き -->

1 つの GET が、カーネルの HTTP.sys から VB のコンパイラまでの 5 つの段を通る。段ごとに URL とファイル名の読み方が違い、その差をつなぐと、ファイル名の一部がコードとして走る。

```anim stack
title: 1 つの GET が、段ごとに違って読まれる
caption: 1 つの要求が通る所を、上から順に並べた（模式）。名前と順は Searchlight の詳細の記事による。右の道は値の受け渡し。
layer req: 要求（GET 1 つ） | `(X(A))`・`...` の並び・`..?\..\..?x`
layer sys: HTTP.sys（カーネル） | パスのさかのぼりを確かめる
layer flt: IIS の書き換え | `aspnet_filter.dll` が cookieless の印を除く
layer chk: ASP.NET のパスの検査 | 禁じた文字と、さかのぼり
layer gen: ページのソースを作る | `#ExternalSource("ファイル名",行)`
layer vbc: VB のコンパイラ | `Shared Sub New` が走る
step: カーネルは、クエリと見て通す
要求の終わりは `..?\..\..…?x` の形。最初の `?` から後ろは、HTTP.sys にはクエリに見えるので、`\..\..` はさかのぼりとして調べられないまま IIS へ渡る。
show: req sys
send: req -> sys: GET 1 つ
down: req -> 21-http.html#s1: GET の対象に、パスとクエリを詰めた。要求行は、メソッド・対象・版を空白で区切る
down: sys -> 09-os.html#s1: HTTP.sys はカーネルの中で要求を読む。カーネル空間は CPU のモードでユーザー空間と分かれる
step: 書き換えで、切れ目がずれる
`aspnet_filter.dll` は ASP.NET 4 を入れると有効になり、IIS が行き先を選ぶ前に `(X(A))` を除く。`/a/..?q=1` なら、書き直した `/?q=1` は正しいが、切れ目は覚えた位置（先頭から 3 文字の後ろ）に残り、パスは `/?q`、クエリは `=1` になる。
show: flt
send: sys -> flt: 印つきのパス
bad: flt
down: flt -> 31-saba-http.html#s4: 切れ目を決めるのは最初の ?。URL の path と searchpart は、? の前と後ろで切り分ける
step: 禁じた文字とさかのぼりが抜ける
ASP.NET は `:` を禁じるが、確かめるのは `..` を解いた後の `Request.Path` で、ここでは `/` になる。260 文字の上限も同じ値で測る。`FilePath` には `:` が残り、`...` の並びは検査を抜ける。
show: chk
send: flt -> chk: ずれた切れ目
bad: chk
step: ファイル名がソースに入る
開くのは、どの Windows にもある WinSxS の下の `default.aspx`。中身は圧縮したデータで、言語の宣言が無いので VB のページとして扱われる。`#ExternalSource` には、`...` を解く前の長いファイル名が入る。
show: gen
send: chk -> gen: 長いファイル名
bad: gen
down: gen -> 44-security.html#s1: ファイル名を引用符の間にそのままつないだ。つないだ文字が命令の一部として読まれるのが注入
step: 引用符が閉じ、初期化子が走る
ファイル名の `”` の後ろに書いた `Shared Sub New` は型の初期化子で、ページのインスタンスを作るときに 1 度走る。その後で ASP.NET は「先頭の `..` でルートの上へ出られない」誤りを出すが、間に合わない。
show: vbc
send: gen -> vbc: VB のソース
bad: vbc
down: vbc -> 28-compiler.html#s1: VB のコンパイラは曲がった引用符で文字列を閉じる。ソースの文字の列をトークンに切るのが字句解析
```

## 中身 <!-- tab: 中身 -->

### 起きたこと

- 勧告によれば、Windows Server 2012〜2025（現行の全部の版）の IIS で、ASP.NET Framework を使うものが当たる。新しく入れた Windows で IIS と ASP.NET を有効にし、既定の Web サイトのまま再現した。ASP.NET Core は当たらない（詳細の記事）。
- 部品だけでも害がある。パスで決めた認可（`/admin` を拒むなど）をすり抜け、`.js` を静的なファイルとして返す設定では、`.aspx` のソースを読み出せる（詳細の記事）。
- WinSxS の下の道の名前は、過去 8 年で数回しか変わっていない。攻撃者が試す名前はごく少ない（詳細の記事）。
- 2026-12-02 に Searchlight Cyber と OpenAI が Microsoft に知らせ、Microsoft は 12-08 の更新で直した。勧告は技術の詳細を伏せたが、VulnCheck が PoC 付きの記事を出し、GreyNoise が実際の悪用を記録したとして、12-09 に詳細を出した。
- 調べには OpenAI の AI のモデルを使った。同じ IIS を 8 月に別のモデルで調べたときは、知らせるほどのものは見つからなかった（詳細の記事）。

### 原因

- 同じ URL を、IIS と ASP.NET が `FilePath`・`Path`・`PhysicalPath` の 3 つの形で持ち、別々に判断する。形どうしが食い違うと、片方の検査を他方がすり抜ける。記事は、この食い違いが IIS の多くのバグの元だったと書く。
- 古いパスの扱いは、web.config の `httpRuntime` の `targetFramework` が 4.6.2 より前なら既定で有効になる。動かす .NET Framework の版ではなく、この指定で決まる。記事は、多くのアプリが指定しないか 4.6.2 より前にしていると書く。
- IIS が自分でファイルを開くときは、パスの頭に `\\?\` を付けてさかのぼりを解かせない。ASP.NET は付けない。
- 言語を宣言しないページは、VB でコンパイルされる。VB は .NET Framework に初めから入っている。
- `/(X(A))/a/..?` のように、覚えた位置が書き直した出力の終わりより後ろに残ると、クエリとして出力の外のメモリを読む（[26章 場面6][26-6] の範囲外）。不安定で落ちうるので、記事は追っていない。

### 対策

- Microsoft の 2026-12-08 の更新を入れる（CVE-2026-142748）。
- 勧告によれば、OpenAI と作った複数の緩和策を Cloudflare と Akamai に渡し、両社の製品の最初の守りに入れてもらった。中身は書かれていない。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | このニュースでの役割 | 章と場面 |
|---|---|---|
| カーネル空間 | Windows では、カーネルの中の HTTP.sys が HTTP の要求を読んで構造に直す。教材の場面のカーネルはネットワークの中身を解釈しないが、HTTP.sys は解釈する | [9章 場面1][9-1] |
| URL のパスとクエリ | `?` の前がパス、後ろがクエリ。どこで切るかを、HTTP.sys と IIS の書き換えが別々に決めた | [31章 場面4][31-4] |
| Cookie | cookieless は、Cookie を使えないブラウザのために、セッションの札を URL のパスに入れる古い機能。使われなくなったが、既定で有効のまま残る | [21章 場面5][21-5] |
| Web アプリの枠組み | ASP.NET は IIS と同じプロセスで動き、パスの解析などで IIS を何度も呼び戻す。ページは最初の要求でソースに変えてコンパイルし、取っておく | 教材に無い（Web アプリの枠組み）。近いのは [22章 場面5][22-5] |
| 注入 | 外から来た文字を、引用符でくくってソースにつなぐ。引用符を閉じられると、残りが構文として読まれる | [44章 場面1][44-1] |

### 出典と確かさ

- Searchlight Cyber の勧告 [NemesIIS: Pre-Authentication Remote Code Execution in Microsoft IIS and ASP.NET Framework](https://www.slcyber.io/research/nemesiis)（2026-12-08）。当たる範囲、既定の構成での再現、知らせた日、CVE の番号、緩和策を渡した先は、ここから取った。
- 詳細の記事 [NemesIIS: The Path to RCE in Microsoft IIS](https://www.slcyber.io/research/nemesiis-writeup)（Adam Kues、2026-12-09）。3 つの部品の仕組み、要求の形、直した日は、ここから取った。
- 確かめたこと: 要求の `%E2%80%9D`・`%E2%80%A8`・`%E2%80%9C` が UTF-8 の U+201D・U+2028・U+201C であること（Python 3.13.18 の `urllib.parse.unquote` と `unicodedata`）。記事の書く 12-02 が水曜、12-08 が火曜であること（GNU coreutils 9.4 の `date`）。
- 確かめていないこと: Microsoft の更新ガイドの [CVE-2026-142748](https://msrc.microsoft.com/update-guide/vulnerability/CVE-2026-142748) は JS で描くページで、本文を読めていない。直した日と CVE の番号は Searchlight の記述による。VulnCheck の記事と GreyNoise の観測は読んでいない（記事は悪用の時刻を 23:24:59 UTC と書くが、日付は無い）。手元に Windows が無く、何も動かしていない。
- 出典どうしの差: 勧告は、詳細の記事に検出の手引きと推奨の緩和策を載せると書いたが、読んだ時点の詳細の記事には無い。

[9-1]: https://sukitooru.shiraoka.workers.dev/chapters/09-os.html#s1
[21-1]: https://sukitooru.shiraoka.workers.dev/chapters/21-http.html#s1
[21-5]: https://sukitooru.shiraoka.workers.dev/chapters/21-http.html#s5
[22-5]: https://sukitooru.shiraoka.workers.dev/chapters/22-server.html#s5
[26-6]: https://sukitooru.shiraoka.workers.dev/chapters/26-kata.html#s6
[28-1]: https://sukitooru.shiraoka.workers.dev/chapters/28-compiler.html#s1
[31-4]: https://sukitooru.shiraoka.workers.dev/chapters/31-saba-http.html#s4
[44-1]: https://sukitooru.shiraoka.workers.dev/chapters/44-security.html#s1
