/* ============================================================
   章の登録簿 (assets/toc.js)

   部・章・題・読む順の正本。章のページ（engine.js）は、ここから上部バーの小さい字（部と章の番号）、表紙の「全 N 章」、
   前後の章（‹ › と表紙・まとめの「前の章」「次の章」）、まとめの下の次の章の導入を埋め、章の一覧の板を作る。
   目次（表紙の構成・地図の下の帯・章の一覧）、用語索引（部ごとの場面）、ニュースの帯（tools/build-news.mjs）、
   用語索引のデータ（tools/build-glossary.mjs）もここを読む。ブラウザでは window.YT_TOC、Node では module.exports。

   - chapters の並びが読む順。n は章の番号で、URL（file）と本文の「第N章」に使う。番号は変えない。
     新しい章は、番号を末尾（44〜）に取り、読む順の好きな所（部の中）に置ける。部の章は並びの中で続けて置く。
   - 章の題（title）は、章のファイルの <title> と h1 と同じにする。sub は章の一覧の 1 行の説明（1280×688 で切れない長さ）。
   - lead は章の表紙のリードの 1 文目。前の章のまとめの下に「次の章の導入」として出る。
     表紙のリードを変えたら node tools/sync-lead.mjs で作り直す。
   - parts の tier は、本編「電子から画素まで」（main）か、その先（beyond）か。card が同じ部は、章の一覧などで 1 枚の札にまとめる
     （第VIII・IX部は番号と URL を変えず「実物を読む」にまとめる。docs/plans/site-improvements.md §3 の 1）。
     部と札の short は、狭い所（用語索引のタブ、ニュースの帯）に出す短い名前。無ければ name を出す。
   直したら node tools/toccheck.mjs で、章のファイル・目次・用語索引との食い違いを確かめる。
   ============================================================ */
(function () {
  'use strict';
  var T = {
    tiers: [
      { id: 'main', name: '電子から画素まで', tag: '本編', lead: 'クリックから最初の画まで',
        about: '本編。クリックから最初の画まで。各章は、前の章の部品を使って次の部品を組み立てる。' },
      { id: 'beyond', name: 'その先', lead: '層を横切る道具、実物のプログラム、関数型の考え方',
        about: '層を横切る道具、実物のプログラム、関数型の考え方を、同じ層の上で見る。' }
    ],
    parts: [
      { id: 'I', name: '電気', tier: 'main', lead: '電子を押す、通す、止める。電気で動くスイッチができるまで。' },
      { id: 'II', name: '計算機', tier: 'main', lead: 'スイッチの組み合わせが、計算し、覚え、命令を実行し、表示する。' },
      { id: 'III', name: 'ソフトウェア', short: 'ソフト', tier: 'main', lead: 'OS が機械を束ね、ブラウザが URL から画面を描く。' },
      { id: 'IV', name: 'つながる', tier: 'main', lead: '家の中の電波と銅線、光ファイバー、ISP、そして世界の骨格。' },
      { id: 'V', name: '約束ごと', tier: 'main', lead: 'どの区間でも同じ手順で包み、宛先を見つけ、確実に届け、暗号化する。' },
      { id: 'VI', name: 'YouTube', tier: 'main', lead: 'サーバー側の仕組み、動画の圧縮、届け方と映し方、そして通し。' },
      { id: 'VII', name: '横断', tier: 'beyond', lead: 'どの層にも出てくる、ビットの読み方、値の並べ方、機械語にする仕組み、攻撃と守り、分けて作ってつなぐ仕組み、相手と許可の確かめ方、計算の力と限り。' },
      { id: 'VIII', name: '実物を読む', short: '実物', tier: 'beyond', card: 'VIII・IX' },
      { id: 'IX', name: 'ブラウザを読む', short: 'ブラウザ', tier: 'beyond', card: 'VIII・IX' },
      { id: 'X', name: '関数型', tier: 'beyond', lead: '書き換えと順序に、式の簡約で向き合う。機械の上の姿と一緒に。' }
    ],
    // 複数の部をまとめた札の名前と説明
    cards: {
      'VIII・IX': { name: '実物を読む', short: '実物', lead: 'Rust の実物（エミュレータとブラウザ saba）を、層に当てはめて 1 行ずつ。' }
    },
    // 読む順
    chapters: [
      { n: 1, file: '01-denshi.html', part: 'I', title: '電子と電流',
        sub: '自由電子、電圧と電場、抵抗と熱、回路、交流とコンデンサ',
        lead: 'YouTube の映像も音も、最後は電線の中を動く電子として運ばれる。' },
      { n: 2, file: '02-handoutai.html', part: 'I', title: '半導体とダイオード',
        sub: 'シリコン、n型・p型、pn接合、整流、LED',
        lead: '第1章で、電気を流す導体と止める絶縁体の間に、流れる量を調整できる半導体があることを見た。' },
      { n: 3, file: '03-transistor.html', part: 'I', title: 'トランジスタ',
        sub: 'MOSFET、ゲート電圧とチャネル、CMOS、発熱、微細化',
        lead: '前の章の n 型・p 型・pn 接合を使って、「電圧で動くスイッチ」を作る。' },
      { n: 4, file: '04-ronri.html', part: 'II', title: '論理ゲートと2進数',
        sub: 'ビット＝電圧、NAND から全部、加算器',
        lead: '前の章で手に入れた「電圧で動くスイッチ」を4個つなぐと、入力の組み合わせで出力が決まる部品（NAND ゲート）ができる。' },
      { n: 5, file: '05-kioku.html', part: 'II', title: '記憶',
        sub: 'ラッチ、フリップフロップ、SRAM、DRAM、フラッシュ',
        lead: '前の章の論理ゲートは、入力が変わればすぐ出力も変わる。' },
      { n: 6, file: '06-cpu.html', part: 'II', title: 'CPU',
        sub: '機械語、フェッチ・デコード・実行、パイプライン、キャッシュ',
        lead: '第4章の論理ゲートと第5章の記憶を組み合わせると、メモリに置いた「数の列」を命令として読み、順に実行する機械ができる。' },
      { n: 7, file: '07-shuuhen.html', part: 'II', title: '入出力と周辺機器',
        sub: 'バス、MMIO、割り込み、DMA、キーボード、NIC',
        lead: 'CPU とメモリだけでは、キーを押すことも、画面に出すことも、ネットワークにつなぐこともできない。' },
      { n: 8, file: '08-display.html', part: 'II', title: '画面と音',
        sub: 'フレームバッファ、GPU、液晶とOLED、vsync、DAC',
        lead: 'YouTube の旅の終点は、画面の画素が光り、スピーカーの振動板が空気を押す瞬間である。' },
      { n: 9, file: '09-os.html', part: 'III', title: 'OS',
        sub: 'カーネル、プロセス、システムコール、仮想メモリ、ソケット',
        lead: 'CPU・メモリ・NIC・GPU は、そのままでは1つのプログラムしか相手にできない。' },
      { n: 10, file: '10-browser.html', part: 'III', title: 'ブラウザ',
        sub: 'URL、DOM、スタイルとレイアウト、合成、JS、video と MSE',
        lead: 'アドレスバーに URL を打ってから動画が映るまでに、ブラウザは文字列を分解し、別プロセスに通信を頼み、届いた HTML を木（DOM）にし、CSS で大きさと位置を決め、画素に塗って GPU で重ねる。' },
      { n: 11, file: '11-sou.html', part: 'IV', title: 'ネットワークの層',
        sub: '層モデル、カプセル化、アドレス、パケット交換',
        lead: 'パソコンを出た要求は、電波・銅線・光と信号の形を変えながら家を出て、ISP を抜け、YouTube のサーバーへ届く。' },
      { n: 12, file: '12-wifi.html', part: 'IV', title: 'Wi-Fi',
        sub: '電波、変調、OFDM、CSMA/CA、WPA、速さが変わる理由',
        lead: 'パソコンの Wi-Fi カード（第7章）から出た 0 と 1 の列は、アンテナの中の電子の往復で電波になり、空気中を進んでルーターに届く。' },
      { n: 13, file: '13-ethernet.html', part: 'IV', title: 'Ethernet とスイッチ',
        sub: 'より対線、フレーム、MAC テーブル、ARP',
        lead: 'Wi-Fi の電波で届いたフレームも、ルーターの中では銅線の信号と同じ形になって ONU へ向かう。' },
      { n: 14, file: '14-router.html', part: 'IV', title: 'ホームルーター',
        sub: 'DHCP、サブネット、NAT、ファイアウォール、TTL',
        lead: '家の Wi-Fi ルーターは、家の中の機器どうしをつなぐ役と、家の中と外（インターネット）の境目に立つ役を 1 台でこなす。' },
      { n: 15, file: '15-hikari.html', part: 'IV', title: '光回線',
        sub: '全反射、レーザーと受光、ONU、PON、局舎から ISP へ',
        lead: 'ホームルーターを出たパケットは、ONU で光の点滅に変わり、髪の毛ほどの太さのガラスの糸を通って数 km 先の局舎へ向かう。' },
      { n: 16, file: '16-internet.html', part: 'IV', title: 'インターネットの骨格',
        sub: 'AS、BGP、IX、海底ケーブル、エッジ',
        lead: '家を出たパケットは、約 8 万の独立した網（AS）がつながったインターネットの中を、ルーターからルーターへ渡されていく。' },
      { n: 17, file: '17-dns.html', part: 'V', title: 'DNS',
        sub: '名前と番号、階層、再帰問い合わせ、キャッシュ、Anycast、DoH',
        lead: 'ブラウザが YouTube に接続するには、まず www.youtube.com という名前を、IP パケットの宛先に書ける番号（IP アドレス）に変えなければならない。' },
      { n: 18, file: '18-ip.html', part: 'V', title: 'IP',
        sub: 'ヘッダ、CIDR、IPv6、ホップ、MTU、ICMP',
        lead: 'DNS が番号を返すと、ブラウザの最初のパケットは宛先 142.250.196.110 を書いた IP ヘッダを付けて家を出る。' },
      { n: 19, file: '19-tcp.html', part: 'V', title: 'TCP・UDP・QUIC',
        sub: 'ポート、ハンドシェイク、再送、輻輳制御、QUIC',
        lead: 'IP はパケットを相手の機器まで運ぶが、順番も到着も約束しない（第18章）。' },
      { n: 20, file: '20-tls.html', part: 'V', title: 'TLS',
        sub: '共通鍵、鍵交換、証明書、TLS 1.3、AEAD',
        lead: '接続が開いたら（第19章）、HTTP の要求を送る前に、その接続を暗号で守る。' },
      { n: 21, file: '21-http.html', part: 'V', title: 'HTTP',
        sub: '要求と応答、HTTP/2・HTTP/3、キャッシュ、Cookie、実際の要求群',
        lead: 'DNS で番号を引き、QUIC か TCP で接続し、TLS で暗号化した通り道ができると、ブラウザはその中で HTTP の要求を送り、サーバーは応答を返す。' },
      { n: 22, file: '22-server.html', part: 'VI', title: 'YouTube のサーバー側',
        sub: 'トランスコード、分散ストレージ、負荷分散',
        lead: 'ここから第VI部「YouTube」に入り、要求の行き着く先から映像が画面に映るまでを、サーバー側 → 動画の圧縮 → ストリーミングと再生 → 通しで見る、の順に追う。' },
      { n: 23, file: '23-codec.html', part: 'VI', title: '動画の圧縮',
        sub: 'YUV、DCT と量子化、動き補償、ビットレート、コンテナ',
        lead: 'フル HD・30 fps の映像を圧縮せずに送ると毎秒 750 Mbit〜1.5 Gbit になるが、YouTube が届けるのは 1080p でも数 Mbps 以下で、数百分の 1 にしてある。' },
      { n: 24, file: '24-streaming.html', part: 'VI', title: 'ストリーミングと再生',
        sub: 'DASH、バッファ、ABR、デコード、表示と同期',
        lead: '動画は 1 本のファイルとして丸ごと届くのではない。' },
      { n: 25, file: '25-tooshi.html', part: 'VI', title: '通しで見る',
        sub: '再生ボタンから最初の画まで、1本の時間軸で',
        lead: '動画へのリンクをクリックしてから最初の画が出るまで、手元の計測では約 2.4 秒だった。' },
      { n: 26, file: '26-kata.html', part: 'VII', title: '型とメモリ',
        sub: '読み方、並べ方、命令、静的と動的、型の層、メモリ安全',
        lead: 'メモリに入っているのはビットの列だけで、それが整数か、文字か、番地かは、読む側の約束で決まる。' },
      { n: 27, file: '27-algorithm.html', part: 'VII', title: 'データ構造とアルゴリズム',
        sub: '配列、計算量、ハッシュ表、木、キュー',
        lead: 'たくさんの値をメモリにどう並べ、どうたどるかの決め方がデータ構造で、それを使って答えを出す手順がアルゴリズムである。' },
      { n: 28, file: '28-compiler.html', part: 'VII', title: 'コンパイラ',
        sub: '字句と構文、型検査、中間表現、最適化、命令選択、リンク',
        lead: 'コンパイラは、人が書いたソースの文字の列を、CPU が読む命令のバイト列に変えるプログラムである。' },
      { n: 29, file: '29-imi.html', part: 'VII', title: '型で意味を表す',
        sub: 'newtype、直積と直和、作るときの検査、状態と遷移',
        lead: '型検査が捕まえるのは、型として書いた区別だけである。' },
      { n: 44, file: '44-security.html', part: 'VII', title: '攻撃と守り',
        sub: '注入、メモリの破壊と緩和、隔離、CSP、署名の鎖',
        lead: '型の区別が働くのはプログラムの中だけで、外から届くバイトの中身は、送った者が選べる。' },
      { n: 45, file: '45-build.html', part: 'VII', title: 'ビルドとモジュール',
        sub: '依存、作り直し、パッケージ、リンク、バンドル',
        lead: '守りの起点のコンパイラが 1 回にコンパイルするのは 1 つの .c で、何千ものファイルからなるカーネルやブラウザは、分けて作ってからつなぐ。' },
      { n: 47, file: '47-auth.html', part: 'VII', title: '認証と認可',
        sub: 'PAT、パスキー、ID トークン、フェデレーション、OAuth',
        lead: '要求を受けたサーバーは、相手が誰で、何を許しているかを、届いたバイトだけから決める。' },
      { n: 46, file: '46-turing.html', part: 'VII', title: 'チューリング完全',
        sub: '状態・スタック・テープ、万能機械、停止問題、最小の力',
        lead: '第6章の YT-8 は 6 種類の命令しか持たないが、繰り返しと場合分けが書けるので、原理上はどんな計算も表せると書いた。' },
      { n: 30, file: '30-gbemu-desktop.html', part: 'VIII', title: 'エミュレータの外側',
        sub: 'gb-emu-desktop の 218 行。時計、入力、画面',
        lead: 'Rust で書かれたゲームボーイのエミュレータ gb-emu のうち、PC で動かす側の 218 行（gb-emu-desktop）を読む。' },
      { n: 31, file: '31-saba-http.html', part: 'IX', title: 'URL と HTTP',
        sub: 'クレートの形、main、Url の分解、要求と応答、Result',
        lead: '第30章のエミュレータに続いて、今度は Rust で書かれた小さなブラウザ saba を 1 行ずつ読む。' },
      { n: 32, file: '32-saba-tokenizer.html', part: 'IX', title: 'HTML トークナイザ',
        sub: '状態機械、タグ名、属性、script の中身、EOF',
        lead: '第31章で応答の本文として受け取った HTML の文字列は、まず 1 文字ずつ読まれてトークンの列になる。' },
      { n: 33, file: '33-saba-dom.html', part: 'IX', title: 'HTML パーサと DOM',
        sub: 'Rc・RefCell・Weak、挿入モード、できた木',
        lead: '前の章でトークンの列になった test.html を、saba のパーサが読み、ノード 21 個の木（DOM）に組み立てる。' },
      { n: 34, file: '34-saba-css.html', part: 'IX', title: 'CSS とスタイル',
        sub: 'CSS のトークン、CSSOM、セレクタ、上書き、継承',
        lead: '第33章で DOM ができ、style 要素の中の CSS の文字列が取り出せるようになった。' },
      { n: 35, file: '35-saba-layout.html', part: 'IX', title: 'レイアウトと描画',
        sub: 'レイアウトの木、大きさと位置、表示項目、クリック',
        lead: '前の章で、計算済みスタイルを持つ LayoutObject を作る関数を読んだ。' },
      { n: 36, file: '36-saba-js.html', part: 'IX', title: 'JavaScript エンジン',
        sub: '字句、構文木、環境、関数、DOM を触る',
        lead: '第35章の画面の最後の行 "Answer? 1 + 2 = 3" は HTML には無く、JavaScript が "original text" を書き換えて作る。' },
      { n: 37, file: '37-lambda.html', part: 'X', title: 'ラムダ計算',
        sub: '状態か式か、β簡約、順序と合流性、Church の符号化、不動点',
        lead: '関数型は、計算機の何に立ち向かうのか。' },
      { n: 38, file: '38-closure.html', part: 'X', title: '高階関数とクロージャ',
        sub: '関数は値、環境、カリー化、合成、畳み込み',
        lead: '第37章のλ計算では、関数を引数に渡すのも、関数を返すのも、ふつうの式だった。' },
      { n: 39, file: '39-immutable.html', part: 'X', title: '不変データ',
        sub: '別名、構造共有、経路コピー、HAMT、ごみ集め',
        lead: '値を作った後で書き換えないと決めると、2 つの名前が同じ物を指していても、片方から見た値が知らないうちに変わることは無くなる。' },
      { n: 40, file: '40-lazy.html', part: 'X', title: '遅延評価',
        sub: '評価戦略、サンク、無限リスト、スペースリーク',
        lead: '純粋な式の値は、いつ計算しても変わらない。' },
      { n: 41, file: '41-inference.html', part: 'X', title: '型推論と多相',
        sub: '単一化、主要型、パラメトリシティ、型クラス、Functor',
        lead: 'Haskell では、関数の引数にも戻り値にも型を書かずに済む。' },
      { n: 42, file: '42-monad.html', part: 'X', title: 'モナド',
        sub: '作用、Maybe、モナド則、State、IO、ほかの言語の姿',
        lead: '純粋な関数は、引数から戻り値を決めるほかに何もしない。' },
      { n: 43, file: '43-curry-howard.html', part: 'X', title: 'カリー＝ハワード対応',
        sub: '型は命題、証明はプログラム、直観主義論理',
        lead: '型検査の規則と、論理の証明の規則は、同じ形をしている。' }
    ]
  };

  T.count = T.chapters.length;
  T.byN = {}; T.byFile = {}; T.partById = {}; T.tierById = {};
  T.tiers.forEach(function (x) { T.tierById[x.id] = x; });
  T.parts.forEach(function (p) { T.partById[p.id] = p; });
  T.chapters.forEach(function (c, i) { c.i = i; T.byN[c.n] = c; T.byFile[c.file] = c; });
  /* URL かパス（…/chapters/19-tcp.html#s3 など）の章。章でなければ null */
  T.of = function (href) {
    var m = /(?:^|\/)(\d\d-[a-z0-9-]+\.html)(?:[#?].*)?$/.exec(String(href || ''));
    return m ? T.byFile[m[1]] || null : null;
  };
  /* 読む順で前・次の章（端なら null） */
  T.prev = function (c) { return c && c.i > 0 ? T.chapters[c.i - 1] : null; };
  T.next = function (c) { return c && c.i < T.count - 1 ? T.chapters[c.i + 1] : null; };
  T.part = function (c) { return T.partById[c.part]; };
  /* 上部バーの小さい字。「第I部 電気 ／ 第1章」 */
  T.eyebrow = function (c) { var p = T.part(c); return '第' + p.id + '部 ' + p.name + ' ／ 第' + c.n + '章'; };
  /* 章の番号の範囲。番号の順に並べ、続く番号は「〜」でつなぐ（[26, 27, 28, 29, 44] → 「第26〜29・44章」） */
  T.range = function (cs) {
    var ns = cs.map(function (c) { return typeof c === 'number' ? c : c.n; }).sort(function (a, b) { return a - b; }), out = [], k = 0;
    while (k < ns.length) {
      var j = k;
      while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
      out.push(j > k ? ns[k] + '〜' + ns[j] : String(ns[k]));
      k = j + 1;
    }
    return out.length ? '第' + out.join('・') + '章' : '';
  };
  /* 部の章（読む順） */
  T.inPart = function (id) { return T.chapters.filter(function (c) { return c.part === id; }); };
  /* 札（部か、card でまとめた部）の並び。tier を渡すとその段だけ。
     { id: 'VIII・IX', name, short, lead, tier, parts: ['VIII', 'IX'], chapters: [章…] } */
  T.cardList = function (tier) {
    var out = [];
    T.parts.forEach(function (p) {
      if (tier && p.tier !== tier) return;
      var key = p.card || p.id, last = out[out.length - 1];
      if (last && last.id === key) { last.parts.push(p.id); last.chapters = last.chapters.concat(T.inPart(p.id)); return; }
      var info = p.card ? T.cards[p.card] : p;
      out.push({ id: key, name: info.name, short: info.short || info.name, lead: info.lead || '', tier: p.tier, parts: [p.id], chapters: T.inPart(p.id) });
    });
    return out;
  };
  /* 段の章（読む順）と、部の範囲（「第I〜VI部」） */
  T.inTier = function (tier) { return T.chapters.filter(function (c) { return T.part(c).tier === tier; }); };
  T.partRange = function (tier) {
    var ps = T.parts.filter(function (p) { return p.tier === tier; });
    return ps.length ? '第' + ps[0].id + (ps.length > 1 ? '〜' + ps[ps.length - 1].id : '') + '部' : '';
  };

  if (typeof module === 'object' && module.exports) module.exports = T;
  else window.YT_TOC = T;
})();
