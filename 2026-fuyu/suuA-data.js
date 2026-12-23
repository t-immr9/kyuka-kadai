// 2026 冬休み課題 数学A「整数の性質の準備」: 課題の設定(KADAI)と問題・解説
// 画面・進め方・記録は ../common/kadai.js、判定と式の表示は ../common/judge.js(毎日3分数学と同じ)
//
// 問題と答えは、先生と確認した一覧(suuA-問題一覧案.md。正本。2026-12-13 承認)と1問も違わないようにする(tests/run.js が照らし合わせる)。
// 行の形は数学Ⅱ版と同じ [問題文, 答え, 指示(0 は型の指示), { kai: 解説, betsu: [別解, …] }]。答えの | のあとは別の書き方。
//   式の書き方: ^{…} が上付き。かけ算は授業プリントと同じ中黒「·」(KaTeX の \cdot で表示する。キーも「·」)。
//   素因数分解の答えは、同じ素数を指数でまとめた形(2^{2}·3·5)。因数の順は問わない(判定は common/judge.js のまま)。
//   倍数の判定法(2・3・5・9 の倍数など)は、3〜6回目の別解に入れた(先生の指示。新しい型にはしない)。
// 型の kind は、テストが正解を計算で確かめるときの種類(divq 商・余り、divfill a＝b·q＋r の □、divword ことばの割り算、
//   divs 約数・公約数、mult 倍数、prime 素数、pfac 素因数分解、calc 計算、pfill □ に入る素数、fill □ の等式、subst 代入、
//   linx x の1次方程式、expandA かっこをはずす、solvek x について解く、subk 式を代入、kpair x と y の組、kval k を求める)。
const KADAI = {
  kadai: '2026fuyu',
  subject: 'suuA',
  grade: 3,                              // 学年と組(提出用の画面の「組・番号」で選べる組)
  classes: ['MA', 'MB', 'E', 'I', 'C'],
  subjectName: '数学A',
  season: '2026 冬休み課題',
  title: '数学A 整数の性質の準備',
  storage: 'kyukaKadai_2026fuyu_suuA',   // 保存名。公開したあとは変えない(すうがくRPG・ペットもこの名前で読む)
  start: '2026-12-21',                   // この日の 0:00 から
  end: '2027-01-07',                     // この日の 23:59 まで
  rounds: []
};

(() => {
  /* ---------- 部品 ---------- */
  const S = n => n < 0 ? '−' + (-n) : String(n);                 // 数(負の数は −)
  const P = n => n < 0 ? `(${S(n)})` : String(n);                // かけ算の中の数(負の数はかっこ)
  const SG = n => n < 0 ? '−' + (-n) : '＋' + n;                 // 項の前の符号つきの数
  const L = a => a.join('，');
  const divs = n => { const d = []; for (let k = 1; k <= n; k++) if (n % k === 0) d.push(k); return d; };
  const fac = n => { const f = []; for (let p = 2; n > 1; p++) { let e = 0; while (n % p === 0) { n /= p; e++; } if (e) f.push([p, e]); } return f; };
  const fs = f => f.map(([p, e]) => e > 1 ? `${p}^{${e}}` : String(p)).join('·');   // 2^{2}·3·5
  const fstr = n => fs(fac(n));
  const flat = n => fac(n).flatMap(([p, e]) => Array(e).fill(p)).join('·');          // 2·2·3·5
  // 倍数の判定法(2・3・5・9)で、n が何の倍数かを書く文。どれでもなければ null
  function hantei(n) {
    const d = n % 10, ds = String(n).split(''), s = ds.reduce((a, b) => a + Number(b), 0), out = [];
    if (n % 2 === 0 && n % 5 === 0) out.push(`一の位が ${d} で 2 と 5 の倍数`);
    else if (n % 2 === 0) out.push(`一の位が ${d} で 2 の倍数`);
    else if (n % 5 === 0) out.push(`一の位が ${d} で 5 の倍数`);
    if (s % 3 === 0) out.push(`各位の和は ${ds.join('＋')}＝${s} で ${s % 9 === 0 ? '3 と 9' : '3'} の倍数`);
    return out.length ? out.join('。') : null;
  }

  /* ---------- 1回目 わり算の商と余り ---------- */
  const between = (a, b, q) => `${b}·${q}＝${b * q} と ${b}·${q + 1}＝${b * (q + 1)} の間に ${a} がある`;
  function quo(a, b) {
    const q = Math.floor(a / b), r = a % b, row = [`${a} を ${b} で割ったときの商`, S(q), 0, { kai: [between(a, b, q), `${a}＝${b}·${q}＋${r} だから，商は ${q}`] }];
    const b10 = Math.round(b / 10) * 10, lo = Math.floor(a / b10);
    if (b >= 10 && lo === q) row[3].betsu = [[`${b} を ${b10} とみて見当をつけると，${a}÷${b10} は ${lo} と ${lo + 1} の間`, `${b}·${q}＝${b * q} で，余り ${a}−${b * q}＝${r} は ${b} より小さい`, `商は ${q}`]];
    return row;
  }
  function rem(a, b) {
    const q = Math.floor(a / b), r = a % b;
    return [`${a} を ${b} で割ったときの余り`, S(r), 0, { kai: r === 0 ? [`${b}·${q}＝${a} で，ちょうど割り切れる`, '余りは 0']
      : [between(a, b, q), `${a}−${b * q}＝${r} は ${b} より小さい`, `余りは ${r}`] }];
  }
  const R1 = {
    name: 'わり算の商と余り', use: 'ユークリッドの互除法で、大きい数を小さい数で割って余りを出すときに使う', keys: [],
    types: [
      { name: '商(わる数が一けた)', ins: '求めなさい', kind: 'divq', rows: [quo(47, 6), quo(58, 9), quo(71, 8), quo(39, 4), quo(65, 7)] },
      { name: '余り(わる数が一けた)', ins: '求めなさい', kind: 'divq', rows: [rem(53, 6), rem(50, 7), rem(83, 9), rem(43, 5), rem(62, 8)] },
      { name: '余り(わる数が二けた。割り切れるものもある)', ins: '求めなさい', kind: 'divq', rows: [rem(75, 15), rem(80, 24), rem(90, 26), rem(98, 17), rem(66, 21)] },
      { name: '商(三けた÷二けた)', ins: '求めなさい', kind: 'divq', rows: [quo(154, 42), quo(200, 63), quo(185, 23), quo(260, 37), quo(301, 72)] },
      { name: '余り(三けた÷二けた)', ins: '求めなさい', kind: 'divq', rows: [rem(164, 39), rem(210, 58), rem(247, 65), rem(315, 42), rem(128, 27)] }
    ]
  };

  /* ---------- 2回目 割られる数＝割る数·商＋余り ---------- */
  const WARU = '割られる数＝割る数·商＋余り';
  const r2a = (b, q, r) => [`□＝${b}·${q}＋${r}`, S(b * q + r), 0, { kai: [WARU, `${b}·${q}＋${r}＝${b * q}＋${r}`, `＝${b * q + r}`] }];
  const r2b = (b, q, r) => [`${b} で割ると，商が ${q}，余りが ${r} になる数`, S(b * q + r), 0, { kai: [`${WARU} だから ${b}·${q}＋${r}`, `＝${b * q}＋${r}`, `＝${b * q + r}`] }];
  const warikata = (a, b) => `${a} を ${b} で割ると ${b}·${Math.floor(a / b)}＝${b * Math.floor(a / b)} で，余りは ${a}−${b * Math.floor(a / b)}＝${a % b}`;
  const r2c = (a, b, r) => { const q = (a - r) / b; return [`${a}＝${b}·□＋${r}`, S(q), 0, { kai: [`${a}−${r}＝${a - r} が ${b}·□`, `□＝${a - r}÷${b}`, `＝${q}`], betsu: [[warikata(a, b), `□ は商だから □＝${q}`]] }]; };
  const r2d = (a, b, q) => { const r = a - b * q; return [`${a}＝${b}·${q}＋□`, S(r), 0, { kai: [`${b}·${q}＝${b * q}`, `□＝${a}−${b * q}`, `＝${r}`], betsu: [[warikata(a, b), `□ は余りだから □＝${r}`]] }]; };
  const r2e = (a, q, r) => { const b = (a - r) / q; return [`${a}＝□·${q}＋${r}`, S(b), 0, { kai: [`${a}−${r}＝${a - r} が □·${q}`, `□＝${a - r}÷${q}`, `＝${b}`] }]; };
  const R2 = {
    name: '割られる数＝割る数·商＋余り', use: '互除法で、割り算を a＝b·q＋r(q は商、r は余り)の形の式に書くときに使う', keys: [],
    types: [
      { name: '割られる数', ins: '□ に入る数を答えなさい', kind: 'divfill', rows: [r2a(7, 6, 4), r2a(9, 5, 7), r2a(8, 4, 3), r2a(6, 9, 5), r2a(12, 4, 10)] },
      { name: 'ことばの式から割られる数', ins: '求めなさい', kind: 'divword', rows: [r2b(8, 7, 5), r2b(6, 4, 3), r2b(9, 8, 2), r2b(13, 3, 9), r2b(25, 4, 11)] },
      { name: '商の □', ins: '□ に入る数を答えなさい', kind: 'divfill', rows: [r2c(68, 9, 5), r2c(45, 8, 5), r2c(100, 12, 4), r2c(158, 45, 23), r2c(237, 52, 29)] },
      { name: '余りの □', ins: '□ に入る数を答えなさい', kind: 'divfill', rows: [r2d(57, 8, 7), r2d(83, 11, 7), r2d(94, 15, 6), r2d(175, 38, 4), r2d(260, 71, 3)] },
      { name: '割る数の □', ins: '□ に入る数を答えなさい', kind: 'divfill', rows: [r2e(59, 8, 3), r2e(50, 6, 2), r2e(75, 7, 5), r2e(100, 4, 8), r2e(92, 5, 7)] }
    ]
  };

  /* ---------- 3回目 約数を書き出す ---------- */
  const pairsLine = n => `${n}＝` + divs(n).filter(k => k * k <= n).map(k => `${k}·${n / k}`).join('＝');
  function divRow(n, judge) {
    const row = [`${n} の正の約数をすべて`, L(divs(n)), 0, { kai: [`かけて ${n} になる2つの数の組を書く`, pairsLine(n), L(divs(n))] }];
    const h = judge && hantei(n);
    if (h) row[3].betsu = [[`倍数の判定法で，割り切れる数を見つける: ${h}`, pairsLine(n), L(divs(n))]];
    return row;
  }
  function sqRow(n) {
    const r = Math.round(Math.sqrt(n));
    return [`${n} の正の約数をすべて`, L(divs(n)), 0, { kai: [pairsLine(n), `${r}·${r} の ${r} は1回だけ書く`, L(divs(n))] }];
  }
  function comRow(a, b) {
    const c = divs(a).filter(d => b % d === 0);
    return [`${a} と ${b} の正の公約数をすべて`, L(c), 0, { kai: [`${a} の正の約数は ${L(divs(a))}`, `${b} の正の約数は ${L(divs(b))}`, `共通な約数は ${L(c)}`],
      betsu: [[`小さいほうの数 ${a} の約数のうち，${b} を割り切るものを選ぶ`, L(c)]] }];
  }
  const YAKU = '求めなさい(「，」で区切る。順番は問わない)';
  const R3 = {
    name: '約数を書き出す', use: '最大公約数を求めるとき、それぞれの数の約数を書き出すのに使う', keys: ['，'],
    types: [
      { name: '小さい数の約数', ins: YAKU, kind: 'divs', rows: [15, 16, 21, 22, 26].map(n => divRow(n, true)) },
      { name: '約数が6個の数', ins: YAKU, kind: 'divs', rows: [32, 44, 50, 52, 75].map(n => divRow(n, true)) },
      { name: '約数が8個の数', ins: YAKU, kind: 'divs', rows: [66, 70, 78, 88, 105].map(n => divRow(n, true)) },
      { name: '同じ数の積になる数', ins: YAKU, kind: 'divs', rows: [25, 49, 64, 81, 121].map(sqRow) },
      { name: '公約数', ins: YAKU, kind: 'divs', rows: [comRow(12, 20), comRow(18, 27), comRow(16, 24), comRow(14, 35), comRow(30, 42)] }
    ]
  };

  /* ---------- 4回目 倍数と公倍数 ---------- */
  const mults = (n, k) => Array.from({ length: k }, (_, i) => n * (i + 1));
  const r4a = n => [`${n} の正の倍数を小さい順に5つ`, L(mults(n, 5)), 0, { kai: [`${n} に 1，2，3，4，5 をかける`, `${n}·5＝${n * 5} まで`, L(mults(n, 5))] }];
  function r4b(q, n, lo, hi, range, betsu) {
    const l = []; for (let k = lo; k <= hi; k++) if (k % n === 0) l.push(k);
    const row = [q, L(l), 0, { kai: [`${n} の倍数のうち，${range}のものを書く`, `${n}·${l[0] / n}＝${l[0]} から ${n}·${l[l.length - 1] / n}＝${l[l.length - 1]} まで`, L(l)] }];
    if (betsu) row[3].betsu = [betsu];
    return row;
  }
  function r4c(H, n, betsu) {
    const q = Math.floor(H / n), v = n * q;
    const row = [`${H} 以下の ${n} の倍数のうち，最も大きい数`, S(v), 0, { kai: [`${H}＝${n}·${q}＋${H - v}`, `${n} の倍数で ${H} 以下の最も大きい数は ${n}·${q}＝${v}`] }];
    if (betsu) row[3].betsu = [betsu];
    return row;
  }
  function r4d(a, b) {
    let l = b; while (l % a) l += b;
    const ans = L([l, 2 * l, 3 * l]);
    return [`${a} と ${b} の正の公倍数を小さい順に3つ`, ans, 0, {
      kai: [`${a} の倍数は ${L(mults(a, l / a))}，……`, `${b} の倍数は ${L(mults(b, l / b))}，……`, `最初の共通な数は ${l} で，公倍数は ${l} の倍数`, ans],
      betsu: [[`大きいほうの ${b} の倍数を順に調べると，${a} で割り切れる最初の数は ${l}`, `あとは ${l} ずつ大きくなる`, ans]] }];
  }
  function r4e(H, n) {
    const q = Math.floor(H / n), r = H % n;
    return [`1 から ${H} までの整数のうち，${n} の倍数の個数`, S(q), 0, { kai: [`${H}＝${n}·${q}${r ? '＋' + r : ''}`, `${n}·1 から ${n}·${q} までの数が ${n} の倍数`, `個数は ${q}`] }];
  }
  const R4 = {
    name: '倍数と公倍数', use: '最小公倍数を求めるとき、それぞれの数の倍数を書き出すのに使う', keys: ['，'],
    types: [
      { name: '倍数を書き出す', ins: YAKU, kind: 'mult', rows: [7, 12, 15, 9, 13].map(r4a) },
      { name: '範囲の中の倍数', ins: YAKU, kind: 'mult', rows: [
        r4b('60 以下の 14 の正の倍数をすべて', 14, 1, 60, '60 以下'),
        r4b('100 以下の 23 の正の倍数をすべて', 23, 1, 100, '100 以下'),
        r4b('50 以下の 8 の正の倍数をすべて', 8, 1, 50, '50 以下'),
        r4b('40 以上 70 以下の 9 の倍数をすべて', 9, 40, 70, '40 以上 70 以下',
          ['倍数の判定法: 9 の倍数は，各位の和が 9 の倍数になる数', '40 から 70 までで，各位の和が 9 になる数は 45，54，63']),
        r4b('100 以上 150 以下の 25 の倍数をすべて', 25, 100, 150, '100 以上 150 以下',
          ['倍数の判定法: 25 の倍数は，下2けたが 00，25，50，75 の数', '100 から 150 までで，下2けたが 00，25，50 の数は 100，125，150'])] },
      { name: 'いちばん大きい倍数', ins: '求めなさい', kind: 'mult', rows: [
        r4c(100, 7),
        r4c(100, 6, ['倍数の判定法: 6 の倍数は，偶数で，各位の和が 3 の倍数になる数', '100 から小さい順に偶数を調べると 98 は 9＋8＝17 で×', '96 は 9＋6＝15 で 3 の倍数だから 96']),
        r4c(200, 13), r4c(150, 11),
        r4c(80, 9, ['倍数の判定法: 9 の倍数は，各位の和が 9 の倍数になる数', '80 から小さい順に調べると 7＋2＝9 で，最初は 72'])] },
      { name: '公倍数を書き出す', ins: YAKU, kind: 'mult', rows: [r4d(3, 4), r4d(4, 10), r4d(6, 15), r4d(4, 14), r4d(10, 12)] },
      { name: '倍数の個数', ins: '求めなさい', kind: 'mult', rows: [r4e(50, 6), r4e(100, 7), r4e(80, 12), r4e(200, 15), r4e(100, 4)] }
    ]
  };

  /* ---------- 5回目 素数と素因数分解 ---------- */
  const isP = n => n > 1 && divs(n).length === 2;
  const SOSU = '素数は，1 とその数のほかに約数がない数(1 は素数でない)';
  function r5a(q, lo, hi, betsu) {
    const l = []; for (let k = Math.max(lo, 2); k <= hi; k++) if (isP(k)) l.push(k);
    const row = [q, L(l), 0, { kai: [SOSU, `${lo} から ${hi} までで，自分より小さい 2，3，5，7 で割り切れない数を選ぶ`, L(l)] }];
    if (betsu) row[3].betsu = [[`倍数の判定法: 偶数は 2 の倍数，一の位が 5 は 5 の倍数，各位の和が 3 の倍数なら 3 の倍数`, betsu, L(l)]];
    return row;
  }
  function steps(n) {
    const s = [];
    for (const [p, e] of fac(n)) for (let k = 0; k < e; k++) { if (n === p) break; s.push(`${n}÷${p}＝${n / p}`); n /= p; }
    return s.join('，');
  }
  function r5f(n, judge) {
    const kai = [`小さい素数で割れるだけ割る: ${steps(n)}`, `${n}＝${flat(n)}`];
    if (flat(n) !== fstr(n)) kai.push(`同じ素数を指数でまとめて ${n}＝${fstr(n)}`);
    const row = [String(n), fstr(n), 0, { kai }];
    const h = judge && hantei(n);
    if (h) row[3].betsu = [[`倍数の判定法で，割れる素数を先に見つける: ${h}`, ...kai.slice(1)]];
    return row;
  }
  const SOINSU = '素因数分解しなさい(同じ素数は 2^{2} のように指数でまとめる。指数は「上付き」キー)';
  const R5 = {
    name: '素数と素因数分解', use: '素因数分解を使って、最大公約数・最小公倍数を求めるときに使う', keys: ['，', '·', '上付き'],
    types: [
      { name: '素数を書き出す', ins: YAKU, kind: 'prime', rows: [
        r5a('10 以下の素数をすべて', 1, 10),
        r5a('11 から 20 までの素数をすべて', 11, 20, 'これらを除くと 11，13，17，19 が残る'),
        r5a('20 から 30 までの素数をすべて', 20, 30, 'これらを除くと 23，29 が残る'),
        r5a('30 から 40 までの素数をすべて', 30, 40, 'これらを除くと 31，37 が残る'),
        r5a('40 から 50 までの素数をすべて', 40, 50, 'これらを除くと 41，43，47，49 が残り，49 は 7·7 だから除く')] },
      { name: '指数のない形', ins: SOINSU, kind: 'pfac', rows: [30, 42, 39, 51, 85].map(n => r5f(n, true)) },
      { name: '2乗を1つふくむ', ins: SOINSU, kind: 'pfac', rows: [20, 45, 92, 99, 147].map(n => r5f(n, true)) },
      { name: '1つの素数の累乗', ins: SOINSU, kind: 'pfac', rows: [16, 27, 49, 121, 128].map(n => r5f(n, false)) },
      { name: '三けたの数', ins: SOINSU, kind: 'pfac', rows: [150, 168, 180, 112, 135].map(n => r5f(n, true)) }
    ]
  };

  /* ---------- 6回目 素因数分解の式を計算する ---------- */
  const val = f => f.reduce((v, [p, e]) => v * p ** e, 1);
  function r6pow(f) {                                   // 累乗をふくむ式(型1・型4)
    const pw = f.filter(([, e]) => e > 1), N = val(f), vals = f.map(([p, e]) => p ** e);
    return [fs(f), S(N), 0, { kai: [`累乗を先に計算する: ${pw.map(([p, e]) => `${p}^{${e}}＝${p ** e}`).join('，')}`, vals.join('·'), `＝${N}`] }];
  }
  const r6one = (p, e) => [`${p}^{${e}}`, S(p ** e), 0, { kai: [`${p}^{${e}} は ${p} を${e}回かける`, `${Array(e).fill(p).join('·')}＝${p ** e}`] }];
  function r6three(f) {
    const N = val(f), v12 = val(f.slice(0, 2)), rest = f.slice(2).map(([p]) => p);
    const row = [fs(f), S(N), 0, { kai: [`前から順にかける: ${fs(f.slice(0, 2))}＝${v12}`, [v12, ...rest].join('·'), `＝${N}`] }];
    if (N % 10 === 0) row[3].betsu = [['2·5＝10 を先に作ると計算しやすい', `${fs(f)}＝10·${N / 10}`, `＝${N}`]];
    return row;
  }
  const R6 = {
    name: '素因数分解の式を計算する', use: '素因数分解を使って最大公約数・最小公倍数を求めるとき、最後に素因数分解の式を計算するのに使う', keys: [],
    types: [
      { name: '2乗をふくむ式', ins: '計算しなさい', kind: 'calc', rows: [[[2, 2], [13, 1]], [[2, 1], [3, 2]], [[2, 1], [5, 2]], [[3, 2], [7, 1]], [[2, 2], [19, 1]]].map(r6pow) },
      { name: '累乗', ins: '計算しなさい', kind: 'calc', rows: [r6one(2, 6), r6one(3, 4), r6one(5, 3), r6one(2, 5), r6one(13, 2)] },
      { name: '3つの素数の積', ins: '計算しなさい', kind: 'calc', rows: [[[2, 2], [5, 1], [7, 1]], [[2, 1], [5, 1], [11, 1]], [[2, 1], [3, 1], [13, 1]], [[2, 2], [3, 1], [11, 1]], [[3, 1], [5, 1], [7, 1]]].map(r6three) },
      { name: '累乗が2つ', ins: '計算しなさい', kind: 'calc', rows: [[[2, 3], [5, 2]], [[3, 2], [5, 2]], [[2, 4], [3, 2]], [[2, 3], [3, 3]], [[2, 5], [3, 1]]].map(r6pow) },
      { name: '□ に入る素数', ins: '□ に入る素数を答えなさい', kind: 'pfill', rows: [
        ['2^{2}·□＝44', '11', 0, { kai: ['□＝44÷2^{2}', '＝44÷4', '＝11'],
          betsu: [['倍数の判定法: 44 は一の位が 4 で 2 の倍数だから，2 で割っていく', '44÷2＝22 で 22÷2＝11', '□＝11']] }],
        ['□·5^{2}＝75', '3', 0, { kai: ['□＝75÷5^{2}', '＝75÷25', '＝3'],
          betsu: [['倍数の判定法: 75 は一の位が 5 で 5 の倍数だから，5 で割っていく', '75÷5＝15 で 15÷5＝3', '□＝3']] }],
        ['2^{3}·□＝104', '13', 0, { kai: ['□＝104÷2^{3}', '＝104÷8', '＝13'],
          betsu: [['倍数の判定法: 104 は一の位が 4 で 2 の倍数だから，2 で割っていく', '104÷2＝52 で 52÷2＝26 で 26÷2＝13', '□＝13']] }],
        ['2·□^{2}＝98', '7', 0, { kai: ['□^{2}＝98÷2＝49', '7·7＝49 だから □＝7'],
          betsu: [['倍数の判定法: 98 は一の位が 8 で 2 の倍数だから 98÷2＝49', '49＝7·7 だから □＝7']] }],
        ['3^{2}·□＝153', '17', 0, { kai: ['□＝153÷3^{2}', '＝153÷9', '＝17'],
          betsu: [['倍数の判定法: 153 は各位の和が 1＋5＋3＝9 で 9 の倍数だから，9 で割る', '153÷9＝17', '□＝17']] }]] }
    ]
  };

  /* ---------- 7回目 正負の数のかけ算・たし算 ---------- */
  const r7a = (a, b) => [`${P(a)}·${P(b)}`, S(a * b), 0, { kai: [(a < 0) === (b < 0) ? '同じ符号の2つの数の積は正' : '符号のちがう2つの数の積は負', `${P(a)}·${P(b)}＝${S(a * b)}`] }];
  function r7b(a, m, op, b, n) {
    const v1 = a * m, v2 = b * n, ans = op === '＋' ? v1 + v2 : v1 - v2, neg = op === '−' && v2 < 0;
    const mid = op === '＋' ? `${S(v1)}${SG(v2)}` : neg ? `${S(v1)}＋${-v2}` : `${S(v1)}−${v2}`;
    return [`${a}·${P(m)}${op}${b}·${P(n)}`, S(ans), 0, { kai: [neg ? '負の数をひくのは，正の数をたすのと同じ' : 'かけ算を先に計算する', `${a}·${P(m)}${op}${b}·${P(n)}＝${mid}`, `＝${S(ans)}`] }];
  }
  // かっこの中を先に(k·(p−q) の形)。e はかっこの中の値、d は分配法則でかっこをはずした形
  const r7c = (q, inner, ans, d) => [q, S(ans), 0, { kai: ['かっこの中を先に計算する', `${q}＝${inner}`, `＝${S(ans)}`],
    betsu: [['分配法則でかっこをはずす', `${q}＝${d}`, `＝${S(ans)}`]] }];
  const R7 = {
    name: '正負の数のかけ算・たし算', use: '1次不定方程式で、a·(負の数)＋b·(整数) のような計算をするときに使う', keys: [],
    types: [
      { name: '正負の数のかけ算', ins: '計算しなさい', kind: 'calc', rows: [r7a(3, -4), r7a(-5, 7), r7a(-6, -3), r7a(4, -9), r7a(-8, -2)] },
      { name: 'かけ算とたし算', ins: '計算しなさい', kind: 'calc', rows: [r7b(5, -3, '＋', 6, 3), r7b(2, -4, '＋', 9, 1), r7b(7, -2, '＋', 8, 3), r7b(4, 3, '＋', 11, -1), r7b(9, 2, '＋', 5, -3)] },
      { name: '負の数をひく', ins: '計算しなさい', kind: 'calc', rows: [r7b(6, 4, '−', 5, -2), r7b(9, -1, '−', 2, -5), r7b(10, -2, '−', 7, -3), r7b(8, 3, '−', 9, 3), r7b(11, -3, '−', 5, -7)] },
      { name: '二けたの数の計算', ins: '計算しなさい', kind: 'calc', rows: [r7b(23, 2, '＋', 15, -3), r7b(14, -5, '＋', 23, 3), r7b(19, 3, '＋', 25, -2), r7b(21, 4, '−', 11, 7), r7b(12, -3, '＋', 37, 1)] },
      { name: 'かっこの中を先に', ins: '計算しなさい', kind: 'calc', rows: [
        r7c('3·(5−8)', '3·(−3)', -9, '15−24'),
        r7c('−2·(4−9)', '−2·(−5)', 10, '−8＋18'),
        r7c('(7−10)·(−4)', '(−3)·(−4)', 12, '−28＋40'),
        r7c('5·(−2−3)', '5·(−5)', -25, '−10−15'),
        r7c('−6·(1−4)', '−6·(−3)', 18, '−6＋24')] }
    ]
  };

  /* ---------- 8回目 代入して式の値を確かめる ---------- */
  const DAINYU = (v, n) => n < 0 ? `${v} に ${P(n)} とかっこを付けて代入する` : `${v} に ${n} を代入する`;
  const r8a = (x, a, b) => [`x＝${S(x)} のとき ${a}x${SG(b)}`, S(a * x + b), 0, { kai: [DAINYU('x', x), `${a}·${P(x)}${SG(b)}＝${S(a * x)}${SG(b)}`, `＝${S(a * x + b)}`] }];
  function r8b(x, y, a, b) {                            // a x ＋ b y(b が負なら −)
    const v = a * x + b * y;
    return [`x＝${S(x)}，y＝${S(y)} のとき ${a}x${b < 0 ? '−' : '＋'}${Math.abs(b)}y`, S(v), 0, {
      kai: [`x に ${P(x)}，y に ${P(y)} を代入する`, `${a}·${P(x)}${b < 0 ? '−' : '＋'}${Math.abs(b)}·${P(y)}＝${S(a * x)}${SG(b * y)}`, `＝${S(v)}`] }];
  }
  // a(x＋p)＋b(y＋q)。b が負なら −|b|(y＋q)
  function r8c(x, y, a, p, b, q) {
    const v = a * (x + p) + b * (y + q), c = a * p + b * q;
    const qs = `x＝${S(x)}，y＝${S(y)} のとき ${a}(x${SG(p)})${b < 0 ? '−' : '＋'}${Math.abs(b)}(y${SG(q)})`;
    return [qs, S(v), 0, {
      kai: [`かっこの中を先に計算する: x${SG(p)}＝${S(x + p)}，y${SG(q)}＝${S(y + q)}`, `${a}·${P(x + p)}${b < 0 ? '−' : '＋'}${Math.abs(b)}·${P(y + q)}＝${S(a * (x + p))}${SG(b * (y + q))}`, `＝${S(v)}`],
      betsu: [[`かっこをはずして整理すると ${a}x${b < 0 ? '−' : '＋'}${Math.abs(b)}y${c ? SG(c) : ''}`, `${a}·${P(x)}${b < 0 ? '−' : '＋'}${Math.abs(b)}·${P(y)}${c ? SG(c) : ''}`, `＝${S(v)}`]] }];
  }
  // a·□ ＋ b·c ＝ 1
  function r8d(a, b, c) {
    const bc = b * c, x = (1 - bc) / a;
    return [`${a}·□＋${b}·${P(c)}＝1`, S(x), 0, { kai: [`${b}·${P(c)}＝${S(bc)} だから ${a}·□${SG(bc)}＝1`, `${a}·□＝${S(1 - bc)}`, `□＝${S(x)}`] }];
  }
  const R8 = {
    name: '代入して式の値を確かめる', use: '見つけた x，y の値が ax＋by＝1 を満たすか、代入して確かめるときに使う', keys: [],
    types: [
      { name: '1つの文字に代入', ins: '式の値を求めなさい', kind: 'subst', rows: [r8a(-2, 3, 7), r8a(4, 5, -9), r8a(-3, 2, 5), r8a(-1, 7, 8), r8a(5, 4, -21)] },
      { name: '2つの文字に代入', ins: '式の値を求めなさい', kind: 'subst', rows: [r8b(2, 3, 5, 6), r8b(4, 1, 2, -9), r8b(1, 5, 11, -2), r8b(3, 2, 7, -8), r8b(6, 4, 8, -9)] },
      { name: '負の数を代入', ins: '式の値を求めなさい', kind: 'subst', rows: [r8b(-3, 2, 5, 9), r8b(4, -3, 7, 9), r8b(-2, -5, 11, -4), r8b(-1, 3, 10, 3), r8b(5, -7, 6, 5)] },
      { name: 'かっこのある式に代入', ins: '式の値を求めなさい', kind: 'subst', rows: [r8c(1, -1, 2, -4, 9, 2), r8c(7, -2, 6, -5, 5, 1), r8c(0, 4, 9, 1, -2, -3), r8c(-3, 1, 7, 2, 8, -1), r8c(2, -3, 4, -1, -11, 3)] },
      { name: '等式が成り立つ □', ins: '□ に入る数を答えなさい', kind: 'fill', rows: [r8d(5, 6, -4), r8d(2, 9, -3), r8d(7, 8, 1), r8d(4, 11, -1), r8d(10, 3, 7)] }
    ]
  };

  /* ---------- 9回目 分配法則と移項 ---------- */
  const BUNPAI = 'a(b＋c)＝ab＋ac';
  const term = (k, v) => k === 1 ? v : k === -1 ? '−' + v : `${S(k)}${v}`;          // 3x、−5y
  const r9a = (k, v, c) => {                         // k(v＋c)
    const ans = `${term(k, v)}${SG(k * c)}`;
    return [`${k < 0 ? '−' + (-k) : k}(${v}${SG(c)})`, ans, 0, { kai: [BUNPAI, `${P(k)}·${v}＋${P(k)}·${P(c)}`, `＝${ans}`] }];
  };
  function r9b(a, p, b, q) {                         // a(x＋p)＋b(y＋q)
    const c = a * p + b * q, ans = `${a}x${b < 0 ? '−' : '＋'}${Math.abs(b)}y${c ? SG(c) : ''}`;
    return [`${a}(x${SG(p)})${b < 0 ? '−' : '＋'}${Math.abs(b)}(y${SG(q)})`, ans, 0, {
      kai: ['それぞれのかっこをはずす', `${a}x${SG(a * p)}${b < 0 ? '−' : '＋'}${Math.abs(b)}y${SG(b * q)}`, `＝${ans}`] }];
  }
  function r9c(a, b, c) {                            // a x ＋ b ＝ c
    const x = (c - b) / a;
    return [`${term(a, 'x')}${SG(b)}＝${S(c)}`, S(x), 0, { kai: [`${S(b)} を右辺に移項する(符号が変わる)`, `${term(a, 'x')}＝${S(c)}${SG(-b)}＝${S(c - b)}`, `x＝${S(c - b)}÷${P(a)}＝${S(x)}`] }];
  }
  function r9d(p, k) {                               // x＋p＝k·k(k は係数)
    const ans = `x＝${term(k, 'k')}${SG(-p)}`;
    return [`x${SG(p)}＝${term(k, 'k')}`, ans, 0, { kai: [`${S(p)} を右辺に移項する(符号が変わる)`, ans] }];
  }
  function r9e(a, p, c) {                            // a(x＋p)＝c
    const x = c / a - p;
    return [`${a < 0 ? '−' + (-a) : a}(x${SG(p)})＝${S(c)}`, S(x), 0, {
      kai: [`両辺を ${S(a)} で割る`, `x${SG(p)}＝${S(c / a)}`, `x＝${S(x)}`],
      betsu: [[`かっこをはずす: ${term(a, 'x')}${SG(a * p)}＝${S(c)}`, `${term(a, 'x')}＝${S(c - a * p)}`, `x＝${S(x)}`]] }];
  }
  const R9 = {
    name: '分配法則と移項', use: '1次不定方程式で、式のかっこをはずしたり、x−p＝bk の形の式を x について解いたりするときに使う', keys: ['x', 'y', 'k', '＋', '＝'],
    types: [
      { name: 'かっこをはずす', ins: 'かっこをはずしなさい', kind: 'expandA', rows: [r9a(3, 'x', -4), r9a(-5, 'y', 2), r9a(7, 'x', 3), r9a(-4, 'y', -6), r9a(6, 'k', -1)] },
      { name: 'かっこをはずして整理', ins: 'かっこをはずして整理しなさい(項の順は問わない)', kind: 'expandA', rows: [r9b(2, -3, 9, 1), r9b(4, 2, 11, -1), r9b(6, -1, 5, -2), r9b(7, 1, -8, -1), r9b(9, -2, 2, 9)] },
      { name: '1次方程式(移項)', ins: '方程式を解きなさい', kind: 'linx', rows: [r9c(3, 5, -7), r9c(4, -9, 7), r9c(-2, 7, 13), r9c(5, 8, -2), r9c(7, -3, 11)] },
      { name: 'x について解く', ins: 'x について解きなさい', kind: 'solvek', rows: [r9d(-5, 7), r9d(4, 9), r9d(-1, 6), r9d(7, 5), r9d(3, -4)] },
      { name: 'かっこのある1次方程式', ins: '方程式を解きなさい', kind: 'linx', rows: [r9e(3, -2, -12), r9e(4, 3, 8), r9e(-2, -5, 6), r9e(5, 1, -15), r9e(7, -3, 14)] }
    ]
  };

  /* ---------- 10回目 文字への代入 ---------- */
  const r10a = (k, a, b) => [`k＝${S(k)} のとき ${term(a, 'k')}${SG(b)}`, S(a * k + b), 0, { kai: [DAINYU('k', k), `${S(a)}·${P(k)}${SG(b)}＝${S(a * k)}${SG(b)}`, `＝${S(a * k + b)}`] }];
  function r10c(a, b, c, d, k) {                     // x＝a k＋b，y＝c k＋d
    const x = a * k + b, y = c * k + d, ans = `x＝${S(x)}，y＝${S(y)}`;
    return [`x＝${term(a, 'k')}${SG(b)}，y＝${term(c, 'k')}${SG(d)} で，k＝${S(k)} のとき`, ans, 0, {
      kai: [`k＝${S(k)} を代入すると x＝${S(a)}·${P(k)}${SG(b)}＝${S(x)}`, `y＝${S(c)}·${P(k)}${SG(d)}＝${S(y)}`, ans] }];
  }
  // v＝a k＋b のとき，m v ＋ n を k の式に
  function r10d(v, a, b, m, n) {
    const ans = `${term(m * a, 'k')}${m * b + n ? SG(m * b + n) : ''}`;
    return [`${v}＝${term(a, 'k')}${SG(b)} のとき，${term(m, v)}${SG(n)}`, ans, 0, {
      kai: [`${v} に ${term(a, 'k')}${SG(b)} をかっこごと代入する`, `${m === -1 ? '−' : S(m)}(${term(a, 'k')}${SG(b)})${SG(n)}＝${term(m * a, 'k')}${SG(m * b)}${SG(n)}`, `＝${ans}`] }];
  }
  function r10e(v, a, b, t) {                        // v＝a k＋b が t になる k
    const k = (t - b) / a;
    return [`${v}＝${term(a, 'k')}${SG(b)} が ${S(t)} になるとき`, `${S(k)}|k＝${S(k)}`, 0, {
      kai: [`${term(a, 'k')}${SG(b)}＝${S(t)} を解く`, `${term(a, 'k')}＝${S(t - b)}`, `k＝${S(t - b)}÷${P(a)}＝${S(k)}`] }];
  }
  const R10 = {
    name: '文字への代入', use: '整数解を x＝bk＋p の形で表したあと、k に整数を入れて、解を1つ求めるときに使う', keys: ['x', 'y', 'k', '＋', '＝', '，'],
    types: [
      { name: 'k に正の数を代入', ins: '値を求めなさい', kind: 'subst', rows: [r10a(3, 5, 2), r10a(2, -3, -1), r10a(4, 6, -25), r10a(1, -7, 9), r10a(5, 2, -11)] },
      { name: 'k に負の数・0 を代入', ins: '値を求めなさい', kind: 'subst', rows: [r10a(-2, 4, 7), r10a(-1, 9, -4), r10a(0, -6, 5), r10a(-3, -5, -8), r10a(-1, -11, 2)] },
      { name: 'x と y の値の組', ins: 'x，y の値を求めなさい(「x＝…，y＝…」の形で入力する)', kind: 'kpair', rows: [r10c(5, 1, -6, 2, -1), r10c(9, 2, -2, -1, 1), r10c(8, -1, -7, 1, -1), r10c(11, 5, -4, -2, -1), r10c(10, -3, -3, 1, 1)] },
      { name: '式を代入して k の式に', ins: 'k の式で表しなさい(項の順は問わない)', kind: 'subk', rows: [r10d('x', 3, 1, 2, -5), r10d('x', 4, -2, 3, 7), r10d('y', -2, 5, 5, -9), r10d('x', 6, 1, -2, 3), r10d('y', 5, -3, 4, 12)] },
      { name: '値から k を求める', ins: 'k の値を求めなさい', kind: 'kval', rows: [r10e('x', 6, 5, -7), r10e('x', 4, -3, 9), r10e('y', -5, 2, 17), r10e('x', 7, 1, 1), r10e('y', -3, -4, 2)] }
    ]
  };

  KADAI.rounds = [R1, R2, R3, R4, R5, R6, R7, R8, R9, R10];
})();
