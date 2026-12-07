# 2026-12-07 日刊のノートの検査とマージを動かし直す（pull_request_target の既定の policy）

計画は plans/news-pr-policy.md にあった。このセッションで済んだので消し、中身はこの記録に移した。

## 原因

- news-pr.yml の実行は、2026-12-03 20:23 UTC（PR 20 の分）から 4 回続けて startup_failure だった。どの実行もジョブとチェックランが 0 個だった。最後の成功は 2026-12-02 20:23 UTC（PR 19 の分）で、ワークフローは 4d4fc0f（2026-11-23）から変えていない。
- PR 20・22・23 の分の実行のページには、「GitHub restricts `pull_request_target` on public repositories by default. To allow the event trigger, configure an Actions policy.」という注記が出ていた。PR 21 の分のページには注記が無かった。
- GitHub の説明（Securely using pull_request_target の「Default policy for pull_request_target」）によると、当てはまる Actions の event policy を持たない公開リポジトリには、`pull_request_target` を止める既定の policy が付く。強制は 2026-12-02 から。私的なリポジトリには付かない。
- 既定の policy は API の一覧（`GET /repos/okayus/sukitooru/actions/policies`）に出ない。一覧は 0 件なのに、実行は止められていた。
- Actions の一般設定（`allowed_actions: all`、`sha_pinning_required: false`）は関係なかった。

## 持ち主が決めたこと

案 A（policy で `pull_request_target` を許す）にした。持ち主は、他人の PR がマージされないことだけを確かめて決めた。

- 他人は fork からしか PR を出せない。news-pr.yml の検査のジョブは、PR を開いたのが持ち主で、ブランチがこのリポジトリの中にあり、名前が `claude/news-` で始まるときだけ動く。
- `pull_request_target` では、この条件と検査の道具に main の版が使われる。このリポジトリに書き込める人は持ち主だけだった（API で確認）。
- 日刊の実行は Claude の GitHub App を経由して持ち主として PR を作るので、この条件は日刊と持ち主の手作業を区別しない。持ち主はそれで構わないとした。

## したこと

| 何 | 中身 |
|---|---|
| policy | REST の `POST /repos/okayus/sukitooru/actions/policies` で作った（id 25287、名前 allow-pull_request_target-news-pr、Active）。対象は `conditions.workflow_path.include` の `.github/workflows/news-pr.yml` だけ。ルールは `restrict_action_events` で、`allowed_events` は `pull_request_target` だけ。画面では Settings → Actions → Policies にある |
| PR 20 | 閉じて開き直した（`reopened`）。検査が通り、マージされた（cef2e3f） |
| PR 21〜23 | どれも PR 20 がマージされる前の main で、news/README.md の 2026-12 の件数を数えていた。そのままでは PR 21 は README の表の検査で落ち、PR 22・23 は README がぶつかる。古い順に、ブランチに main を取り込み（ぶつかったら main の版を取り）、`node tools/build-news.mjs` で表を作り直して push した（`synchronize`）。push の前に、news-pr-check.mjs と README の表の一致を手元の worktree で真似て通した。マージは 8effdaf・e6c8ac6・fd9fee9 |

## 確かめたこと

- policy を作った後の 4 回の実行は、どれも検査が success で、マージのジョブまで通った。
- 配信先で `node tools/verify.mjs --base https://sukitooru.shiraoka.workers.dev/` を走らせ、news/index.html、news/2026-12.html、新しいノート 4 件がすべて ✓ だった。月のページの 2026-12 は 6 件になった。

## 後で同じことが起きたら

- event のルールは、許す event を並べる allowlist である。`workflow_path` を省くと全ワークフローが対象になる。`pull_request_target` で動くワークフローを足すときは、この policy の include に足す。
- Evaluate は GitHub Enterprise だけで使える。このリポジトリで選べるのは Active か Disabled。
- 日刊の PR が何本もたまると、どの PR も同じ main で README の月の件数を数えている。そのため 2 本めからは、README の表の検査で落ちるか、README がぶつかる。古い順に、上の PR 21〜23 と同じ手順で直す。
