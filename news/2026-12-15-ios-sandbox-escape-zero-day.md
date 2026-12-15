# 直る前に公開された、iOS のサンドボックスを出る脆弱性 hotd0g（2026-12-15）
<!-- kind: daily -->
<!-- layer: os -->
<!-- tags: OS、セキュリティ -->
<!-- prereqs: process -->
<!-- tag-candidates: サンドボックス、iOS、認可 -->
<!-- missing: 認可（要求ごとに権限を確かめる）、パストラバーサル、ゼロデイ -->

- 出典: lostfnm のリポジトリ [hotd0g](https://github.com/lostfnm/hotd0g) の README（日付が無く、2026-12-15 は投稿の日）。見つけて Apple に報告した本人の説明。
- 話題: [Hacker News](https://news.ycombinator.com/item?id=50906571) の 1 位（1129 点・コメント 531、2026-12-15 20:12 UTC の時点）。
- 調べた時点: 2026-12-16。日刊のノート（自動で選んで書いた）。人は確かめていない。実行して確かめたのは日数の計算だけ。

## 要点

iOS のアプリのサンドボックス（第44章 場面4）を、権限の多い別のプロセスに IPC で頼んで越える脆弱性（第9章 場面2）を、見つけた研究者 lostfnm が直る前に公開した。Shortcuts を支えるデーモン siriactionsd の XPC のメソッドの 1 つが、呼び出したアプリの許可を確かめずにブックマークを解き、そのファイルを開ける印を付けて返していた。PhotosFileProvider のパストラバーサルと組むと、ほかのアプリのデータを読み書きできる。研究者は 2026-07-24 に Apple に報告し、報告が動かないまま修正の見込みも消えたとして公開した。

## どの層の話か <!-- tab: 層 -->

種類は脆弱性の公表（見つけた本人が、直る前に書いた README）で、働くのは実行時である。表は、アプリの頼みが壁を越える順に並べた。

| 層 | このニュースで起きること | 章と場面 |
|---|---|---|
| アプリのサンドボックス | アプリは、サンドボックスの外のファイルをふつうは開けない。外の 1 つのパスを開くには、そのパスだけを開ける「サンドボックスの拡張」を受け取って使う。ブックマークを iOS に解かせると、拡張を付けた URL が返る | [44章 場面4][44-4] |
| プロセスの間の IPC | siriactionsd は、利用者 `mobile` で動き、サンドボックスの例外を多く持つ別のプロセスである。mach のサービス `com.apple.siri.VoiceShortcuts.xpc` で、約 70 のメソッドを XPC で開く | [9章 場面2][9-2] |
| **許可の確かめ** | ほかのメソッドはどれも、呼び出したアプリを `VCAccessSpecifier` で確かめる。ブックマークを解いてよいかを決めるのは、その `allowFileBookmarksAccess` である。`resolveBookmarkData:completion:` だけが、この確かめを使わない | 教材に無い（認可）。近いのは、受ける側が頼みの中身を確かめる [44章 場面4][44-4] |
| 改ざん検出のタグ | ブックマークの識別子は、提供者・ドメイン・項目と、その 3 つにかけたアプリごとの HMAC-SHA256（blob）を持つ。siriactionsd が解く道は blob を確かめず、本物の blob のまま提供者と項目を替えても解けた | [20章 場面6][20-6] |
| パスの解決 | 提供者を PhotosFileProvider に、項目を `../../../../Data/Application` にすると、提供者の木の外にある、ほかのアプリのコンテナを指す。止めるのは PhotosFileProvider 自身のサンドボックスの許可だけだった | 教材に無い（パストラバーサル）。近いのは、値の文字が構文として読まれる [44章 場面1][44-1] |

## 何が起きたか <!-- tab: 動き -->

アプリは、許可を確かめない XPC のメソッドに作ったブックマークを渡し、ほかのアプリのコンテナを開ける拡張を受け取った。

```anim seq
title: 確かめずに解き、開ける印を渡す
caption: README の説明を縮めた模式。列は下へ時間が進む。siriactionsd と PhotosFileProvider の間の 2 本の矢印は、iOS がブックマークを解く道を縮めた。
actor app: アプリ | サンドボックスの中
actor sad: siriactionsd | 利用者 mobile、例外あり
actor pfp: PhotosFileProvider | FileProvider の 1 つ
msg m1: app -> sad: XPC で作ったブックマーク
note n1: sad: 許可を確かめない
note n2: sad: blob を確かめない
msg m2: sad -> pfp: 項目 `../../../../Data/Application`
note n3: pfp: 自分の木の外を指す
msg m3: pfp -> sad: ほかのアプリのコンテナの URL
msg m4: sad -> app: 拡張を付けた URL
note n4: app: ほかのアプリのデータを読み書き
step: XPC でブックマークを渡す
アプリは siriactionsd の `resolveBookmarkData:completion:` を呼び、自分で作ったブックマークを渡す。ブックマークはレコードの表で、要るのは FileProvider の識別子（blob・提供者・ドメイン・項目）である。
show: m1
down: m1 -> 09-os.html#s2: XPC でブックマークを渡した。アドレス空間が別のプロセスに頼みを運ぶのがプロセス間の通信
step: 許可も blob も確かめない
隣の `resolveFilePath:workflowID:completion:` は、先に `allowFileBookmarksAccess` を確かめ、ブックマークを自分の WFDatabase から引く。このメソッドは、呼び出したアプリから受け取ったものをそのまま解く。研究者は、確かめの入れ忘れと見る。
show: n1 n2
bad: n1 n2
down: n2 -> 20-tls.html#s6: blob を確かめない。受け手が計算し直して比べるのが改ざん検出のタグ
step: 提供者の木の外を指す
提供者を PhotosFileProvider に替えると、項目の `..` が提供者の木の外へ上り、`/private/var/mobile/Containers` の下のアプリのデータを指す。欠陥は PhotosFileProvider の解き方にある。
show: m2 n3 m3
bad: n3
step: 拡張を付けて返す
siriactionsd は、そのファイルが書けるかを見て、読むだけか読み書きかを決め、`FPSandboxingURLWrapper` に包んで返す。アプリはこの拡張を使い、ほかのアプリのコンテナを読み書きする。
show: m4 n4
down: n4 -> 44-security.html#s4: ほかのアプリのデータを読み書きした。プロセスに許すことを絞って囲うのがサンドボックス
```

## 中身 <!-- tab: 中身 -->

### 起きたこと

- 対象は iOS 15.0 から 27.3 の RC まで（README）。README は、書いた時点で直っていないと書く。
- 読み書きできるのは、`/private/var/mobile/` の下の Containers・Media・Library と、その下の `mobile` の持ち物。Keychain・TCC・live Health は除く。
- 研究者は 2026-07-24 に Apple に報告した。報告は動かず、2026 年秋という修正の見込みも、ある日消えたという。
- 研究者は、ほかに少なくとも 2 人がこの攻撃を持っていると書く。先に公開されると報奨金も名前も得られないので、自分で公開したとする。

### ほかの道

- 最初の的は iCloud のコンテナだった。アプリの本当のデータを読むために、提供者を PhotosFileProvider に替えた。
- LocalStorage の提供者に項目 `fid=<inode>` を渡すと、inode からファイルを解いて返す。inode とパスを互いに引く `fsgetpath` と組み、Library にも届く。
- 研究者は、これより影響を広げられるかは分からないと書く。

### 対策

- README は、利用者が取れる回避策を書いていない。直すのは Apple で、README を書いた時点で修正は出ていない。
- 守りの形は、README が比べた隣のメソッドにある。呼び出したアプリの許可を先に確かめ、ブックマークを呼び出し側から受け取らない。
- Apple の [iOS 27.3 のセキュリティの内容][apple-273]（2026-12-14）に、lostfnm と hotd0g の名は無い。別の名で載っているか、27.3 で直ったかは分からない。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | このニュースでの役割 | 章と場面 |
|---|---|---|
| プロセスと IPC | アプリと siriactionsd は別のプロセスで、アプリは XPC で頼む | [9章 場面2][9-2] |
| サンドボックス | アプリに許すことを絞る囲い。外のファイルを開くには、開ける印（拡張）を受け取る | [44章 場面4][44-4] |
| 認可 | 頼みごとに、頼んだ者にその操作が許されるかを確かめること。このメソッドにだけ無かった | 教材に無い（認可）。近いのは [44章 場面4][44-4] |
| パストラバーサル | 項目の `..` で親へ上り、決めた木の外を指すこと | 教材に無い（パストラバーサル）。近いのは [44章 場面1][44-1] |
| ゼロデイ | 作り手が直す前に知られた脆弱性。研究者は、直る前に自分で公開した | 教材に無い（ゼロデイ）。近いのは [44章 場面4][44-4] |

### 出典と確かさ

- lostfnm の [hotd0g](https://github.com/lostfnm/hotd0g) の README。見つけて調べた本人の説明で、メソッドの名前・比べたコード・対象の版・報告の日はここから取った。日付が無く、ノートの日付は Hacker News に投稿された日。この実行の環境からはリポジトリのページを開けず、README は raw.githubusercontent.com から読んだ。
- Apple の [iOS 27.3 のセキュリティの内容][apple-273] と、開発者向けの [リリースの一覧](https://developer.apple.com/news/releases/)。27.3 の RC は 2026-12-07、27.3 は 2026-12-14 に出た。
- 確かめたこと: 報告（2026-07-24）から投稿の日までは 144 日（GNU coreutils 9.4 の `date` で計算）。README は「5 か月前」と書く。
- 確かめていないこと: リポジトリのコードは読んでおらず、動かしていない。README の説明が正しいか、攻撃に使うアプリをどう端末に入れるかは分からない。Apple の返事は探していない。
- 出典どうしの食い違い: README は対象を 27.3 の RC までと書くが、27.3 は 2026-12-14 に出た。README を書いたのは、その前らしい。

[9-2]: https://sukitooru.shiraoka.workers.dev/chapters/09-os.html#s2
[20-6]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s6
[44-1]: https://sukitooru.shiraoka.workers.dev/chapters/44-security.html#s1
[44-4]: https://sukitooru.shiraoka.workers.dev/chapters/44-security.html#s4
[apple-273]: https://support.apple.com/en-us/150141
