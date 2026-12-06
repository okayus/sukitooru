# いま（status hub）

<!-- 上限 40 行・3 KB。見出し 4 つは変えない。終わった項目は消して docs/log.md の先頭へ 1 行で移す（取り消し線は使わない）。
     8 行を超える節は docs/plans/<題>.md に切り出す。書き換えは /handoff。
     手元のセッションの開始時に .claude/hooks/session-start.sh がこのファイルを出す（クラウドの実行では出さない）。 -->

## フェーズ

サイトの改善（[plans/site-improvements.md](plans/site-improvements.md)）を優先する。章立て・デザイン・導線の改善点を 2026-12-06 に調べ、持ち主が判断 4 つを決めた（同 §3）。1 段め（縦読み版の移動、小さい導線、公開先の体裁）、2 段め（本編の区切り、目次の表紙、上部バー、章の一覧）、3 段め（全体の地図）、4 段め（章の登録簿、章の一覧の板と読んだ印、縦読み版の帯）は 2026-12-06 に直して公開した（[log/2026-12-06-site-stage1.md](log/2026-12-06-site-stage1.md)、[stage2](log/2026-12-06-site-stage2.md)、[stage3](log/2026-12-06-site-stage3.md)、[stage4](log/2026-12-06-site-stage4.md)）。透き通る（[plans/learning-loop.md](plans/learning-loop.md)）は P4（つなぐ）まで作って公開済み。公開は Worker `sukitooru`（https://sukitooru.shiraoka.workers.dev/）、リポジトリは okayus/sukitooru（全43章・10部・層 25）。

## 次の 3 手

site-improvements.md §4 の段を、1 セッションに 1 段ずつ進める。

1. 5 段め: 章を足す（B4）。先に「攻撃と守り」。置く部と 6 場面の題材を、初めに plan.md に書いて持ち主に確かめる。番号は 44 から取り、`assets/toc.js` の部の中に置く。
2. 5 段めの 2 章め: 「ビルドとモジュール」。
3. 6 段め: 急がない残り（C6・C7・C8・D6）。

## 詰まり・人手待ち

- 検収をまだ聞いていない: 層をつなぐ作業の P2〜P6（log/2026-11-22-handoff.md の各項）と、第X部（層の読み 2 つと見た目は log/2026-11-22-fp-create.md §10、残した点は plan.md「後で見直す所」の第X部の項）。
- P4 の出口（ニュースを 1 件読み、クイズを解き、苔むすに積むまでを通す。learning-loop.md §4）を持ち主が通したかは、記録に無い。
- 前提のタグ「認証局」（2026-12-01 の Hare のノート）にクイズが無い（build-news.mjs の「クイズ待ち 1 個」）。mazuoboeru-quizzes で作る（learning-loop.md §6 P4「クイズを作る」）。
- kokemusu の `docs/senders.md` の送り側一覧に、透き通るの実装の場所（`assets/kokemusu.js`）を足す。kokemusu で開いたセッションで行う（learning-loop.md §6 P4 の残り）。

## 進行中 PR

- なし（日刊の PR は毎朝 news-pr.yml が検査してマージする。落ちたものは開いたまま残る）。
