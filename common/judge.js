// 長期休業課題: 判定と式の表示(すべての課題に共通)
// ↓ の「5.」「6.」は、毎日3分数学(daily-math)の core/drill.js から、1文字も変えずに写したもの(2026-12-12)。
// 判定・表示を毎日3分数学とそろえるため。**このファイルの 5.・6. は書きかえない。**
// daily-math と同じであることは tests/run.js が確かめる(daily-math の core/drill.js と文字どおり同じか)。
// 写した関数が使う科目の設定。課題は図形の科目ではない(大文字を点の名前にしない)。解説は「文」と「式」に分けて表示する
const SUBJECT = { pointNames: false, explainAsFormula: false };

/* ============================================================
 * 5. 答えの比べ方(判定)
 *    canon(): 式の項と因子の並び順をそろえた形に直す。かっこは意味が変わらないときだけ外す。
 * ============================================================ */
// s[i] の「(」に対応する「)」の位置
function close(s, i) {
  let d = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '(') d++;
    else if (s[j] === ')' && --d === 0) return j;
  }
  return s.length;
}
// かっこを外してよい、1つのかたまりか
function atomic(x) {
  return /^([αβθπ]|\d+|√[^()+\-\/²]?\d*)$/.test(x);
}
// sin・cos・tan のあとの角
function arg(s, i) {
  if (s[i] === '(') {
    const e = close(s, i), x = sum(s.slice(i + 1, e));
    return [atomic(x) ? x : '(' + x + ')', e + 1];
  }
  return [s[i] || '', i + 1];
}
// 数の読み方: 2.5 のような小数は、1つの数として読む
const NUMBER = /^\d+(?:\.\d+)?/;
// 積(かけ算でつながった部分)を因子に分け、並べかえてそろえる
function prod(s) {
  const f = [];
  let i = 0, m;
  while (i < s.length) {
    const r = s.slice(i);
    if (m = NUMBER.exec(r)) { f.push(m[0]); i += m[0].length; }
    else if (m = /^√(\d+|[^()+\-\/²])?/.exec(r)) { f.push(m[0]); i += m[0].length; }
    else if (m = /^(sin|cos|tan)(²?)/.exec(r)) {
      i += m[0].length;
      const [a, j] = arg(s, i);
      f.push(m[0] + a);
      i = j;
    }
    else if (s[i] === '(') {
      const e = close(s, i), x = sum(s.slice(i + 1, e));
      i = e + 1;
      if (s[i] === '²') {
        i++;
        const g = /^(sin|cos|tan)([αβθπ])$/.exec(x);
        f.push(g ? g[1] + '²' + g[2] : '(' + x + ')²');
      } else f.push(atomic(x) ? x : '(' + x + ')');
    }
    else if (s[i] === '^' && s[i + 1] === '{') {
      let d = 0, j = i + 1;
      for (; j < s.length; j++) {
        if (s[j] === '{') d++;
        else if (s[j] === '}' && --d === 0) break;
      }
      const e = s.slice(i + 2, j);
      i = j + 1;
      if (f.length) f[f.length - 1] += '^{' + e + '}';
      else f.push('^{' + e + '}');
    }
    else if (s[i] === '²' && f.length) { f[f.length - 1] += '^{2}'; i++; }
    else { f.push(s[i]); i++; }
  }
  return f.sort().join('·');
}
// 式を項に分ける([符号, 項] の一覧)
function terms(s) {
  const o = [];
  let d = 0, c = '', g = '+';
  for (const h of s) {
    if (h === '(' || h === '{') d++;
    if (h === ')' || h === '}') d--;
    if (!d && (h === '+' || h === '-')) {
      if (c) o.push([g, c]);
      g = h;
      c = '';
    } else c += h;
  }
  if (c) o.push([g, c]);
  return o;
}
// 1つの項(分数なら 分子/分母)
function term(t) {
  let d = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c === '(' || c === '{') d++;
    else if (c === ')' || c === '}') d--;
    else if (c === '/' && !d) return prod(t.slice(0, i)) + '/' + prod(t.slice(i + 1));
  }
  return prod(t);
}
function sum(s) {
  return terms(s).map(([g, t]) => g + term(t)).sort().join('').replace(/^\+/, '');
}
function canon(v) {
  return sum((v || '').toLowerCase().replace(/\s/g, '')
    .replace(/[＋+]/g, '+').replace(/[−–—-]/g, '-').replace(/\^2/g, '²')
    .replace(/(\d+)\/(\d+)π/g, (_, n, d) => (n === '1' ? 'π' : n + 'π') + '/' + d));
}
// 「x＝2」のように、付けても付けなくても正解にできる文字。外してよいのは、その文字の値を聞いている問題だけ
const VARS = ['x', 'd', 'r', 'θ'];
// 問題ごとに、「°」と「x＝」などを外して比べてよいかを決める(先生と決めた)
//   °  : 答えが角度の問題だけ(正解の表示に ° が付く、または指示に「° は入力しなくてよい」がある)
//   x＝ : その文字の値を聞いている問題だけ
//         (正解に「x＝」などが含まれる / 「x の値」「x を求め」「x 座標」「を d とします」「r のとりうる」などのことばがある /
//          その文字を含む方程式・不等式を「解きなさい」)
function looseOf(q) {
  const text = (q.q || '') + '|' + (q.i || '');
  const deg = /°/.test(q.x || '') || /°\s*は入力しなくてよい/.test(q.i || '');
  const asks = v => (q.a || []).some(a => a.includes(v + '＝')) ||
    new RegExp(`${v} ?(の値|を求め|座標|のとりうる)|を ?${v} ?とします|，${v}( |$)`).test(text) ||
    (/解きなさい/.test(q.i || '') && (q.q || '').includes(v));
  return { deg, vars: VARS.filter(asks) };
}
// 答えの比較(3科目共通): 「，」区切りの順序、不等式の向き(x＞3 と 3＜x)を問わない。
// loose(looseOf の結果)があれば、角度の問題は「°」の有無、値を聞いている文字は「x＝」の有無も問わない
function canonAns(v, loose) {
  loose = loose || { deg: false, vars: [] };
  let s = (v || '').replace(/\s/g, '');
  if (loose.deg) s = s.replace(/°/g, '');
  s = s.replace(/＜/g, '<').replace(/＞/g, '>').replace(/≤/g, '≦').replace(/≥/g, '≧').replace(/＝/g, '=').replace(/[，,、]/g, ',');
  const R = /(<|>|≦|≧|=)/;
  const isVar = z => loose.vars.includes(z);
  const part = p => {
    const m = /^(.+)以外のすべての実数$/.exec(p);
    if (m) return canon(m[1]) + '以外のすべての実数';
    if (p === 'すべての実数' || p === '解なし') return p;
    if (!R.test(p)) return canon(p);
    let t = p.split(R);
    if (t.length === 3 && t[1] === '=') {
      if (isVar(t[2]) && !isVar(t[0])) t = [t[2], '=', t[0]];   // 2＝x → x＝2
      if (isVar(t[0])) return canon(t[2]);                      // x＝2 → 2
    }
    // ＞ だけの不等式は、左右を入れかえて ＜ にそろえる
    if (t.some(z => z === '>' || z === '≧') && !t.some(z => z === '<' || z === '≦'))
      t = t.reverse().map(z => z === '>' ? '<' : z === '≧' ? '≦' : z);
    return t.map(z => /^(<|>|≦|≧|=)$/.test(z) ? z : canon(z)).join('');
  };
  return s.split(',').filter(Boolean).map(part).sort().join(',');
}

/* ============================================================
 * 6. 式の表示
 *    式の書き方: ^{…} が上付き、[3]√{…} が3乗根、√{…} が平方根、A/B が縦の分数。
 *    問題文・正解・選択肢・解説は KaTeX(tex() で LaTeX に直して KX() で表示)。入力欄は visual()(HTML)。
 *    KaTeX が読めないときは、どこも visual() の表示になる。
 * ============================================================ */
function visual(v) {
  const it = [];
  // v[j] の開きかっこ o に対応する、閉じかっこ c の位置
  const br = (j, o, c) => {
    let d = 0;
    for (let k = j; k < v.length; k++) {
      if (v[k] === o) d++;
      else if (v[k] === c && --d === 0) return k;
    }
    return v.length;
  };
  const A = /[0-9A-Za-zαβθπ.°²]/;   // 分数の分子・分母になれる文字
  let i = 0;
  while (i < v.length) {
    const c = v[i];
    if (c === '^' && v[i + 1] === '{') {                       // 上付き
      const e = br(i + 1, '{', '}'), h = `<sup>${visual(v.slice(i + 2, e)) || '□'}</sup>`;
      i = e + 1;
      if (it.length && it[it.length - 1].a) it[it.length - 1].h += h;
      else it.push({ h, a: true });
    } else if (c === '[' && v[i + 2] === ']' && v[i + 3] === '√') {   // [3]√ の 3
      it.push({ h: `<sup class="idx">${v[i + 1]}</sup>`, a: true });
      i += 3;
    } else if (c === '_' && v[i + 1] === '{') {                   // 下付き(数学II 微分法と積分法の ∫_{a}^{b}・lim_{h→0})
      const e = br(i + 1, '{', '}'), h = `<sub>${visual(v.slice(i + 2, e))}</sub>`;
      i = e + 1;
      if (it.length) it[it.length - 1].h += h;
      else it.push({ h, a: false });
    } else if (c === '√') {                                    // 根号
      i++;
      let r = '';
      if (v[i] === '{') {
        const e = br(i, '{', '}');
        r = visual(v.slice(i + 1, e));
        i = e + 1;
      } else if (i < v.length && /[0-9]/.test(v[i])) {
        while (i < v.length && /[0-9]/.test(v[i])) r += v[i++];
      } else if (i < v.length && /[αβθπa-z]/i.test(v[i])) {
        r = v[i++];
      }
      it.push({ h: `<span class="vroot"><span class="rad">${r || '□'}</span></span>`, a: true });
    } else if (c === '(') {                                    // かっこ(中に分数があれば大きいかっこ)
      const e = br(i, '(', ')'), g = visual(v.slice(i + 1, e)), big = /class="fr"|§/.test(g);
      it.push({
        h: big ? `<span class="pg"><span class="pp">(</span>${g}${e < v.length ? '<span class="pp">)</span>' : ''}</span>` : `(${g}${e < v.length ? ')' : ''}`,
        a: true, g
      });
      i = e + 1;
    } else if (c === '§') {                                    // 合成の入力欄の中の分数の目印(§0, §1 …)
      let j = i + 1;
      while (j < v.length && /[0-9]/.test(v[j])) j++;
      it.push({ h: v.slice(i, j), a: true });
      i = j;
    } else if (c === '/') {
      it.push({ s: true });
      i++;
    } else {
      it.push({ h: c, a: A.test(c) });
      i++;
    }
  }
  // 「/」の前後のかたまりを、縦の分数にまとめる
  const out = [], op = a => a.length === 1 && a[0].g !== undefined ? a[0].g : a.map(z => z.h).join('');
  for (let k = 0; k < it.length; k++) {
    const x = it[k];
    if (!x.s) { out.push(x); continue; }
    const n = [];
    while (out.length && out[out.length - 1].a) n.unshift(out.pop());
    let m = k + 1;
    const d = [];
    while (m < it.length && it[m].a) d.push(it[m++]);
    if (!n.length || !d.length) { out.push(...n, { h: '/', a: false }); continue; }
    out.push({ h: `<span class="fr"><span class="fn">${op(n)}</span><span class="fd">${op(d)}</span></span>`, a: true });
    k = m - 1;
  }
  return out.map(z => z.h).join('');
}
// visual() と同じ書き方を LaTeX に直す
function tex(v) {
  const it = [];
  const br = (j, o, c) => {
    let d = 0;
    for (let k = j; k < v.length; k++) {
      if (v[k] === o) d++;
      else if (v[k] === c && --d === 0) return k;
    }
    return v.length;
  };
  // 1文字で1つのかたまりになる記号(ギリシャ文字、∠ △ など)
  // 全角の Ｒ は、量の記号の R(円の半径など)。数学Aでは半角の大文字が点の名前(立体)になるので、解説で量の R を書くときに使う
  const G = { α: '\\alpha ', β: '\\beta ', θ: '\\theta ', π: '\\pi ', '∠': '\\angle ', '△': '\\triangle ', 'ℓ': '\\ell ', '□': '\\square ', 'Ｒ': 'R' };
  // 演算・関係の記号。不等号は教科書の形(≦ ≧)にする
  const O = {
    '＝': '=', '=': '=', '＋': '+', '+': '+', '−': '-', '-': '-', '×': '\\times ', '÷': '\\div ', '±': '\\pm ', '·': '\\cdot ', '⋅': '\\cdot ',
    '＜': '<', '＞': '>', '≤': '\\leqq ', '≦': '\\leqq ', '≥': '\\geqq ', '≧': '\\geqq ',
    '∽': '\\backsim ', '∥': '\\parallel ', '⊥': '\\perp ', '：': ':', ',': ',\\ ',
    '→': '\\to ', '≠': '\\neq '   // 数学II 微分法と積分法(lim_{h→0}、h≠0)
  };
  const SUB = { '₀': 0, '₁': 1, '₂': 2, '₃': 3, '₄': 4, '₅': 5, '₆': 6, '₇': 7, '₈': 8, '₉': 9 };   // 下付きの数字(Q₁ など)
  const BAR = '̄̅';                                                                       // 文字の上の横線(x̄ など)
  const isT = c => c && /[^\x00-\x7f]/.test(c) && !G[c] && !O[c] && !(c in SUB) && !('²°√′⌒∫' + BAR).includes(c);   // 日本語などの文字
  // 直前のかたまりに上付きを付ける(∫・lim・[F(x)] は、下付き・上付きを付けられるかたまり sb。数学II 微分法と積分法)
  const up = h => {
    const L = it[it.length - 1];
    if (L && (L.a || L.sb)) { L.t += h; delete L.g; }
    else it.push({ t: '{}' + h, a: true });
  };
  let i = 0, idx = '', m;
  while (i < v.length) {
    const c = v[i];
    if (c === '^' && v[i + 1] === '{') {
      const e = br(i + 1, '{', '}');
      up(`^{${tex(v.slice(i + 2, e))}}`);
      i = e + 1;
    }
    else if (c === '²') { up('^{2}'); i++; }
    else if (c === '°') { up('^{\\circ}'); i++; }
    else if (c === '[' && v[i + 2] === ']' && v[i + 3] === '√') { idx = v[i + 1]; i += 3; }
    // ---- 数学II 微分法と積分法: ∫_{a}^{b}、lim_{h→0}、[F(x)]_{a}^{b}(下付き _{…} のある書き方だけ。ほかの問題の表示は変わらない) ----
    else if (c === '_' && v[i + 1] === '{') {                            // 下付き(∫ の下端、lim の h→0、[ ] の下端)
      const e = br(i + 1, '{', '}');
      up(`_{${tex(v.slice(i + 2, e))}}`);
      i = e + 1;
    }
    else if (c === '∫') { it.push({ t: '\\int ', sb: true }); i++; }
    else if (v.startsWith('lim_{', i)) { it.push({ t: '\\lim ', sb: true }); i += 3; }
    else if (c === '[' && v[br(i, '[', ']') + 1] === '_') {               // [F(x)]_{a}^{b}
      const e = br(i, '[', ']');
      it.push({ t: `\\left[${tex(v.slice(i + 1, e))}\\right]`, sb: true });
      i = e + 1;
    }
    else if (c === '√') {
      i++;
      let r = '';
      if (v[i] === '{') {
        const e = br(i, '{', '}');
        r = tex(v.slice(i + 1, e));
        i = e + 1;
      } else if (m = /^(\d+|[αβθπa-z])/i.exec(v.slice(i))) {
        r = tex(m[0]);
        i += m[0].length;
      }
      it.push({ t: `\\sqrt${idx ? '[' + idx + ']' : ''}{${r}}`, a: true });
      idx = '';
    }
    else if (m = /^(sin|cos|tan)/.exec(v.slice(i))) { it.push({ t: '\\' + m[1] + ' ', a: true }); i += 3; }
    else if (c === '(') {
      const e = br(i, '(', ')'), g = tex(v.slice(i + 1, e));
      it.push({ t: /\\frac/.test(g) ? `\\left(${g}\\right)` : `(${g})`, a: true, g });
      i = e + 1;
    }
    else if (c === '/') { it.push({ s: true }); i++; }
    else if (G[c]) { it.push({ t: G[c], a: true }); i++; }
    else if (O[c]) { it.push({ t: O[c] }); i++; }
    else if (c in SUB) { up(`_{${SUB[c]}}`); i++; }                       // Q₁ → Q_{1}
    else if (c === '′') { up("'"); i++; }                                 // O′
    else if (v[i + 1] && BAR.includes(v[i + 1])) { it.push({ t: `\\bar{${c}}`, a: true }); i += 2; }   // x̄(平均)
    else if (c === '⌒' && (m = /^[A-Z]+/.exec(v.slice(i + 1)))) {        // ⌒AB → 弧AB(弧の記号を上に)
      it.push({ t: `\\overset{\\frown}{\\mathrm{${m[0]}}}`, a: true });
      i += 1 + m[0].length;
    }
    else if (m = /^[A-Z]+/.exec(v.slice(i))) {
      // 大文字: 図形の科目(SUBJECT.pointNames)では点・図形の名前なので立体(A、AB、ABC)。
      // ほかの科目では量の記号(判別式 D など)なので斜体。下付きが付く1文字(Q₁)も量の記号なので斜体
      // ただし、ほかの科目でも 2文字以上の大文字(辺 BC、△ABC)と、∠・△ のすぐ後ろの大文字(∠C)は、図形の名前なので立体(数学I の三角比。sin A の A は角の大きさなので斜体)
      const quantity = !SUBJECT.pointNames ? m[0].length === 1 && !(v[i - 1] && '∠△'.includes(v[i - 1])) : (m[0].length === 1 && v[i + 1] in SUB);
      if (quantity) { it.push({ t: c, a: true }); i++; }
      else {
        it.push({ t: `\\mathrm{${m[0]}}`, a: true });
        i += m[0].length;
        // 立方体ABCD−EFGH の「−」は名前のつなぎなので、引き算のような間隔をあけない
        if (/^[−-][A-Z]/.test(v.slice(i))) { it.push({ t: '{-}' }); i++; }
      }
    }
    else if (isT(c) || (c === ' ' && isT(v.slice(i).trimStart()[0]))) {
      let j = i;
      while (j < v.length && (isT(v[j]) || v[j] === ' ')) j++;
      it.push({ t: `\\text{${v.slice(i, j)}}` });
      i = j;
    }
    else if (c === ' ') { i++; }
    else { it.push({ t: c, a: /[0-9A-Za-z.]/.test(c) }); i++; }
  }
  const out = [], op = a => a.length === 1 && a[0].g !== undefined ? a[0].g : a.map(z => z.t).join('');
  for (let k = 0; k < it.length; k++) {
    const x = it[k];
    if (!x.s) { out.push(x); continue; }
    const n = [];
    while (out.length && out[out.length - 1].a) n.unshift(out.pop());
    let j = k + 1;
    const d = [];
    while (j < it.length && it[j].a) d.push(it[j++]);
    if (!n.length || !d.length) { out.push(...n, { t: '/' }); continue; }
    out.push({ t: `\\frac{${op(n)}}{${op(d)}}`, a: true });
    k = j - 1;
  }
  return out.map(z => z.t).join('');
}
// KaTeX で表示する(katex が読めないときは visual() の表示になる)
function KX(v) {
  if (typeof katex !== 'undefined') try { return katex.renderToString('\\displaystyle ' + tex(v), { throwOnError: true }); } catch (e) {}
  return `<span class="math">${visual(v)}</span>`;
}
// 日本語まじりの文字列を、「文」と「式」に分ける。式だけを KaTeX にし、日本語はふつうの文字のまま出す
// (1つの式にまとめると、長い問題文がスマホの画面で折り返せないため)。問題のデータは変えず、表示するときだけ分ける。
//   文: 日本語の文字、「，」などの区切り、空白、日本語を囲むかっこ
//   式: それ以外(数字・英字・記号)
const JP = /[ぁ-んァ-ヶー一-龠々、。，「」・／→]/;
// 数え方のことば(助数詞)。数字のすぐ後ろにこれが続くとき、その数字は「数え方の数字」
// 「2直線」「2辺」も、「2点」と同じ「数+もの」の形なので入れてある(先生と決めた)
const COUNTERS = ['つ', '点', '本', '組', '個', '通り', '回', '次', '番目', '直線', '辺', '乗'];
const COUNTED = new RegExp('^\\d+(?=' + COUNTERS.join('|') + ')');
function parts(v) {
  const out = [];
  const add = (kind, s) => {
    if (!s) return;
    const last = out[out.length - 1];
    if (last && last[0] === kind) last[1] += s; else out.push([kind, s]);
  };
  // 空白は、前後のどちらかが日本語(または端)のときだけ「文」。式の中の空白(sin θ)は式のまま
  const spaceIsText = i => {
    const before = v.slice(0, i).trimEnd().slice(-1), after = v.slice(i).trimStart()[0];
    return !before || !after || JP.test(before) || JP.test(after);
  };
  for (let i = 0; i < v.length; i++) {
    const c = v[i];
    // 数え方の数字(2つ、2点、3本 …)は、式にしないで日本語と同じふつうの文字で出す。量の数字(半径5、x＝2)は式
    // 「第1四分位数」のように「第」のすぐ後ろの数字も、用語の一部なのでふつうの文字
    const count = !/\d/.test(c) || /[\d.]/.test(v[i - 1] || '') ? null : v[i - 1] === '第' ? /^\d+/.exec(v.slice(i)) : COUNTED.exec(v.slice(i));
    if (count) { add('text', count[0]); i += count[0].length - 1; }
    else if (c === '_' && v[i + 1] === '{') {           // 下付き _{h→0} は、→ があっても式のまま(数学II 微分法と積分法)
      let d = 0, e = i + 1;
      for (; e < v.length; e++) { if (v[e] === '{') d++; else if (v[e] === '}' && --d === 0) break; }
      add('math', v.slice(i, e + 1));
      i = e;
    }
    else if (JP.test(c) || (c === ' ' && spaceIsText(i))) add('text', c);
    else if (c === '：' && !(/\d/.test(v[i - 1] || '') && /\d/.test(v[i + 1] || ''))) add('text', c);   // 比(1：2)でない「：」は区切り
    else if (c === '(') {
      const e = close(v, i), inner = v.slice(i + 1, e);
      if (e < v.length && JP.test(inner)) {            // (外接円の中心) のように、日本語を囲むかっこ
        add('text', '(');
        parts(inner).forEach(p => add(p[0], p[1]));
        add('text', ')');
      } else add('math', v.slice(i, e + 1));           // 式のかっこは、中身ごと式にする
      i = e;
    }
    else add('math', c);
  }
  return out;
}
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
// 問題文・正解・選択肢を HTML にする。式だけの文字列は KX() と同じ。KaTeX が読めないときは plain() の表示になる
function mathHTML(v, plain) {
  plain = plain || (s => `<span class="math">${visual(s)}</span>`);
  if (typeof katex === 'undefined') return plain(v);
  const ps = parts(v);
  if (!ps.some(p => p[0] === 'text')) return KX(v);
  try {
    let html = '', open = '';
    ps.forEach(([kind, s], k) => {
      if (kind === 'text') {
        // 式のすぐ前の開きかっこは、式と同じ行に置く(かっこだけが行の終わりに残らないように)
        const m = ps[k + 1] && ps[k + 1][0] === 'math' ? /[(「]+$/.exec(s) : null;
        open = m ? m[0] : '';
        html += esc(m ? s.slice(0, s.length - m[0].length) : s);
        return;
      }
      const math = katex.renderToString('\\displaystyle ' + tex(s), { throwOnError: true });
      // 式のすぐ後ろの「，」「。」などは、式と同じ行に置く(区切りの記号が行の先頭に来ないように)
      const next = ps[k + 1], glue = next ? /^[，、。)」]+/.exec(next[1]) : null;
      if (glue || open) {
        html += '<span class="nb">' + esc(open) + math + esc(glue ? glue[0] : '') + '</span>';
        if (glue) next[1] = next[1].slice(glue[0].length);
      } else html += math;
      open = '';
    });
    return '<span class="mixed">' + html + '</span>';
  } catch (e) { return plain(v); }
}
const questionHTML = v => mathHTML(v);
const answerHTML = v => '<span class="ans">' + mathHTML(v) + '</span>';
const choiceHTML = v => mathHTML(v, esc);
// 指示の文(問題文の下の小さい字)。式がまったくない文は、今までどおりの文字だけ
const instructionHTML = v => parts(v).some(p => p[0] === 'math') ? mathHTML(v, esc) : esc(v);
// 解説の1行。ふつうは問題文と同じ決まり(日本語はふつうの文字、式だけ KaTeX)。explainAsFormula の科目は、1行を1つの式として表示する
const lineHTML = v => SUBJECT.explainAsFormula ? KX(v) : mathHTML(v);
// その問題の解説と別解。問題の行の kai・betsu → 科目の自動の解説 → どちらもなければ空
// 自動の解説(SUBJECT.explain)は、1行ずつの配列か、{ kai: 解説, betsu: [別解, 別解, …] } を返す
function explainAll(q) {
  const auto = q.kai || !SUBJECT.explain ? null : SUBJECT.explain(q);
  const a = Array.isArray(auto) ? { kai: auto } : auto || {};
  return { kai: q.kai || a.kai || [], betsu: q.betsu || a.betsu || [] };
}
const explainOf = q => explainAll(q).kai;     // 解説(1行ずつの配列)
const betsuOf = q => explainAll(q).betsu;     // 別解(解説と同じ形の配列の一覧)
// 答え合わせのあとに出す「解説」の欄。解説のあとに、小見出し「別解」で区切って別解を出す(2つ以上あれば 別解1・別解2)
function kaiHTML(q) {
  const { kai, betsu } = explainAll(q);
  if (!kai.length) return '';
  const block = lines => lines.map(l => '<div>' + lineHTML(l) + '</div>').join('');
  return '<div class="kai"><b>解説</b>' + block(kai) +
    betsu.map((b, k) => `<b class="betsu">別解${betsu.length > 1 ? k + 1 : ''}</b>` + block(b)).join('') + '</div>';
}

