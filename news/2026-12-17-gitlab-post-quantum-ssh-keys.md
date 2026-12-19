# ポスト量子の署名を使う SSH の鍵に対応した、GitLab 19.7 と GitLab.com（2026-12-17）
<!-- kind: daily -->
<!-- layer: tls -->
<!-- tags: 暗号、電子署名、認証 -->
<!-- tag-candidates: ポスト量子暗号、SSH -->
<!-- missing: SSH（Secure Shell）、ポスト量子の署名 -->

- 出典: [GitLab.com now supports post-quantum SSH keys](https://about.gitlab.com/blog/gitlabcom-now-supports-post-quantum-ssh/)（GitLab の公式ブログ、Stan Hu、2026-12-18）と、[GitLab 19.7 のリリースノート](https://docs.gitlab.com/releases/19/gitlab-19-7-released/#post-quantum-ssh-keys)（2026-12-17）。
- 話題: [Hacker News](https://news.ycombinator.com/item?id=50961089) の 9 位（272 点、コメント 39）、2026-12-19 20:12 UTC の時点。
- 調べた時点: 2026-12-20。日刊のノート（自動で選んで書いた）。人は確かめていない。文書に載る GitLab.com のポスト量子のホスト鍵を base64 から戻し、SHA-256 の指紋が記事の値と一致することを確かめた。

## 要点

SSH の接続で相手と自分を署名で示す鍵（第20章 場面4）に、ポスト量子の種類が入った話である。GitLab 19.7 は、ML-DSA-44 と Ed25519 を組み合わせた `ssh-mldsa44-ed25519` を利用者の鍵として受け付け、GitLab.com は同じ種類のホスト鍵も持つ。鍵交換は OpenSSH 10.0 から既定でポスト量子なので（第20章 場面3）、記事は、OpenSSH 10.6 以降なら push と pull の接続の 3 つの部分をすべてポスト量子にできると書く。記事が挙げる理由は、利用者の公開鍵は誰でも取れるので、量子計算機が公開鍵から秘密鍵を求めれば、本人として push できることである。

## どの層の話か <!-- tab: 層 -->

種類は機能の追加で、GitLab が受け付ける SSH の鍵の種類が 1 つ増えた。働くのは実行時で、git の push と pull が SSH の接続を開くたびに、鍵交換と、ホスト鍵と利用者の鍵による確かめが行われる。表は、記事が挙げる接続の 3 つの部分の順に並べた。

| 層 | このニュースで起きること | 章と場面 |
|---|---|---|
| 鍵交換 | 接続ごとの鍵を作り、今の通信を記録して後で解く攻撃から守る。OpenSSH 10.0 からの既定 `mlkem768x25519-sha256` は ML-KEM-768 と X25519 を組み合わせ、GitLab.com は既に対応していた | [20章 場面3][20-3] |
| **ホスト鍵** | 相手が GitLab.com だと示す鍵。GitLab.com は `ssh-mldsa44-ed25519` のホスト鍵も持つ。利用者は初めに、取った鍵の SHA-256 の指紋を記事と文書の値と比べてから known_hosts に入れる | [20章 場面4][20-4]・[44章 場面6][44-6] |
| 利用者の鍵 | GitLab.com に自分だと示す鍵。公開鍵は `https://gitlab.com/<username>.keys` で誰でも取れるので、量子計算機が古典の公開鍵から秘密鍵を求めれば、本人として push できる。19.7 はこの鍵に新しい種類を足した | [44章 場面6][44-6] |
| SSH | push と pull が通る接続で、記事は公開鍵暗号を使う部分を 3 つ挙げる。どの部分も、ポスト量子の方式と古典の方式を組む。記事は、攻撃者は両方を破る必要があると書く | 教材に無い（SSH）。近いのは [20章 場面5][20-5] |

## 中身 <!-- tab: 中身 -->

### 困っていたこと

- 今の SSH の鍵の多くは RSA・ECDSA・Ed25519 で、十分大きな量子計算機なら解ける数学の問題に頼る。記事は、その計算機はまだ無いとしつつ、NSA が 2026 年 12 月に、SSH を使う所を洗い出して古い方式から移るよう求めたと書く。
- 鍵交換は先に移っていた。OpenSSH 10.0（2025-04-09）から `mlkem768x25519-sha256` が既定である。残っていたのは、相手と自分を示す署名の鍵だった。
- OpenSSH は 10.4（2026-07-06）で、ML-DSA-44 と Ed25519 を組む署名を、既定では切った試験の形で入れた。10.6（2026-10-06）はこれを有効にし、名前の末尾の `@openssh.com` を外したので、試験の形で作った鍵は作り直す必要がある。

### 新しいやり方

- GitLab 19.7 は、Free・Premium・Ultimate のすべてと、GitLab.com・Self-Managed・Dedicated で、この種類の鍵を受け付ける。push と pull、コミットの署名、グループの SSH の認証局の鍵（GitLab.com の Premium と Ultimate）に使える。
- 鍵は OpenSSH 10.6 以降の `ssh-keygen -t mldsa44-ed25519` で作る。記事によれば、macOS に入っている 10.5 は古い試験の形を作り、GitLab はその鍵を受け付けない。
- 既定のままでは、OpenSSH は古典のホスト鍵と前からある鍵を選ぶ。そこで記事の `~/.ssh/config` は、`HostKeyAlgorithms` と `KexAlgorithms` の先頭にポスト量子の方式を `^` で置く。
- Self-Managed と Dedicated では、サーバーの側に 19.7 以降の gitlab-sshd か OpenSSH 10.6 以降が要る。管理者は、この種類を許すか禁じるかを選べる。

### 解決しないこと

- 記事の設定は、古典の方式を控えとして残す。ポスト量子の方式だけに限る設定は、記事に無い。
- 鍵は大きい。記事は、公開鍵の文字列が約 1,800 字で、Ed25519 よりずっと長いと書く。FIPS モードでは使えない。
- ML-DSA には 3 つの組があり、44 は最も小さい組である（FIPS 204 の強さの区分 2）。Hacker News のコメントには、より強い組を待つべきだという意見と、ハードウェアの鍵ではまだ作れないという指摘がある（確かめていない）。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | このニュースでの役割 | 章と場面 |
|---|---|---|
| 量子計算機 | 十分大きければ、RSA や楕円曲線の公開鍵から秘密鍵を求められる（Shor のアルゴリズム）。鍵を替える理由 | [20章 場面3][20-3] |
| ハッシュ関数 | ホスト鍵の指紋は、鍵のバイト列の SHA-256 である。1,371 バイトの鍵を、32 バイトの値で比べられる | [27章 場面3][27-3] |
| 署名 | 秘密鍵でしか作れず、対の公開鍵で誰でも確かめられる値。ホスト鍵と利用者の鍵が作る | [20章 場面4][20-4] |
| ポスト量子の署名 | 量子計算機でも解けないとされる問題に基づく署名。ML-DSA は格子の問題に基づき（FIPS 204）、ML-DSA-44 の公開鍵は 1,312 バイト、署名は 2,420 バイト | 教材に無い。近いのは [20章 場面3][20-3]（鍵交換の側の ML-KEM） |
| 信頼の起点 | 送られてきた鍵ではなく、手元に置いた鍵で確かめる。SSH では known_hosts に入れたホスト鍵 | [44章 場面6][44-6] |

### 出典と確かさ

- [GitLab.com now supports post-quantum SSH keys](https://about.gitlab.com/blog/gitlabcom-now-supports-post-quantum-ssh/)（2026-12-18）。3 つの部分の表、移る理由、鍵を作って登録する手順、`^` の設定は、ここから取った。
- [GitLab 19.7 のリリースノート](https://docs.gitlab.com/releases/19/gitlab-19-7-released/#post-quantum-ssh-keys)（2026-12-17）と、文書の[鍵の種類](https://docs.gitlab.com/user/ssh/#supported-ssh-key-types)・[GitLab.com のホスト鍵](https://docs.gitlab.com/user/gitlab_com/#ssh-known_hosts-entries)（2026-12-20 に読んだ）。使える所とサーバーの側の条件は、ここから取った。
- [OpenSSH のリリースノート](https://www.openssh.com/releasenotes.html)（10.0・10.4・10.6 の日付と変更）と、[FIPS 204](https://csrc.nist.gov/pubs/fips/204/final)（NIST、2024-08-13。3 つの組、強さの区分、鍵と署名の大きさ）。
- 手元で確かめたこと: Python 3.13.18 で、文書の known_hosts の行の鍵を base64 から戻すと 1,371 バイトで、種類の名前 19 バイトと鍵 1,344 バイトに分かれた。SHA-256 の指紋は、記事と文書の `SHA256:GPQej…+co` と一致した。Ed25519 のホスト鍵は 51 バイトだった。cryptography 50.0.1 で作った ML-DSA-44 の公開鍵は 1,312 バイト、署名は 2,420 バイトで、公開鍵に Ed25519 の 32 バイトを足すと 1,344 バイトになる。
- 確かめていないこと: 1,344 バイトが 2 つの公開鍵をつないだものか（SSH の形の仕様は読んでいない）。手元に OpenSSH が無く、接続と鍵の作成は試していない。記事が挙げる NSA の発表（ページが 403 を返した）。GitLab.com がホスト鍵を加えた日。

[20-3]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s3
[20-4]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s4
[20-5]: https://sukitooru.shiraoka.workers.dev/chapters/20-tls.html#s5
[27-3]: https://sukitooru.shiraoka.workers.dev/chapters/27-algorithm.html#s3
[44-6]: https://sukitooru.shiraoka.workers.dev/chapters/44-security.html#s6
