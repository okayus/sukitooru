# Rust に書き換えた、ファイルシステム bcachefs の 1.40.0 版（2026-12-12）
<!-- kind: daily -->
<!-- layer: type -->
<!-- tags: Rust、メモリ安全、カーネルモジュール、Linux -->
<!-- prereqs: 解放後の使用、所有権、パッケージ管理 -->
<!-- tag-candidates: ファイルシステム、bcachefs -->
<!-- missing: 継続渡し、FUSE -->

- 出典: bcachefs-tools の [Changelog](https://evilpiepirate.org/git/bcachefs-tools.git/tree/Changelog.mdwn) の 1.40.0 と 1.40.1 の項（Kent Overstreet、どちらも 2026-12-12）。開発元のリリースノート。
- 話題: [Lobsters](https://lobste.rs/s/fo3c2p) の 1 位（作った本人の Patreon の記事「And now we are Rust」、46 点・コメント 8）、2026-12-13 20:12 UTC の時点。
- 調べた時点: 2026-12-14。日刊のノート（自動で選んで書いた）。人は確かめていない。手元の rustc で、RUSTC_BOOTSTRAP が無いと `#![feature]` を書いたクレートを作れないことを確かめた。

## 要点

Linux のファイルシステム bcachefs の 1.40.0 版で、カーネルのモジュールまで含めたコードを C から Rust に書き換えた、型とメモリの安全（第26章 場面6）の層の話である。開発元の Changelog によれば、2026-12-12 の版で、自前に持つカーネルの Rust の支えの継ぎ目のコードを除き、C は残っていない。訳した後に unsafe を減らす作り直しなどをし、書き換えの途中で C のコードの誤りが見つかった。モジュールを作るには rustc などの Rust の道具が要り、同じ日の 1.40.1 で包みの誤りを直した。

## どの層の話か <!-- tab: 層 -->

種類はリリースで、中心は実装の言語を替える変更である（同じ版に機能の追加とディスクの形式の変更も入る）。働くのは、モジュールを作るとき（Rust の道具が要る）と、カーネルで動くとき（動くコードが Rust になる）である。表は、コードを書く所から、作ってつなぎ、動く所までの順に並べた。

| 層 | このニュースで起きること | 章と場面 |
|---|---|---|
| **メモリ安全** | C から Rust に訳した後、unsafe を減らす作り直しをした。書き換えで見つかった C の誤りの 1 つは、B 木のノードの読み直し（read retry）が、解放済みのバッファに読み込んでいたこと（解放後の使用） | [26章 場面6][26-6] |
| 継続渡しから async へ | 手で書いた C の継続渡し（待つ処理の続きを渡す書き方）を、Rust の async に直した | 教材に無い。近いのは [42章 場面6][42-6]（async／await は then の連鎖を文で書く形） |
| クレートを集める | `dkms install` は、モジュールに要るクレートを、cargo がソースを持つ所（レジストリ、git、tarball の `vendor/`、ディストリビューションのレジストリ）から写す。モジュールを作る間は外から取らない | [45章 場面4][45-4] |
| **カーネルにつなぐ** | rustc 1.89 以上・bindgen・カーネルのヘッダが要る。Rust で作った 7.4 以降のカーネルで rustc も同じなら、カーネルの Rust の支えを使い、そうでなければ自前に持つ写しを作る（rust-src が要る）。作ってあるモジュールなら Rust は要らない | [45章 場面5][45-5] |
| ユーザー空間でも | ファイルシステムを FUSE のデーモンとしても動かせる。1.40.0 の道具は libfuse3 に頼らず、fuser のクレートが `/dev/fuse` と直にやりとりする | [9章 場面1][9-1] |

## 中身 <!-- tab: 中身 -->

### それまで

- bcachefs.org によれば、Linux 6.18 からカーネルと一緒に配られず、6.16 以降のカーネルに向けて DKMS のモジュールで配る。
- 1.37.0（2026-03-15）でユーザー空間の部分を Rust に移し、カーネルの側を移す試しの場と書いた。1.38.7（2026-07-03）で、CONFIG_RUST の無いカーネルでも、カーネルの Rust の支えの木を自前に持ち、Rust の部分を含むモジュールを作れるようにした。
- C のころは、移植のための互換をヘッダで取っていた。Changelog は、それが扱いにくかったと書く。

### 1.40 で変わったこと

- 移植の層は `os/` にまとめた。ライブラリを nostd のクレートに切り出して、この層も減らすと書く。
- 書き換えで見つかった C の誤りとして 8 件を挙げる（一覧は一部と断る）。圧縮した extent の修復が、データより長い範囲にチェックサムをかけていた。B 木のノードを読むときに不正なキーを落とすと、bset の残りを切り捨てていた。書き込みが、自分の extent しか返さない mempool のメモリを待ちえた。
- 道具は libuuid・libaio・libunwind・libudev・libfuse3・libkeyutils・libsodium と Python に頼らない。パスフレーズからの鍵は RustCrypto の scrypt で作り、libsodium と同じ鍵になることをテストで固定した。
- 1.40.1 で、オプション・enum・enum の値の集合・フラグの語を型で表し、整数と手で組んだマスクを置き換えた（状態を整数でなく enum で持つ例は [29章 場面4][29-4]）。

### 残ること

- unsafe を減らすのは作り直しの目的の 1 つで、残る量は Changelog に無い。
- Rust の最低の版は 1.85 から 1.89 に上がった。DKMS は、RANDSTRUCT で作ったカーネルと、Rust 無しで CFI を有効にしたカーネルを断る。
- 1.40.0 は Cargo.toml の版が 1.39.7 のままタグを付け、DKMS が入れたソースも modinfo も 1.39.7 と出した。tarball は、`.cargo/config.toml` から RUSTC_BOOTSTRAP を決める `[env]` の節が抜けて作れなかった。どちらも同じ日の 1.40.1 で直した。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | このニュースでの役割 | 章と場面 |
|---|---|---|
| カーネルとユーザー空間 | bcachefs はカーネルのモジュールとして動き、道具と FUSE のデーモンはユーザー空間で動く | [9章 場面1][9-1] |
| カーネルモジュール | 走っているカーネルに後から読み込み、カーネルが公開した記号にだけつなぐ。Rust のモジュールは、カーネルの Rust の支えか、自前の写しを使う | [45章 場面5][45-5] |
| FUSE | ファイルシステムをユーザー空間のプログラムに受け持たせる、カーネルの口。1.39.7 の項は、性能と機能でカーネルの版に及ばず、回復の手段にすると書く | 教材に無い。近いのは [9章 場面1][9-1] |
| メモリ安全 | 長さと寿命を言語に確かめさせる。Rust は所有と借用をコンパイル時に確かめる | [26章 場面6][26-6] |
| 継続渡し | 待つ処理の続きを関数として渡し、終わったら呼ばせる書き方。async はそれを文の並びで書かせる | 教材に無い。近いのは [42章 場面6][42-6] |

### 出典と確かさ

- bcachefs-tools の [Changelog](https://evilpiepirate.org/git/bcachefs-tools.git/tree/Changelog.mdwn)。開発元のリリースノート。1.40.0 と 1.40.1（どちらも 2026-12-12）の項から、書き換え・作るときの要件・見つかった誤り・包みの誤りを取った。1.37.0（2026-03-15）・1.38.7（2026-07-03）・1.39.7（2026-10-04）の項で、それまでの移し方と FUSE を補った。
- [bcachefs.org](https://bcachefs.org/)（2026-12-14 に読んだ）。カーネルと一緒に配られなくなったことと、DKMS で配ることは、ここから取った。
- git の[タグの一覧](https://evilpiepirate.org/git/bcachefs-tools.git/refs/tags): v1.40.0 は 2026-12-12 06:32:36 -0500、v1.40.1 は 17:02:31 -0500。
- 確かめたこと: 手元の rustc 1.97.0 で、`#![feature]` を書いたクレートは、RUSTC_BOOTSTRAP が無いと E0554 で止まり、`RUSTC_BOOTSTRAP=1` では作れた。2026-12-12 が土曜で、Changelog の曜日と合う（GNU coreutils 9.4 の date）。
- 確かめていないこと: 話題になったのは作った本人の Patreon の記事だが、機械的な取得を拒み（403）、読んでいない。ノートは Changelog と bcachefs.org による。残る unsafe の量とコードの行数は Changelog に無い。DKMS が一部のカーネルを断る理由と、カーネルの Rust の支えを使うのに同じ rustc を求める理由も、Changelog に無い。bcachefs を作って動かしてはいない。

[9-1]: https://sukitooru.shiraoka.workers.dev/chapters/09-os.html#s1
[26-6]: https://sukitooru.shiraoka.workers.dev/chapters/26-kata.html#s6
[29-4]: https://sukitooru.shiraoka.workers.dev/chapters/29-imi.html#s4
[42-6]: https://sukitooru.shiraoka.workers.dev/chapters/42-monad.html#s6
[45-4]: https://sukitooru.shiraoka.workers.dev/chapters/45-build.html#s4
[45-5]: https://sukitooru.shiraoka.workers.dev/chapters/45-build.html#s5
