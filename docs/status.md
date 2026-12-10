# いま（status hub）

<!-- 上限 40 行・3 KB。見出し 4 つは変えない。終わった項目は消して docs/log.md の先頭へ 1 行で移す（取り消し線は使わない）。
     8 行を超える節は docs/plans/<題>.md に切り出す。書き換えは /handoff。
     手元のセッションの開始時に .claude/hooks/session-start.sh がこのファイルを出す（クラウドの実行では出さない）。 -->

## フェーズ

サイトの改善（[plans/site-improvements.md](plans/site-improvements.md)）を優先する。§4 の 1〜5 段め（5 段めは第44・45章を足す B4）と 6 段めの C8 は 2026-12-06〜08 に直して公開した（[log/2026-12-06-site-stage1.md](log/2026-12-06-site-stage1.md)〜[stage5](log/2026-12-06-site-stage5.md)、[log/2026-12-07-site-stage5-build.md](log/2026-12-07-site-stage5-build.md)）。残りは急がない 6 段めの C6・C7・D6。透き通る（[plans/learning-loop.md](plans/learning-loop.md)）は P4（つなぐ）まで作って公開済み。公開は Worker `sukitooru`（https://sukitooru.shiraoka.workers.dev/）、リポジトリは okayus/sukitooru（全45章・10部・層 25）。

## 次の 3 手

1. 6 段めの C7（site-improvements.md §2）: 明るい・暗いの切り替えを足す。base.css は `<html>` の `data-theme="light"`・`"dark"` を既に受けるが、それを付ける操作が無い。
2. 6 段めの残り: C6（まとめの場面の空きに上下の層）、D6（タグのページ）。
3. 持ち主が決めたら、第44・45章の残り（下の 1 項め）を直す。

## 詰まり・人手待ち

- 第44・45章で持ち主が決めること（plan.md「後で見直す所」の 2026-12-06・12-07 の項）: ニュースのノートの「教材に無い」を章へつなぐか（第44章は 8 件、第45章はモジュールとインクリメンタルコンパイル各 3 件）、第44章 場面7 の余り 9px、第21章の base.js の値を 2026-12-07 の測定に直すか、第45章の層の案（45-1 に type、45-4 に http）。
- 検収をまだ聞いていない: 層をつなぐ作業の P2〜P6（log/2026-11-22-handoff.md の各項）と、第X部（log/2026-11-22-fp-create.md §10、plan.md「後で見直す所」の第X部の項）。
- P4 の出口（ニュースを 1 件読み、クイズを解き、苔むすに積むまで。learning-loop.md §4）を持ち主が通したかは、記録に無い。
- 前提のタグ「パッケージ管理」「JavaScript」「認証局」にクイズが無い（クイズ待ち 3 個）。mazuoboeru-quizzes で作る（learning-loop.md §6 P4）。
- kokemusu の `docs/senders.md` に透き通るの実装（`assets/kokemusu.js`）を足す。kokemusu のセッションで行う（learning-loop.md §6 P4 の残り）。

## 進行中 PR

- なし。
