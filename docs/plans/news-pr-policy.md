# 日刊の検査とマージを動かし直す（pull_request_target の既定の policy）

2026-12-07 の /handoff で見つけた詰まりの計画。直して開いたままの PR を片付けたら、このファイルは消す（結論は docs/log.md の 1 行に残す）。

## 起きていること

- `.github/workflows/news-pr.yml`（日刊のノートの検査とマージ）は、2026-12-03 20:23 UTC の実行（#20）から 4 回続けて startup_failure で終わった。ジョブは 1 つも動いていない。2026-12-02 20:23 UTC の実行（#19）までは success だった。ワークフローのファイルは 2026-11-23 から変えていない。
- 実行のページの注記: 「GitHub restricts `pull_request_target` on public repositories by default. To allow the event trigger, configure an Actions policy.」
- GitHub の説明（docs.github.com の「Securely using pull_request_target」の「Default policy for pull_request_target」）: 当てはまる Actions の event policy を持たない公開リポジトリには、`pull_request_target` を止める既定の policy が付く。強制は 2026-12-02 から。私的なリポジトリには付かない。
- 開いたままの PR は #20〜#23（`claude/news-2026-12-04`〜`07`）。どれも新しいノート 1 件と news/README.md を変える。日刊の実行は落ちた PR を直さない（docs/daily-news.md の手順 1）ので、直すまで毎朝 1 本ずつ増える。

## 直し方（持ち主が選ぶ）

| 案 | すること | 保つもの・失うもの |
|---|---|---|
| A（推奨） | このリポジトリに、`pull_request_target` を許す Actions の policy を作る | ワークフローは変えない。main の版の道具で PR を検査する今の形（news-pr.yml の頭の説明）を保つ |
| B | news-pr.yml の起動を `pull_request` に替える | policy は要らない。ワークフローのファイルが PR の側の版になり、PR がワークフローを変えれば検査を弱められる |

A を推すのは、news-pr.yml が GitHub の挙げる守りを既に持つため。fork や持ち主以外の PR では動かさず、PR のファイルはデータとして読むだけで、検査のジョブの権限は `contents: read` だけ。

A の手順（docs.github.com の「Governing execution of GitHub Actions workflows」による。画面では試していない）:

1. github.com/okayus/sukitooru の Settings を開く。
2. 左の Actions の下の Policies を開き、新しい policy を作る。
3. 名前を付け、enforcement status を Active にし、対象をこのリポジトリにする（ワークフローは news-pr.yml の 1 つだけ）。
4. Restrict events で `pull_request_target` を許す。
5. 保存し、Policy insights で news-pr.yml の実行が止められていないことを見る。

REST API（docs.github.com の「REST API endpoints for GitHub Actions policies」）でも作れる。

## 直した後

1. #20 を閉じて開き直す（news-pr.yml は `reopened` でも動く）。検査が通ってマージされ、Workers Builds が配り直したことを確かめる。
2. #21〜#23 を古い順に同じようにする。各 PR の news/README.md は他の PR のノートを入れずに作ったので、前の PR がマージされた後は README の表の検査で落ちうる（試していない。git の上ではどの 2 本もぶつからない）。落ちたら、そのブランチに main を取り込み、`node tools/build-news.mjs` で表を作り直して push する。
3. `node tools/verify.mjs --base https://sukitooru.shiraoka.workers.dev/ news/index.html` で配信先の一覧を確かめ、docs/log.md に 1 行足し、このファイルを消す。
