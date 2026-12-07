# Chrome が 2027 年 3 月から P-256 の認証局の鍵を信頼しなくする方針（2026-12-03）
<!-- kind: daily -->
<!-- layer: tls -->
<!-- tags: 認証局、暗号、証明書、TLS、ブラウザ -->
<!-- prereqs: 電子署名 -->
<!-- tag-candidates: ポスト量子暗号、楕円曲線暗号、Chrome -->
<!-- missing: ポスト量子の署名 -->

- 出典: Chrome のセキュリティチームの [Keeping HTTPS Connections Safe in Chrome](https://blog.google/security/keeping-https-connections-safe-in-chrome/)（Google の The Keyword、2026-12-03）。
- 話題: [Hacker News](https://news.ycombinator.com/item?id=50756729) の 5 位（473 点・コメント 247）と、[はてなブックマーク](https://b.hatena.ne.jp/entry/s/blog.google/security/keeping-https-connections-safe-in-chrome/)のテクノロジーの 16 位（80 users）、どちらも 2026-12-04 20:08 UTC の時点。
- 調べた時点: 2026-12-05。日刊のノート（自動で選んで書いた）。人は確かめていない。教材の連鎖の中間 CA の WE2 の鍵が P-256 であることを、Google が配る証明書を OpenSSL で読んで確かめた。

## 要点

TLS の証明書の連鎖（第20章 場面4）について、Chrome は 2027-03-15 から、ECDSA P-256 の鍵を使う認証局（CA）を信頼しなくすると、Chrome のセキュリティチームが 2026-12-03 に発表した。連鎖の中に P-256 の CA の鍵があるサイトは、それまでに P-256 を使わない CA の証明書に替えないと、Chrome で全画面の警告が出る。記事は P-256 を選んだ理由を書かず、ポスト量子暗号の切迫が増したので業界の移行をさらに速める、とだけ書く。教材が 2026-10-17 に取った www.youtube.com の連鎖では、中間 CA の WE2 の鍵が P-256 で、この基準に当たる。

## どの層の話か <!-- tab: 層 -->

種類は破壊的変更（ブラウザが信じる CA の方針の変更）で、働くのは実行時である。2027-03-15 から、Chrome が TLS のハンドシェイクで受け取った連鎖を確かめるたびに効く。表は、ハンドシェイクで使う順に並べた。

| 層 | この方針で起きること | 章と場面 |
|---|---|---|
| 鍵交換 | 記事は、新しく現れる攻撃から通信を守るため、ハイブリッドの鍵交換 X25519MLKEM768 を使うよう強く勧める。教材の 2026 年 10 月の Chrome と Google の間では、既にこれだった | [20章 場面3][20-3] |
| **CA の鍵** | 連鎖の中に P-256 の鍵の CA があれば、Chrome はその連鎖を信じず、全画面の警告を出す。新しい証明書は、P-256 の鍵を使わない CA から、できれば CNSA 1.0 に沿う CA から受け取る | [20章 場面4][20-4] |
| サーバーの鍵 | サーバーの証明書の鍵は、CertificateVerify でハンドシェイクの内容に署名する。止めるのは CA の鍵だけで、記事はこの鍵も P-256 から移すよう強く勧めるにとどまる | [20章 場面5][20-5] |
| ポスト量子の署名 | 記事は、Web のポスト量子への移行を終えるには、量子計算機に強い認証（Merkle Tree Certificates、MTC）が要ると書く。Chrome は 2027 年のごく初めに使えるよう CA と進めている | 教材に無い（ポスト量子の署名）。近いのは [20章 場面4][20-4]（CT ログ）と [20章 場面3][20-3]（ポスト量子の鍵交換） |

## 何が変わるか <!-- tab: 動き -->

Chrome は連鎖をルートまでたどり、途中に P-256 の鍵の CA が 1 つでもあれば信じなくなる。サイトは、P-256 を使わない CA の証明書に替える。

```anim tree
title: 連鎖の中の P-256 の CA の鍵
caption: 根を上に置いた証明書の連鎖で、親が子に署名する。左は教材の www.youtube.com の連鎖（2026-10-17 の値）、右は模式。破線は Chrome が信じなくなる鍵。
node r4: GTS Root R4 | ルート・EC P-384
node we2: WE2 | 中間 CA・EC P-256 < r4
node yt: www.youtube.com | 鍵は EC P-256 < we2
node ca: P-256 でない CA | 模式
node cert: 新しい証明書 | 模式 < ca
step: 連鎖をルートまでたどる
Chrome は、届いた証明書の署名を 1 つ上の CA の公開鍵で確かめ、ルートストアにあるルートまでたどる。今はどの署名も合い、Chrome は www.youtube.com の証明書を信じる。
x: r4 we2 yt
send: yt -> we2: 署名を確かめる
send: we2 -> r4: 署名を確かめる
down: we2 -> 20-tls.html#s4: WE2 の署名をたどる先は、ブラウザが最初から持つルートストアのルート
step: 2027-03-15 から WE2 を信じない
連鎖の中のどの証明書でも、CA の鍵が P-256 なら信じない。署名がすべて合っていても、Chrome は利用者に全画面の警告を出す。
bad: we2
set: yt = www.youtube.com | 全画面の警告
step: P-256 でない CA から受け取り直す
サイトは連鎖の CA の鍵を調べ、P-256 があれば、CA かホスティングの事業者と期限までに証明書を替える。図の右の CA は模式で、Google が WE2 の代わりに何を使うかは確かめていない。
show: ca cert
step: サーバー自身の鍵は勧めにとどまる
記事が止めると書くのは CA の鍵で、新しい証明書の鍵が P-256 のままでも、その対象ではない。記事は、この鍵も P-256 から移すよう強く勧める。
x: cert
set: cert = 新しい証明書 | 鍵も P-256 から移す
down: cert -> 20-tls.html#s5: 新しい証明書の鍵は、ハンドシェイクの内容への署名 CertificateVerify に使う
```

## 中身 <!-- tab: 中身 -->

### 急ぐ理由と期限

- 記事が挙げる背景は、Chrome が 10 年以上ポスト量子暗号を Web に広めてきたことと、切迫が増したことだけで、P-256 の CA の鍵を選ぶ理由は書いていない。望ましい CA の例に挙げる CNSA 1.0 は、NSA の 2026-12-01 の文書に張っている。
- 発表から期限までは 102 日である。記事は、影響を受ける鍵を使うすべての CA に伝えたと書く。
- 2026-12-04 の時点で、Chrome Root Program の[方針の本文](https://googlechrome.github.io/chromerootprogram/crp/policy)（最終更新 2026-02-05）には、P-256 と ECDSA の語が無かった。

### 解決しないこと

- 記事は、Web のポスト量子への移行を終えるには MTC による認証が要ると書く。Chrome は、ポスト量子暗号を使う従来の X.509 の証明書をルートストアに入れる予定を、当面持たない（2026-02-27 の発表）。
- ポスト量子の署名は、1 つで今の ECDSA の署名の 20 倍を超えることがある。Chrome の接続は、5 つを超える署名と 2 つの公開鍵に頼ることが多い（Chrome Root Program）。
- MTC では、CA は数百万にもなりうる証明書を表す木の頭（Tree Head）に 1 回署名し、ブラウザに届く「証明書」は、その木に入っていることの短い証明になる。2026-02-27 の予定では、2027 年の第 1 四半期に CT ログの運営者と公開の MTC を立ち上げ、第 3 四半期に MTC だけを扱う新しいルートストアへ CA を迎える。
- 記事は、ほかの主要なブラウザの多くも MTC への対応を発表したと書く。

### 教材との違い

- 教材の連鎖（[20章 場面4][20-4]）では、CA が証明書 1 枚ずつに署名し、CT ログの受領印（SCT）を証明書に入れる。MTC では、証明書を公開の木に入れずには発行できず、CT の性質が初めから備わる、と Chrome は書く。
- 教材のポスト量子（[20章 場面3][20-3]）は鍵交換だけで、署名は扱わない。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | この方針での役割 | 章と場面 |
|---|---|---|
| 楕円曲線の鍵 | P-256 も P-384 も楕円曲線の名前で、公開鍵 kG から秘密の k を求めるのが難しいことに安全さを頼る | [20章 場面3][20-3] |
| 署名の連鎖 | CA は自分の秘密鍵で 1 つ下の証明書に署名し、ブラウザはその CA の公開鍵で確かめてルートまでたどる | [20章 場面4][20-4] |
| ルートストア | どの CA を信じるかは、ブラウザや OS の作り手が決める。今回は Chrome が CA の鍵の種類で線を引く | [20章 場面4][20-4] |
| CertificateVerify | サーバーの証明書の鍵で、ハンドシェイクの内容に署名する。止める対象ではない | [20章 場面5][20-5] |
| ポスト量子の署名 | 量子計算機に強い署名。今の ECDSA の署名より大きく、Chrome は MTC で扱う計画 | 教材に無い。近いのは [20章 場面3][20-3]（ポスト量子の鍵交換） |

### 出典と確かさ

- Chrome Security Team の [Keeping HTTPS Connections Safe in Chrome](https://blog.google/security/keeping-https-connections-safe-in-chrome/)（Google の The Keyword、2026-12-03）。期限・範囲・警告・勧めは、ここから取った。
- Chrome Secure Web and Networking Team の [Cultivating a robust and efficient quantum-safe HTTPS](https://blog.google/security/cultivating-a-robust-and-efficient-quantum-safe-https/)（2026-02-27）。上の記事が「前に発表した」と張る MTC の計画で、MTC の仕組みと予定はここから取った。
- Chrome Root Program の [Moving Forward, Together](https://googlechrome.github.io/chromerootprogram/crp/moving-forward-together)。署名の大きさの比べは、ここから取った。
- 手元で確かめたこと: 2026-12-04 20:13 UTC に curl 8.5.0 で i.pki.goog から WE2 と GTS Root R4 の証明書を取り、OpenSSL 3.0.13 で読んだ。WE2 の公開鍵は P-256（prime256v1。有効期間 2023-12-13〜2029-02-20）、GTS Root R4 は P-384 で、教材の値と合った。Chrome Root Program の方針の本文（中身の場面）は、20:12 UTC に curl で取って語を探した。
- 確かめていないこと: P-256 の CA の鍵を選んで止める理由（記事に無い。Hacker News のコメントでも推測が分かれる）。影響を受ける CA とサイトの数。今の www.youtube.com の連鎖と、Google が期限までに何へ替えるか（連鎖を取り直していない）。CNSA 1.0 の中身（記事が張る NSA の文書は、機械的な取得を拒んだ（403））。警告の画面から先へ進めるか。

[20-3]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s3
[20-4]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s4
[20-5]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s5
