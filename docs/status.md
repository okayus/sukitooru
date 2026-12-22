# いま（status hub）

<!-- 上限 40 行・3 KB。見出し 4 つは変えない。終わった項目は消して docs/log.md の先頭へ 1 行で移す（取り消し線は使わない）。
     8 行を超える節は docs/plans/<題>.md に切り出す。書き換えは /handoff。
     手元のセッションの開始時に .claude/hooks/session-start.sh がこのファイルを出す（クラウドの実行では出さない）。 -->

## フェーズ

アルゴリズムのページ（`algo/`）の 42 ページすべてを公開した（2026-12-22。経過は log/2026-12-22-algo.md）。直近の章は第46章（2026-12-16 公開）。透き通る（[plans/learning-loop.md](plans/learning-loop.md)）は P4 まで公開済み。公開は Worker `sukitooru`（https://sukitooru.shiraoka.workers.dev/）、リポジトリは okayus/sukitooru（全46章・10部・層 25）。

## 次の 3 手

1. 項目が 2 つの凡例が、上部バーが狭まると左へはみ出すのに、engine.js の fitKey が気づかないのを直す（plan.md「後で見直す所」2026-12-12）。
2. 第46章 場面5 段階3 の図で、右上の 2 つの箱と下の表が同じ中身なのを、下の半分を作り替えて直す（plan.md「後で見直す所」2026-12-16）。
3. graph-input・bellman-ford が A.graph の中身（`G.g.firstChild.children`）を直接触っている所を、部品の API に置き換える（部品を直すと壊れるため。log/2026-12-22-algo-pages.md「部品に足す候補」）。

## 詰まり・人手待ち

- アルゴリズムのページで持ち主が決めること（log/2026-12-22-algo.md §4）: 第27章などから一覧へリンクするか、出典に刊行年を書くか。
- 第44・45章で持ち主が決めること 4 つ（plan.md「後で見直す所」の 2026-12-06・12-07 の項）。決まったら直す。
- 検収をまだ聞いていない: アルゴリズムの 42 ページ、第46章（log/2026-12-16-turing.md）、層をつなぐ作業の P2〜P6（log/2026-11-22-handoff.md の各項）、第X部（log/2026-11-22-fp-create.md §10、plan.md「後で見直す所」の第X部の項）。
- P4 の出口（ニュースを 1 件読み、クイズを解き、苔むすに積むまで。learning-loop.md §4）を持ち主が通したかは、記録に無い。
- 前提のタグ「パッケージ管理」「JavaScript」「認証局」にクイズが無い（クイズ待ち 3 個）。mazuoboeru-quizzes で作る（learning-loop.md §6 P4）。
- kokemusu の `docs/senders.md` に透き通るの実装（`assets/kokemusu.js`）を足す。kokemusu のセッションで行う（learning-loop.md §6 P4 の残り）。
- C7・C6 を okayus-skills の one-screen-animated-explainer の写し（engine.js・base.css・verify.mjs）にも入れるかは、持ち主が決める（C6 は layers.js・toc.js に頼るので、入れない案）。

## 進行中 PR

- なし。
