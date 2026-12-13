// 長期休業課題: 問題の図(SVG)。すべての課題に共通(2026-12-13、数学Ⅰ「図形と計量の準備」を作るときに足した)
// 読みこむ順番: common/judge.js のあと、<科目>-data.js の前。図を使わない課題では、読みこまなくても動く。
//
// 問題の行の4つ目に { fig: [種類, 設定] } を書くと、kadai.js が問題文の下に KFIG.draw(fig) を出す。
// きまり:
//   ・図には、分かっている長さ・角(問題文にある値)と、求めるもの「?」(赤)だけを書く。**答えの値は書かない**(tests/run.js が確かめる)。
//   ・長さの比・角の大きさは正しく描く(形は数で決め、図に書く文字は別に渡す)。
// 種類:
//   rt     直角三角形 ABC(∠C＝90°)  { bc, ca: 形を決める長さ(数), L: { AB, BC, CA(AC でもよい) }, ang: ∠B の文字 }
//   tri    三角形 ABC               { A, B, C: 角(度), L: { A, B, C: 角の文字 } }
//   rect   長方形と対角線           { w, h: 横・縦(数), L: { w, h, d } }
//   iso    二等辺三角形と高さ       { side, base: 等しい辺・底辺(数), L: { side, base, h } }
//   eqtri  正三角形                 { height: 高さを描くか, L: { side, h } }
//   square 正方形と対角線           { L: { side, d } }
//   coord  座標平面の点 P           { x, y: P の座標(数), Lx, Ly, Lr: x 座標・y 座標・OP の文字, foot: 垂線を描くか, semi: 半円を描くか }
//   circle 円周角と中心角           { theta: 中心角(度), diam: 直径の問題か, L: { ins: 円周角の文字, cen: 中心角の文字 } }
//   trih   三角形の底辺と高さ       { base, h: (数), L: { base, h } }
//   pyr    角錐                     { base: 'sq' 正方形 | 'tri' 三角形 | 'rt' 直角三角形, a, b, h: (数), L: { a, b, h, S } }
//   box    直方体                   { a, b, c: 横・縦・高さ(数), L: { a, b, c, d } }
//   文字の指定: '5' / '?'(赤) / ['', 'red'](文字なしで辺に色だけ付ける)
const KFIG = (() => {
  const RED = '#dc2626', BLUE = '#2563eb', INK = '#172033', SUB = '#64748b';
  const FS = 15;                                  // 文字の大きさ(px)
  const f = n => Math.round(n * 10) / 10;
  const rad = d => d * Math.PI / 180;
  const ex = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mid = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const cen = ps => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
  const unit = (p, q) => { const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
  // 文字の指定 → [文字, 色]
  const lab = v => {
    if (v === undefined || v === null) return null;
    if (Array.isArray(v)) return [v[0], v[1] === 'red' ? RED : v[1] === 'blue' ? BLUE : v[1] || INK];
    return [String(v), v === '?' ? RED : INK];
  };
  const colorOf = l => l && l[1] !== INK ? l[1] : INK;
  const textW = s => [...s].reduce((w, c) => w + (/[　-鿿]/.test(c) ? FS : FS * 0.6), 0);   // 文字の幅(だいたい)

  /* ---------- 図の部品を集めて、最後に SVG にする ----------
   * 形は数学の座標(y が上向き)で置く。文字のずれは px。
   * 形の部分を maxW×maxH(px)に収め、文字がはみ出す分だけ枠を広げる(文字が切れないように)。 */
  function Scene() {
    const it = [];
    return {
      line: (a, b, o = {}) => it.push({ k: 'line', a, b, o }),
      path: (ps, o = {}) => it.push({ k: 'path', ps, o }),             // 折れ線(o.close で閉じる)
      circle: (c, r, o = {}) => it.push({ k: 'circle', c, r, o }),
      dot: p => it.push({ k: 'dot', p }),
      right: (P, Q1, Q2) => it.push({ k: 'right', P, Q1, Q2 }),        // 直角の印(P の角)
      angle: (P, Q1, Q2, s, o = {}) => it.push({ k: 'angle', P, Q1, Q2, s, o }),   // 角の弧と文字(P の角)
      text: (p, s, o = {}) => it.push({ k: 'text', p, s, o }),         // o.from から遠ざかる向きにずらす。o.dx・o.dy は px
      svg: (size = {}) => render(it, size.maxW || 250, size.maxH || 150)
    };
  }
  function render(it, MAXW, MAXH) {
    const pts = [];
    it.forEach(x => {
      if (x.k === 'line') pts.push(x.a, x.b);
      else if (x.k === 'path') pts.push(...x.ps);
      else if (x.k === 'circle') pts.push([x.c[0] - x.r, x.c[1] - x.r], [x.c[0] + x.r, x.c[1] + x.r]);
      else if (x.k === 'dot') pts.push(x.p);
    });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const s = Math.min(MAXW / Math.max(x1 - x0, 1e-9), MAXH / Math.max(y1 - y0, 1e-9));
    const T = p => [(p[0] - x0) * s, (y1 - p[1]) * s];
    const box = [0, 0, (x1 - x0) * s, (y1 - y0) * s];
    const grow = (x, y) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); };
    const stroke = o => `stroke="${o.c || INK}" stroke-width="${o.w || 1.6}"${o.dash ? ' stroke-dasharray="5 4"' : ''} fill="none"`;
    let shapes = '', texts = '';
    const put = (P, str, color) => {
      const w = textW(str);
      grow(P[0] - w / 2 - 2, P[1] - FS * 0.7);
      grow(P[0] + w / 2 + 2, P[1] + FS * 0.7);
      // 「?」は目立つように、太い丸ゴシック体で少し大きく
      const q = str === '?' ? ' font-family="system-ui,sans-serif" font-size="18"' : '';
      texts += `<text x="${f(P[0])}" y="${f(P[1])}" fill="${color}"${color === RED ? ' font-weight="700"' : ''}${q}>${ex(str)}</text>`;
    };
    it.forEach(x => {
      if (x.k === 'line') {
        const a = T(x.a), b = T(x.b);
        shapes += `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" ${stroke(x.o)}/>`;
      } else if (x.k === 'path') {
        const d = x.ps.map((p, i) => { const q = T(p); return (i ? 'L' : 'M') + f(q[0]) + ' ' + f(q[1]); }).join('') + (x.o.close ? 'Z' : '');
        shapes += `<path d="${d}" ${stroke(x.o)} stroke-linejoin="round"/>`;
      } else if (x.k === 'circle') {
        const c = T(x.c);
        shapes += `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(x.r * s)}" ${stroke(x.o)}/>`;
      } else if (x.k === 'dot') {
        const p = T(x.p);
        shapes += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="3" fill="${INK}"/>`;
      } else if (x.k === 'right') {
        const P = T(x.P), u = unit(P, T(x.Q1)), v = unit(P, T(x.Q2)), m = 9;
        shapes += `<path d="M${f(P[0] + u[0] * m)} ${f(P[1] + u[1] * m)}L${f(P[0] + (u[0] + v[0]) * m)} ${f(P[1] + (u[1] + v[1]) * m)}L${f(P[0] + v[0] * m)} ${f(P[1] + v[1] * m)}" stroke="${INK}" stroke-width="1.2" fill="none"/>`;
      } else if (x.k === 'angle') {
        const P = T(x.P), u = unit(P, T(x.Q1)), v = unit(P, T(x.Q2)), r = x.o.r || 17, c = x.o.c || INK;
        const sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0;
        shapes += `<path d="M${f(P[0] + u[0] * r)} ${f(P[1] + u[1] * r)}A${r} ${r} 0 0 ${sweep} ${f(P[0] + v[0] * r)} ${f(P[1] + v[1] * r)}" stroke="${c}" stroke-width="${c === INK ? 1.3 : 2.2}" fill="none"/>`;
        if (x.s) {
          // 角の二等分線の上に文字を置く(角が小さいときは、頂点から離す)
          const w = unit([0, 0], [u[0] + v[0], u[1] + v[1]]), h = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2;
          const cap = x.o.cap || 62, need = Math.max(r + 13, (textW(x.s) / 2 + 7) / Math.sin(h || 1));
          if (x.o.out && need > cap * 1.3) {
            // 角がせまくて中に入らないとき(15° など): 弧のすぐ外(画面の下がわ)に置く
            let n = [w[1], -w[0]];
            if (n[1] < 0) n = [-n[0], -n[1]];
            const a = r + 6 + textW(x.s) / 2;
            put([P[0] + w[0] * a + n[0] * FS, P[1] + w[1] * a + n[1] * FS], x.s, c);
          } else {
            const d = Math.min(cap, need);
            put([P[0] + w[0] * d, P[1] + w[1] * d], x.s, c);
          }
        }
      } else if (x.k === 'text') {
        let P = T(x.p);
        if (x.o.from) {
          // from から遠ざかる向きに、文字の幅の分だけずらす(線に重ならないように)
          const u = unit(T(x.o.from), P), d = x.o.d || 7 + Math.abs(u[0]) * textW(x.s) / 2 + Math.abs(u[1]) * FS * 0.55;
          P = [P[0] + u[0] * d, P[1] + u[1] * d];
        }
        P = [P[0] + (x.o.dx || 0), P[1] + (x.o.dy || 0)];
        put(P, x.s, x.o.c || INK);
      }
    });
    const pad = 3, W = box[2] - box[0] + 2 * pad, H = box[3] - box[1] + 2 * pad;
    return `<svg class="kfig" xmlns="http://www.w3.org/2000/svg" viewBox="${f(box[0] - pad)} ${f(box[1] - pad)} ${f(W)} ${f(H)}" width="${f(W)}" height="${f(H)}" role="img" aria-label="問題の図" stroke-linecap="round">` +
      shapes + `<g font-family="KaTeX_Main,'Times New Roman',serif" font-size="${FS}" text-anchor="middle" dominant-baseline="central" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke">${texts}</g></svg>`;
  }
  // 辺を描いて、文字を外側に置く(文字が「?」や色つきなら、辺も同じ色で太く)
  //   文字は辺に垂直な向きに、from(図の中の点)と反対がわへずらす(辺が寝ていても、文字が辺に重ならないように)
  function side(S, p, q, l, from, o = {}) {
    const c = colorOf(l);
    S.line(p, q, { c, w: c === INK ? 1.6 : 2.6, dash: o.dash });
    if (!(l && l[0])) return;
    const M = mid(p, q, o.t || 0.5), dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
    let n = [-dy / len, dx / len];
    if ((M[0] - from[0]) * n[0] + (M[1] - from[1]) * n[1] < 0) n = [-n[0], -n[1]];
    S.text(M, l[0], { from: [M[0] - n[0] * len * 0.01, M[1] - n[1] * len * 0.01], c: l[1] });
  }
  const names = (S, list, G) => list.forEach(([n, p]) => S.text(p, n, { from: G, c: SUB }));

  const F = {};
  // 直角三角形 ABC(∠C＝90°)。B が左下、C が右下(直角)、A が C の真上
  F.rt = o => {
    const S = Scene(), B = [0, 0], C = [o.bc, 0], A = [o.bc, o.ca], G = cen([A, B, C]), L = o.L || {};
    side(S, A, B, lab(L.AB), G);
    side(S, B, C, lab(L.BC), G);
    side(S, C, A, lab(L.CA !== undefined ? L.CA : L.AC), G);
    S.right(C, B, A);
    if (o.ang) S.angle(B, C, A, o.ang, { r: 20 });
    names(S, [['A', A], ['B', B], ['C', C]], G);
    return S.svg();
  };
  // 三角形 ABC(3つの角から形を決める)。B が左下、C が右下
  F.tri = o => {
    const S = Scene(), a = rad(o.A), b = rad(o.B), c = Math.PI - a - b;
    const B = [0, 0], C = [1, 0], len = Math.sin(c) / Math.sin(a), A = [len * Math.cos(b), len * Math.sin(b)], G = cen([A, B, C]);
    S.path([A, B, C], { close: true });
    const V = { A: [A, B, C], B: [B, C, A], C: [C, A, B] };
    Object.keys(o.L || {}).forEach(k => { const l = lab(o.L[k]); S.angle(V[k][0], V[k][1], V[k][2], l[0], { c: l[1], out: true }); });
    names(S, [['A', A], ['B', B], ['C', C]], G);
    return S.svg();
  };
  // 長方形と対角線(左下から右上)
  F.rect = o => {
    const S = Scene(), P0 = [0, 0], P1 = [o.w, 0], P2 = [o.w, o.h], P3 = [0, o.h], G = cen([P0, P1, P2, P3]), L = o.L || {};
    side(S, P0, P1, lab(L.w), G);
    side(S, P1, P2, lab(L.h), G);
    S.line(P2, P3); S.line(P3, P0);
    side(S, P0, P2, lab(L.d), P1);
    return S.svg();
  };
  // 二等辺三角形と、頂点から底辺への垂線(高さ)
  F.iso = o => {
    const S = Scene(), hb = o.base / 2, B = [0, 0], C = [o.base, 0], A = [hb, Math.sqrt(o.side * o.side - hb * hb)], M = [hb, 0], G = cen([A, B, C]), L = o.L || {};
    side(S, A, B, lab(L.side), G);
    side(S, A, C, lab(L.side), G);
    side(S, B, C, lab(L.base), A);
    const lh = lab(L.h), p = mid(A, M, 0.62);
    S.line(A, M, { dash: true, c: colorOf(lh), w: colorOf(lh) === INK ? 1.4 : 2.4 });
    S.right(M, C, A);
    if (lh) S.text(p, lh[0], { from: [p[0] - 1, p[1]], c: lh[1] });
    return S.svg();
  };
  // 正三角形(height で高さも描く)
  F.eqtri = o => {
    const S = Scene(), B = [0, 0], C = [1, 0], A = [0.5, Math.sqrt(3) / 2], M = [0.5, 0], G = cen([A, B, C]), L = o.L || {};
    if (o.height) {
      side(S, A, B, lab(L.side), G);
      S.line(B, C); S.line(C, A);
      const lh = lab(L.h), p = mid(A, M, 0.62);
      S.line(A, M, { dash: true, c: colorOf(lh), w: colorOf(lh) === INK ? 1.4 : 2.4 });
      S.right(M, C, A);
      if (lh) S.text(p, lh[0], { from: [p[0] - 1, p[1]], c: lh[1] });
    } else {
      S.line(A, B); S.line(C, A);
      side(S, B, C, lab(L.side), A);
    }
    return S.svg({ maxH: 130 });
  };
  // 正方形と対角線(左下から右上)
  F.square = o => {
    const S = Scene(), P0 = [0, 0], P1 = [1, 0], P2 = [1, 1], P3 = [0, 1], G = [0.5, 0.5], L = o.L || {};
    side(S, P0, P1, lab(L.side), G);
    S.line(P1, P2); S.line(P2, P3); S.line(P3, P0);
    side(S, P0, P2, lab(L.d), P1, { t: 0.62 });
    return S.svg({ maxH: 130 });
  };
  // 座標平面の点 P(原点 O からの距離を 1 にそろえて描く)
  F.coord = o => {
    const S = Scene(), r = Math.hypot(o.x, o.y), X = o.x / r, Y = o.y / r, O = [0, 0], P = [X, Y], E = 1.3, k = 0.05;
    S.line([-E, 0], [E, 0], { c: SUB, w: 1.2 });
    S.line([0, -0.18], [0, E], { c: SUB, w: 1.2 });
    S.path([[E - k * 1.4, k], [E, 0], [E - k * 1.4, -k]], { c: SUB, w: 1.2 });
    S.path([[-k, E - k * 1.4], [0, E], [k, E - k * 1.4]], { c: SUB, w: 1.2 });
    S.text([E, 0], 'x', { dx: 0, dy: 14, c: SUB });
    S.text([0, E], 'y', { dx: 12, dy: 2, c: SUB });
    S.text(O, 'O', { dx: -10, dy: 12, c: SUB });
    if (o.semi) S.path(Array.from({ length: 61 }, (_, i) => [Math.cos(Math.PI * i / 60), Math.sin(Math.PI * i / 60)]), { c: SUB, w: 1.1, dash: true });
    const lr = lab(o.Lr), lx = lab(o.Lx), ly = lab(o.Ly);
    S.line(O, P, { c: colorOf(lr), w: 2.4 });
    if (o.foot && X && Y) {
      const Hf = [X, 0];
      S.line(P, Hf, { dash: true, c: colorOf(ly), w: colorOf(ly) === INK ? 1.4 : 2.4 });
      S.right(Hf, O, P);
      if (lx) S.text(Hf, lx[0], { dy: 15, c: lx[1] });
      if (ly) S.text(mid(P, Hf), ly[0], { from: [0, Y / 2], c: ly[1] });
    }
    if (lr) S.text(mid(O, P), lr[0], { from: o.foot && X && Y ? [X, 0] : !Y ? [X / 2, -1] : [1, Y / 2], c: lr[1] });
    S.dot(P);
    // P が軸の上にあるときは、軸に重ならないように、x 軸なら上、y 軸なら左に名前を書く
    S.text(P, 'P', !Y ? { dy: -14 } : !X ? { dx: -13 } : { from: O });
    return S.svg({ maxH: 140 });
  };
  // 円周角と中心角。A が円の上、弧 BC が下。diam は BC が直径
  F.circle = o => {
    const S = Scene(), O = [0, 0], on = d => [Math.cos(rad(d)), Math.sin(rad(d))], L = o.L || {};
    S.circle(O, 1);
    let A, B, C;
    if (o.diam) { B = on(180); C = on(0); A = on(115); S.line(B, C); }
    else {
      B = on(270 - o.theta / 2); C = on(270 + o.theta / 2); A = on(90);
      S.line(O, B); S.line(O, C);
      const lc = lab(L.cen);
      if (lc) S.angle(O, B, C, lc[0], { c: lc[1], r: 15 });
    }
    S.line(A, B); S.line(A, C);
    const li = lab(L.ins);
    // 円周角の文字は、角がせまいとき頂点から離す(中心 O の名前は左上に書いて、ぶつからないように)
    if (li) S.angle(A, B, C, li[0], { c: li[1], r: 20, cap: o.diam ? 50 : 68 });
    S.dot(O);
    S.text(O, 'O', o.diam ? { dy: 13, c: SUB } : { dx: -12, dy: -10, c: SUB });
    names(S, [['A', A], ['B', B], ['C', C]], O);
    return S.svg({ maxW: 190, maxH: 190 });
  };
  // 三角形の底辺と高さ(頂点から底辺への垂線)
  F.trih = o => {
    const S = Scene(), B = [0, 0], C = [o.base, 0], A = [o.base * 0.3, o.h], M = [o.base * 0.3, 0], L = o.L || {};
    S.line(A, B); S.line(C, A);
    side(S, B, C, lab(L.base), A);
    const lh = lab(L.h), p = mid(A, M, 0.55);
    S.line(A, M, { dash: true, c: colorOf(lh), w: colorOf(lh) === INK ? 1.4 : 2.4 });
    S.right(M, C, A);
    if (lh) S.text(p, lh[0], { from: [p[0] - 1, p[1]], c: lh[1] });
    return S.svg();
  };
  // 見取図(斜めから見た形): 奥行き y を右上に縮めて描く
  const PJ = ([x, y, z]) => [x + 0.42 * y, z + 0.3 * y];
  // 角錐
  F.pyr = o => {
    const S = Scene(), L = o.L || {}, lh = lab(L.h);
    let V, Fo;
    if (o.base === 'rt') {
      // 直角をはさむ2辺 a(横)，b(奥行き)。頂点は直角の頂点の真上(高さ h)
      const m = Math.max(o.a, o.b, o.h), p0 = PJ([0, 0, 0]), p1 = PJ([o.a / m, 0, 0]), p2 = PJ([0, o.b / m, 0]);
      V = PJ([0, 0, o.h / m]);
      const G = cen([p0, p1, p2, V]);
      side(S, p0, p1, lab(L.a), G);
      S.line(p1, p2);
      side(S, p0, p2, lab(L.b), p1, { dash: true });
      side(S, p0, V, lh, p1);
      S.line(V, p1); S.line(V, p2);
      S.right(p0, p1, V);
      return S.svg();
    }
    if (o.base === 'sq') {
      const hz = o.h / o.a, p = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]].map(PJ);
      V = PJ([0.5, 0.5, hz]); Fo = PJ([0.5, 0.5, 0]);
      side(S, p[0], p[1], lab(L.a), V);
      S.line(p[1], p[2]);
      S.line(p[2], p[3], { dash: true }); S.line(p[3], p[0], { dash: true });
      S.line(V, p[0]); S.line(V, p[1]); S.line(V, p[2]); S.line(V, p[3], { dash: true });
    } else {
      // 三角錐(底面は三角形。底面積だけが分かっている問題)
      const p = [[0, 0, 0], [1, 0, 0], [0.4, 0.9, 0]].map(PJ), g = [(0 + 1 + 0.4) / 3, 0.3, 0];
      V = PJ([g[0], g[1], 1.1]); Fo = PJ(g);
      S.line(p[0], p[1]);
      S.line(p[1], p[2], { dash: true }); S.line(p[2], p[0], { dash: true });
      S.line(V, p[0]); S.line(V, p[1]); S.line(V, p[2], { dash: true });
      if (L.S) S.text(mid(p[0], p[1]), L.S, { dy: 16 });
    }
    S.line(V, Fo, { dash: true, c: colorOf(lh), w: colorOf(lh) === INK ? 1.4 : 2.4 });
    S.dot(Fo);
    // 高さの文字は、高さの線の左がわ(右がわは側面の辺が近い)
    if (lh) { const q = mid(V, Fo, 0.6); S.text(q, lh[0], { from: [q[0] + 1, q[1]], c: lh[1] }); }
    return S.svg();
  };
  // 直方体(横 a，奥行き(縦) b，高さ c)と、対角線
  F.box = o => {
    const S = Scene(), L = o.L || {}, m = Math.max(o.a, o.b, o.c);
    const v = (x, y, z) => PJ([x * o.a / m, y * o.b / m, z * o.c / m]);
    const G = v(0.5, 0.5, 0.5);
    const hidden = (p, q) => [p, q].some(t => t[0] === 0 && t[1] === 1 && t[2] === 0);   // 奥の左下の頂点につながる辺は点線
    const E = [];
    for (const a of [0, 1]) for (const b of [0, 1]) {
      E.push([[0, a, b], [1, a, b]], [[a, 0, b], [a, 1, b]], [[a, b, 0], [a, b, 1]]);
    }
    const lb = { '0,0,0|1,0,0': L.a, '1,0,0|1,1,0': L.b, '0,0,0|0,0,1': L.c };
    E.forEach(([p, q]) => {
      const key = p.join() + '|' + q.join(), l = lb[key] !== undefined ? lab(lb[key]) : null;
      side(S, v(...p), v(...q), l, G, { dash: hidden(p, q) });
    });
    const ld = lab(L.d);
    S.line(v(0, 0, 0), v(1, 1, 1), { c: colorOf(ld), w: 2.4 });
    if (ld) S.text(mid(v(0, 0, 0), v(1, 1, 1), 0.62), ld[0], { from: v(1, 0, 0), c: ld[1] });
    return S.svg();
  };

  return {
    draw: spec => {
      const fn = F[spec[0]];
      if (!fn) throw new Error('図の種類がわからない: ' + spec[0]);
      return fn(spec[1] || {});
    },
    kinds: Object.keys(F)
  };
})();
