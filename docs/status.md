# いま（status hub）

<!-- 上限 40 行・3 KB。見出し 4 つは変えない。終わった項目は消して docs/log.md の先頭へ 1 行で移す（取り消し線は使わない）。
     8 行を超える節は docs/plans/<題>.md に切り出す。書き換えは /handoff。
     手元のセッションの開始時に .claude/hooks/session-start.sh がこのファイルを出す（クラウドの実行では出さない）。 -->

## フェーズ

サイトの改善は、2026-12-06〜13 に計画の項目をすべて直して公開した（[log/2026-12-13-site-improvements.md](log/2026-12-13-site-improvements.md)）。透き通る（[plans/learning-loop.md](plans/learning-loop.md)）は P4（つなぐ）まで作って公開済み。公開は Worker `sukitooru`（https://sukitooru.shiraoka.workers.dev/）、リポジトリは okayus/sukitooru（全45章・10部・層 25）。

## 次の 3 手

1. 第36章のまとめ（1280×688）で、用語表が割り当てより 12px 高く、下の段との隙間（16px）に食い込んでいるのを直す（C6 の前から。verify.mjs は余り -12px と出すが、はみ出しにはしない）。
2. 項目が 2 つの凡例が、上部バーが狭まると左へはみ出すのに、engine.js の fitKey が気づかない（plan.md「後で見直す所」2026-12-12）。
3. 持ち主が決めたら、第44・45章の残り（下の 1 項め）を直す。

## 詰まり・人手待ち

- 次の大きな題は、持ち主が決める。
- 第44・45章で持ち主が決めること（plan.md「後で見直す所」の 2026-12-06・12-07 の項）: ニュースのノートの「教材に無い」を章へつなぐか（第44章は 8 件、第45章はモジュールとインクリメンタルコンパイル各 3 件）、第44章 場面7 の余り 9px、第21章の base.js の値を 2026-12-07 の測定に直すか、第45章の層の案（45-1 に type、45-4 に http）。
- 検収をまだ聞いていない: 層をつなぐ作業の P2〜P6（log/2026-11-22-handoff.md の各項）と、第X部（log/2026-11-22-fp-create.md §10、plan.md「後で見直す所」の第X部の項）。
- P4 の出口（ニュースを 1 件読み、クイズを解き、苔むすに積むまで。learning-loop.md §4）を持ち主が通したかは、記録に無い。
- 前提のタグ「パッケージ管理」「JavaScript」「認証局」にクイズが無い（クイズ待ち 3 個）。mazuoboeru-quizzes で作る（learning-loop.md §6 P4）。
- kokemusu の `docs/senders.md` に透き通るの実装（`assets/kokemusu.js`）を足す。kokemusu のセッションで行う（learning-loop.md §6 P4 の残り）。
- C7・C6 を okayus-skills の one-screen-animated-explainer の写し（engine.js・base.css・verify.mjs）にも入れるかは、持ち主が決める（C6 は layers.js・toc.js に頼るので、入れない案）。

## 進行中 PR

- なし。
