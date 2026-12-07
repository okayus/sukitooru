# HashiCorp の CI からリリースの署名鍵が漏れたおそれのある侵入（2026-12-07）
<!-- kind: daily -->
<!-- layer: tls -->
<!-- tags: サプライチェーン、電子署名、セキュリティ -->
<!-- prereqs: パッケージ管理 -->
<!-- tag-candidates: CI/CD、GitHub Actions -->
<!-- missing: CI の秘密の受け渡し（secrets と environment） -->

- 出典: Aikido Security の [Stolen HashiCorp release keys put Terraform and Vault users at risk](https://www.aikido.dev/blog/stolen-hashicorp-release-keys-users-at-risk)（2026-12-07）と、HashiCorp の勧告 [HCSEC-2026-64](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems/78844)（同じ日）。前者は外から見つけて調べた本人の報告、後者は当事者の勧告。
- 話題: はてなブックマークのテクノロジーの 8 位（[GMO Flatt Security の解説](https://b.hatena.ne.jp/entry/s/blog.flatt.tech/entry/hashicorp_repo_compromise)、10 users）と 10 位（[Aikido の記事](https://b.hatena.ne.jp/entry/s/www.aikido.dev/blog/stolen-hashicorp-release-keys-users-at-risk)、38 users）。2026-12-07 20:07 UTC の時点。
- 調べた時点: 2026-12-08。日刊のノート（自動で選んで書いた）。人は確かめていない。最初の動きから最後の動きまでが 5 時間 55 分であることを `date` で確かめた。

## 要点

リリースに付ける署名（第44章 場面6）の起点の鍵が、作って配る機械（CI）から漏れたおそれのある侵入である。2026-12-05、HashiCorp が自動化に使う 2 つの bot のアカウントが乗っ取られ、Vault や Terraform の provider など 12 の公開リポジトリに、CI の秘密を外へ送るワークフローと Go のテストが置かれた（Aikido と Flatt Security の調べ）。外へ出たとみられる秘密には、リリースの署名鍵と、Terraform Registry へ同期するトークンがある。12-07 の時点で偽のリリースは見つかっていないが、鍵が取り替えられるまで、新しいリリースは署名が正しいだけでは本物と言えない。

## どの層の話か <!-- tab: 層 -->

種類は事故（CI への侵入。外から見つけた Aikido の報告、公開の記録をたどった Flatt Security の解説、HashiCorp の勧告が同じ日に出た）で、働くのは作る時、CI のジョブが動いたとき。利用者の側で危ないのは、鍵を取り替える前に出るリリースを入れる時である。

| 層 | このニュースで起きること | 章と場面 |
|---|---|---|
| CI（作って配る機械） | 乗っ取られた bot が 12 のリポジトリに枝を作り、秘密を外へ送るワークフローや Go のテストを置いた。最初の 1 本は push の 6 秒後に、承認もレビューも無く動き、8 つの秘密をトンネルへ送った | [45章 場面6][45-6] |
| CI の秘密の受け渡し | Flatt によれば、リポジトリに直接置いた秘密は、新しく作ったどの枝のワークフローにも渡る。署名鍵は、使える枝と承認者を決める environment に置かれていなかった | 教材に無い。近いのは [44章 場面4][44-4]（最小権限） |
| 作る時に走るコード | 秘密を丸ごと読む実行は承認待ちで止まった。攻撃者は PR で既存のテストのジョブを走らせ、足した Go のテストの `init()` に、ジョブの環境変数を集めさせた | [45章 場面4][45-4] |
| **署名** | 外へ出たとみられる秘密に、リリースの署名鍵と、署名サービス Signore の資格情報がある。鍵を持つ人は、偽のリリースにも本物と同じ署名を付けられる | [44章 場面6][44-6] |
| ロックファイル | Terraform は provider を入れるときに、署名と、ロックファイルのハッシュを確かめる。署名鍵が漏れても、ロックファイルのハッシュはいま使っている版を守る（Aikido） | [45章 場面4][45-4] |

## 何が起きたか <!-- tab: 動き -->

12-05 の約 6 時間に、乗っ取られた 2 つの bot が枝と PR を重ねた。承認待ちで止められるたびに書き方を変え、リリースの署名鍵に届いた。

```anim timeline
title: 12-05、承認の壁を避けて署名鍵へ
caption: 上から下へ時間が進む（間隔は時間に比例しない）。時刻は UTC。12-05 の時刻は、Flatt Security が GitHub の API の記録から組み立てたもの。
event first: 12-05 13:59 | vault に枝を push し、8 つの秘密を送る | push の 6 秒後に動き、承認もレビューも無い
event bulk: 14:07 | 秘密を丸ごと読むワークフロー | `toJSON(secrets)` を含む実行は承認待ちで止まる
event gotest: 14:16 | 既存のテストに Go のテストを足す | PR で走るテストの `init()` が環境変数を集める
event vault: 14:21 | 2 つめの bot も加わり、社内の CI Vault を狙う | ランナーが割り当てられないか、接続が届かず失敗
event hello: 15:17 | `echo hello` だけのワークフロー | 承認なしで動く
event named: 15:19 | 秘密を 1 つずつ名指しして書き出す | リリースの署名鍵などを、保存 1 日の artifact に
event portal: 18:47 | dev-portal のスクリプトを書き換える | Vercel のトークンなどを外へ送る
event packer: 19:54 | packer で AWS の鍵を 16 進でログへ | 確かめられた最後の攻撃者の動き
gap g1: 約 2 日
event pub: 12-07 18:51 | HashiCorp の勧告 HCSEC-2026-64 | 新しいリリースを制限し、署名の資格情報を取り替える
step: 最初の 1 本で 8 つの秘密
bot の hc-github-team-secure-vault-core は、非公開のリポジトリから公開の vault へ変更を写す bot とみられる（Flatt）。ワークフローは `docs-check` と名付けられ、受け取るトンネル（lhr.life）は ok を返した（Aikido）。
show: first
down: first -> 45-build.html#s6: 秘密を送ったワークフローが動く CI は、ソースと配る鍵を持って作り、テストし、配る機械
step: 止められると、既存のテストに混ぜる
Aikido によれば、丸ごと読む実行の一部は、GitHub の不審なワークフローの検出に止められた。Go の `init()` は、パッケージを読み込んだ直後に、どのテスト関数より先に動く。PR はすぐに閉じられたが、走り出したテストのジョブは最後まで動いた（Flatt）。
show: bulk gotest
down: gotest -> 45-build.html#s4: 足した Go のテストは、作る機械の上で、その機械の権限で走るコード
step: 社内の保管庫には届かない
2 つめの bot の hashibot-web は 2020 年から使われ、ドキュメントのサイトの同期用とみられる（Flatt）。CI Vault には GitHub の OIDC のトークンでログインしようとしたが、Aikido によれば、GitHub が用意するランナーからの接続は断られた。
show: vault
step: 名指しに変えると、署名鍵に届く
15:15 にも丸ごと読む実行は止まった。名前を 1 つずつ書く形は止まらず、値は外へ送る代わりに base64 にして artifact に入れた。Flatt は、承認待ちの壁を越えて署名鍵が出たことを、被害の分かれ目とみる。
show: hello named
down: named -> 44-security.html#s6: 署名鍵は、配られたリリースを本物と確かめる署名の鎖の起点
step: サイトのビルドと公開のログ
dev-portal では next.config.ts も書き換え、Vercel のプレビューのビルドの中で環境変数を送らせた。GitHub はログの中の秘密を伏せるが、16 進や base64 に変えた写しは伏せない（Aikido）。
show: portal packer
step: 約 2 日後に勧告
HashiCorp は、12-05 に CI の不審な動きに気づいたと書き、公開したリリースが侵された証拠は見つかっていないとする。同じ日に Aikido と Flatt Security も報告を出した。
show: g1 pub
```

## 中身 <!-- tab: 中身 -->

### 起きたこと

- Aikido によれば、少なくとも 6 つのリポジトリ（Vault・Packer・dev-portal と、AWS・Google・Azure の provider）の CI から資格情報が出た。HCP の provider もほぼ確かとする。
- 出たとみられる秘密は、署名鍵と Signore の資格情報のほか、Artifactory・Terraform Registry・GitHub・Vercel のトークン。Aikido は、合わせるとリリースを作り、署名し、公開するのに要る資格情報だと書く。
- 攻撃者のコミットに署名は無かった。1 つめの bot のコミットの作者は、`@ibm.com` のアドレスの Vault Automation だった（Aikido）。
- 12-07 の時点で、既定の枝・リリース・開発者向けサイトの本番に、悪意のコードは見つかっていない（Aikido）。

### 原因

- bot の資格情報がどこから漏れたかは分からない。Flatt は、攻撃者が公開のワークフローに無い社内の値（Vault にログインする経路やロールの名前など）も使っており、前から非公開の情報に触れていた可能性があると書く。
- 枝を作れるアカウントなら、自分でワークフローを書いて、リポジトリに置いた秘密を読める（Flatt）。
- 承認待ちで止まったのは `toJSON(secrets)` で丸ごと読む書き方で、名前を 1 つずつ書く形は止まらなかった（Flatt）。

### 対策

- HashiCorp は新しいリリースを制限し、影響を受けたおそれのある署名の資格情報を取り替えている。利用者には、Terraform の依存をロックファイルで固定し、公式の配布の経路を使い、調べ終わるまで自動の更新を控えるよう勧める。
- Aikido と Flatt は、12-05 より前に出た版に固定するよう勧める。Flatt は、固定にハッシュを使うよう書く（ロックファイル、40 桁のコミットの SHA、コンテナのダイジェスト、バイナリの SHA-256）。新しいリリースは署名だけでなく、タグ・変更履歴・発表がそろうかを別の経路で確かめる（両者）。
- Flatt は、署名鍵を environment に置く、クラウドが OIDC のトークンを受け付ける条件を枝まで絞る、bot の権限を最小にする、を勧める。

## 前提と出典 <!-- tab: 前提 -->

### 前提知識

| 概念 | このニュースでの役割 | 章と場面 |
|---|---|---|
| 最小権限 | Flatt は、署名鍵を使える枝を絞って置いていれば、攻撃者の枝のワークフローには渡らなかったとする | [44章 場面4][44-4] |
| 署名の鎖と起点 | 利用者は、配られたリリースを HashiCorp の鍵の署名で確かめる。鍵が漏れると、偽物にも同じ署名を付けられる | [44章 場面6][44-6] |
| ロックファイルとハッシュ | 選んだ版と中身のハッシュを書き残し、ハッシュが合わなければ入れない | [45章 場面4][45-4] |
| CI/CD | 変更のたびに決まった機械が作り、テストし、配る。その機械が署名鍵と配布のトークンを持つ | [45章 場面6][45-6] |
| CI の秘密の受け渡し（secrets と environment） | リポジトリに置いた秘密はどの枝にも渡り、environment に置いた秘密は決めた枝と承認者を通ったジョブにだけ渡る（Flatt） | 教材に無い。近いのは [44章 場面4][44-4] |

### 出典と確かさ

- [Aikido の記事](https://www.aikido.dev/blog/stolen-hashicorp-release-keys-users-at-risk)（2026-12-07）。外から見つけて調べた本人の報告。出たとみられる秘密、ワークフローの中身、失敗した試みはここから取った。
- [HCSEC-2026-64](https://discuss.hashicorp.com/t/hcsec-2026-64-security-update-regarding-hashicorp-ci-systems/78844)（HashiCorp、2026-12-07 18:51 UTC）。当事者の勧告。気づいた日、リリースの制限、利用者への勧めはここから取った。
- [Flatt Security の解説](https://blog.flatt.tech/entry/hashicorp_repo_compromise)（2026-12-07）。GitHub の API の記録をたどった本人の解説。動きの場面の時刻と、承認待ちの条件はここから取った。時刻は、Aikido の書く 13:59・14:21・18:47 と合う。
- 確かめたこと: 最初の push（13:59:44）からジョブの始まり（13:59:50）までが 6 秒、最初の動き（13:59）から最後の動き（19:54）までが 5 時間 55 分であること（GNU coreutils 9.4 の `date`）。
- 確かめていないこと: GitHub の実行の記録とコミットは開いていない（記事の記述からの孫引き）。攻撃者が artifact を取ったか、鍵が使われたかは分からない。勧告の後に鍵の取り替えが済んだかは調べていない。
- 出典どうしの差: 署名鍵について、HashiCorp は触れられたおそれを調べていると書き、Aikido は「含むとみられる」、Flatt は「確度が高い」とする。HashiCorp の侵害の印（IoC）には、Aikido と Flatt の挙げない 2 つのアドレスと 1 つのドメインがある。

[44-4]: https://sukitooru.shiraoka.workers.dev/chapters/44-security.html#s4
[44-6]: https://sukitooru.shiraoka.workers.dev/chapters/44-security.html#s6
[45-4]: https://sukitooru.shiraoka.workers.dev/chapters/45-build.html#s4
[45-6]: https://sukitooru.shiraoka.workers.dev/chapters/45-build.html#s6
