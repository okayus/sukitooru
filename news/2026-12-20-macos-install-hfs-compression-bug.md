# 圧縮されたファイルを空に見せる、macOS の install -C の 17 年前からの不具合（2026-12-20）
<!-- kind: daily -->
<!-- layer: os -->
<!-- tags: macOS、証明書、TLS -->
<!-- prereqs: kernel、認証局、証明書の失効 -->
<!-- tag-candidates: ファイルシステム、データ圧縮 -->
<!-- missing: ファイルシステム、透過圧縮（読むときに戻す圧縮）、拡張属性（xattr） -->

- 出典: [A 17 year old macOS bug](https://blog.yossarian.net/2026/12/20/a-17-year-old-macos-bug)（William Woodruff、2026-12-20）。不具合に当たった CI を調べた本人の記事。
- 話題: [Hacker News](https://news.ycombinator.com/item?id=50979750) の 22 位（61 点・コメント 4）と [Lobsters](https://lobste.rs/s/prxzq7) の 4 位（5 点）、2026-12-20 20:12 UTC の時点。
- 調べた時点: 2026-12-21。日刊のノート（自動で選んで書いた）。人は確かめていない。記事の再現の手順のうち、圧縮していないファイルの大きさと区画の数を Linux で確かめた。

## 要点

OS のカーネル（第9章）が利用者のプログラムから隠しているファイルの圧縮が、隠しきれずに表に出る不具合の話である。macOS の `install -C` は、写し先と中身が同じで写さないときも、写し元のファイルのフラグを写し先に写す。写し先が透過圧縮されたファイルだと圧縮の印のフラグが消え、ファイルは空に見える。uv を作る Astral の William Woodruff は、CI で証明書の束 `/etc/ssl/cert.pem` がこうして空になり git の HTTPS が止まった原因を突き止め、2009 年の OS X 10.6 からある不具合だと書く。

## どの層の話か <!-- tab: 層 -->

種類は調べたものの報告（不具合の原因の調べ）で、働くのは実行時である。表は、CI の手当てから git が止まるまでの順に並べた。

| 層 | この記事で起きること | 章と場面 |
|---|---|---|
| 信頼の起点 | 鍵が漏れた eMudhra の中間 CA を信じないため、Astral は macOS の CI で、証明書の束から親のルートを外した。束には中間 CA だけを外す書き方が無い | [44章 場面6][44-6] |
| ルートストア | macOS には 2 つある。Apple の API が使う Trust Store は回線で更新され、curl や git が読む `/etc/ssl/cert.pem` は、筆者の見る限り OS の版でしか変わらない | [20章 場面4][20-4] |
| システムコール | `install -C` は、写し先と中身が同じでも、`fchflags()` で写し先のフラグを写し元に合わせる | [9章 場面3][9-3] |
| **ファイルシステム** | 透過圧縮したファイルにはフラグ `UF_COMPRESSED` が付き、本体は空で、圧縮したデータを別の置き場に持つ。フラグが消えると、ファイルは空に見える | 教材に無い（ファイルシステム、透過圧縮、拡張属性）。近いのは [9章 場面1][9-1] |
| 証明書の検証 | 空に見える束を libcurl が読み込めず、git の HTTPS の接続が止まった | [20章 場面4][20-4] |

## 何が起きたか <!-- tab: 動き -->

Apple が直して圧縮した束に、同じ中身を `install -C` で書き戻すと、フラグだけが写り、束は空に見えた。

```anim mem
title: フラグが消え、圧縮したデータが読まれなくなる
caption: 左は cert.pem のフラグと、触れるプログラム。右は cert.pem のデータの置き場（模式）。フラグの矢印は、読むときにデータを取る所を指す。破線は読まれなくなった置き場。
left: フラグと触れるプログラム
right: cert.pem のデータの置き場
ptr fl: ファイルのフラグ | `UF_COMPRESSED` -> rsrc
ptr ins: `install -C` | 一時ファイルのフラグを写す
ptr cl: libcurl | 束を読み込む
block data: データフォーク | ファイルの本体。圧縮すると空
block dec: `com.apple.decmpfs` | `fpmc`・種類 8・元は 322786 バイト
block rsrc: リソースフォーク | 圧縮したデータ
step: Apple の直した束は圧縮してある
GitHub の macOS のイメージ 20261207.0551.1 は macOS 26.7.3 で、Apple が eMudhra の分を直した `cert.pem` を持つ。`ls -lO` は `compressed` のフラグを示し、読むとリソースフォークの圧縮したデータが戻される。
x: fl rsrc
down: fl -> 09-os.html#s1: 圧縮したデータを戻すのはカーネルで、束を読むプログラムはユーザー空間にいる
step: 同じ中身を install -C で書き戻す
CI の手当ては、`awk` で束から eMudhra の中間 CA の親のルートを外した一時ファイルを作り、`install -C` で書き戻す。Apple の直しとバイト単位で同じなので、`install -C` は中身を写さない。
show: ins
down: ins -> 44-security.html#s6: 一時ファイルはルートを外した束で、漏れた中間 CA を信じないよう鎖の起点を減らす
step: フラグだけが写り、印が消える
写さないときも、`install` は終わり近くで `fchflags()` を呼び、写し先のフラグを写し元に合わせる。一時ファイルは圧縮されていないので `UF_COMPRESSED` が消え、圧縮したデータは置き場に残ったまま読まれなくなる。
set: fl = ファイルのフラグ | 無し
point: fl -> data
bad: dec rsrc
x: ins fl
down: ins -> 09-os.html#s3: install のフラグの書き換えも、カーネルに番号で頼むシステムコール
step: 束が空に見え、git が止まる
フラグの無い束では空のデータフォークが読まれ、ファイルは空に見える。libcurl の `X509_STORE_load_locations()` が失敗し、git は「error setting certificate verify locations」で止まった。
show: cl
send: data -> cl: 0 バイト
x: cl data
down: cl -> 20-tls.html#s4: libcurl が読む束は、連鎖の起点として最初から信じるルートを並べたルートストア
step: 回避：同じなら install しない
Astral は `cmp -s` で比べ、中身が違うときだけ `install` を呼ぶように直した。Apple の直しと同じなら何も呼ばないので、フラグも圧縮したデータもそのまま使われる。
hide: cl
ok: dec rsrc
set: fl = ファイルのフラグ | `UF_COMPRESSED`
point: fl -> rsrc
set: ins = `install` | 違うときだけ呼ぶ
x: ins fl
```

## 中身 <!-- tab: 中身 -->

### 経緯

- 筆者によれば、eMudhra の件で Apple は Trust Store の側の失効を比較的早く配ったが、`/etc/ssl/cert.pem` は 1 か月以上古いままだった。Windows（CTL の仕組み）と Linux の配布物（ca-certificates のパッケージ）は、OS の更新でおおむね済んだ。
- Astral の手当て deMudhra は、Homebrew の束と `cert.pem` から親のルート（スクリプトでは eMudhra の emSign の 3 つと Comodo の AAA Certificate Services）を外し、`security` コマンドで Trust Store の中間 CA を信頼しなくする。
- 手当ては数週間うまく動いた。その後、一部の実行でだけ git が止まり、止まったのは Apple が束を直した版のイメージの上だった。
- 止まった git は Homebrew のもので、macOS の libcurl を使う。libcurl は macOS の LibreSSL を、LibreSSL は Trust Store でなく `cert.pem` を使う。

### 原因

- 透過圧縮（HFS compression）は、筆者の調べでは 2009 年の OS X 10.6 で入り、HFS+ と APFS で働く。圧縮したファイルの本体は空で、圧縮したデータは、小さければ拡張属性 `com.apple.decmpfs` に、大きければリソースフォークに置く。
- 2 つの属性は `xattr` では見えない。筆者は `XATTR_SHOWCOMPRESSION` を付けた `listxattr(2)`・`getxattr(2)` で読んだ。種類 8 は公開の API に無く、筆者は LZVN に包みを足した形式と見る。
- 筆者の見る限り、`install` は 2001 年の OS X 10.1 から、ほぼ同じ `fchflags` の呼び出しを持つ。10.6 で圧縮のフラグが加わった後も直されず、筆者はこれを 17 年と数える。man の `-C` の「file flags」は、モードや持ち主でなく BSD のファイルのフラグを指す。
- 再現: `x` の 65,536 行（131,072 バイト、512 バイトの区画 256 個）を `tar --hfsCompression` で圧縮した写しは 8 区画で、`install -C` の後は 0 バイト・8 区画になった。もう一度 `install -C` すると中身が違うので写し、読めるようになるが、フラグは消えたままである。

### 直し方

- 消えたフラグは、文書に無い `chflags compressed` でも戻せる。筆者は、Apple が `cert.pem` の圧縮をやめたときにファイルを壊しうるとして、使わなかった。
- 筆者の案は 2 つ。`install` が写し先の `UF_COMPRESSED` を確かめてからフラグを写すか、フラグを消したら XNU がその場で圧縮を戻す。筆者は後者のほうが根本の直しになると見る。
- 記事は、Apple への報告と直しの予定に触れていない。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | この記事での役割 | 章と場面 |
|---|---|---|
| カーネルとユーザー空間 | 圧縮を戻すのはカーネルの側で、`install`・git・libcurl はユーザー空間から頼む | [9章 場面1][9-1] |
| システムコール | `install` は `fchflags(2)` でフラグを書き換え、筆者は `getxattr(2)` で隠れた属性を読んだ | [9章 場面3][9-3] |
| 透過圧縮 | ファイルシステムが圧縮して置き、読むときに戻す。macOS ではフラグ `UF_COMPRESSED` が印 | 教材に無い（透過圧縮）。近いのは [9章 場面1][9-1] |
| 拡張属性 | ファイルの本体とは別に持つ、名前の付いたデータ。圧縮したデータの置き場になる | 教材に無い（拡張属性）。近いのは [9章 場面1][9-1] |
| ルートストアと失効 | 連鎖の起点として最初から信じるルートの一覧。漏れた中間 CA は、失効の一覧で止めるか、束から親のルートを外して止める | [20章 場面4][20-4]、[44章 場面6][44-6] |

### 出典と確かさ

- [A 17 year old macOS bug](https://blog.yossarian.net/2026/12/20/a-17-year-old-macos-bug)（William Woodruff、2026-12-20）。不具合に当たった CI を調べた本人の記事で、このノートの事実はすべてここから取った。
- 確かめたこと: 再現の手順の圧縮していないファイルが 131,072 バイト、512 バイトの区画 256 個になることを、Linux（ext4）で GNU coreutils 9.4 の `yes`・`head`・`stat` を使って確かめた。macOS の `jot -b x 65536` の代わりに `yes x | head -n 65536` で作った。
- 確かめていないこと: macOS では動かしていない（この実行の環境は Linux）。`install` と XNU のソースは、記事のリンク先を開いていない。圧縮した写しの 8 区画、種類 8 の形式、`cert.pem` の属性の中身は、記事に書かれた値である。
- 補足: Hacker News には、`install` よりも、フラグを消しても圧縮を戻さないファイルシステムの側の不具合だとするコメントがある。筆者の 2 つ目の案と同じ向きである。
- 日付: 記事は、不具合に当たった日を書いていない。ノートの日付は記事の日付にした。

[9-1]: https://sukitooru.shiraoka.workers.dev/chapters/09-os.html#s1
[9-3]: https://sukitooru.shiraoka.workers.dev/chapters/09-os.html#s3
[20-4]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s4
[44-6]: https://sukitooru.shiraoka.workers.dev/chapters/44-security.html#s6
