// 長期休業課題の自動テスト。実行: node tests/run.js(このフォルダの外のものは使わない。daily-math・math-rpg は読むだけ)
// 1つでも失敗すると、最後に「失敗」と出て終了コード 1 になる。
'use strict';
const vm = require('vm'), fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..');
const DAILY = path.join(ROOT, '..', 'daily-math');            // 毎日3分数学(読むだけ)
const RPG = path.join(ROOT, '..', 'math-rpg');                // すうがくRPG・すうがくペット(読むだけ)
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
// すうがくRPG・すうがくペットへのリンク。ただのリンク(data-… がないので、押しても課題の記録を書かない)で、target がない(同じタブで開く)
const GAME_LINKS = '<a href="https://t-immr9.github.io/math-rpg/">すうがくRPG</a><a href="https://t-immr9.github.io/math-rpg/pet.html">すうがくペット</a>';
const sameLinks = h => h.startsWith(`<div class="gbtns">${GAME_LINKS}</div>`);
const hasGiftLine = h => h.includes('<p class="gift">🎁 課題を進めると、すうがくRPG・すうがくペットでごほうびがもらえます(成績には関係ありません)' +
  `<span class="glinks">${GAME_LINKS}</span></p>`);
// テストする課題(課題を足したら、ここに1行足す)
const KADAIS = [
  { dir: '2026-fuyu', id: 'suu2', list: '2026-fuyu/suu2-問題一覧案.md', storage: 'kyukaKadai_2026fuyu_suu2', start: '2026-12-21', end: '2027-01-07' },
  // 数学Ⅰ: 図あり。解説の途中の計算は、数だけの「＝」の並びを確かめる(kaiRuns)。√ の答えは有理化した形を表示する(rationalize)
  { dir: '2026-fuyu', id: 'suu1', list: '2026-fuyu/suu1-問題一覧案.md', storage: 'kyukaKadai_2026fuyu_suu1', start: '2026-12-21', end: '2027-01-07', kaiRuns: true, rationalize: true, figs: true,
    tan30: ['4-4-3', '6-5-1', '7-4-4'] },  // tan 30° の値(と tan 150° にあたる −1/√3)だけは 1/√3 の形で表示する(回-型-番号。2026-12-13 先生の指示)
  // 数学A: 図なし。解説の途中の計算は、数学Ⅰと同じく数だけの「＝」の並びを確かめる(kaiRuns)
  { dir: '2026-fuyu', id: 'suuA', list: '2026-fuyu/suuA-問題一覧案.md', storage: 'kyukaKadai_2026fuyu_suuA', start: '2026-12-21', end: '2027-01-07', kaiRuns: true }
];

/* ============================================================
 * 合格・失敗を数える
 * ============================================================ */
const groups = {};
let current = '';
function group(name) { current = name; groups[name] = groups[name] || { pass: 0, fail: 0, msgs: [] }; }
function ok(name, cond, detail) {
  const g = groups[current];
  if (cond) g.pass++;
  else { g.fail++; if (g.msgs.length < 25) g.msgs.push('✗ ' + name + (detail ? '  ' + detail : '')); }
}

/* ============================================================
 * アプリを読みこむ(ブラウザの代わりに vm で)
 *   opt.date=[年,月(1から),日,時,分,秒] で時計を止める。opt.search は URL の ?…。opt.store は保存場所の中身(共有できる)
 *   opt.ui=true で画面も作る(画面の部品は空の箱)。opt.katex=true で KaTeX も読む
 * ============================================================ */
function fixedDate(t) {
  return class extends Date {
    constructor(...a) { if (a.length) super(...a); else super(t); }
    static now() { return t; }
  };
}
const box = () => new Proxy(function () {}, {
  get: (t, p) => p === 'classList' ? { add() {}, remove() {}, toggle() {} } : p === 'style' || p === 'dataset' ? {} :
    ['appendChild', 'append', 'addEventListener', 'insertAdjacentHTML', 'scrollIntoView'].includes(p) ? () => {} : p === 'closest' ? () => null : undefined,
  set: () => true
});
let katexSource = null;
function load(k, opt = {}) {
  const store = opt.store || {};
  const sb = {
    console, URLSearchParams,
    location: { search: opt.search || '' },
    localStorage: { getItem: key => key in store ? store[key] : null, setItem: (key, v) => { store[key] = String(v); } },
    confirm: () => true
  };
  if (opt.ua !== undefined) sb.navigator = { userAgent: opt.ua, maxTouchPoints: opt.touch || 0 };   // 端末の名乗り(わすれないように する: 手順を先に開く端末)
  if (!opt.ui) sb.KK_NO_UI = true;
  else sb.document = { querySelector: () => box(), createElement: () => box(), body: box() };
  if (opt.date) { const [y, mo, d, h = 12, mi = 0, s = 0] = opt.date; sb.Date = fixedDate(new Date(y, mo - 1, d, h, mi, s).getTime()); }
  const ctx = vm.createContext(sb);
  if (opt.katex) {
    katexSource = katexSource || read('common/katex/katex.min.js');
    vm.runInContext(katexSource, ctx, { filename: 'katex.min.js' });
  }
  for (const rel of ['common/judge.js', 'common/figs.js', `${k.dir}/${k.id}-data.js`, 'common/kadai.js']) vm.runInContext(read(rel), ctx, { filename: rel });
  const run = c => vm.runInContext(c, ctx);
  return { run, json: c => JSON.parse(run('JSON.stringify(' + c + ')')), store };
}

/* ============================================================
 * 式の計算(正解を確かめるための、アプリとは別の計算)
 *   アプリの式の書き方(^{…} 上付き、√、×、·、全角の ＋ −)を読んで、数で計算する
 * ============================================================ */
function evaluate(str, env = {}) {
  const vars = env.vars || {}, fns = env.fns || {};
  const s = str.replace(/\s+/g, '').replace(/＋/g, '+').replace(/[−]/g, '-').replace(/[×·]/g, '*').replace(/÷/g, '/');
  let i = 0;
  const fail = () => { throw new Error('読めない式: ' + str); };
  const startsFactor = () => i < s.length && /[0-9a-z(√]/.test(s[i]);
  function expr() {
    let v = term();
    while (s[i] === '+' || s[i] === '-') { const o = s[i++], w = term(); v = o === '+' ? v + w : v - w; }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      if (s[i] === '*') { i++; v *= unary(); }
      else if (s[i] === '/') { i++; v /= unary(); }
      else if (startsFactor()) v *= power();
      else return v;
    }
  }
  function unary() {
    if (s[i] === '-') { i++; return -unary(); }
    if (s[i] === '+') { i++; return unary(); }
    return power();
  }
  function power() {
    let b = atom();
    while (s.startsWith('^{', i)) { i += 2; const e = expr(); if (s[i++] !== '}') fail(); b = Math.pow(b, e); }
    return b;
  }
  function atom() {
    let m;
    if ((m = /^\d+(\.\d+)?/.exec(s.slice(i)))) { i += m[0].length; return Number(m[0]); }
    if (s[i] === '(') { i++; const v = expr(); if (s[i++] !== ')') fail(); return v; }
    if (s[i] === '√') {
      i++;
      if (s[i] === '{') { i++; const v = expr(); if (s[i++] !== '}') fail(); return Math.sqrt(v); }
      if ((m = /^\d+/.exec(s.slice(i)))) { i += m[0].length; return Math.sqrt(Number(m[0])); }
      fail();
    }
    if (/[a-z]/.test(s[i] || '')) {
      const c = s[i++];
      if (fns[c] && s[i] === '(') { i++; const v = expr(); if (s[i++] !== ')') fail(); return fns[c](v); }
      if (c in vars) return vars[c];
      fail();
    }
    fail();
  }
  const v = expr();
  if (i !== s.length) fail();
  return v;
}
const near = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const TRY = [-2.7, -1.3, -0.6, 0.4, 1.1, 1.9, 3.3];       // 恒等式を調べるときに入れる数(0 は入れない: h で割る式があるため)
// 2つの式が、文字にどんな数を入れても等しいか(恒等式か)
function identical(a, b, names) {
  for (let k = 0; k < TRY.length; k++) {
    const vars = {};
    names.forEach((n, j) => { vars[n] = TRY[(k + j * 3) % TRY.length] + j * 0.17; });
    if (!near(evaluate(a, { vars }), evaluate(b, { vars }))) return false;
  }
  return true;
}
// 2次以下の式 E(x) の実数解(重解は1つ)
function realRoots(E) {
  const c = E(0), p = E(1), q = E(-1), a = (p + q) / 2 - c, b = (p - q) / 2;
  if (!near(E(2), 4 * a + 2 * b + c)) throw new Error('2次式ではない');
  if (Math.abs(a) < 1e-12) return [-c / b];
  const D = b * b - 4 * a * c;
  if (Math.abs(D) < 1e-9) return [-b / (2 * a)];
  if (D < 0) return [];
  return [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].sort((u, v) => u - v);
}
// 答えの値の一覧(「，」区切り、± は2つに分ける。x＝ は外す)
function answerValues(ans) {
  return ans.split('，').map(p => p.replace(/^x＝/, '')).flatMap(p => p.includes('±') ? [p.replace('±', '＋'), p.replace('±', '−')] : [p])
    .map(p => evaluate(p)).sort((u, v) => u - v);
}
const sameSet = (A, B) => A.length === B.length && A.every((v, i) => near(v, B[i]));
// 不等式の答え(x の範囲)を、x を入れると真偽が決まる関数にする
function member(ans) {
  const fs_ = ans.split('，').map(p => {
    if (p === 'すべての実数') return () => true;
    if (p === '解なし') return () => false;
    const m = /^(.+)以外のすべての実数$/.exec(p);
    if (m) { const v = evaluate(m[1]); return x => x !== v; }
    const t = p.split(/(＜|≦|＞|≧|＝)/);
    return x => {
      const vals = t.filter((_, i) => i % 2 === 0).map(z => z === 'x' ? x : evaluate(z)), ops = t.filter((_, i) => i % 2);
      return ops.every((o, i) => cmp(vals[i], o, vals[i + 1]));
    };
  });
  return x => fs_.some(f => f(x));
}
const cmp = (a, o, b) => o === '＜' ? a < b : o === '≦' ? a <= b : o === '＞' ? a > b : o === '≧' ? a >= b : a === b;
const SAMPLE = Array.from({ length: 81 }, (_, i) => -10 + i * 0.25);   // −10 から 10 まで 0.25 おき(境目の整数もふくむ)
const points = s => [...s.matchAll(/\((−?\d+), (−?\d+)\)/g)].map(m => [evaluate(m[1]), evaluate(m[2])]);

// 分数の「/」を、表示(縦の分数)と同じ意味にする: 「/」は、前後の演算記号(＋ − × ÷ ＝)までのひとかたまりどうしを分数にする
//   例: 6÷1/2 → 6÷((1)/(2))、4×√3/2 → 4×((√3)/(2))、(b^{2}＋c^{2}−a^{2})/2bc → ((b^{2}＋c^{2}−a^{2}))/((2bc))
function fw(s) {
  const close = (i) => { const o = s[i], c = o === '(' ? ')' : '}'; let d = 0; for (let j = i; j < s.length; j++) { if (s[j] === o) d++; else if (s[j] === c && --d === 0) return j; } throw new Error('かっこが閉じていない: ' + s); };
  const wrap = run => {
    const ps = [];
    let d = 0, last = 0;
    for (let i = 0; i < run.length; i++) {
      if (run[i] === '(' || run[i] === '{') d++; else if (run[i] === ')' || run[i] === '}') d--;
      else if (run[i] === '/' && !d) { ps.push(run.slice(last, i)); last = i + 1; }
    }
    ps.push(run.slice(last));
    return ps.length === 1 ? run : '(' + ps.map(p => '(' + p + ')').reduce((u, v) => u + '/' + v) + ')';
  };
  let out = '', run = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '{') { const j = close(i); run += c + fw(s.slice(i + 1, j)) + s[j]; i = j; continue; }
    if ('＋+−-×÷＝：，, '.includes(c)) { out += wrap(run) + c; run = ''; continue; }
    run += c;
  }
  return out + wrap(run);
}
const ev = (s, vars) => evaluate(fw(String(s).replace(/°/g, '')), { vars: vars || {} });
// 「BC＝3，CA＝4」のような「名前＝値」の並びを読む
const assigns = s => Object.fromEntries([...s.matchAll(/([A-Za-z]+)＝([^，]+)/g)].map(m => [m[1], ev(m[2])]));
// 数学Ⅰ「図形と計量の準備」の種類
const KINDS1 = ['fcalc', 'pyth', 'special', 'ratio', 'zukei', 'round', 'round0', 'coord', 'angle', 'prop', 'eqx', 'enshu', 'subst'];
function verify1(kind, q, a) {
  if (!KINDS1.includes(kind)) return null;
  const A = ev(a), is = v => near(v, A) ? '' : `計算 ${v} ≠ 答え ${A}`;
  let m;
  switch (kind) {
    case 'fcalc': return is(ev(q));
    case 'pyth': {                                             // ∠C＝90° の直角三角形 ABC(斜辺は AB)
      m = /^(.+) のとき (AB|BC|CA)$/.exec(q);
      const g = assigns(m[1]);
      return is(m[2] === 'AB' ? Math.hypot(g.BC, g.CA) : Math.sqrt(g.AB ** 2 - (g.BC !== undefined ? g.BC : g.CA) ** 2));
    }
    case 'special': case 'ratio': {                           // ∠B が分かっている直角三角形(∠C＝90°)。三角関数で長さを出す
      m = /^∠B＝(\d+)°，?(.*) のとき (.+)$/.exec(q);
      const B = Number(m[1]) * Math.PI / 180, unitLen = { AB: 1, AC: Math.sin(B), BC: Math.cos(B) };
      if (kind === 'ratio') { const [p, r] = m[3].split('/'); return is(unitLen[p] / unitLen[r]); }
      const g = assigns(m[2]), k = Object.keys(g)[0], hyp = g[k] / unitLen[k];
      return is(hyp * unitLen[m[3]]);
    }
    case 'zukei': {
      const P = [
        [/^縦 (.+)，横 (.+) の長方形の対角線$/, (h, w) => Math.hypot(h, w)],
        [/^等しい2辺が (.+)，底辺が (.+) の二等辺三角形の高さ$/, (s, b) => Math.sqrt(s * s - b * b / 4)],
        [/^1辺が (.+) の正三角形の高さ$/, s => s * Math.sqrt(3) / 2],
        [/^1辺が (.+) の正方形の対角線$/, s => s * Math.SQRT2],
        [/^対角線が (.+) の正方形の1辺$/, d => d / Math.SQRT2],
        [/^高さが (.+) の正三角形の1辺$/, h => h * 2 / Math.sqrt(3)],
        [/^底辺 (.+)，高さ (.+) の三角形$/, (b, h) => b * h / 2],
        [/^1辺が (.+) の正三角形$/, s => Math.sqrt(3) / 4 * s * s],
        [/^底面が1辺 (.+) の正方形，高さ (.+) の四角錐$/, (s, h) => s * s * h / 3],
        [/^底面積 (.+)，高さ (.+) の三角錐$/, (S, h) => S * h / 3],
        [/^底面が直角をはさむ2辺 (.+)，(.+) の直角三角形，高さ (.+) の三角錐$/, (p, r, h) => p * r / 2 * h / 3],
        [/^縦 (.+)，横 (.+)，高さ (.+) の直方体$/, (t, w, h) => Math.hypot(t, w, h)],
        [/^1辺が (.+) の立方体$/, s => s * Math.sqrt(3)]
      ];
      for (const [re, f] of P) if ((m = re.exec(q))) return is(f(...m.slice(1).map(x => ev(x))));
      return '図形の問題の形がわからない';
    }
    case 'round': {
      m = /^(.+) の小数第(\d)位を四捨五入$/.exec(q);
      const k = 10 ** (Number(m[2]) - 1);
      return is(Math.round(ev(m[1]) * k + 1e-9) / k);
    }
    case 'round0': return is(Math.round(ev(q) + 1e-9));
    case 'coord': {
      if ((m = /^P\((.+), (.+)\)$/.exec(q))) return is(Math.hypot(ev(m[1]), ev(m[2])));
      if ((m = /^OP＝(.+)，P\((.+), y\)，y＞0 のとき y$/.exec(q))) return is(Math.sqrt(ev(m[1]) ** 2 - ev(m[2]) ** 2));
      if ((m = /^OP＝(.+)，P\(x, (.+)\)，x＜0 のとき x$/.exec(q))) return is(-Math.sqrt(ev(m[1]) ** 2 - ev(m[2]) ** 2));
      if ((m = /^x＝(.+)，y＝(.+)，r＝(.+) のとき (.+)$/.exec(q))) {
        const x = ev(m[1]), y = ev(m[2]), r = ev(m[3]);
        if (!near(x * x + y * y, r * r)) return 'x^{2}＋y^{2}＝r^{2} になっていない';
        return is(ev(m[4], { x, y, r }));
      }
      if ((m = /^OP＝(.+)，P が (x|y) 軸の(正|負)の部分にあるとき P の (x|y) 座標$/.exec(q))) {
        const r = ev(m[1]) * (m[3] === '正' ? 1 : -1), P = m[2] === 'x' ? { x: r, y: 0 } : { x: 0, y: r };
        return is(P[m[4]]);
      }
      return '座標の問題の形がわからない';
    }
    case 'angle': {
      m = /^([ABC])＝(\d+)°，([ABC])＝(\d+)° のとき ([ABC])$/.exec(q);
      return is(180 - Number(m[2]) - Number(m[4]));
    }
    case 'prop': {                                            // p：q＝r：s で、外側の積＝内側の積(x に答えを入れて)
      const [L, R] = q.split('＝'), [p, r] = L.split('：').map(z => ev(z, { x: A })), [s, t] = R.split('：').map(z => ev(z, { x: A }));
      return near(p * t, r * s) ? '' : 'x に答えを入れても比が等しくない';
    }
    case 'eqx': {                                             // x に答えを入れて、両辺が等しいか(x＞0 も)
      const [L, R] = q.split('＝');
      if (!(A > 0)) return 'x＞0 でない';
      return near(ev(L, { x: A }), ev(R, { x: A })) ? '' : 'x に答えを入れても両辺が等しくない';
    }
    case 'enshu': {
      if ((m = /^円周角 (\d+)° と同じ弧に対する中心角$/.exec(q))) return is(Number(m[1]) * 2);
      if ((m = /^中心角 (\d+)° と同じ弧に対する円周角$/.exec(q))) return is(Number(m[1]) / 2);
      if (q === '直径に対する円周角') return is(90);
      return '円周角の問題の形がわからない';
    }
    case 'subst': {
      m = /^(.+) のとき (.+)$/.exec(q);
      const vars = Object.fromEntries(Object.entries(assigns(m[1])).map(([k, v]) => [k, v]));
      return is(ev(m[2], vars));
    }
  }
  return null;
}

// 数学A「整数の性質の準備」の種類(アプリとは別の計算で、正解を確かめる)
const KINDSA = ['divq', 'divfill', 'divword', 'divs', 'mult', 'prime', 'pfac', 'pfill', 'fill', 'linx', 'expandA', 'solvek', 'subk', 'kpair', 'kval'];
const isPrimeN = n => Number.isInteger(n) && n > 1 && Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, i) => i + 2).every(p => n % p !== 0);
const rangeOf = (lo, hi, f) => { const l = []; for (let k = lo; k <= hi; k++) if (f(k)) l.push(k); return l; };
const sgnum = n => n < 0 ? '−' + (-n) : String(n);
function verifyA(kind, q, a) {
  if (!KINDSA.includes(kind)) return null;
  const num = s => evaluate(s), list = l => l.join('，'), same = want => a === want ? '' : `計算「${want}」≠ 答え「${a}」`;
  const sides = (s, vars) => { const [Ls, Rs] = s.split('＝'); return [evaluate(Ls, { vars }), evaluate(Rs, { vars })]; };
  let m;
  switch (kind) {
    case 'divq': {
      m = /^(\d+) を (\d+) で割ったときの(商|余り)$/.exec(q);
      const A = +m[1], B = +m[2];
      return same(String(m[3] === '商' ? Math.floor(A / B) : A % B));
    }
    case 'divfill': {                                         // □ に答えを入れると、正しい割り算の式 A＝B·Q＋R(R は B より小さい)
      m = /^(\d+)＝(\d+)·(\d+)＋(\d+)$/.exec(q.replace('□', a));
      if (!m) return '割り算の式の形でない';
      const [A, B, Q, R] = m.slice(1).map(Number);
      return A !== B * Q + R ? '□ に答えを入れても等しくない' : R < B ? '' : '余りが割る数より小さくない';
    }
    case 'divword': {
      m = /^(\d+) で割ると，商が (\d+)，余りが (\d+) になる数$/.exec(q);
      const [B, Q, R] = m.slice(1).map(Number);
      return R >= B ? '余りが割る数より小さくない' : same(String(B * Q + R));
    }
    case 'divs': {
      if ((m = /^(\d+) の正の約数をすべて$/.exec(q))) { const N = +m[1]; return same(list(rangeOf(1, N, k => N % k === 0))); }
      if ((m = /^(\d+) と (\d+) の正の公約数をすべて$/.exec(q))) { const A = +m[1], B = +m[2]; return same(list(rangeOf(1, A, k => A % k === 0 && B % k === 0))); }
      return '約数の問題の形がわからない';
    }
    case 'mult': {
      if ((m = /^(\d+) の正の倍数を小さい順に5つ$/.exec(q))) return same(list([1, 2, 3, 4, 5].map(k => k * m[1])));
      if ((m = /^(\d+) 以下の (\d+) の正の倍数をすべて$/.exec(q))) return same(list(rangeOf(1, +m[1], k => k % m[2] === 0)));
      if ((m = /^(\d+) 以上 (\d+) 以下の (\d+) の倍数をすべて$/.exec(q))) return same(list(rangeOf(+m[1], +m[2], k => k % m[3] === 0)));
      if ((m = /^(\d+) 以下の (\d+) の倍数のうち，最も大きい数$/.exec(q))) return same(String(Math.max(...rangeOf(1, +m[1], k => k % m[2] === 0))));
      if ((m = /^(\d+) と (\d+) の正の公倍数を小さい順に3つ$/.exec(q))) return same(list(rangeOf(1, m[1] * m[2] * 3, k => k % m[1] === 0 && k % m[2] === 0).slice(0, 3)));
      if ((m = /^1 から (\d+) までの整数のうち，(\d+) の倍数の個数$/.exec(q))) return same(String(rangeOf(1, +m[1], k => k % m[2] === 0).length));
      return '倍数の問題の形がわからない';
    }
    case 'prime': {
      if ((m = /^(\d+) 以下の素数をすべて$/.exec(q))) return same(list(rangeOf(1, +m[1], isPrimeN)));
      if ((m = /^(\d+) から (\d+) までの素数をすべて$/.exec(q))) return same(list(rangeOf(+m[1], +m[2], isPrimeN)));
      return '素数の問題の形がわからない';
    }
    case 'pfac': {                                            // 2^{2}·3·5: 積が N、因数は素数、同じ素数は指数でまとめる(指数は 2 以上)、小さい順
      const N = Number(q), fs_ = a.split('·').map(t => /^(\d+)(?:\^\{(\d+)\})?$/.exec(t));
      if (fs_.some(f => !f)) return '素因数分解の形でない';
      const ps = fs_.map(f => +f[1]), es = fs_.map(f => f[2] === undefined ? 1 : +f[2]);
      if (ps.reduce((v, p, i) => v * p ** es[i], 1) !== N) return 'かけても ' + N + ' にならない';
      if (!ps.every(isPrimeN)) return '素数でない因数がある';
      if (new Set(ps).size !== ps.length) return '同じ素数が指数でまとまっていない';
      if (fs_.some(f => f[2] !== undefined && +f[2] < 2)) return '指数の 1 を書いている';
      return ps.every((p, i) => !i || ps[i - 1] < p) ? '' : '素数が小さい順でない';
    }
    case 'pfill': case 'fill': {                              // □ に答えを入れて、両辺が等しいか(pfill は □ が素数か も)
      const [L, R] = sides(q.replace('□', `(${a})`));
      if (!near(L, R)) return '□ に答えを入れても等しくない';
      return kind === 'pfill' && !isPrimeN(num(a)) ? '□ が素数でない' : '';
    }
    case 'linx': {                                            // x に答えを入れて、両辺が等しいか
      const [L, R] = sides(q, { x: num(a.replace(/^x＝/, '')) });
      return near(L, R) ? '' : 'x に答えを入れても両辺が等しくない';
    }
    case 'expandA':
      if (!identical(q, a, ['x', 'y', 'k'])) return 'かっこをはずした式が、元の式と等しくない';
      return /\(/.test(a) ? '答えにかっこが残っている' : '';
    case 'solvek': {                                          // x＝(k の式) を元の式に入れて、どの k でも成り立つか
      if (!/^x＝/.test(a) || a.slice(2).includes('x')) return 'x について解いた形でない';
      return TRY.every(k => { const [L, R] = sides(q, { k, x: evaluate(a.slice(2), { vars: { k } }) }); return near(L, R); }) ? '' : '元の式と等しくない';
    }
    case 'subk': {                                            // x＝(k の式) を代入した式が、答えと恒等的に等しいか
      m = /^([xy])＝(.+) のとき，(.+)$/.exec(q);
      if (/\(/.test(a)) return '答えにかっこが残っている';
      return identical(m[3].split(m[1]).join(`(${m[2]})`), a, ['k']) ? '' : '代入した式と等しくない';
    }
    case 'kpair': {
      m = /^x＝(.+)，y＝(.+) で，k＝(.+) のとき$/.exec(q);
      const k = num(m[3]), at = s => evaluate(s, { vars: { k } });
      return same(`x＝${sgnum(at(m[1]))}，y＝${sgnum(at(m[2]))}`);
    }
    case 'kval': {
      m = /^([xy])＝(.+) が (.+) になるとき$/.exec(q);
      const k = num(a.replace(/^k＝/, ''));
      return Number.isInteger(k) && near(evaluate(m[2], { vars: { k } }), num(m[3])) ? '' : `k＝${k} を入れても ${m[3]} にならない`;
    }
  }
  return null;
}

// 正解が本当に正しいかを、問題文から計算して確かめる。正しければ ''、違えばそのわけ
function verify(kind, q, a) {
  const r1 = verify1(kind, q, a);
  if (r1 !== null) return r1;
  const rA = verifyA(kind, q, a);
  if (rA !== null) return rA;
  const E = (s, x) => evaluate(s, { vars: { x } });
  let m;
  switch (kind) {
    case 'calc':
      return near(evaluate(q), evaluate(a)) ? '' : `計算 ${evaluate(q)} ≠ 答え ${evaluate(a)}`;
    case 'value': {
      m = /^f\(x\)＝(.+) のとき (.+)$/.exec(q);
      const f = t => E(m[1], t);
      return near(evaluate(m[2], { fns: { f } }), evaluate(a)) ? '' : '代入した値が違う';
    }
    case 'expand': {
      if (q.includes('□')) {                                   // 穴うめ: □ に答えを入れて、左辺と右辺が恒等的に等しいか
        const [L, R] = q.split('＝');
        const fill = s => s.replace('□', `(${a})`);
        return identical(fill(L), fill(R), ['a', 'b', 'x']) ? '' : '□ に答えを入れても等しくない';
      }
      const v = q.includes('h') ? ['h'] : ['x'];
      if (!identical(q, a, v)) return '展開した式が、元の式と等しくない';
      if (/\(/.test(a)) return '答えにかっこが残っている(展開しきれていない)';
      return '';
    }
    case 'factor': {
      if (!identical(q, a, ['x'])) return '因数分解した式が、元の式と等しくない';
      // 最後まで因数分解できているか: 項が1つ(積)で、かっこの中は1次式、かっこの中の係数に共通の約数がない
      let d = 0;
      for (const [i, c] of [...a].entries()) { if (c === '(') d++; else if (c === ')') d--; else if (!d && i > 0 && (c === '＋' || c === '−')) return '積の形になっていない'; }
      for (const g of a.matchAll(/\(([^()]+)\)/g)) {
        if (g[1].includes('^{')) return 'かっこの中が1次式でない';
        const ns = (g[1].match(/\d+/g) || ['1']).map(Number), lead = /^−?\d/.test(g[1]) ? ns : [1, ...ns];
        const gcd = (p, r) => r ? gcd(r, p % r) : p;
        if (lead.reduce(gcd) !== 1) return 'かっこの中に共通因数が残っている';
      }
      return '';
    }
    case 'rate': {
      m = /^y＝(.+) で x が (.+) から (.+) まで$/.exec(q);
      const p = evaluate(m[2]), r = evaluate(m[3]);
      return near((E(m[1], r) - E(m[1], p)) / (r - p), evaluate(a)) ? '' : '変化の割合が違う';
    }
    case 'slope': {
      const [[x1, y1], [x2, y2]] = points(q);
      return near((y2 - y1) / (x2 - x1), evaluate(a)) ? '' : '傾きが違う';
    }
    case 'eq': {
      m = /^(.+)＝0$/.exec(q);
      return sameSet(realRoots(x => E(m[1], x)), answerValues(a)) ? '' : '方程式の解が違う';
    }
    case 'ineq': {
      m = /^(.+)(＜|＞|≦|≧)0$/.exec(q);
      const M = member(a), bad = SAMPLE.find(x => cmp(E(m[1], x), m[2], 0) !== M(x));
      return bad === undefined ? '' : `x＝${bad} で不等式と答えが合わない`;
    }
    case 'sign': {
      m = /^x＝(.+) のとき (.+)$/.exec(q);
      return near(E(m[2], evaluate(m[1])), evaluate(a)) ? '' : '値が違う';
    }
    case 'line': {
      const L = x => E(a, x);
      if (!near(L(2) - L(1), L(1) - L(0))) return '答えが直線(1次式)でない';
      const slope = L(1) - L(0);
      if (/^y[−＋]/.test(q)) {                                  // y−4＝2(x−3) の形: y に答えを入れて、両辺が等しいか
        const [Ls, Rs] = q.split('＝');
        return TRY.every(x => near(evaluate(Ls, { vars: { x, y: L(x) } }), evaluate(Rs, { vars: { x, y: L(x) } }))) ? '' : '元の式と等しくない';
      }
      const ps = points(q);
      let given = null;
      if ((m = /傾き (−?\d+)/.exec(q))) given = evaluate(m[1]);
      if (/x 軸に平行/.test(q)) given = 0;
      if ((m = /^y＝(.+) に平行/.exec(q))) given = E(m[1], 1) - E(m[1], 0);
      if (!(ps.length >= 2 || (ps.length >= 1 && given !== null))) return '問題の条件から直線が1つに決まらない';
      if (given !== null && !near(slope, given)) return '傾きが違う';
      return ps.every(([x, y]) => near(L(x), y)) ? '' : '点を通らない';
    }
    case 'cross': {
      m = /^y＝(.+) と y＝(.+)$/.exec(q) || /^y＝(.+)$/.exec(q);
      const g = m[2] || '0';
      return sameSet(realRoots(x => E(m[1], x) - E(g, x)), answerValues(a)) ? '' : '共有点の x 座標が違う';
    }
    case 'below': {
      m = /^y＝(.+)$/.exec(q);
      const M = member(a), bad = SAMPLE.find(x => (E(m[1], x) < 0) !== M(x));
      return bad === undefined ? '' : `x＝${bad} で合わない`;
    }
  }
  return '種類(kind)がわからない: ' + kind;
}

/* ============================================================
 * 入力のまね: 答えの文字を、その回のキーだけで打てるか(打てたら、押した結果の文字)
 * ============================================================ */
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '−'];
function typeWith(ans, keys) {
  const all = [...keys.filter(k => k !== '上付き'), ...DIGITS].sort((p, q) => q.length - p.length);
  const can上付き = keys.includes('上付き');
  let i = 0, typed = '';
  while (i < ans.length) {
    if (ans.startsWith('^{', i) || (ans[i] === '}' && typed.includes('^{'))) {
      if (!can上付き) return null;
      const open = (typed.match(/\^\{/g) || []).length > (typed.match(/\}/g) || []).length;
      typed += open ? '}' : '^{';
      i += ans[i] === '}' ? 1 : 2;
      continue;
    }
    const k = all.find(z => ans.startsWith(z, i));
    if (!k) return null;
    typed += k;
    i += k.length;
  }
  return typed;
}

/* ============================================================
 * 一覧(正本の .md)を読む
 * ============================================================ */
function parseList(md) {
  const rounds = [];
  let cur = null;
  for (const line of md.split(/\r?\n/)) {
    let m;
    if ((m = /^## (\d+)回目 (.+)$/.exec(line))) { cur = { n: +m[1], name: m[2].trim(), use: '', types: [] }; rounds.push(cur); continue; }
    if (/^## /.test(line)) { cur = null; continue; }
    if (!cur) continue;
    if ((m = /^▶ (.+)$/.exec(line))) cur.use = m[1].trim();
    else if (/^\| \d /.test(line)) {
      const c = line.split('|').slice(1, -1).map(s => s.trim());
      cur.types.push({ qs: c[1].split(' / ').map(s => s.replace(/^[①②③④⑤]\s*/, '').replace(/ の □$/, '').replace(/ を展開$/, '')), as: c[2].split(' / '), fig: c[3] });   // fig: 図の列(数学Ⅰ。ないときは undefined)
    }
  }
  return rounds;
}
// 一覧(.md)の「2²」「2⁴」と、アプリの「2^{2}」「2^{4}」を同じに見る(数学A の素因数分解で ⁴〜⁷ を使う)
const norm = s => s.replace(/\^\{(\d)\}/g, (_, d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).replace(/\s+/g, ' ').trim();

/* ============================================================
 * テスト
 * ============================================================ */
for (const K of KADAIS) {
  const name = `${K.dir}/${K.id}`;
  const base = load(K);
  const R = base.json('ROUNDS'), B = base.json('BANK'), KD = base.json('KADAI');

  /* ---- 1. 形と一覧(正本) ---- */
  group(`${name}: 一覧(正本)と同じ・形`);
  ok('保存名', KD.storage === K.storage, KD.storage);
  ok('期間', KD.start === K.start && KD.end === K.end);
  ok('10回', R.length === 10);
  R.forEach((r, i) => {
    ok(`第${i + 1}回は5つの型`, r.types.length === 5);
    r.types.forEach((t, j) => ok(`第${i + 1}回 型${j + 1} は5問`, t.rows.length === 5, String(t.rows.length)));
  });
  const L = parseList(read(K.list));
  ok('一覧の回の数', L.length === R.length, String(L.length));
  L.forEach((lr, i) => {
    const r = R[i];
    if (!r) return;
    ok(`第${i + 1}回の名前`, lr.name === r.name, `${lr.name} / ${r.name}`);
    ok(`第${i + 1}回の ▶ の行`, norm(lr.use) === norm(r.use), `${lr.use} / ${r.use}`);
    ok(`第${i + 1}回の型の数`, lr.types.length === r.types.length);
    lr.types.forEach((lt, j) => {
      const t = r.types[j];
      if (!t) return;
      ok(`第${i + 1}回 型${j + 1} の問題数`, lt.qs.length === t.rows.length && lt.as.length === t.rows.length);
      t.rows.forEach((row, n) => {
        ok(`第${i + 1}回 型${j + 1} #${n + 1} の問題文`, norm(row[0]) === norm(lt.qs[n] || ''), `アプリ「${norm(row[0])}」/ 一覧「${lt.qs[n]}」`);
        ok(`第${i + 1}回 型${j + 1} #${n + 1} の答え`, norm(row[1].split('|')[0]) === norm(lt.as[n] || ''), `アプリ「${norm(row[1].split('|')[0])}」/ 一覧「${lt.as[n]}」`);
      });
    });
  });
  // 同じ回の中で、同じ問題が2つない
  R.forEach((r, i) => {
    const qs = r.types.flatMap(t => t.rows.map(row => row[0] + '|' + (row[2] || t.ins)));
    ok(`第${i + 1}回に同じ問題がない`, new Set(qs).size === qs.length);
  });

  /* ---- 2. 正解を計算で確かめる(先生の指示で足したテスト) ---- */
  group(`${name}: 正解を計算で確かめる`);
  R.forEach((r, i) => r.types.forEach((t, j) => t.rows.forEach((row, n) => {
    const where = `第${i + 1}回 型${j + 1} #${n + 1}「${row[0]}」`;
    row[1].split('|').forEach(a => {
      let why;
      try { why = verify(t.kind, row[0], a); } catch (e) { why = e.message; }
      ok(where + ` 答え「${a}」`, why === '', why);
    });
  })));

  /* ---- 3. 判定: 正解はキーだけで打てて ○、まちがいは × ---- */
  group(`${name}: 判定(キーで打てる・正解は○・誤答は×)`);
  const judge = (i, j, n, input) => base.run(`judgeAnswer(BANK[${i}][${j}][${n}], ${JSON.stringify(input)})`);
  R.forEach((r, i) => r.types.forEach((t, j) => B[i][j].forEach((q, n) => {
    const where = `第${i + 1}回 型${j + 1} #${n + 1}「${q.q}」`;
    if (q.m === 'f') {
      q.f.forEach(([num, den]) => {
        const tn = typeWith(num, r.keys), td = typeWith(den, r.keys);
        ok(where + ' 分子・分母をキーで打てる', tn !== null && td !== null, `${num}/${den}`);
        ok(where + ' 正解は○', judge(i, j, n, { num: tn, den: td }));
        // マイナスを分母に書いた分数は ×、約分していない分数は ×
        if (num.startsWith('−')) ok(where + ' マイナスを分母に書くと×', !judge(i, j, n, { num: num.slice(1), den: '−' + den }));
        ok(where + ' 約分していないと×', !judge(i, j, n, { num: String(evaluate(num) * 2).replace('-', '−'), den: String(evaluate(den) * 2) }));
      });
    } else {
      q.a.forEach(a => {
        const typed = typeWith(a, r.keys);
        ok(where + ` 答え「${a}」をキーで打てる`, typed !== null, `キー: ${r.keys.join(' ')}`);
        if (typed !== null) ok(where + ` 答え「${a}」は○`, judge(i, j, n, { answer: typed }), typed);
      });
      // 問題文そのもの(展開していない・因数分解していない形)は ×
      if (t.kind === 'expand' && !q.q.includes('□')) ok(where + ' 展開していない形は×', !judge(i, j, n, { answer: q.q }));
      if (t.kind === 'factor') {
        ok(where + ' 因数分解していない形は×', !judge(i, j, n, { answer: q.q }));
        const m = /^(\d+)(.+)$/.exec(q.a[0]);
        if (m && !/^x/.test(m[2])) ok(where + ` 共通因数 ${m[1]} を落とすと×`, !judge(i, j, n, { answer: m[2] }));
      }
      // 不等式: 内側と外側を取りちがえると×、＜ と ≦ を取りちがえると×
      if (t.kind === 'ineq' || t.kind === 'below') {
        const a = q.a[0];
        let mm;
        if ((mm = /^(.+?)(＜|≦)x(＜|≦)(.+)$/.exec(a))) ok(where + ' 内側と外側を取りちがえると×', !judge(i, j, n, { answer: `x${mm[2]}${mm[1]}，${mm[4]}${mm[3]}x` }));
        if ((mm = /^x(＜|≦)(.+?)，(.+?)(＜|≦)x$/.exec(a))) ok(where + ' 内側と外側を取りちがえると×', !judge(i, j, n, { answer: `${mm[2]}${mm[1]}x${mm[1]}${mm[3]}` }));
        if (/[＜≦]/.test(a)) ok(where + ' ＜ と ≦ を取りちがえると×', !judge(i, j, n, { answer: a.replace(/＜|≦/g, c => c === '＜' ? '≦' : '＜') }));
      }
      // 方程式・共有点: 解を1つだけ書くと×。「x＝」を付けても○
      if ((t.kind === 'eq' || t.kind === 'cross') && q.a[0].includes('，')) ok(where + ' 解を1つだけ書くと×', !judge(i, j, n, { answer: q.a[0].split('，')[0] }));
      if (t.kind === 'eq' || t.kind === 'cross') ok(where + ' 「x＝」を付けても○', judge(i, j, n, { answer: 'x＝' + q.a[0] }));
      // 数学A: 約数・倍数・素数の書き出しは、1つ足りないと×・順番を変えても○
      if (['divs', 'mult', 'prime'].includes(t.kind) && q.a[0].includes('，')) {
        const l = q.a[0].split('，');
        ok(where + ' 1つ足りないと×', !judge(i, j, n, { answer: l.slice(1).join('，') }));
        ok(where + ' 順番を変えても○', judge(i, j, n, { answer: l.slice().reverse().join('，') }));
      }
      // 数学A: 素因数分解は、指数でまとめていない形(2·2·5)は×、因数の順を変えても○
      if (t.kind === 'pfac') {
        const fs_ = q.a[0].split('·');
        if (q.a[0].includes('^{')) ok(where + ' 指数でまとめていない形は×', !judge(i, j, n, { answer: fs_.flatMap(z => { const m = /^(\d+)\^\{(\d+)\}$/.exec(z); return m ? Array(+m[2]).fill(m[1]) : [z]; }).join('·') }));
        if (fs_.length > 1) ok(where + ' 因数の順を変えても○', judge(i, j, n, { answer: fs_.slice().reverse().join('·') }));
      }
      // 数学A: かっこをはずしていない形は×。x の値を聞く方程式は「x＝」を付けても○
      if (t.kind === 'expandA') ok(where + ' かっこをはずしていない形は×', !judge(i, j, n, { answer: q.q }));
      if (t.kind === 'linx') ok(where + ' 「x＝」を付けても○', judge(i, j, n, { answer: 'x＝' + q.a[0] }) && judge(i, j, n, { answer: q.a[0] }));
    }
    // 同じ型の、ほかの数値の問題の答えは ×(答えが同じ値のときは除く)
    B[i][j].forEach((o, n2) => {
      if (n2 === n || o.m !== q.m) return;
      if (q.m === 'n' && !judge(i, j, n2, { answer: q.a[0] })) ok(where + ` ほかの問題の答え「${o.a[0]}」は×`, !judge(i, j, n, { answer: o.a[0] }));
      if (q.m === 'f' && !judge(i, j, n2, { num: q.f[0][0], den: q.f[0][1] })) ok(where + ' ほかの問題の答えは×', !judge(i, j, n, { num: o.f[0][0], den: o.f[0][1] }));
    });
  })));
  // 個別の誤答(先生と決めた判定)
  if (K.id === 'suu1') {
    const jf = (i, j, n, num, den) => base.run(`judgeAnswer(BANK[${i}][${j}][${n}], ${JSON.stringify({ num, den })})`);
    const jn = (i, j, n, answer) => base.run(`judgeAnswer(BANK[${i}][${j}][${n}], ${JSON.stringify({ answer })})`);
    ok('45° の比 AC/AB: 正解の表示は √2/2', B[3][3][3].f[0].join('/') === '√2/2');
    ok('45° の比 AC/AB: 1/√2 と答えても○(有理化していなくてよい)', jf(3, 3, 3, '1', '√2'));
    ok('tan 30°(4回目 型4 #3 AC/BC): 正解の表示は 1/√3(確認小テストとそろえる)、√3/3 でも○', B[3][3][2].f[0].join('/') === '1/√3' && jf(3, 3, 2, '1', '√3') && jf(3, 3, 2, '√3', '3'));
    ok('tan 30°(6回目 型5 #1 1/2÷√3/2): 正解の表示は 1/√3、√3/3 でも○', B[5][4][0].f[0].join('/') === '1/√3' && jf(5, 4, 0, '1', '√3') && jf(5, 4, 0, '√3', '3'));
    ok('6回目 型1(有理化しなさい): 1/√2 を 1/√2 のまま答えると×', !jf(5, 0, 0, '1', '√2') && jf(5, 0, 0, '√2', '2'));
    ok('6回目 型4: √{1/5} を 1/√5 と答えても○、√5/5 でも○', jf(5, 3, 4, '1', '√5') && jf(5, 3, 4, '√5', '5'));
    ok('7回目 型4: −√2/2 を −1/√2 と答えても○、1/−√2 は×', jf(6, 3, 4, '−1', '√2') && !jf(6, 3, 4, '1', '−√2'));
    ok('tan 150°(7回目 型4 #4 y/x): 正解の表示は −1/√3、−√3/3 でも○、1/−√3 は×', B[6][3][3].f[0].join('/') === '−1/√3' && jf(6, 3, 3, '−1', '√3') && jf(6, 3, 3, '−√3', '3') && !jf(6, 3, 3, '1', '−√3'));
    ok('8回目 型3: 8√3/3 を 8/√3 と答えても○', jf(7, 2, 1, '8', '√3'));
    ok('8回目 型1: 「°」を付けなくても○、付けても○', jn(7, 0, 0, '75') && jn(7, 0, 0, '75°'));
    ok('9回目 型5: 「x＝7」と答えても○', jn(8, 4, 0, 'x＝7') && jn(8, 4, 0, '7'));
    ok('9回目 型5: −7 は×(x＞0)', !jn(8, 4, 0, '−7'));
    ok('1回目 型1: √12 を √12 のまま答えると×、2√3 は○', !jn(0, 0, 0, '√12') && jn(0, 0, 0, '2√3'));
    ok('2回目 型1: AB＝5 を √25 と答えると×', !jn(1, 0, 0, '√25'));
    ok('5回目 型3: 12.856 の小数第2位を四捨五入 を 12.86 と答えると×', !jn(4, 2, 2, '12.86'));
  }
  if (K.id === 'suu2') {
  ok('3x²−6x を x(3x−6) と答えると×(最後まで因数分解する)', !base.run(`judgeAnswer(BANK[5][0][0], {answer:'x(3x−6)'})`));
  ok('3x²−6x を 3x(x−2) の順を変えて (x−2)3x と答えても○', base.run(`judgeAnswer(BANK[5][0][0], {answer:'(x−2)3x'})`));
  ok('−1，1 を ±1 と答えても○', base.run(`judgeAnswer(BANK[6][1][0], {answer:'±1'})`));
  ok('1±√2 を 1＋√2，1−√2 と答えても○', base.run(`judgeAnswer(BANK[6][4][0], {answer:'1−√2，1＋√2'})`));
  ok('x＜−2，4＜x を 4＜x，x＜−2 と答えても○', base.run(`judgeAnswer(BANK[7][1][0], {answer:'4＜x，x＜−2'})`));
  ok('x＜−2，4＜x を x＞4，x＜−2 と答えても○', base.run(`judgeAnswer(BANK[7][1][0], {answer:'x＞4，x＜−2'})`));
  ok('x²＋6x＋9≦0 を −3 と答えても○', base.run(`judgeAnswer(BANK[7][4][3], {answer:'−3'})`));
  ok('3乗の展開 (x＋1)³ の項の順を変えても○', base.run(`judgeAnswer(BANK[3][3][1], {answer:'1＋3x＋3x^{2}＋x^{3}'})`));
  ok('直線 y＝−x＋5 を −1x＋5 と答えると×', !base.run(`judgeAnswer(BANK[8][0][3], {answer:'−1x＋5'})`));
  }
  if (K.id === 'suuA') {
    const jn = (i, j, n, answer) => base.run(`judgeAnswer(BANK[${i}][${j}][${n}], ${JSON.stringify({ answer })})`);
    ok('1回目 型1: 47÷6 の商 7 を、余りの 5 と答えると×', jn(0, 0, 0, '7') && !jn(0, 0, 0, '5'));
    ok('3回目 型1: 15 の約数に 30 を足すと×、1 を落とすと×', !jn(2, 0, 0, '1，3，5，15，30') && !jn(2, 0, 0, '3，5，15'));
    ok('3回目 型5: 12 と 20 の公約数に 12 の約数をすべて書くと×', !jn(2, 4, 0, '1，2，3，4，6，12'));
    ok('5回目 型3: 20＝2²·5 を 5·2² と答えても○、2·2·5 は×、4·5 は×', jn(4, 2, 0, '5·2^{2}') && !jn(4, 2, 0, '2·2·5') && !jn(4, 2, 0, '4·5'));
    ok('5回目 型3: 「·」を打たない 2²5 は×', !jn(4, 2, 0, '2^{2}5'));
    ok('5回目 型2: 30＝2·3·5 を 2·15 と答えると×', !jn(4, 1, 0, '2·15'));
    ok('5回目 型4: 16＝2⁴ を 4² と答えると×、2·2·2·2 は×', jn(4, 3, 0, '2^{4}') && !jn(4, 3, 0, '4^{2}') && !jn(4, 3, 0, '2·2·2·2'));
    ok('7回目 型1: 3·(−4)＝−12 を 12 と答えると×', !jn(6, 0, 0, '12'));
    ok('9回目 型2: 項の順を変えても○', jn(8, 1, 0, '3＋9y＋2x'));
    ok('9回目 型4: x＝7k＋5 を 7k＋5・5＋7k と答えても○、x＝7k−5 は×', jn(8, 3, 0, '7k＋5') && jn(8, 3, 0, '5＋7k') && !jn(8, 3, 0, 'x＝7k−5'));
    ok('10回目 型3: y＝8，x＝−4 の順でも○、x と y を取りちがえると×', jn(9, 2, 0, 'y＝8，x＝−4') && !jn(9, 2, 0, 'x＝8，y＝−4'));
    ok('10回目 型4: 6k−3 を −3＋6k と答えても○', jn(9, 3, 0, '−3＋6k'));
    ok('10回目 型5: k＝−2 と答えても○、−2 でも○、2 は×', jn(9, 4, 0, 'k＝−2') && jn(9, 4, 0, '−2') && !jn(9, 4, 0, '2'));
    ok('かけ算の記号は「·」(5回目のキーにある)', R[4].keys.includes('·') && R[4].keys.includes('上付き') && R[4].keys.includes('，'));
  }
  // √ の答え: 表示する正解は有理化した形(分母に √ がない)。有理化していない形も○(6回目の型1「有理化しなさい」は除く)
  //   例外: tan 30° の値は、確認小テストとそろえて 1/√3 の形で表示する(先生の指示)。そのときは √3/3 も○
  const TAN30 = K.tan30 || [];
  if (K.rationalize) R.forEach((r, i) => r.types.forEach((t, j) => B[i][j].forEach((q, n) => {
    const where = `第${i + 1}回 型${j + 1} #${n + 1}「${q.q}」`;
    if (q.m !== 'f') { ok(where + ' 答えに分母の √ がない', !/\//.test(q.a[0])); return; }
    if (TAN30.includes(`${i + 1}-${j + 1}-${n + 1}`)) {
      const sg = q.f[0][0].startsWith('−') ? '−' : '';
      ok(where + ` tan 30°・tan 150° の値: 表示は ${sg}1/√3、${sg}√3/3 も○`, q.f[0].join('/') === sg + '1/√3' && base.run(`judgeAnswer(BANK[${i}][${j}][${n}], {num:'${sg}√3', den:'3'})`));
      return;
    }
    ok(where + ' 表示する正解は分母に √ がない', !q.f[0][1].includes('√'), q.f[0].join('/'));
    const [num, den] = q.f[0], mm = /^(−?)(\d*)√(\d+)$/.exec(num);
    if (mm && Number(den) % Number(mm[3]) === 0) {             // a√r/(r の倍数) → 有理化していない形 a/(den/r)√r も○(型が「有理化しなさい」なら×)
      const k = Number(mm[2] || 1), d = Number(den) / Number(mm[3]);
      const nat = [mm[1] + k, (d === 1 ? '' : d) + '√' + mm[3]];
      const accepted = base.run(`judgeAnswer(BANK[${i}][${j}][${n}], ${JSON.stringify({ num: nat[0], den: nat[1] })})`);
      if (t.ins === '分母を有理化しなさい') ok(where + ` 有理化していない ${nat.join('/')} は×`, !accepted);
      else ok(where + ` 有理化していない ${nat.join('/')} も○`, accepted);
    }
  })));

  /* ---- 4. 解説 ---- */
  group(`${name}: 解説・別解`);
  const kb = load(K, { katex: true });
  let checkedLines = 0;
  const IDENTITY_KINDS = ['calc', 'value', 'expand', 'factor', 'rate', 'slope', 'sign'];
  R.forEach((r, i) => r.types.forEach((t, j) => B[i][j].forEach((q, n) => {
    const where = `第${i + 1}回 型${j + 1} #${n + 1}「${q.q}」`;
    const answers = q.m === 'f' ? q.f.map(([a, b]) => a + '/' + b) : q.a;
    const blocks = [['解説', q.kai], ...q.betsu.map((b, k) => ['別解' + (k + 1), b])];
    ok(where + ' 解説がある', q.kai.length > 0);
    blocks.forEach(([label, lines]) => {
      ok(where + ` ${label}は2〜4行`, lines.length >= 2 && lines.length <= 4, String(lines.length));
      const last = lines[lines.length - 1] || '';
      ok(where + ` ${label}の最後の行が正解と同じ`, answers.some(a => last === a || last.endsWith('＝' + a) || last.endsWith(' ' + a)), last);
      // 数学Ⅰ: 途中の計算が正しいか。行を「＝」で分け、数だけで計算できる部分が2つ以上続いたら、すべて等しいか
      //   (「＝」で始まる行は前の行の続き。ことばのあとの式「…は 3×3」、式のあとのことば「2 になる」も、式の部分だけ読む)
      if (K.kaiRuns) {
        const tryEv = s => { try { const v = ev(s); return Number.isFinite(v) ? v : null; } catch (e) { return null; } };
        let prev = null;
        lines.forEach(line => {
          const segs = (line.startsWith('＝') && prev !== null ? prev + line : line).split('＝');
          const runs = [];
          let cur = [];
          const end = () => { if (cur.length >= 2) runs.push(cur); cur = []; };
          segs.forEach((sg, k) => {
            const v = tryEv(sg);
            if (v !== null) { cur.push([sg, v]); return; }
            const head = sg.split(' ')[0], hv = k > 0 ? tryEv(head) : null;
            if (hv !== null && cur.length) cur.push([head, hv]);
            end();
            const tail = sg.split(' ').pop(), tv = tryEv(tail);
            if (tv !== null && tail !== sg) cur = [[tail, tv]];
          });
          end();
          if (runs.length) checkedLines++;
          runs.forEach(rn => ok(where + ` ${label}の計算「${line}」`, rn.every(([, v]) => near(v, rn[0][1])), rn.map(([s, v]) => `${s}=${v}`).join(' , ')));
          const ls = segs[segs.length - 1], lt = ls.split(' ').pop();
          prev = tryEv(ls) !== null ? ls : tryEv(lt) !== null ? lt : null;
        });
        return;
      }
      // 途中の計算が正しいか(式だけの行の「＝」の左右が等しいか。「＝」で始まる行は、前の行の続き)
      if (!IDENTITY_KINDS.includes(t.kind)) return;
      let prev = null;
      lines.forEach(line => {
        const segs = (line.startsWith('＝') && prev !== null ? prev + line : line).split('＝');
        const f = t.kind === 'value' ? (() => { const m = /^f\(x\)＝(.+) のとき/.exec(q.q); return x => evaluate(m[1], { vars: { x } }); })() : null;
        const vals = [];
        try {
          segs.forEach(sg => {
            const fn = names => TRY.map((x, k) => evaluate(sg, { vars: Object.fromEntries(names.map((nm, z) => [nm, TRY[(k + z * 3) % TRY.length] + z * 0.17])), fns: f ? { f } : {} }));
            vals.push(fn(['x', 'h', 'a', 'b']));
          });
        } catch (e) { prev = null; return; }
        checkedLines++;
        ok(where + ` ${label}の計算「${line}」`, vals.every(v => v.every((z, k) => near(z, vals[0][k]))));
        prev = segs[segs.length - 1];
      });
    });
    // KaTeX で表示できるか(問題文・指示・正解・解説・別解)
    const texts = [q.q, q.i, q.x, ...q.kai, ...q.betsu.flat()];
    texts.forEach(s => ok(where + ` KaTeX で表示できる「${s}」`, kb.run(`(s => { try { parts(s).forEach(([k, v]) => { if (k === 'math') katex.renderToString('\\\\displaystyle ' + tex(v), { throwOnError: true }); }); return true; } catch (e) { return false; } })(${JSON.stringify(s)})`)));
  })));
  R.forEach((r, i) => [r.use, ...r.types.map(t => t.name)].forEach(s => ok(`第${i + 1}回の見出し KaTeX「${s}」`, kb.run(`(s => { try { parts(s).forEach(([k, v]) => { if (k === 'math') katex.renderToString(tex(v), { throwOnError: true }); }); return true; } catch (e) { return false; } })(${JSON.stringify(s)})`))));
  ok(`途中の計算を確かめた行がある(${checkedLines}行)`, checkedLines > 300, String(checkedLines));

  /* ---- 5. 毎日3分数学(daily-math)とそろっている ---- */
  group(`${name}: 毎日3分数学とそろっている`);
  if (!fs.existsSync(DAILY)) ok('daily-math のフォルダがある(隣のフォルダ)', false, DAILY);
  else {
    const dm = fs.readFileSync(path.join(DAILY, 'core/drill.js'), 'utf8');
    const a = dm.indexOf('/* ============================================================\n * 5. 答えの比べ方'), b = dm.indexOf('/* ============================================================\n * 7. 入力欄');
    ok('daily-math の判定・表示の部分が見つかる', a > 0 && b > a);
    ok('common/judge.js の判定・表示は daily-math と1文字も違わない', a > 0 && read('common/judge.js').includes(dm.slice(a, b)));
    if (K.id === 'suu1') {
      // 3学期の毎日3分数学(数学I。図形と計量をふくむ全単元)と、同じ問題(問題文と指示が同じ)がない
      const dctx = vm.createContext({ console });
      vm.runInContext(fs.readFileSync(path.join(DAILY, 'core/figs.js'), 'utf8'), dctx);
      vm.runInContext(fs.readFileSync(path.join(DAILY, 'suu1/data.js'), 'utf8'), dctx);
      const dq = JSON.parse(vm.runInContext('JSON.stringify(Q.flatMap(x => x.bank[3].map(r => [r[0], r[2] || x.bank[4] || ""])))', dctx));
      const theirs = new Set(dq.map(([q, ins]) => norm(q) + '|' + norm(ins))), theirQ = new Set(dq.map(([q]) => norm(q)));
      ok('毎日3分数学(数学I)の問題を読めた', theirs.size > 250, String(theirs.size));
      R.forEach((r, i) => r.types.forEach((t, j) => t.rows.forEach((row, n) => {
        const ins = norm(row[2] || t.ins);
        ok(`第${i + 1}回 型${j + 1} #${n + 1}「${row[0]}」は毎日3分数学(数学I)にない`, !theirs.has(norm(row[0]) + '|' + ins) && !(theirQ.has(norm(row[0])) && /[A-Za-zぁ-ん]/.test(row[0])));
      })));
    }
    // 3学期の毎日3分数学(数学II 微分法と積分法)と、同じ問題がない
    if (K.id === 'suu2') {
    const calc =fs.readFileSync(path.join(DAILY, 'suu2/data.js'), 'utf8').split('\n').filter(l => l.startsWith("bank('calc'")).join('\n');
    const theirs = new Set();
    for (const m of calc.matchAll(/\["([^"]+)", "/g)) {
      const s = m[1];
      [s, s.replace(/^[ys]＝/, ''), s.replace(/^∫\((.+)\)d[xt]$/, '$1'), s.replace(/^∫(.+)d[xt]$/, '$1')].forEach(z => theirs.add(norm(z)));
    }
    ok('3学期の毎日3分数学の問題を読めた', theirs.size > 100, String(theirs.size));
    R.forEach((r, i) => r.types.forEach((t, j) => t.rows.forEach((row, n) => {
      ok(`第${i + 1}回 型${j + 1} #${n + 1}「${row[0]}」は3学期の毎日3分数学にない`, !theirs.has(norm(row[0])));
    })));
    }
    // 3学期の毎日3分数学(数学A 整数の性質)と、同じ問題がない。毎日3分は「×」、この課題は「·」なので、数の組でも比べる
    if (K.id === 'suuA') {
      const dctx = vm.createContext({ console });
      vm.runInContext(fs.readFileSync(path.join(DAILY, 'core/figs.js'), 'utf8'), dctx);
      vm.runInContext(fs.readFileSync(path.join(DAILY, 'suuA/data.js'), 'utf8'), dctx);
      const dq = JSON.parse(vm.runInContext("JSON.stringify(Q.filter(x => x.bank[0] === 'int').flatMap(x => x.bank[3].map(r => r[0])))", dctx));
      ok('毎日3分数学(数学A 整数の性質)の問題を読めた', dq.length > 100, String(dq.length));
      const key = (a, b) => [a, b].map(Number).sort((u, v) => u - v).join('-');
      const theirQ = new Set(dq.map(s => norm(s.replace(/×/g, '·'))));
      const D1 = new Set(), GP = new Set(), F = new Set(), LP = new Set(), W = new Set(), E = new Set();
      dq.forEach(s => {
        let m;
        if ((m = /^(\d+) の正の約数をすべて$/.exec(s))) D1.add(+m[1]);
        if ((m = /^(\d+) と (\d+) の(正の公約数をすべて|最大公約数)$/.exec(s))) GP.add(key(m[1], m[2]));
        if ((m = /^(\d+) と (\d+) の最小公倍数$/.exec(s))) LP.add(key(m[1], m[2]));
        if ((m = /^(\d+)＝[^，]+，(\d+)＝.+ の(最大公約数|最小公倍数)$/.exec(s))) { F.add(+m[1]); F.add(+m[2]); (m[3] === '最大公約数' ? GP : LP).add(key(m[1], m[2])); }
        if (/^\d+$/.test(s)) F.add(+s);
        if ((m = /^(\d+)＝(\d+)×/.exec(s))) W.add(m[1] + '÷' + m[2]);
        for (const e of s.matchAll(/(\d+)x[＋−](\d+)y＝1/g)) E.add(key(e[1], e[2]));
      });
      ok('毎日3分数学の数の組を読めた', D1.size >= 5 && GP.size >= 10 && F.size >= 8 && LP.size >= 8 && W.size >= 10 && E.size >= 15, [D1.size, GP.size, F.size, LP.size, W.size, E.size].join(' '));
      let pairs = 0;
      R.forEach((r, i) => r.types.forEach((t, j) => t.rows.forEach((row, n) => {
        const where = `第${i + 1}回 型${j + 1} #${n + 1}「${row[0]}」`, q = row[0];
        let m;
        ok(where + ' は毎日3分数学(数学A)にない', !theirQ.has(norm(q)));
        if ((m = /^(\d+) を (\d+) で割ったときの/.exec(q))) ok(where + ' の割り算は毎日3分数学にない', !W.has(m[1] + '÷' + m[2]));
        if (t.kind === 'divfill' && (m = /^(\d+)＝(\d+)·(\d+)＋(\d+)$/.exec(q.replace('□', row[1])))) ok(where + ' の割り算は毎日3分数学にない', !W.has(m[1] + '÷' + m[2]));
        if ((m = /^(\d+) の正の約数をすべて$/.exec(q))) ok(where + ' の数は毎日3分数学の約数の問題にない', !D1.has(+m[1]));
        if ((m = /^(\d+) と (\d+) の正の公約数をすべて$/.exec(q))) ok(where + ' の組は毎日3分数学の公約数・最大公約数の問題にない', !GP.has(key(m[1], m[2])));
        if ((m = /^(\d+) と (\d+) の正の公倍数/.exec(q))) ok(where + ' の組は毎日3分数学の最小公倍数の問題にない', !LP.has(key(m[1], m[2])));
        if (t.kind === 'pfac') ok(where + ' の数は毎日3分数学の素因数分解の問題にない', !F.has(+q));
        // 7〜10回目: 式の係数の組が、毎日3分数学の不定方程式 ax＋by＝1 の係数の組とちがう
        const cm = /^\(?−?(\d+)\)?·\(?−?\d+\)?[＋−](\d+)·/.exec(q) || /(\d+)x[＋−](\d+)y/.exec(q) || /(\d+)\(x[^)]*\)[＋−](\d+)\(y/.exec(q) ||
          /^(\d+)·□[＋−](\d+)·/.exec(q) || /^x＝(\d+)k.*，y＝−?(\d+)k/.exec(q);
        if (i >= 6 && cm) { pairs++; ok(where + ` の係数の組 ${cm[1]} と ${cm[2]} は毎日3分数学の不定方程式にない`, !E.has(key(cm[1], cm[2]))); }
      })));
      ok(`7〜10回目の係数の組を読めた(${pairs}組)`, pairs >= 30, String(pairs));
    }
  }

  /* ---- 図(数学Ⅰ。一覧の「図」の列と同じ型に図がある。答えの値を書かない) ---- */
  group(`${name}: 図`);
  {
    const kinds = base.json('KFIG.kinds');
    let figCount = 0;
    R.forEach((r, i) => r.types.forEach((t, j) => t.rows.forEach((row, n) => {
      const where = `第${i + 1}回 型${j + 1} #${n + 1}「${row[0]}」`;
      const fig = row[3] && row[3].fig, want = !!(K.figs && L[i] && L[i].types[j] && L[i].types[j].fig && L[i].types[j].fig !== '—');
      ok(where + (want ? ' に図がある(一覧の図の列)' : ' に図がない(一覧の図の列)'), !!fig === want);
      ok(where + ' の問題データにも図がそのまま入る', JSON.stringify(B[i][j][n].fig || null) === JSON.stringify(fig || null));
      if (!fig) return;
      figCount++;
      ok(where + ` 図の種類「${fig[0]}」がある`, kinds.includes(fig[0]));
      let svg = '';
      try { svg = base.run(`KFIG.draw(${JSON.stringify(fig)})`); } catch (e) { svg = 'ERROR ' + e.message; }
      ok(where + ' 図を描ける(SVG)', /^<svg [^>]*viewBox="[-\d. ]+"/.test(svg) && svg.endsWith('</svg>'), svg.slice(0, 80));
      ok(where + ' 図の数に NaN・Infinity がない', !/NaN|Infinity/.test(svg));
      const labels = [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map(m => m[1].replace(/&amp;/g, '&'));
      ok(where + ' 図の「?」は1つ', labels.filter(s => s === '?').length === (/'\?'/.test(JSON.stringify(fig).replace(/"/g, "'")) ? 1 : 0), labels.join(' '));
      // 図の文字は、頂点などの名前、「?」、問題文にある数(と角)だけ。答えの値は書かない
      const qTokens = new Set((row[0].match(/√?\d+(?:\.\d+)?°?|√\d+/g) || []).concat((row[0].match(/\d*√\d+/g) || [])));
      labels.forEach(s => {
        if (['A', 'B', 'C', 'O', 'P', 'x', 'y', '?', ''].includes(s)) return;
        const toks = s.match(/\d*√\d+|\d+(?:\.\d+)?°?/g) || [];
        ok(where + ` 図の文字「${s}」は問題文にある`, toks.length > 0 && toks.every(z => qTokens.has(z)), [...qTokens].join(' '));
      });
      // 答えの値そのものを図に書いていない(問題文にもある数は除く)
      row[1].split('|').forEach(a => { if (!qTokens.has(a)) ok(where + ` 図に答え「${a}」を書いていない`, !labels.includes(a)); });
    })));
    if (K.figs) {
      ok(`図のある問題がある(${figCount}問)`, figCount > 0);
      // 問題の画面に図が出る(確認モードで図のある回を開く)
      const fr = R.findIndex(r => r.types.some(t => t.rows.some(row => row[3] && row[3].fig)));
      const fa = load(K, { store: {}, date: [2026, 12, 14], search: '?test=1' });
      fa.run(`beginRound(${fr + 1})`);
      for (let g = 0; g < 5 && !fa.json('current().q.fig || null'); g++) { fa.json(`answer(${JSON.stringify(fa.json(`(q => q.m === 'f' ? { num: q.f[0][0], den: q.f[0][1] } : { answer: q.a[0] })(current().q)`))})`); fa.run('nextQuestion()'); }
      ok('問題の画面に図が出る', /<div class="qfig"><svg /.test(fa.run('quizHTML()')));
    } else ok('図のない課題: 図はない', figCount === 0);
  }

  /* ---- 6. 進め方・スタンプ・期間・確認モード ---- */
  group(`${name}: 進め方・スタンプ・期間・確認モード`);
  const correctInput = app => app.json(`(q => q.m === 'f' ? { num: q.f[0][0], den: q.f[0][1] } : { answer: q.a[0] })(current().q)`);
  const wrongInput = app => app.json(`(q => q.m === 'f' ? { num: '999', den: '1' } : { answer: '999' })(current().q)`);
  // 回を最後まで解く。wrong=true なら、型ごとに1回まちがえてから解き直す
  function solve(app, n, wrong) {
    if (!app.run(`beginRound(${n})`)) return null;
    for (let guard = 0; guard < 20; guard++) {
      const c = app.json('current()');
      if (wrong) {
        const r = app.json(`answer(${JSON.stringify(wrongInput(app))})`);
        ok(`第${n}回 型${c.t + 1}: まちがいは×`, !r.ok);
        app.run('retrySame()');
        const c2 = app.json('current()');
        ok(`第${n}回 型${c.t + 1}: 解き直しは同じ型の別の問題`, c2.t === c.t && c2.row !== c.row, `${c.row}→${c2.row}`);
      }
      const r = app.json(`answer(${JSON.stringify(correctInput(app))})`);
      ok(`第${n}回: 正解は○`, r.ok);
      const res = app.json('nextQuestion()');
      if (res) return res;
    }
    return null;
  }
  const store = {};
  const at = (d, o = {}) => load(K, Object.assign({ store, date: d }, o));
  const P_ = app => app.json('P');

  // 期間の前(12/20 23:59:59)
  let app = at([2026, 12, 20, 23, 59, 59]);
  ok('12/20: 第1回は期間の前', app.run('roundStatus(1)') === 'before');
  ok('12/20: 第1回を始められない', app.run('beginRound(1)') === false);
  ok('12/20: 「12/21から始まります」と出る', app.run('homeHTML()').includes('12/21から始まります'));
  ok('12/20: はじめの画面に、ごほうびの案内の1行とリンク', hasGiftLine(app.run('homeHTML()')));
  ok('12/20: 記録を書かない', !(K.storage in store));
  ok('12/20: ?day= は確認モードでなければ効かない', at([2026, 12, 20, 23, 59, 59], { search: '?day=2026-12-25' }).run('roundStatus(1)') === 'before');

  // 12/21 0:00 に第1回(型ごとに1回まちがえる)
  app = at([2026, 12, 21, 0, 0, 0]);
  ok('12/21: 第1回が開く', app.run('roundStatus(1)') === 'open');
  ok('12/21: 第2回はまだ', app.run('roundStatus(2)') === 'locked');
  let res = solve(app, 1, true);
  ok('12/21: 第1回を完了してスタンプ', res && res.stamp && res.inPeriod && !res.replay, JSON.stringify(res));
  let p = P_(app);
  ok('12/21: 完了日時を記録', p.rounds[1] && p.rounds[1].done === true && p.rounds[1].day === '2026-12-21' && /^2026-12-21T00:00:00[+-]\d\d:\d\d$/.test(p.rounds[1].at) && p.rounds[1].inPeriod === true, JSON.stringify(p.rounds[1]));
  ok('12/21: スタンプは 12/21 の1個', JSON.stringify(p.stamps) === '["2026-12-21"]');
  ok('12/21: 第2回は明日から', app.run('roundStatus(2)') === 'tomorrow' && app.run('beginRound(2)') === false);
  ok('12/21: 完了 1/10', app.run('doneCount()') === 1 && app.run('homeHTML()').includes('完了 <b>1</b>/10'));
  let fin = app.run(`finishHTML(${JSON.stringify(res)})`);
  ok('12/21: 完了の画面に「ごほうびを受け取る」の枠', fin.includes('<div class="giftbox"><h3>🎁 ごほうびを受け取る</h3>'));
  ok('12/21: 枠のボタンは すうがくRPG・すうがくペット の2つ(ただのリンク・同じタブ)', sameLinks(fin.slice(fin.indexOf('<div class="gbtns">'))));
  ok('12/21: 枠に「同じアプリで開かないと届かない」の注意(Edge・Chrome)', fin.includes('課題と同じアプリ(Edge なら Edge、Chrome なら Chrome)で開かないと、ごほうびは届きません。'));
  ok('12/21: Safari は書かない(授業用スライドが開けないため、Safari は使わない)', !/Safari/.test(fin + app.run('homeHTML()') + app.run('submitHTML()')));
  ok('12/21: 1回目では「限定の品」は出ない', !fin.includes('限定の品'));
  ok('本番: 枠に確認モードの注意は出ない', !fin.includes('確認モードの記録は'));
  const snap = JSON.stringify(store);
  app.run('homeHTML(); submitHTML();'); app.run(`finishHTML(${JSON.stringify(res)})`);
  ok('画面を作っても、課題の記録は書かない', JSON.stringify(store) === snap);
  // 同じ日の解き直し: スタンプも完了日時も変わらない
  const at1 = p.rounds[1].at;
  app = at([2026, 12, 21, 18, 30, 0]);
  res = solve(app, 1, false);
  p = P_(app);
  ok('12/21: 解き直しはスタンプが増えない', res && res.replay && !res.stamp && p.stamps.length === 1);
  ok('12/21: 解き直しで完了日時は変わらない', p.rounds[1].at === at1);
  ok('12/21: 解き直しの完了では、ごほうびの枠を出さない', !app.run(`finishHTML(${JSON.stringify(res)})`).includes('giftbox'));

  // 12/22: 第2回(途中でやめて、続きから)
  app = at([2026, 12, 22, 10, 0, 0]);
  ok('12/22: 第2回が開く', app.run('roundStatus(2)') === 'open');
  ok('12/22: 第3回はまだ', app.run('roundStatus(3)') === 'locked');
  app.run('beginRound(2)');
  app.json(`answer(${JSON.stringify(correctInput(app))})`); app.run('nextQuestion()');
  app.json(`answer(${JSON.stringify(correctInput(app))})`); app.run('nextQuestion()');
  const before = app.json('current()');
  app.json(`answer(${JSON.stringify(wrongInput(app))})`);     // 3問目をまちがえたまま閉じる
  app = at([2026, 12, 22, 10, 5, 0]);
  app.run('beginRound(2)');
  const after = app.json('current()');
  ok('12/22: 途中でやめても、正解した型は覚えている', after.t === 2 && after.cleared === 2, JSON.stringify(after));
  ok('12/22: まちがえたまま閉じると、開き直したときは別の問題', after.row !== before.row);
  ok('12/22: はじめの画面に「途中」と出る', app.run('homeHTML()').includes('途中(正解 2/5)'));
  res = null;
  for (let g = 0; g < 10; g++) { app.json(`answer(${JSON.stringify(correctInput(app))})`); res = app.json('nextQuestion()'); if (res) break; }
  ok('12/22: 第2回を完了してスタンプ', res && res.stamp && res.n === 2);
  ok('12/22: 完了 2/10', app.run('doneCount()') === 2);

  // 1日に2回は進めない(12/22 のうちは第3回が開かない)
  ok('12/22: 同じ日に第3回は開かない', app.run('roundStatus(3)') === 'tomorrow');

  // 12/23〜: 第3回〜第9回を1日1回ずつ(最後の日 1/7 23:59:59 に第9回)
  const days = [[2026, 12, 23], [2026, 12, 25], [2026, 12, 28], [2026, 12, 31], [2027, 1, 2], [2027, 1, 5]];
  days.forEach((d, k) => { app = at([...d, 20, 0, 0]); res = solve(app, k + 3, false); ok(`${d[1]}/${d[2]}: 第${k + 3}回でスタンプ`, res && res.stamp); });
  app = at([2027, 1, 7, 23, 59, 59]);
  res = solve(app, 9, false);
  ok('1/7 23:59:59: 期間の最後の日はスタンプを押せる', res && res.stamp && res.inPeriod);
  ok('1/7: 完了 9/10', app.run('doneCount()') === 9);

  // 期間のあと(1/8 0:00): 解けるが、スタンプは押さず、完了に数えない
  app = at([2027, 1, 8, 0, 0, 0]);
  ok('1/8: 期間のあとも第10回は解ける', app.run('roundStatus(10)') === 'open');
  ok('1/8: 「期間は終わりました」と出る', app.run('homeHTML()').includes('課題の期間は終わりました'));
  res = solve(app, 10, false);
  p = P_(app);
  ok('1/8: スタンプは押さない', res && !res.stamp && !res.inPeriod && !p.stamps.includes('2027-01-08'));
  ok('1/8: 完了日時は「期間後」として残す', p.rounds[10] && p.rounds[10].done && p.rounds[10].inPeriod === false);
  ok('1/8: 「完了 ○/10」には数えない', app.run('doneCount()') === 9);
  fin = app.run(`finishHTML(${JSON.stringify(res)})`);
  ok('1/8: 期間のあとの完了では、ごほうびの枠も「限定の品」も出さない(10回目でも)', !fin.includes('giftbox') && !fin.includes('限定の品') && !fin.includes('math-rpg'));
  ok('1/8: 提出用の画面に「期間後」と出る', app.run('submitHTML()').includes('期間後'));
  ok('スタンプは1日1個・期間の中だけ', p.stamps.length === new Set(p.stamps).size && p.stamps.every(d => d >= K.start && d <= K.end) && p.stamps.length === 9);

  // 記録の形(すうがくRPG・ペットが読む)
  ok('記録の形: v・kadai・subject・total', p.v === 1 && p.kadai === '2026fuyu' && p.subject === K.id && p.total === 10);
  ok('記録の形: rounds の各回に done・at・day・inPeriod', Object.values(p.rounds).every(r => r.done === true && typeof r.at === 'string' && /^\d{4}-\d\d-\d\d$/.test(r.day) && typeof r.inPeriod === 'boolean'));
  ok('記録の形: stamps は日付の並び(古い順)', Array.isArray(p.stamps) && p.stamps.join() === p.stamps.slice().sort().join());
  ok('本番は確認モードの保存名を作らない', !(K.storage + '_test' in store));

  // 確認モード: 日付に関係なく解ける。記録は別の保存名。本番の記録は1文字も変えない
  const prodBefore = store[K.storage];
  let tapp = at([2026, 12, 14, 9, 0, 0], { search: '?test=1' });
  ok('確認モード: 12/14 でも全部の回が開く', tapp.json('ROUNDS.map((r, i) => roundStatus(i + 1))').every(s => s === 'open'));
  ok('確認モード: 本番の記録は読まない(完了 0/10)', tapp.run('doneCount()') === 0 && tapp.json('Object.keys(P.rounds)').length === 0);
  res = solve(tapp, 5, true);
  ok('確認モード: 期間の前はスタンプを押さない', res && !res.stamp);
  ok('確認モード: 期間の前に完了した回は「期間外」と出る(「期間後」ではない)',
    tapp.run('homeHTML()').includes('完了(期間外)') && !tapp.run('homeHTML()').includes('期間後') &&
    tapp.run('submitHTML()').includes('<em>期間外</em>') && !tapp.run('submitHTML()').includes('期間後') &&
    tapp.run(`finishHTML(${JSON.stringify(res)})`).includes('「期間外」'));
  tapp = at([2026, 12, 14, 9, 0, 0], { search: '?test=1&day=2026-12-25' });
  ok('確認モード: ?day= で日付を変えられる', tapp.run('today()') === '2026-12-25');
  const r1 = solve(tapp, 1, false), r2 = solve(tapp, 2, false);
  ok('確認モード: 同じ日に何回でも解ける', !!r1 && !!r2);
  ok('確認モード: スタンプは1日1個', r1.stamp && !r2.stamp && JSON.stringify(tapp.json('P.stamps')) === '["2026-12-25"]');
  ok('確認モード: 記録は「保存名_test」', K.storage + '_test' in store && JSON.parse(store[K.storage + '_test']).rounds[1].day === '2026-12-25');
  ok('確認モード: 本番の記録は1文字も変わらない', store[K.storage] === prodBefore);
  ok('確認モード: 画面に「確認モード」と出る', tapp.run('homeHTML()').includes('先生用 確認モード') && tapp.run('submitHTML()').includes('提出には使えません'));
  app = at([2027, 1, 8, 9, 0, 0]);
  ok('本番: 確認モードの記録は読まない', app.run('doneCount()') === 9 && JSON.stringify(app.json('P.stamps')) === JSON.stringify(JSON.parse(prodBefore).stamps) && !app.json('P.rounds[5]').at.startsWith('2026-12-14'));
  tapp.run('P = blankState(); save();');
  ok('確認モードの記録を消しても、本番の記録はそのまま', store[K.storage] === prodBefore && JSON.parse(store[K.storage + '_test']).stamps.length === 0);

  // 確認モードで期間の中の日(12/26)に10回すべて完了: 10回目だけ「限定の品」。ごほうびのボタンを出しても本番の記録は変わらない
  tapp = at([2026, 12, 14, 9, 0, 0], { search: '?test=1&day=2026-12-26' });
  const fins = [];
  for (let n = 1; n <= 10; n++) { const r = solve(tapp, n, false); fins.push(r ? tapp.run(`finishHTML(${JSON.stringify(r)})`) : ''); }
  ok('確認モード(期間の中の日): どの回の完了でも、ごほうびの枠とボタン2つが出る', fins.every(h => h.includes('giftbox') && sameLinks(h.slice(h.indexOf('<div class="gbtns">')))));
  ok('確認モード: 枠に「確認モードの記録は RPG・ペットには届きません」', fins.every(h => h.includes('(確認モードの記録は RPG・ペットには届きません)')));
  ok('9回目までは「限定の品」は出ない', fins.slice(0, 9).every(h => !h.includes('限定の品')));
  ok('10回目(期間の中で 10/10)に「❄ 10回すべて完了したので、冬限定の品がもらえます。」', fins[9].includes('<p class="gall">❄ 10回すべて完了したので、冬限定の品がもらえます。</p>'));
  ok('確認モード: ごほうびのボタンを出しても、本番の記録は1文字も変わらない', store[K.storage] === prodBefore);
  tapp.run('P = blankState(); save();');

  // こわれた記録: 消さずに取っておき、はじめからにする
  const bad = { [K.storage]: '{こわれた' };
  const bapp = load(K, { store: bad, date: [2026, 12, 21] });
  ok('こわれた記録は「_broken」に取っておく', bad[K.storage + '_broken'] === '{こわれた' && bapp.run('doneCount()') === 0);

  /* ---- 7. 画面 ---- */
  group(`${name}: 画面`);
  const sp = at([2027, 1, 8, 9, 0, 0]);
  const sub = sp.run('submitHTML()');
  ok('提出用の画面: 課題名・科目名', sub.includes(KD.title) && sub.includes(KD.subjectName));
  ok('提出用の画面: 「完了 ○/10」', sub.includes('完了<b>9</b><small>/10</small>'));
  ok('提出用の画面: 期間のカレンダー(18日)', (sub.match(/class="cd(?! out)[^"]*"/g) || []).length === 18, String((sub.match(/class="cd(?! out)[^"]*"/g) || []).length));
  ok('提出用の画面: スタンプ9個', (sub.match(/⭐/g) || []).length === 9);
  ok('提出用の画面: 10回分の完了日時の欄', (sub.match(/<li>/g) || []).length === 10);
  ok('提出用の画面: 画面を開いた日時', sub.includes('この画面を開いた日時 2027/1/8 09:00'));
  ok('提出用の画面: 「ゲームのごほうびは成績に関係ありません」', sub.includes('ゲームのごほうびは成績に関係ありません'));
  ok('提出用の画面: 名前の入力欄がない', !/<input|<textarea|名前/.test(sub));
  ok('提出用の画面: すうがくRPG・ペットへのリンクと、ごほうびの案内・枠を出さない', !/<a |math-rpg|giftbox|class="gift"|ごほうびがもらえます|ごほうびを受け取る|限定の品/.test(sub));
  const home = sp.run('homeHTML()');
  ok('はじめの画面: ごほうびの案内の1行(成績には関係ありません)とリンク', hasGiftLine(home));
  ok('はじめの画面: 下の「ゲームのごほうびは成績に関係ありません。」は出さない(上の1行と同じ内容のため)', !home.includes('ゲームのごほうびは成績に関係ありません'));
  ok('はじめの画面: 期間中も案内の1行が出る', hasGiftLine(at([2026, 12, 23, 9, 0, 0]).run('homeHTML()')));
  // 画面を作っても止まらない(期間の前・中・後、確認モード、問題・完了・提出の画面)
  [[[2026, 12, 20], ''], [[2026, 12, 23], ''], [[2027, 1, 9], ''], [[2026, 12, 1], '?test=1']].forEach(([d, s]) => {
    let fine = true;
    try {
      const u = load(K, { store: {}, date: d, search: s, ui: true });
      u.run("show('submit'); show('home');");
      if (u.run('roundStatus(1)') === 'open') {
        u.run("beginRound(1); show('quiz'); keyPress('1'); keyPress('上付き'); keyPress('⌫'); keyPress('クリア');");
        u.run(`keyPress(${JSON.stringify(u.json('current().q.a ? current().q.a[0][0] : "1"'))}); onAction();`);
      }
    } catch (e) { fine = false; console.log(e); }
    ok(`画面: ${d.join('/')} ${s} で止まらない`, fine);
  });

  /* ---- 7b. 組・番号(提出画面の使い回しに気づくため) ---- */
  group(`${name}: 組・番号と確認モードの文字`);
  {
    const ws = {};
    solve(load(K, { store: ws, date: [2026, 12, 21, 9, 0, 0] }), 1, false);   // 組・番号のない、前からの記録
    const old = JSON.parse(ws[K.storage]);
    const [G, CL] = { suu1: [1, ['M', 'E', 'I', 'C']], suu2: [2, ['MA', 'MB', 'E', 'I', 'C']], suuA: [3, ['MA', 'MB', 'E', 'I', 'C']] }[K.id];   // 先生の指示(2026-12-23)
    const c0 = CL[0], T = n => `${G}年 ${c0} ${n}番`;
    ok('前からの記録には who がない', !('who' in old));
    const keep = () => { const o = JSON.parse(ws[K.storage]); delete o.who; return JSON.stringify(o) === JSON.stringify(old); };
    const click = (a, ds) => a.run(`onClick({ target: { closest: () => ({ dataset: ${JSON.stringify(ds)} }) } })`);
    let w = load(K, { store: ws, date: [2026, 12, 23, 9, 0, 0], ui: true });
    ok('はじめの画面には組・番号を出さない(解く流れは変わらない)', !/data-wk|組・番号/.test(w.run('homeHTML()')));
    click(w, { go: 'submit' });
    ok('はじめて「提出用の画面」を押すと、組・番号の画面', w.run('view') === 'who');
    ok('選ぶ前は「決める」を押せない', /data-who="ask" disabled/.test(w.run('whoHTML()')));
    ok('組・番号の画面: 文字の入力欄・名前の欄がない', !/<input|<textarea|<select|名前/.test(w.run('whoHTML()')));
    ok(`組のボタンは ${G}年の ${CL.join('・')} だけ`, [...w.run('whoHTML()').matchAll(/data-wk="([^"]*)"/g)].map(m => m[1]).join() === CL.join());
    ok('見出しに学年が出る・書きかけの ${ } が画面に出ない', w.run('whoHTML()').includes(`<h3>組(${G}年)</h3>`) && !/\$\{|undefined/.test(w.run('whoHTML()') + w.run('submitHTML()')));
    ok('番号のボタンは 1〜40', [...w.run('whoHTML()').matchAll(/data-wn="([^"]*)"/g)].map(m => m[1]).join() === Array.from({ length: 40 }, (_, i) => i + 1).join());
    click(w, { wk: c0 }); click(w, { wn: '15' });
    ok(`組と番号を選ぶと「${T(15)} に決める」`, w.run('whoHTML()').includes(T(15) + ' に決める') && !/data-who="ask" disabled/.test(w.run('whoHTML()')));
    click(w, { who: 'ask' });
    ok(`「${T(15)} でよいですか？」と確認する(まだ保存しない)`, w.run('whoHTML()').includes(`<b>${T(15)}</b> でよいですか？`) && !('who' in JSON.parse(ws[K.storage])));
    click(w, { who: 'no' }); click(w, { wn: '14' }); click(w, { wn: '15' });
    ok('「選び直す」で何度選び直しても、決める前は保存も変更の記録もしない', !('who' in JSON.parse(ws[K.storage])));
    click(w, { who: 'ask' });
    click(w, { who: 'yes' });
    let who = JSON.parse(ws[K.storage]).who;
    ok('「はい」で保存して、提出用の画面へ', w.run('view') === 'submit' && who.k === c0 && who.n === 15 && who.changes === 0, JSON.stringify(who));
    ok(`提出用の画面に「${T(15)}」・変更の記録はない`, w.run('submitHTML()').includes(`<b>${T(15)}</b>`) && !w.run('submitHTML()').includes('番号の変更'));
    ok('組・番号を足しても、前からの記録(回・スタンプ・途中)は1文字も変わらない', keep());
    w = load(K, { store: ws, date: [2026, 12, 24, 18, 5, 0], ui: true });
    click(w, { go: 'submit' });
    ok('次からは、すぐ提出用の画面が開く', w.run('view') === 'submit');
    ok('同じ組・番号を選び直しても、変更に数えない', w.run(`setWho('${c0}', 15)`) === true && JSON.parse(ws[K.storage]).who.changes === 0);
    click(w, { go: 'who' }); click(w, { wn: '16' }); click(w, { who: 'ask' });
    ok('直すときは「番号の変更」が出ることを知らせる', w.run('whoHTML()').includes(`今は ${T(15)} です。`) && w.run('whoHTML()').includes('「番号の変更」と出ます'));
    click(w, { who: 'yes' });
    ok('直すと「番号の変更 1回(12/24 18:05)」が出る', w.run('submitHTML()').includes(`<b>${T(16)}</b><em>番号の変更 1回(12/24 18:05)</em>`));
    w = load(K, { store: ws, date: [2026, 12, 25, 7, 0, 0], ui: true });
    w.run(`setWho('${c0}', 15)`);
    ok('元の番号に戻しても、変更の記録は消えない(2回)', w.run('submitHTML()').includes(`<b>${T(15)}</b><em>番号の変更 2回(12/25 07:00)</em>`));
    ok('直しても、前からの記録は1文字も変わらない', keep());
    ok('範囲の外は保存しない', ['1', '9', 'A', 'F', 'Z'].concat(K.id === 'suu1' ? ['MA', 'MB'] : ['M']).every(k => w.run(`setWho('${k}', 1)`) === false) && w.run(`setWho('${c0}', 0)`) === false && w.run(`setWho('${c0}', 41)`) === false && JSON.parse(ws[K.storage]).who.changes === 2);
    solve(w, 2, false);
    ok('次の回を完了しても、組・番号と変更の記録が残る', JSON.parse(ws[K.storage]).who.changes === 2 && JSON.parse(ws[K.storage]).stamps.length === 2);
    ok('こわれた who は「未設定」にして止まらない', ['1', '{"k":"<b>"}', 'null', '[]'].every(v => { w.run('P.who = ' + v); return w.run('submitHTML()').includes('組・番号 未設定'); }));
    if (fs.existsSync(path.join(RPG, 'engine.js'))) {
      const rc = vm.createContext({ console });
      vm.runInContext(fs.readFileSync(path.join(RPG, 'engine.js'), 'utf8'), rc);
      const rec = rc.MathRPG.kyuka.parse(K.storage, ws[K.storage]);
      ok('RPG・ペットは、組・番号のある記録も読める(組・番号は読まない)', rec && rec.rounds.join() === '1,2' && !('who' in rec));
    }
    // 9回すべて・期間後の回・途中の回まである前からの記録でも、選ぶ・直すで変わるのは who だけ
    const full = JSON.parse(store[K.storage]);
    delete full.who;
    full.work.cur = { r: 3, cleared: [true, true, false, false, false], t: 2, row: 1, rowT: 2, mustRetry: false };
    const fs0 = { [K.storage]: JSON.stringify(full) };
    const fw = load(K, { store: fs0, date: [2027, 1, 6, 9, 0, 0], ui: true });
    const slist = h => h.slice(h.indexOf('<div class="scal">'), h.indexOf('</ol>'));
    const shown = slist(fw.run('submitHTML()'));
    click(fw, { go: 'submit' }); click(fw, { wk: CL[CL.length - 1] }); click(fw, { wn: '40' }); click(fw, { who: 'ask' }); click(fw, { who: 'yes' });
    fw.run(`setWho('${c0}', 1)`);
    const fo = JSON.parse(fs0[K.storage]), fwho = fo.who; delete fo.who;
    ok(`前からの記録(完了${Object.keys(full.rounds).length}回・スタンプ${full.stamps.length}個・途中の回あり): 選んで直しても、who のほかは1文字も変わらない`, full.stamps.length === 9 && Object.keys(full.rounds).length === 10 && fwho.changes === 1 && JSON.stringify(fo) === JSON.stringify(full));
    ok('提出用の画面のスタンプと完了日時の表示も、選ぶ前と同じ', slist(fw.run('submitHTML()')) === shown);
    // 確認モード: 組・番号も別の保存名。提出用の画面の全体に「確認モード」を重ねる
    const before = ws[K.storage];
    const tw = load(K, { store: ws, date: [2026, 12, 23, 9, 0, 0], search: '?test=1', ui: true });
    ok('確認モード: 本番の組・番号は読まない', tw.run('whoOf()') === null);
    tw.run(`setWho('${CL[1]}', 3)`);
    ok('確認モード: 組・番号を選んでも、本番の記録は1文字も変わらない', ws[K.storage] === before && JSON.parse(ws[K.storage + '_test']).who.k === CL[1]);
    ok('確認モード: 提出用の画面の全体に「確認モード」を重ねる', (tw.run('submitHTML()').match(/<span>確認モード<\/span>/g) || []).length === 6);
    ok('本番: 「確認モード」の文字は出ない', !/wmark|確認モード/.test(load(K, { store: ws, date: [2026, 12, 25] }).run('submitHTML()')));
  }

  /* ---- 8. わすれないように する(はじめの画面のコーナー) ---- */
  group(`${name}: わすれないように する`);
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';   // iPad(Mac と同じ名乗り。指でさわる画面)
  const PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
  const TABLET_PC_VIEW = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.4402.56';   // Android タブレットの Edge(パソコン用の表示。先生の試作の結果)
  // コーナーの部分だけ(いちばん上なら見出し <header> の前まで、下なら「提出用の画面」ボタンの前まで)
  const corner = h => {
    const i = h.indexOf('<details class="remind');   // いちばん上は class="remind first"
    if (i < 0) return '';
    const ends = ['<header>', '<button class="action" data-go="submit">'].map(s => h.indexOf(s, i)).filter(j => j > i);
    return h.slice(i, Math.min(...ends));
  };
  const ra = (d, o = {}) => load(K, Object.assign({ store: {}, date: d, ua: IPHONE }, o));
  let rh = ra([2026, 12, 20, 9, 0, 0]).run('homeHTML()');
  // 出す場所: まだ1回も完了していない → いちばん上に開いて、1回以上完了 → 回の一覧と「提出用の画面」ボタンのあいだに閉じて
  const TOP = '<details class="remind first" id="remind" open><summary>⏰ わすれないように する</summary>';
  const BOTTOM = '</ol><details class="remind" id="remind"><summary>⏰ わすれないように する</summary>';
  const placeOf = h => (h.match(/<details class="remind/g) || []).length !== 1 ? 'count' : h.startsWith(TOP) ? 'top' : h.includes(BOTTOM) && /<\/details><button class="action" data-go="submit">/.test(h) ? 'bottom' : 'other';
  ok('12/20(期間の前・1回も完了していない): いちばん上に、開いた状態で出る', placeOf(rh) === 'top');
  ok('1回も完了していない: 回の一覧の下には出さない(1つだけ)', !rh.includes(BOTTOM) && (rh.match(/id="remind"/g) || []).length === 1);
  ok('いちばん上のコーナーは、題名(header)より前', rh.indexOf('id="remind"') < rh.indexOf('<header>'));
  ok('いちばん上に「何時にやるかを自分で決めて、自分のスマホに設定しよう」', rh.includes('<summary>⏰ わすれないように する</summary><div id="remindBody"><p class="rlead">何時にやるかを自分で決めて、自分のスマホに設定しよう</p>'));
  ok('「かんたん」のタブ・「カレンダーに入れる」・「Googleカレンダーに追加」は出さない', !/かんたん|カレンダーに入れる|Googleカレンダーに追加|data-rtab/.test(rh));
  ok('時刻のボタンは 7:00・17:00・20:00・21:00 の4つと「ほかの時刻」', ['7:00', '17:00', '20:00', '21:00'].every(t => rh.includes(`data-rt="${t}"`)) &&
    (rh.match(/data-rt=/g) || []).length === 4 && rh.includes('ほかの時刻 <input type="time" id="remindOther"'));
  ok('はじめは時刻を選んでいない・「まず、やる時刻を選ぼう」', !/data-rt="[^"]+" class="on"/.test(rh) && rh.includes('⬆ まず、やる時刻を選ぼう'));
  ok('期間の中(12/23)・1回も完了していない: いちばん上に開いて出る', placeOf(ra([2026, 12, 23, 9, 0, 0]).run('homeHTML()')) === 'top');
  ok('期間の最後の日(1/7 23:00)・1回も完了していない: いちばん上に開いて出る', placeOf(ra([2027, 1, 7, 23, 0, 0]).run('homeHTML()')) === 'top');
  ok('期間のあと(1/8)は出さない(1回も完了していなくても)', !ra([2027, 1, 8, 0, 0, 0]).run('homeHTML()').includes('remind'));
  {
    // 記録を読むだけ: 第1回の途中(まだ完了していない)→ 上、第1回を完了 → 下、第2回の途中 → 下
    const ps = {};
    const a1 = load(K, { store: ps, date: [2026, 12, 21, 9, 0, 0], ua: IPHONE });
    a1.run('beginRound(1)'); a1.json(`answer(${JSON.stringify(correctInput(a1))})`); a1.run('nextQuestion()');
    let snapP = JSON.stringify(ps);
    ok('第1回の途中(まだ1回も完了していない): いちばん上に開いて出る', placeOf(a1.run('homeHTML()')) === 'top');
    ok('場所を決めても、課題の記録は1文字も変わらない(途中の記録)', JSON.stringify(ps) === snapP);
    solve(a1, 1, false);
    snapP = JSON.stringify(ps);
    const h1 = a1.run('homeHTML()');
    ok('第1回を完了したあと: 回の一覧と「提出用の画面」ボタンのあいだに、閉じた見出しで出る', placeOf(h1) === 'bottom' && !/<details class="remind[^>]*\sopen/.test(h1));
    ok('第1回を完了したあと: いちばん上には出さない', !h1.startsWith('<details') && h1.indexOf('id="remind"') > h1.indexOf('<header>'));
    ok('次の日(12/22)も下に閉じて出る', placeOf(load(K, { store: ps, date: [2026, 12, 22, 9, 0, 0], ua: IPHONE }).run('homeHTML()')) === 'bottom');
    ok('場所を決めても、課題の記録は1文字も変わらない(完了した記録)', JSON.stringify(ps) === snapP);
    ok('1回完了したあとも、期間のあと(1/8)は出さない', !load(K, { store: ps, date: [2027, 1, 8, 9, 0, 0] }).run('homeHTML()').includes('remind'));
    // 確認モード: 帯(先生用)のすぐ下。1回完了したら下
    const ta = load(K, { store: {}, date: [2026, 12, 14, 9, 0, 0], search: '?test=1&day=2026-12-23', ua: IPHONE });
    const th = ta.run('homeHTML()');
    ok('確認モード・1回も完了していない: 先生用の帯のすぐ下に開いて出る', th.startsWith('<div class="testbar">') && th.indexOf('</div>' + TOP) > 0 && th.indexOf('id="remind"') < th.indexOf('<header>'));
    solve(ta, 1, false);
    ok('確認モード・1回完了: 下に閉じて出る', ta.run('homeHTML()').includes(BOTTOM));
  }
  ok('提出用の画面・完了の画面には出さない', !/remind|わすれないように/.test(sp.run('submitHTML()') + sp.run(`finishHTML(${JSON.stringify(res)})`)));

  // 始まり・終わり・日数の決め方
  const rplan = (d, t, s) => ra(d, s ? { search: s } : {}).json(`remindPlan(${JSON.stringify(t)})`);
  let rp = rplan([2026, 12, 20, 9, 0, 0], '20:00');
  ok('12/20 に 20:00 → 始まり 12/21・終わり 1/7・18日', rp.start === '2026-12-21' && rp.end === '2027-01-07' && rp.count === 18, JSON.stringify(rp));
  rp = rplan([2026, 12, 21, 6, 0, 0], '7:00');
  ok('12/21 6:00 に 7:00 → 12/21 から', rp.start === '2026-12-21' && rp.count === 18, JSON.stringify(rp));
  rp = rplan([2026, 12, 25, 19, 59, 0], '20:00');
  ok('12/25 19:59 に 20:00 → 今日から', rp.start === '2026-12-25' && rp.count === 14, JSON.stringify(rp));
  rp = rplan([2026, 12, 25, 20, 0, 0], '20:00');
  ok('12/25 20:00 に 20:00(時刻になった)→ 明日から', rp.start === '2026-12-26' && rp.count === 13, JSON.stringify(rp));
  rp = rplan([2026, 12, 31, 22, 0, 0], '21:00');
  ok('12/31 22:00 に 21:00 → 1/1 から(年をまたぐ)', rp.start === '2027-01-01' && rp.count === 7, JSON.stringify(rp));
  rp = rplan([2027, 1, 7, 20, 0, 0], '21:00');
  ok('1/7 20:00 に 21:00 → 1/7 の1日', rp.start === '2027-01-07' && rp.count === 1, JSON.stringify(rp));
  rp = rplan([2027, 1, 7, 21, 30, 0], '21:00');
  ok('1/7 21:30 に 21:00 → 知らせる日がない', rp.over === true, JSON.stringify(rp));
  rp = rplan([2026, 12, 14, 9, 0, 0], '20:00', '?test=1&day=2026-12-30');
  ok('確認モード: ?day= の日付で決める', rp.start === '2026-12-30', JSON.stringify(rp));
  ok('時刻でないものは選んでいない扱い', rplan([2026, 12, 20], '') === null && rplan([2026, 12, 20], 'abc') === null);

  // 大きな表示と手順
  const ra1 = ra([2026, 12, 20, 9, 0, 0]);
  ra1.run("RM.time = '20:00'");
  rh = ra1.run('homeHTML()');
  ok('20:00 を選ぶ: そのボタンだけ選ばれた形', rh.includes('data-rt="20:00" class="on"') && (rh.match(/data-rt="[^"]+" class="on"/g) || []).length === 1);
  ok('20:00 を選ぶ: 時刻と日付を大きく出す', rh.includes('<div class="rbig"><span>あなたの時刻</span> <b>20:00</b><br>始まり 12/21(月) ／ 終わり 1/7(木)</div>'));
  ok('20:00 を選ぶ: 手順に時刻と日付が入る', corner(rh).includes('時刻を <b>20:00</b> にする') && corner(rh).includes('<b>12/21</b>') && corner(rh).includes('<b>1/7</b>') && !corner(rh).includes('決めた時刻'));
  ra1.run("RM.time = '6:45'");
  rh = ra1.run('homeHTML()');
  ok('ほかの時刻(6:45): 入力欄に 06:45、時刻のボタンはどれも選ばれていない', rh.includes('value="06:45" class="on"') && !/data-rt="[^"]+" class="on"/.test(rh) && rh.includes('<b>6:45</b>'));
  ok('時刻を選ぶ前の手順は「決めた時刻」・始まりは 12/21', ra1.run('remindStepsHTML("ios", null)').includes('時刻を <b>決めた時刻</b> にする') && ra1.run('remindStepsHTML("and", null)').includes('<b>12/21</b>'));
  const ra2 = ra([2027, 1, 7, 21, 30, 0]);
  ra2.run("RM.time = '21:00'");
  ok('1/7 の時刻のあと: 「今日が最後の日」と出す', ra2.run('homeHTML()').includes('今日(1/7)が最後の日です。今日のうちに解こう'));

  // iPhone・Android の手順(開いた端末に合うほうを先に開く。切りかえられる)
  const osOf = ua => { const x = ra([2026, 12, 20, 9, 0, 0], { ua }); x.run("RM.time = '21:00'"); return [x.run('RM.os'), x.run('homeHTML()')]; };
  let [ros, rhh] = osOf(IPHONE);
  ok('iPhone で開くと iPhone の手順を先に出す', ros === 'ios' && rhh.includes('data-ros="ios" class="on"') && rhh.includes('id="remind-ios"') && !rhh.includes('id="remind-and"'));
  ok('iPhone: 時刻入りでは開けないことの案内', rhh.includes('iPhone では、時刻が入った状態でアラームやカレンダーを開くことはできません。'));
  ok('iPhone の手順: 時計のアラーム・リマインダー・カレンダー', ['⏰ 時計のアラーム', '✅ リマインダー', '📅 カレンダーの予定'].every(s => rhh.includes(`<summary>${s}</summary>`)));
  ok('iPhone の手順: 3つとも終わりの日(1/7)が入る', (corner(rhh).match(/<b>1\/7<\/b>/g) || []).length >= 3);
  ok('iPhone で開いても Android に切りかえるボタンがある', rhh.includes('<button type="button" data-ros="and">Android</button>'));
  [ros, rhh] = osOf(ANDROID);
  ok('Android で開くと Android の手順を先に出す', ros === 'and' && rhh.includes('data-ros="and" class="on"') && rhh.includes('id="remind-and"') && !rhh.includes('id="remind-ios"'));
  ok('Android の手順: 時計のアラーム・Googleタスク・Googleカレンダー', ['⏰ 時計のアラーム', '✅ Googleタスク', '📅 Googleカレンダーの予定'].every(s => rhh.includes(`<summary>${s}</summary>`)));
  ok('Android の手順: 3つとも終わりの日(1/7)が入る', (corner(rhh).match(/<b>1\/7<\/b>/g) || []).length >= 3);
  ok('Android で開いても iPhone に切りかえるボタンがある', rhh.includes('<button type="button" data-ros="ios">iPhone</button>'));
  ok('Android の手順: 時刻入りの画面を開くボタンはない(手順だけ)', !/<a[\s>]/.test(corner(rhh)) && !rhh.includes('rtip'));
  // iPad はタッチできる Mac の名乗り → iPhone。判定が「PC など」(PC・パソコン用の表示のタブレット・名乗りなし)は、はじめに選んでもらう
  ok('iPad(Mac と同じ名乗り・指でさわる画面)は iPhone の手順を先に出す', load(K, { store: {}, date: [2026, 12, 20], ua: IPAD, touch: 5 }).run('RM.os') === 'ios');
  [PC, TABLET_PC_VIEW, IPAD, ''].forEach(ua => {
    const x = ra([2026, 12, 20, 9, 0, 0], { ua }); x.run("RM.time = '21:00'");
    const hh = x.run('homeHTML()');
    ok(`「PC など」(${ua.slice(13, 40) || '名乗りなし'}): はじめに「使っているスマホを選ぼう」と iPhone・Android のボタンだけ`, x.run('RM.os') === '' &&
      hh.includes('<div class="ros"><p class="rask">使っているスマホを選ぼう</p><button type="button" data-ros="ios">iPhone</button><button type="button" data-ros="and">Android</button></div>') &&
      !/remind-ios|remind-and|rsteps|data-ros="[^"]+" class="on"/.test(hh));
    ok(`「PC など」(${ua.slice(13, 40) || '名乗りなし'}): 時刻と大きな表示は出る`, hh.includes('data-rt="21:00" class="on"') && hh.includes('<b>21:00</b>'));
    x.run("RM.os = 'and'");
    ok(`「PC など」(${ua.slice(13, 40) || '名乗りなし'}): 選ぶと、その手順が出る(「選ぼう」は消える)`, x.run('homeHTML()').includes('id="remind-and"') && !x.run('homeHTML()').includes('rask'));
  });
  const both = corner(osOf(IPHONE)[1]) + corner(osOf(ANDROID)[1]);
  ok('コーナーに Safari と書かない', !/Safari/.test(both));
  // 名前の入力欄がないことは「入力欄は時刻だけ」で確かめる(Android の手順の「名前(ラベル)」はアラームの名前)
  ok('コーナーにリンク・URL・ダウンロード・名前の入力欄がない(入力欄は時刻だけ)', !/<a[\s>]|href|https?:|download|<textarea|<select|<form/.test(both) && (both.match(/<input/g) || []).length === 2 && (both.match(/<input type="time"/g) || []).length === 2);
  // ダウンロード・外への通信・アプリを開く仕組み(試作ページで試したもの)は kadai.js に入れない
  const kjs = read('common/kadai.js');
  ok('外への通信がない(kadai.js に通信の命令がない)', !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts|new Image/.test(kjs));
  ok('ファイルのダウンロードがない(kadai.js に Blob・ダウンロード・.ics がない)', !/Blob|createObjectURL|download|text\/calendar|\.ics|BEGIN:VCALENDAR|data:text/.test(kjs));
  ok('カレンダー・アラームのアプリを開く仕組みがない(Googleカレンダーのリンク・intent・calshow など)', !/calendar\.google|intent:|calshow|x-apple|clock-alarm|SET_ALARM|navigator\.share|window\.open|location\.(href|assign|replace)\s*[=(]/.test(kjs));

  // 10回すべて完了したら出さない(確認モードの期間の中の日で解く)
  const rta = load(K, { store: {}, date: [2026, 12, 14, 9, 0, 0], search: '?test=1&day=2026-12-26' });
  for (let n = 1; n <= 9; n++) solve(rta, n, false);
  ok('9回完了: まだ出る(下に閉じて)', placeOf(rta.run('homeHTML()')) === 'bottom');
  solve(rta, 10, false);
  ok('10回すべて完了: 出さない', !rta.run('homeHTML()').includes('id="remind"'));

  // 画面で選ぶ(コーナーの中だけを作り直す)。選んでも課題の記録は書かない
  const rs2 = {};
  let rfine = true;
  try {
    const w = load(K, { store: rs2, date: [2026, 12, 23, 9, 0, 0], ui: true, ua: ANDROID });
    w.run("show('home'); onClick({ target: { closest: () => ({ dataset: { rt: '21:00' } }) } });");
    ok('画面: 時刻のボタンで選べる', w.run('RM.time') === '21:00');
    w.run("onClick({ target: { closest: () => ({ dataset: { ros: 'ios' } }) } });");
    ok('画面: iPhone・Android を切りかえられる', w.run('RM.os') === 'ios');
    w.run("onChange({ target: { id: 'remindOther', value: '07:05' } });");
    ok('画面: ほかの時刻(07:05 → 7:05)', w.run('RM.time') === '7:05');
    w.run("onChange({ target: { id: 'remindOther', value: '' } });");
    ok('画面: ほかの時刻を消しても、前の時刻のまま', w.run('RM.time') === '7:05');
  } catch (e) { rfine = false; console.log(e); }
  ok('画面: コーナーを使っても止まらない', rfine);
  ok('時刻を選んでも、課題の記録を書かない(時刻は保存しない)', Object.keys(rs2).length === 0, Object.keys(rs2).join());
  // 記録がある生徒でも、コーナーを使って記録が1文字も変わらない
  const rs3 = {};
  solve(load(K, { store: rs3, date: [2026, 12, 21, 9, 0, 0] }), 1, false);
  const rsnap = JSON.stringify(rs3);
  try {
    const w = load(K, { store: rs3, date: [2026, 12, 22, 9, 0, 0], ui: true, ua: PC });
    w.run("show('home'); onClick({ target: { closest: () => ({ dataset: { rt: '20:00' } }) } }); onClick({ target: { closest: () => ({ dataset: { ros: 'and' } }) } }); onChange({ target: { id: 'remindOther', value: '21:30' } }); homeHTML();");
  } catch (e) { console.log(e); }
  ok('記録のある生徒: コーナーを使っても、課題の記録は1文字も変わらない(保存名もふえない)', JSON.stringify(rs3) === rsnap && Object.keys(rs3).join() === K.storage);
}

/* ============================================================
 * すうがくRPG・すうがくペット(math-rpg)が読む記録
 *   math-rpg の読み取り(engine.js の MathRPG.kyuka.read。RPG・ペット共通)に、3科目の本番と確認モード(_test)・
 *   取っておき(_broken)の記録を渡して、本番だけを読み、記録を1文字も変えないことを確かめる。math-rpg は読むだけ。
 * ============================================================ */
group('すうがくRPG・すうがくペットが読む記録');
if (!fs.existsSync(path.join(RPG, 'engine.js'))) ok('math-rpg のフォルダがある(隣のフォルダ)', false, RPG);
else {
  const rctx = vm.createContext({ console });
  vm.runInContext(fs.readFileSync(path.join(RPG, 'engine.js'), 'utf8'), rctx, { filename: 'math-rpg/engine.js' });
  const kyuka = rctx.MathRPG && rctx.MathRPG.kyuka;
  ok('math-rpg の読み取り(MathRPG.kyuka.read)が見つかる', !!(kyuka && kyuka.read));
  if (kyuka && kyuka.read) {
    // 3科目とも、本番は第1回だけ(12/21)、確認モードは10回すべて完了した記録を作る(アプリで解いて作る)
    const st = {};
    KADAIS.forEach(K => {
      const a = load(K, { store: st, date: [2026, 12, 21, 9, 0, 0] });
      a.run('beginRound(1)');
      for (let g = 0; g < 10 && !a.json(`(() => { answer(${JSON.stringify(a.json(`(q => q.m === 'f' ? { num: q.f[0][0], den: q.f[0][1] } : { answer: q.a[0] })(current().q)`))}); return nextQuestion(); })()`); g++);
      const t = load(K, { store: st, date: [2026, 12, 14, 9, 0, 0], search: '?test=1&day=2026-12-25' });
      for (let n = 1; n <= 10; n++) {
        t.run(`beginRound(${n})`);
        for (let g = 0; g < 10 && !t.json(`(() => { answer(${JSON.stringify(t.json(`(q => q.m === 'f' ? { num: q.f[0][0], den: q.f[0][1] } : { answer: q.a[0] })(current().q)`))}); return nextQuestion(); })()`); g++);
      }
      st[K.storage + '_broken'] = '{こわれた';
    });
    ok('見本の記録: 本番は 1/10、確認モードは 10/10', KADAIS.every(K => Object.keys(JSON.parse(st[K.storage]).rounds).length === 1 && Object.keys(JSON.parse(st[K.storage + '_test']).rounds).length === 10));
    // ブラウザの保存場所と同じ形(length・key・getItem)。書きこみ・削除があれば数える
    let writes = 0;
    const keys = Object.keys(st), snap = JSON.stringify(st);
    const storage = { get length() { return keys.length; }, key: i => keys[i], getItem: k => k in st ? st[k] : null,
      setItem: () => { writes++; }, removeItem: () => { writes++; }, clear: () => { writes++; } };
    const recs = JSON.parse(JSON.stringify(kyuka.read(storage)));
    ok('RPG・ペットは、3科目の本番の記録だけを読む(_test・_broken は読まない)', recs.map(r => r.key).sort().join() === KADAIS.map(K => K.storage).sort().join(), recs.map(r => r.key).join());
    ok('RPG・ペットが数える回は、本番の第1回だけ(確認モードの10回は届かない)', recs.every(r => r.rounds.join() === '1' && r.total === 10 && r.kadai === '2026fuyu' && r.season === 'fuyu'));
    ok('科目ごとに読める(数学Ⅱのコースは数学Ⅱの課題だけ)', KADAIS.every(K => { const x = kyuka.read(storage, K.id); return x.length === 1 && x[0].key === K.storage; }));
    ok('RPG・ペットは課題の記録を書きかえない(書きこみ 0回、中身も同じ)', writes === 0 && JSON.stringify(st) === snap);
    ok('確認モードの保存名は、RPG・ペットが読む名前の形に合わない', KADAIS.every(K => kyuka.RE.test(K.storage) && !kyuka.RE.test(K.storage + '_test')));
  }
}

/* ============================================================
 * 結果
 * ============================================================ */
let pass = 0, fail = 0;
console.log('');
for (const [name, g] of Object.entries(groups)) {
  pass += g.pass; fail += g.fail;
  console.log(`${g.fail ? '✗' : '✓'} ${name}: ${g.pass} 件成功${g.fail ? `、${g.fail} 件失敗` : ''}`);
  g.msgs.forEach(m => console.log('    ' + m));
}
console.log('');
console.log(fail ? `失敗: ${fail} 件(成功 ${pass} 件)` : `すべて成功(${pass} 件)`);
process.exit(fail ? 1 : 0);
