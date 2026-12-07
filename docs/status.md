# いま（status hub）

<!-- 上限 40 行・3 KB。見出し 4 つは変えない。終わった項目は消して docs/log.md の先頭へ 1 行で移す（取り消し線は使わない）。
     8 行を超える節は docs/plans/<題>.md に切り出す。書き換えは /handoff。
     手元のセッションの開始時に .claude/hooks/session-start.sh がこのファイルを出す（クラウドの実行では出さない）。 -->

## フェーズ

サイトの改善（[plans/site-improvements.md](plans/site-improvements.md)）を優先する。§4 の 1〜4 段めと、5 段めの 1 章め（第44章「攻撃と守り」）は 2026-12-06〜07 に直して公開した（[log/2026-12-06-site-stage1.md](log/2026-12-06-site-stage1.md)〜[stage5](log/2026-12-06-site-stage5.md)）。透き通る（[plans/learning-loop.md](plans/learning-loop.md)）は P4（つなぐ）まで作って公開済み。公開は Worker `sukitooru`（https://sukitooru.shiraoka.workers.dev/）、リポジトリは okayus/sukitooru（全44章・10部・層 25）。

## 次の 3 手

1. 日刊の検査を直し、PR 20〜23 を古い順に検査し直してマージする（[plans/news-pr-policy.md](plans/news-pr-policy.md)。直し方は先に持ち主が決める）。
2. 5 段めの 2 章め: 「ビルドとモジュール」。置く部と 6 場面の題材を、初めに plan.md に書いて持ち主に確かめる。番号は 45。
3. 6 段め: 急がない残り（C6・C7・C8・D6）。

## 詰まり・人手待ち

- 日刊の検査とマージ（news-pr.yml）が 2026-12-04 の分から startup_failure で動かない。GitHub が 2026-12-02 から公開リポジトリの `pull_request_target` を既定で止めたため。直し方（policy で許すか、`pull_request` に替えるか）を持ち主が決める（plans/news-pr-policy.md）。
- 第44章の 2 点（ニュースのノート 8 件の「教材に無い」を第44章へつなぐか、場面7 の余り 9px）は持ち主が決める（plan.md「後で見直す所」）。
- 検収をまだ聞いていない: 層をつなぐ作業の P2〜P6（log/2026-11-22-handoff.md の各項）と、第X部（log/2026-11-22-fp-create.md §10、plan.md「後で見直す所」の第X部の項）。
- P4 の出口（ニュースを 1 件読み、クイズを解き、苔むすに積むまで。learning-loop.md §4）を持ち主が通したかは、記録に無い。
- 前提のタグ「認証局」にクイズが無い（クイズ待ち 1 個）。mazuoboeru-quizzes で作る（learning-loop.md §6 P4）。
- kokemusu の `docs/senders.md` に透き通るの実装（`assets/kokemusu.js`）を足す。kokemusu のセッションで行う（learning-loop.md §6 P4 の残り）。

## 進行中 PR

- 日刊の PR 20〜23（2026-12-04〜07 の分）が、検査が動かないため開いたまま。
