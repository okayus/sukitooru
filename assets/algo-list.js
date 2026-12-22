/* ============================================================
   アルゴリズムのページの登録簿 (assets/algo-list.js)

   大槻兼資『問題解決力を鍛える!アルゴリズムとデータ構造』（講談社）のサンプルコード
   （https://github.com/drken1215/book_algorithm_solution の codes/。CC0）と、それを例の入力で動かすページ（algo/*.html）の対応。
   アルゴリズムの一覧（algo/index.html）、ページの上部バーの小さい字と前後のページ（assets/algo.js）、tools/algocheck.mjs が読む。
   ブラウザでは window.YT_ALGO_LIST、Node では module.exports。

   - chapters は本の章。codes は [番号, 題]。題はリポジトリの codes/README.md の題で、README に無いもの（3.4・6.4・8.3）は
     内容から付けた（noReadme に番号を書く）。
   - pages の並びが読む順（本の順）。slug はファイル名（algo/<slug>.html）。codes はそのページが扱うコード、scenes は
     コードを主に扱う場面の番号（一覧のリンクの行き先）。ready が真のページだけを一覧のリンクと前後の移動に使う。
     ready でないページは、一覧に「まだ」として出る（作る予定の分け方）。
   - ページを足したら ready を真にし、node tools/algocheck.mjs で、ページのコードと例の入力・出力を確かめる。
   ============================================================ */
(function () {
  'use strict';
  var L = {
    book: {
      title: '問題解決力を鍛える!アルゴリズムとデータ構造',
      author: '大槻兼資',
      publisher: '講談社',
      repo: 'https://github.com/drken1215/book_algorithm_solution',
      blob: 'https://github.com/drken1215/book_algorithm_solution/blob/master/codes/'
    },
    noReadme: ['3.4', '6.4', '8.3'],
    chapters: [
      { n: 2, title: '計算量とオーダー記法', codes: [
        ['2.1', '一重の for 文 (O(N))'], ['2.2', '二重の for 文 (O(N^2))'], ['2.3', '偶数の列挙'], ['2.4', '最近点対問題に対する全探索']] },
      { n: 3, title: '設計技法(1)：全探索', codes: [
        ['3.1', '線形探索法'], ['3.2', '特定の要素の存在する「添字」も取得する'], ['3.3', '最小値を求める'],
        ['3.4', 'ペアの和の最小値を全探索で求める'], ['3.6', '部分和問題に対するビットを用いる全探索解法']] },
      { n: 4, title: '設計技法(2)：再帰', codes: [
        ['4.1', '1 から N までの総和を計算する再帰関数'], ['4.2', '1 から N までの総和を計算する再帰関数の挙動を見る'],
        ['4.4', 'ユークリッドの互除法'], ['4.5', 'フィボナッチ数列を求める再帰関数'], ['4.6', 'フィボナッチ数列を求める再帰関数の再帰呼び出しの様子'],
        ['4.7', 'フィボナッチ数列を for 文による反復で求める'], ['4.8', 'フィボナッチ数列を求める再帰関数をメモ化'],
        ['4.9', '部分和問題を再帰関数を用いる全探索で解く']] },
      { n: 5, title: '設計技法(3)：動的計画法', codes: [
        ['5.1', 'Frog 問題を動的計画法で解く'], ['5.2', '緩和処理を実現するための関数 chmin'], ['5.3', 'Frog 問題を「集める遷移形式」で解く'],
        ['5.4', 'Frog 問題を「配る遷移形式」で解く'], ['5.6', 'Frog 問題を「メモ化再帰」で解く'], ['5.7', 'ナップサック問題'],
        ['5.8', '編集距離'], ['5.9', '区間ごとに分割する方法を最適化する']] },
      { n: 6, title: '設計技法(4)：二分探索法', codes: [
        ['6.1', '配列から目的の値を探索する二分探索法'], ['6.2', '一般化した二分探索法の基本形'], ['6.3', '年齢当てゲームの実装'],
        ['6.4', 'ペアの和の最小値を二分探索で求める'], ['6.5', '射撃王問題に対する二分探索法']] },
      { n: 7, title: '設計技法(5)：貪欲法', codes: [
        ['7.1', 'コイン問題を解く貪欲法'], ['7.2', '区間スケジューリング問題に対する貪欲法'],
        ['7.3', 'AtCoder Grand Contest 009 A - Multiple Array の解答例']] },
      { n: 8, title: 'データ構造(1)：配列，連結リスト，ハッシュテーブル', codes: [
        ['8.1', '配列 (std::vector) の使い方'], ['8.2', '自己参照構造体'], ['8.3', '連結リストのノードを挿入する'],
        ['8.4', '連結リストを，挿入操作を用いて構築する'], ['8.5', '双方向への自己参照構造体'], ['8.6', '削除操作も可能にした双方向連結リスト']] },
      { n: 9, title: 'データ構造(2)：スタックとキュー', codes: [['9.1', 'スタックの実装'], ['9.2', 'キューの実装']] },
      { n: 10, title: 'データ構造(3)：グラフと木', codes: [
        ['10.3', 'グラフを入力として受け取る'], ['10.4', '重み付きグラフの実装'], ['10.5', 'ヒープの実装']] },
      { n: 11, title: 'データ構造(4)：Union-Find', codes: [
        ['11.1', '経路圧縮の工夫なしの場合の根の取得'], ['11.2', '経路圧縮の工夫ありの場合の根の取得'], ['11.3', 'Union-Find の実装'],
        ['11.4', 'Union-Find を用いて連結成分の個数を求める']] },
      { n: 12, title: 'ソート', codes: [
        ['12.1', '挿入ソートの実装'], ['12.2', 'マージソートの実装'], ['12.3', 'クイックソートの実装'], ['12.4', 'ヒープソートの実装'],
        ['12.5', 'バケットソートの実装']] },
      { n: 13, title: 'グラフ(1)：グラフ探索', codes: [
        ['13.2', '再帰関数を用いる深さ優先探索の実装の基本形'], ['13.3', '幅優先探索の実装の基本形'],
        ['13.4', 's-t パスがあるかどうかを深さ優先探索を用いて判定'], ['13.5', '二部グラフ判定'], ['13.6', 'トポロジカルソート'],
        ['13.9', '根なし木を根付き木にしたときの，各頂点の深さや部分木サイズを求める']] },
      { n: 14, title: 'グラフ(2)：最短路問題', codes: [
        ['14.1', '緩和に用いる関数 chmin'], ['14.2', 'ベルマン・フォード法の実装'], ['14.3', 'ダイクストラ法の実装 (ヒープを用いない場合)'],
        ['14.4', 'ダイクストラ法の実装 (ヒープを用いる場合)'], ['14.5', 'フロイド・ワーシャル法の実装']] },
      { n: 15, title: 'グラフ(3)：最小全域木問題', codes: [['15.1', 'クラスカル法の実装']] },
      { n: 16, title: 'グラフ(4)：ネットワークフロー', codes: [['16.1', 'フォード・ファルカーソン法の実装']] },
      { n: 18, title: '難問対策', codes: [['18.1', '重み付き最大安定集合問題を解く，木上の動的計画法']] }
    ],
    pages: [
      { slug: 'loop-count', ch: 2, title: 'for 文の回数を数える', codes: ['2.1', '2.2', '2.3'], scenes: { '2.1': 3, '2.2': 4, '2.3': 5 }, ready: true,
        sub: 'for 文の本体が動く回数を数え、N を増やしたときの伸びを見る' },
      { slug: 'closest-pair', ch: 2, title: '最近点対（全探索）', codes: ['2.4'], scenes: { '2.4': 3 }, ready: true,
        sub: '全部の組を 1 つずつ測り、いちばん近い距離を残す' },
      { slug: 'linear-search', ch: 3, title: '線形探索', codes: ['3.1', '3.2', '3.3'], scenes: { '3.1': 3, '3.2': 4, '3.3': 5 }, ready: true,
        sub: '左端から 1 つずつ比べ、見つけたら印を付ける' },
      { slug: 'pair-sum', ch: 3, title: 'ペアの和の最小値（全探索と二分探索）', codes: ['3.4', '6.4'], scenes: { '3.4': 3, '6.4': 5 }, ready: true,
        sub: '全部の組を調べる方法と、b を並べ替えて二分探索する方法' },
      { slug: 'subset-sum-bit', ch: 3, title: '部分和問題（ビット全探索）', codes: ['3.6'], scenes: { '3.6': 4 }, ready: true,
        sub: 'bit の 2 進数で選び方を表し、全部の和を W と比べる' },
      { slug: 'recursion-sum', ch: 4, title: '再帰関数（1 から N までの和）', codes: ['4.1', '4.2'], scenes: { '4.1': 3, '4.2': 4 }, ready: true,
        sub: 'N までの和を N と N − 1 までの和に分け、戻りながら足す' },
      { slug: 'gcd', ch: 4, title: 'ユークリッドの互除法', codes: ['4.4'], scenes: { '4.4': 3 }, ready: true,
        sub: '大きい方を小さい方で割った余りに置き換え、余りが 0 になったら止める' },
      { slug: 'fibonacci', ch: 4, title: 'フィボナッチ数列（再帰・反復・メモ化）', codes: ['4.5', '4.6', '4.7', '4.8'], scenes: { '4.5': 3, '4.6': 4, '4.7': 5, '4.8': 6 }, ready: true,
        sub: '同じ計算を何度も解く再帰を、反復とメモ化で 1 回ずつにする' },
      { slug: 'subset-sum-rec', ch: 4, title: '部分和問題（再帰）', codes: ['4.9'], scenes: { '4.9': 3 }, ready: true,
        sub: '最後の要素を選ぶか選ばないかで問いを分け、true が出たら止まる' },
      { slug: 'frog', ch: 5, title: 'Frog 問題（動的計画法）', codes: ['5.1', '5.2', '5.3', '5.4', '5.6'], scenes: { '5.1': 3, '5.2': 4, '5.3': 4, '5.4': 5, '5.6': 6 }, ready: true,
        sub: '足場ごとの最小コストを番号の小さい順に決め、4 通りの書き方で比べる' },
      { slug: 'knapsack', ch: 5, title: 'ナップサック問題', codes: ['5.7'], scenes: { '5.7': 3 }, ready: true,
        sub: '選ぶ場合と選ばない場合の大きいほうで、dp の表を 1 マスずつ埋める' },
      { slug: 'edit-distance', ch: 5, title: '編集距離', codes: ['5.8'], scenes: { '5.8': 3 }, ready: true,
        sub: '変更・削除・挿入の 3 つの候補から最小を選び、表を埋める' },
      { slug: 'interval-partition', ch: 5, title: '区間に分ける方法の最適化', codes: ['5.9'], scenes: { '5.9': 3 }, ready: true,
        sub: '最後の区間を決め、手前の最小に足した候補の最小を残す' },
      { slug: 'binary-search', ch: 6, title: '二分探索', codes: ['6.1'], scenes: { '6.1': 3 }, ready: true,
        sub: '並んだ配列の真ん中と比べ、無い側の半分を捨てる' },
      { slug: 'binary-search-general', ch: 6, title: '二分探索の一般形と年齢当て', codes: ['6.2', '6.3'], scenes: { '6.2': 3, '6.3': 4 }, ready: true,
        sub: '区間を半分ずつ狭め、false から true に変わる境目を探す' },
      { slug: 'shooting-king', ch: 6, title: '射撃王問題（答えで二分探索）', codes: ['6.5'], scenes: { '6.5': 3 }, ready: true,
        sub: '答えの値を決め、割れるかを調べて範囲を半分にする' },
      { slug: 'coins', ch: 7, title: 'コイン問題（貪欲法）', codes: ['7.1'], scenes: { '7.1': 3 }, ready: true,
        sub: '大きい硬貨から、上限の枚数の中で使えるだけ使う' },
      { slug: 'interval-scheduling', ch: 7, title: '区間スケジューリング', codes: ['7.2'], scenes: { '7.2': 3 }, ready: true,
        sub: '終わりの早い順に並べ、先頭から重ならない区間を選ぶ' },
      { slug: 'multiple-array', ch: 7, title: 'Multiple Array（後ろから貪欲に）', codes: ['7.3'], scenes: { '7.3': 3 }, ready: true,
        sub: '後ろの要素から、B の倍数になる最小の回数だけ押す' },
      { slug: 'linked-list', ch: 8, title: '連結リスト（挿入）', codes: ['8.1', '8.2', '8.3', '8.4'], scenes: { '8.1': 3, '8.2': 4, '8.3': 4, '8.4': 5 }, ready: true,
        sub: 'ノードの next を 2 つ付け替えて、途中に挿入する' },
      { slug: 'doubly-linked-list', ch: 8, title: '双方向連結リスト（削除）', codes: ['8.5', '8.6'], scenes: { '8.5': 3, '8.6': 4 }, ready: true, sub: 'prev と next の 2 本を付け替えて、途中の箱を消す' },
      { slug: 'stack', ch: 9, title: 'スタック', codes: ['9.1'], scenes: { '9.1': 3 }, ready: true, sub: '配列と top で作り、最後に入れた値から先に取り出す' },
      { slug: 'queue', ch: 9, title: 'キュー（リングバッファ）', codes: ['9.2'], scenes: { '9.2': 4 }, ready: true, sub: 'head と tail を進め、端まで来たら 0 に戻して使い回す' },
      { slug: 'graph-input', ch: 10, title: 'グラフを隣接リストで持つ', codes: ['10.3', '10.4'], scenes: { '10.3': 3, '10.4': 4 }, ready: true, sub: '辺を読むたびに、出発点の頂点の行へ行き先を足す' },
      { slug: 'heap', ch: 10, title: 'ヒープ', codes: ['10.5'], scenes: { '10.5': 3 }, ready: true, sub: 'push は親と、pop は子と比べて値を動かし、最大値を根に保つ' },
      { slug: 'union-find', ch: 11, title: 'Union-Find', codes: ['11.1', '11.2', '11.3', '11.4'], scenes: { '11.1': 3, '11.2': 3, '11.3': 4, '11.4': 5 }, ready: true, sub: '根でグループを代表させ、根どうしをつないで併合する' },
      { slug: 'insertion-sort', ch: 12, title: '挿入ソート', codes: ['12.1'], scenes: { '12.1': 3 }, ready: true, sub: '値を取り出し、大きい値を後ろへずらして、空いた所に入れる' },
      { slug: 'merge-sort', ch: 12, title: 'マージソート', codes: ['12.2'], scenes: { '12.2': 4 }, ready: true, sub: '半分に分けて並べ、並んだ 2 つを 1 つにまとめる' },
      { slug: 'quick-sort', ch: 12, title: 'クイックソート', codes: ['12.3'], scenes: { '12.3': 3 }, ready: true, sub: 'pivot で区間を左右に分け、それぞれを再帰で並べる' },
      { slug: 'heap-sort', ch: 12, title: 'ヒープソート', codes: ['12.4'], scenes: { '12.4': 3 }, ready: true, sub: '配列をヒープに直し、根の最大値を末尾へ送ることをくり返す' },
      { slug: 'bucket-sort', ch: 12, title: 'バケットソート', codes: ['12.5'], scenes: { '12.5': 3 }, ready: true, sub: '値ごとの個数を数え、足して置き場所を決め、後ろから置く' },
      { slug: 'dfs', ch: 13, title: '深さ優先探索', codes: ['13.2', '13.4'], scenes: { '13.2': 3, '13.4': 4 }, ready: true, sub: '印を付けて行き止まりまで進み、戻って別の辺を試す' },
      { slug: 'bfs', ch: 13, title: '幅優先探索', codes: ['13.3'], scenes: { '13.3': 3 }, ready: true, sub: '近い頂点から順にキューへ入れ、0 からの距離を決める' },
      { slug: 'bipartite', ch: 13, title: '二部グラフ判定', codes: ['13.5'], scenes: { '13.5': 3 }, ready: true, sub: '隣へ進むたびに色を入れ替え、同じ色の隣り合いを探す' },
      { slug: 'topological-sort', ch: 13, title: 'トポロジカルソート', codes: ['13.6'], scenes: { '13.6': 3 }, ready: true, sub: '見終えた頂点から足し、逆にして辺の向きにそろえる' },
      { slug: 'tree-dfs', ch: 13, title: '木の深さと部分木の大きさ', codes: ['13.9'], scenes: { '13.9': 3 }, ready: true, sub: '入るとき深さを、戻るとき部分木の大きさを決める' },
      { slug: 'bellman-ford', ch: 14, title: 'ベルマン・フォード法', codes: ['14.1', '14.2'], scenes: { '14.1': 3, '14.2': 4 }, ready: true, sub: '全部の辺で距離を下げ、更新が無くなるまでくり返す' },
      { slug: 'dijkstra', ch: 14, title: 'ダイクストラ法', codes: ['14.3', '14.4'], scenes: { '14.3': 3, '14.4': 4 }, ready: true, sub: '最小の頂点を確定し、その辺で行き先の距離を縮める' },
      { slug: 'floyd-warshall', ch: 14, title: 'フロイド・ワーシャル法', codes: ['14.5'], scenes: { '14.5': 3 }, ready: true, sub: '中継してよい頂点を 1 つずつ増やし、全部の組の距離を縮める' },
      { slug: 'kruskal', ch: 15, title: 'クラスカル法', codes: ['15.1'], scenes: { '15.1': 3 }, ready: true, sub: '辺を軽い順に見て、閉路を作らない辺だけを選ぶ' },
      { slug: 'ford-fulkerson', ch: 16, title: 'フォード・ファルカーソン法', codes: ['16.1'], scenes: { '16.1': 3 }, ready: true, sub: '道を探して最小の容量だけ流し、逆辺で戻せるようにする' },
      { slug: 'tree-dp', ch: 18, title: '木の上の動的計画法', codes: ['18.1'], scenes: { '18.1': 3 }, ready: true, sub: '頂点を選ぶ・選ばないときの最大値を、子から親へ決める' }
    ]
  };

  L.byCh = {};
  L.chapters.forEach(function (c) { L.byCh[c.n] = c; });
  L.title = {};
  L.chapters.forEach(function (c) { c.codes.forEach(function (x) { L.title[x[0]] = x[1]; }); });
  L.bySlug = {};
  L.byCode = {};
  L.pages.forEach(function (p, i) {
    p.i = i;
    L.bySlug[p.slug] = p;
    p.codes.forEach(function (id) { L.byCode[id] = p; });
  });
  L.ready = L.pages.filter(function (p) { return p.ready; });
  /* コードのファイル（codes/chap03/code_3_1.cpp）とリポジトリの URL */
  L.file = function (id) { var m = /^(\d+)\.(\d+)$/.exec(id); return m ? 'chap' + (m[1].length < 2 ? '0' : '') + m[1] + '/code_' + m[1] + '_' + m[2] + '.cpp' : ''; };
  L.url = function (id) { return L.book.blob + L.file(id); };
  /* 公開している（ready の）ページのうち、読む順で前・次（端なら null） */
  L.prev = function (p) { var k = L.ready.indexOf(p); return k > 0 ? L.ready[k - 1] : null; };
  L.next = function (p) { var k = L.ready.indexOf(p); return k >= 0 && k < L.ready.length - 1 ? L.ready[k + 1] : null; };
  /* ページ（algo/<slug>.html の URL か slug）から登録簿の項目を引く */
  L.of = function (href) {
    var m = /(?:^|\/)([a-z0-9-]+)\.html(?:[#?].*)?$/.exec(String(href || ''));
    return m ? L.bySlug[m[1]] || null : (L.bySlug[href] || null);
  };
  /* 表紙の小さい字（「アルゴリズム ／ 第3章 設計技法(1)：全探索 ／ code 3.1・3.2・3.3」） */
  L.eyebrow = function (p) {
    var c = L.byCh[p.ch];
    return 'アルゴリズム ／ 第' + p.ch + '章 ' + (c ? c.title : '') + ' ／ code ' + p.codes.join('・');
  };

  /* 上部バーの小さい字（幅が狭いので短く） */
  L.short = function (p) { return 'アルゴリズム ／ 本の第' + p.ch + '章'; };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else window.YT_ALGO_LIST = L;
})();
