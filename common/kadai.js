// 長期休業課題: 画面・進め方・記録・スタンプ・提出用の画面(すべての課題に共通)
// 読みこむ順番: common/katex/katex.min.js → common/judge.js(判定と式の表示。毎日3分数学と同じ) → common/figs.js(問題の図) → <科目>-data.js(KADAI) → このファイル
//
// 課題のきまり(CLAUDE.md):
//   1回 = 5つの型から1問ずつ(型1→型5)。間違えたら、解説を見たあと、同じ型の別の数値の問題で解き直す。
//   5つの型すべてに正解したら、その回が完了。完了した日にスタンプ(1日1個。期間の中だけ)。
//   次の回は、前の回を完了した次の日に開く。完了した回はいつでも解き直せるが、スタンプも完了日時も変わらない。
//   ?test=1 は先生用の確認モード(日付に関係なく解ける。記録は保存名の後ろに _test を付けた別の名前)。
//   確認モードだけ、?test=1&day=2026-12-25 のように日付を変えて見られる。
//
// 生徒の記録を守る約束(変えない): 保存名、rounds[回]={done,at,day,inPeriod}、stamps(すうがくRPG・ペットが読む)

/* ============================================================
 * 1. 設定
 * ============================================================ */
const KK_URL = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const TEST_MODE = KK_URL.get('test') === '1';
const STORE_KEY = KADAI.storage + (TEST_MODE ? '_test' : '');   // 確認モードは本番と別の保存名
const ROUNDS = KADAI.rounds;
const N_ROUNDS = ROUNDS.length;
const N_TYPES = 5;
const DIGIT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '−', '0', '⌫'];
const REWARD = 'ゲームのごほうびは成績に関係ありません。';   // 提出用の画面に出す
const WEEK = '日月火水木金土';
// すうがくRPG・すうがくペット(math-rpg)。課題の記録(本番の保存名だけ)を読んで、ごほうびを渡す。課題の記録は書きかえない。
// 同じタブで開く(新しいタブにすると、Teams などのアプリの中のブラウザでは、記録の場所が別のブラウザで開くことがあるため)
const GAMES = [['すうがくRPG', 'https://t-immr9.github.io/math-rpg/'], ['すうがくペット', 'https://t-immr9.github.io/math-rpg/pet.html']];
// 組・番号の画面で選べる組(課題ごとに <科目>-data.js の classes に書く)と、番号の最大
const WHO_CLASSES = KADAI.classes || [];
const WHO_MAX = 40;
// 休みの名前(KADAI.kadai の末尾)→ 限定の品の季節と印(math-rpg の KYUKA_SEASONS と同じ印)
const GIFT_SEASON = { fuyu: ['冬', '❄'], haru: ['春', '🌸'], natsu: ['夏', '🌻'] };

/* ============================================================
 * 2. 日付(端末の時計で決める)
 * ============================================================ */
const pad2 = n => String(n).padStart(2, '0');
const dayOf = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
// 今の日時。確認モードで ?day=YYYY-MM-DD があれば、日付だけその日にする(時刻は今のまま)
function nowDate() {
  const d = new Date(), day = KK_URL.get('day');
  if (TEST_MODE && /^\d{4}-\d{2}-\d{2}$/.test(day || '')) {
    const [y, m, dd] = day.split('-').map(Number);
    d.setFullYear(y, m - 1, dd);
  }
  return d;
}
const today = () => dayOf(nowDate());
const inPeriod = day => day >= KADAI.start && day <= KADAI.end;
// 期間の外で完了した回の表示。期間の前(確認モードだけで起きる)は「期間外」、期間のあとは「期間後」
const outOf = day => day < KADAI.start ? '期間外' : '期間後';
// 端末の時刻のまま、時差つきで書く(例: 2026-12-21T19:05:12+09:00)
function isoLocal(d) {
  const off = -d.getTimezoneOffset(), a = Math.abs(off);
  return `${dayOf(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}${off >= 0 ? '+' : '-'}${pad2(Math.floor(a / 60))}:${pad2(a % 60)}`;
}
// 「12/21」「12/21(月)」
function mdOf(day, week) {
  const [y, m, d] = day.split('-').map(Number);
  return `${m}/${d}` + (week ? `(${WEEK[new Date(y, m - 1, d).getDay()]})` : '');
}
// 完了日時の表示「12/21 19:05」(記録の文字から読む)
const mdhm = iso => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))} ${iso.slice(11, 16)}`;

/* ============================================================
 * 3. 問題(毎日3分数学の makeQuestions と同じ作り方)
 *    行は [問題文, 答え, 指示, { kai, betsu, fig }]。答えの | は別の書き方、/ があれば分数の入力欄
 *    fig があれば、問題文の下に図を出す(common/figs.js の KFIG.draw)
 * ============================================================ */
function makeQuestion(row, ins) {
  const [q, a, i, opt] = row, { kai, betsu, fig } = opt || {}, alts = a.split('|');
  const o = { q, i: i || ins, kai: kai || [], betsu: betsu || [] };
  if (fig) o.fig = fig;
  if (alts[0].includes('/')) { o.m = 'f'; o.f = alts.map(z => z.split('/')); }
  else { o.m = 'n'; o.a = alts; }
  o.x = alts[0];
  return o;
}
const BANK = ROUNDS.map(r => r.types.map(t => t.rows.map(row => makeQuestion(row, t.ins))));
// 判定(毎日3分数学の check() と同じ比べ方)。input は {answer} か {num, den}
function judgeAnswer(q, input) {
  if (q.m === 'f') return q.f.some(([n, d]) => canon(input.num) === canon(n) && canon(input.den) === canon(d));
  const L = looseOf(q);
  return q.a.map(a => canonAns(a, L)).includes(canonAns(input.answer, L));
}

/* ============================================================
 * 4. 記録
 *    { v:1, kadai, subject, title, total, rounds:{回:{done,at,day,inPeriod}}, stamps:[日付], work:{cur, used} }
 *    提出用の画面で組・番号を選ぶと who:{k:組, n:番号, at:はじめに選んだ日時, changes:変更の回数, changedAt:最後に変更した日時} を足す
 *    work はアプリの中だけで使う(途中の回の状態と、使った問題の回数)。RPG・ペットは rounds と stamps だけを読む
 * ============================================================ */
let kkMemory = null;   // 保存場所が使えないとき(プレビューなど)は、このページの中だけで覚えておく
function readStore() {
  try { return localStorage.getItem(STORE_KEY); } catch (e) { return kkMemory; }
}
function writeStore(v) {
  kkMemory = v;
  try { localStorage.setItem(STORE_KEY, v); } catch (e) { /* 保存できない端末でも解けるようにする */ }
}
function blankState() {
  return { v: 1, kadai: KADAI.kadai, subject: KADAI.subject, title: KADAI.title, total: N_ROUNDS, rounds: {}, stamps: [], work: { cur: null, used: {} } };
}
function loadState() {
  const raw = readStore(), P = blankState();
  let o = null;
  try { o = JSON.parse(raw || 'null'); }
  catch (e) { try { localStorage.setItem(STORE_KEY + '_broken', raw); } catch (e2) { /* 読めない記録も消さずに取っておく */ } }
  if (o && typeof o === 'object') {
    for (const k in o) if (!(k in P)) P[k] = o[k];   // 知らない項目も残す
    if (o.rounds && typeof o.rounds === 'object') P.rounds = o.rounds;
    if (Array.isArray(o.stamps)) P.stamps = o.stamps;
    if (o.work && typeof o.work === 'object') { P.work.cur = o.work.cur || null; P.work.used = o.work.used || {}; }
  }
  return P;
}
let P = loadState();
function save() { writeStore(JSON.stringify(P)); }

/* ============================================================
 * 5. 進め方
 * ============================================================ */
// 回の状態: done 完了 / open 解ける / tomorrow 明日から / locked 前の回のあと / before 期間の前
function roundStatus(n) {
  const d = today(), rec = P.rounds[n];
  if (rec && rec.done) return 'done';
  if (TEST_MODE) return 'open';
  if (d < KADAI.start) return 'before';
  if (n === 1) return 'open';
  const prev = P.rounds[n - 1];
  if (!prev || !prev.done) return 'locked';
  return prev.day < d ? 'open' : 'tomorrow';
}
// 「完了 ○/10」: 期間の中で完了した回の数
const doneCount = () => Object.keys(P.rounds).filter(k => P.rounds[k] && P.rounds[k].done && P.rounds[k].inPeriod).length;
// その型の問題を1つ選ぶ。使った回数の少ない問題から(exclude は、いま間違えた問題)
function pickRow(n, t, exclude) {
  const k = n + '-' + t, rows = BANK[n - 1][t].length, old = P.work.used[k] || [];
  const u = Array.from({ length: rows }, (_, i) => old[i] || 0);
  let cand = u.map((c, i) => i).filter(i => i !== exclude || rows === 1);
  const min = Math.min(...cand.map(i => u[i]));
  cand = cand.filter(i => u[i] === min);
  const i = cand[Math.floor(Math.random() * cand.length)];
  u[i]++;
  P.work.used[k] = u;
  return i;
}
// 回を始める(途中の回なら続きから)。解けない回なら false
function beginRound(n) {
  const st = roundStatus(n);
  if (st !== 'open' && st !== 'done') return false;
  let c = P.work.cur;
  if (!c || c.r !== n || !Array.isArray(c.cleared) || c.cleared.length !== N_TYPES || c.cleared.every(Boolean))
    c = P.work.cur = { r: n, cleared: Array(N_TYPES).fill(false), t: 0, row: null, rowT: -1, mustRetry: false };
  c.t = c.cleared.indexOf(false);
  // 間違えたまま閉じたときは、別の問題にする(見た正解をそのまま入力できないように)
  if (c.mustRetry && c.rowT === c.t) { c.row = pickRow(n, c.t, c.row); c.mustRetry = false; }
  if (c.rowT !== c.t || typeof c.row !== 'number' || !BANK[n - 1][c.t][c.row]) { c.row = pickRow(n, c.t, -1); c.rowT = c.t; c.mustRetry = false; }
  save();
  return true;
}
function current() {
  const c = P.work.cur;
  if (!c) return null;
  return { n: c.r, t: c.t, row: c.row, q: BANK[c.r - 1][c.t][c.row], cleared: c.cleared.filter(Boolean).length };
}
// 答え合わせ。正解なら型をクリア
function answer(input) {
  const c = P.work.cur, q = BANK[c.r - 1][c.t][c.row], ok = judgeAnswer(q, input);
  if (ok) c.cleared[c.t] = true; else c.mustRetry = true;
  save();
  return { ok, q, last: ok && c.cleared.every(Boolean) };
}
// 正解のあと: 次の型へ。5つの型すべてに正解していれば完了(完了の結果を返す)
function nextQuestion() {
  const c = P.work.cur;
  if (c.cleared.every(Boolean)) return finishRound();
  c.t = c.cleared.indexOf(false);
  c.row = pickRow(c.r, c.t, -1);
  c.rowT = c.t;
  c.mustRetry = false;
  save();
  return null;
}
// 間違えたあと: 同じ型の別の数値の問題
function retrySame() {
  const c = P.work.cur;
  c.row = pickRow(c.r, c.t, c.row);
  c.rowT = c.t;
  c.mustRetry = false;
  save();
}
// 回の完了。はじめて完了したときだけ、完了日時を記録し、期間の中ならその日のスタンプを押す(1日1個)
function finishRound() {
  const c = P.work.cur, n = c.r, d = nowDate(), day = dayOf(d);
  const res = { n, day, replay: !!(P.rounds[n] && P.rounds[n].done), stamp: false, inPeriod: inPeriod(day) };
  if (!res.replay) {
    P.rounds[n] = { done: true, at: isoLocal(d), day, inPeriod: res.inPeriod };
    if (res.inPeriod && !P.stamps.includes(day)) { P.stamps.push(day); P.stamps.sort(); res.stamp = true; }
  }
  P.work.cur = null;
  save();
  return res;
}

// 組・番号(提出画面の使い回しに気づくため。この端末の中だけに保存し、どこにも送らない)
function whoOf() {
  const w = P.who;
  return w && typeof w === 'object' && WHO_CLASSES.includes(w.k) && Number.isInteger(w.n) ? w : null;
}
const whoText = w => `${KADAI.grade}年 ${w.k} ${w.n}番`;
// 決める・直す。直した回数と日時は消えずに残る(同じ組・番号を選び直しただけなら、何も変えない)
function setWho(k, n) {
  if (!WHO_CLASSES.includes(k) || !Number.isInteger(n) || n < 1 || n > WHO_MAX) return false;
  const old = whoOf(), at = isoLocal(nowDate());
  if (old && old.k === k && old.n === n) return true;
  P.who = old ? { k, n, at: old.at, changes: (old.changes || 0) + 1, changedAt: at } : { k, n, at, changes: 0 };
  save();
  return true;
}

/* ============================================================
 * 6. 画面の中身(HTML の文字列を作るだけ。テストからも呼ぶ)
 * ============================================================ */
function testBar() {
  if (!TEST_MODE) return '';
  return `<div class="testbar"><b>先生用 確認モード(記録は本番と別)</b><br>日付: ${mdOf(today(), 1)}。` +
    'URL に &amp;day=2026-12-25 のように足すと、日付を変えて見られます。<br><button data-go="reset">確認モードの記録を消す</button></div>';
}
function homeHTML() {
  const d = today(), cur = P.work.cur;
  let h = testBar() + remindHTML('top') + `<header><span class="tag">${KADAI.season}・${KADAI.subjectName}</span><h1>${KADAI.title}</h1>` +
    `<p class="period">期間 ${mdOf(KADAI.start, 1)}〜${mdOf(KADAI.end, 1)}。1日1回、全問正解でスタンプ1個。</p></header>` +
    '<p class="gift">🎁 課題を進めると、すうがくRPG・すうがくペットでごほうびがもらえます(成績には関係ありません)' +
    `<span class="glinks">${gameLinks()}</span></p>`;
  if (d < KADAI.start) h += `<p class="notice">${mdOf(KADAI.start)}から始まります${TEST_MODE ? '(確認モードでは解けます)' : ''}</p>`;
  else if (d > KADAI.end) h += '<p class="notice">課題の期間は終わりました。解き直しはできますが、スタンプは押せません。</p>';
  h += `<p class="count">完了 <b>${doneCount()}</b>/${N_ROUNDS}</p><ol class="rounds">`;
  ROUNDS.forEach((r, i) => {
    const n = i + 1, st = roundStatus(n), rec = P.rounds[n], going = cur && cur.r === n;
    let label;
    if (st === 'done') label = `✓ ${mdhm(rec.at)} 完了${rec.inPeriod ? '' : `(${outOf(rec.day)})`}・${going ? '解き直しの続き' : 'もう一度'}`;
    else if (st === 'open') label = going ? `▶ 途中(正解 ${cur.cleared.filter(Boolean).length}/${N_TYPES})・続きから` : '▶ 今日の課題';
    else if (st === 'tomorrow') label = '🔒 明日から';
    else if (st === 'before') label = `🔒 ${mdOf(KADAI.start)}から`;
    else label = '🔒 前の回のあとに開く';
    const can = st === 'open' || st === 'done';
    h += `<li class="${st}"><button data-round="${n}"${can ? '' : ' disabled'}><span class="no">第${n}回</span><span class="nm">${nameHTML(r.name)}</span><span class="st">${label}</span></button></li>`;
  });
  return h + '</ol>' + remindHTML('bottom') + '<button class="action" data-go="submit">提出用の画面</button>' +
    '<p class="note">記録はこの端末・このブラウザに保存されます。</p>';
}
// すうがくRPG・すうがくペットへのリンク(ただのリンク。押しても課題の記録は書かない。同じタブで開く)
const gameLinks = () => GAMES.map(([nm, url]) => `<a href="${url}">${nm}</a>`).join('');
// 完了の画面の「ごほうびを受け取る」の枠。ごほうびの対象になる完了(期間の中で、はじめて完了した回)のときだけ出す
// (すうがくRPG・ペットは、期間の中で完了した回だけを数える。解き直し・期間の前やあとの完了では新しいごほうびはない)
function giftBoxHTML(f) {
  if (f.replay || !f.inPeriod) return '';
  const se = GIFT_SEASON[(/(fuyu|haru|natsu)$/.exec(KADAI.kadai) || [])[1]] || ['休み', '🎁'];
  return '<div class="giftbox"><h3>🎁 ごほうびを受け取る</h3>' +
    (doneCount() === N_ROUNDS ? `<p class="gall">${se[1]} ${N_ROUNDS}回すべて完了したので、${se[0]}限定の品がもらえます。</p>` : '') +
    `<div class="gbtns">${gameLinks()}</div>` +
    '<p class="gnote">課題と同じアプリ(Edge なら Edge、Chrome なら Chrome)で開かないと、ごほうびは届きません。</p>' +
    (TEST_MODE ? '<p class="gnote test">(確認モードの記録は RPG・ペットには届きません)</p>' : '') + '</div>';
}

/* ------------------------------------------------------------
 * わすれないように する(はじめの画面のコーナー。CLAUDE.md「わすれないように する」)
 *   時刻を選ぶと、始まり・終わりの日を大きく出し、アラーム・リマインダー(タスク)・カレンダーの手順に時刻と日付を入れる。
 *   選んだ時刻は保存しない(このページを開いている間だけ覚える)。課題の記録には何も書かない。どこにも送らない。
 *   出すのは期間の前・中で、10回すべて完了する前だけ。
 * ------------------------------------------------------------ */
const REMIND_TIMES = ['7:00', '17:00', '20:00', '21:00'];
// 手順を先に開く端末: iPhone・iPad(Mac と同じ名乗りでも、指でさわる画面なら iPad)は iPhone、Android は Android。
// わからないとき(PC、パソコン用の表示のタブレットなど)は '' にして、はじめに生徒に選んでもらう。どちらも、あとで切りかえられる
const KK_NAV = typeof navigator !== 'undefined' ? navigator : {};
const KK_UA = KK_NAV.userAgent || '';
const RM = { time: '', os: /iPhone|iPad|iPod/.test(KK_UA) || (/Macintosh/.test(KK_UA) && KK_NAV.maxTouchPoints > 1) ? 'ios' : /Android/.test(KK_UA) ? 'and' : '' };
const addDay = day => { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + 1)); };
const dayDiff = (a, b) => { const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number); return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 864e5); };
// 選んだ時刻(「20:00」など)から、始まり・終わり・日数を決める。
// 始まり = 課題の始まりと今日のおそいほう(今日の選んだ時刻をもう過ぎていたら明日)。終わり = 課題の終わり。
function remindPlan(time) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time || '');
  if (!m) return null;
  const hh = Number(m[1]), mm = Number(m[2]), now = nowDate(), td = dayOf(now), tm = `${hh}:${pad2(mm)}`;
  let start = td > KADAI.start ? td : KADAI.start;
  if (start === td && now.getHours() * 60 + now.getMinutes() >= hh * 60 + mm) start = addDay(start);
  if (start > KADAI.end) return { hh, mm, time: tm, over: true };
  return { hh, mm, time: tm, start, end: KADAI.end, count: dayDiff(start, KADAI.end) + 1 };
}
// 出す場所(where): 'top' = はじめの画面のいちばん上(確認モードの帯の下)、'bottom' = 回の一覧と「提出用の画面」ボタンのあいだ。
// まだ1回も完了していない(期間の前もふくむ)ときは 'top' に開いた状態で、1回以上完了したあとは 'bottom' に閉じた見出しで出す。
// 完了した回の数は、課題の記録(P.rounds)を読むだけ(何も保存しない)
function remindHTML(where) {
  const done = Object.keys(P.rounds).filter(k => P.rounds[k] && P.rounds[k].done).length;
  if (today() > KADAI.end || done >= N_ROUNDS) return '';
  const first = done === 0;
  if ((where === 'top') !== first) return '';
  return `<details class="remind${first ? ' first' : ''}" id="remind"${first ? ' open' : ''}><summary>⏰ わすれないように する</summary><div id="remindBody">${remindBodyHTML()}</div></details>`;
}
function remindBodyHTML() {
  const p = remindPlan(RM.time), other = !!RM.time && !REMIND_TIMES.includes(RM.time);
  return '<p class="rlead">何時にやるかを自分で決めて、自分のスマホに設定しよう</p>' +
    '<div class="rtimes">' + REMIND_TIMES.map(t => `<button type="button" data-rt="${t}"${t === RM.time ? ' class="on"' : ''}>${t}</button>`).join('') + '</div>' +
    `<label class="rother">ほかの時刻 <input type="time" id="remindOther" step="300"${other ? ` value="${RM.time.padStart(5, '0')}" class="on"` : ''}></label>` +
    remindBigHTML(p) + remindSelfHTML(p);
}
// 選んだ時刻と日付を大きく出す(時刻を選ぶまでは、選ぶように出す)
function remindBigHTML(p) {
  if (!p) return '<div class="rbig none">⬆ まず、やる時刻を選ぼう</div>';
  if (p.over) return `<div class="rbig none">今日(${mdOf(KADAI.end)})が最後の日です。今日のうちに解こう</div>`;
  return `<div class="rbig"><span>あなたの時刻</span> <b>${p.time}</b><br>始まり ${mdOf(p.start, 1)} ／ 終わり ${mdOf(p.end, 1)}</div>`;
}
// 自分で設定する: iPhone と Android の手順を分ける(開いた端末に合うほうを先に開く。切りかえられる)。
// 端末がわからないときは、はじめに「使っているスマホを選ぼう」とだけ出す
function remindSelfHTML(p) {
  const os = RM.os;
  const h = '<div class="ros">' + (os ? '' : '<p class="rask">使っているスマホを選ぼう</p>') +
    [['ios', 'iPhone'], ['and', 'Android']].map(([k, nm]) => `<button type="button" data-ros="${k}"${k === os ? ' class="on"' : ''}>${nm}</button>`).join('') + '</div>';
  if (!os) return h;
  // やり方を伝えるだけ(アプリを開くボタン・リンク・ファイルのダウンロードは入れない。CLAUDE.md「わすれないように する」)
  return h + (os === 'ios' ? '<p class="rtip">iPhone では、時刻が入った状態でアラームやカレンダーを開くことはできません。下の手順で設定しよう。</p>' : '') +
    `<div class="rsteps" id="remind-${os}">${remindStepsHTML(os, p)}</div>` +
    `<p class="note">表示は機種によって少しちがいます。${mdOf(KADAI.end)} のあとは、アラームや予定を消しておこう。</p>`;
}
// 手順(選んだ時刻と日付を入れる)。ラベル・タイトルは「数学の課題」
function remindStepsHTML(os, p) {
  const ok = p && !p.over;
  const T = `<b>${ok ? p.time : '決めた時刻'}</b>`, S = `<b>${mdOf(ok ? p.start : KADAI.start)}</b>`, E = `<b>${mdOf(KADAI.end)}</b>`;
  const box = (title, items) => `<details><summary>${title}</summary><ol>${items.map(s => `<li>${s}</li>`).join('')}</ol></details>`;
  if (os === 'ios') return [
    box('⏰ 時計のアラーム', ['「時計」→「アラーム」→ 右上の「＋」', `時刻を ${T} にする`, '「繰り返し」で曜日をすべて選ぶ(「毎日」になる)', '「ラベル」に「数学の課題」→「保存」', `${E} のあとは、アラームをオフにしよう`]),
    box('✅ リマインダー', ['「リマインダー」→ 下の「新規」→「数学の課題」と入れる', `ⓘ を押して「日付」をオン → ${S}`, `「時刻」をオン → ${T}`, `「繰り返し」→「毎日」、「繰り返しを終了」→ ${E}`, '「完了」']),
    box('📅 カレンダーの予定', ['「カレンダー」→ 右上の「＋」→ タイトル「数学の課題」', `「開始」を ${S} の ${T} にする`, `「繰り返し」→「毎日」、「繰り返しを終了」→ ${E}`, '「通知」→「イベント発生時」', '「追加」'])
  ].join('');
  return [
    box('⏰ 時計のアラーム', ['「時計」→「アラーム」→「＋」', `時刻を ${T} にする`, '曜日をすべて選ぶ(毎日)', '名前(ラベル)を「数学の課題」→「保存」', `${E} のあとは、アラームをオフにしよう`]),
    box('✅ Googleタスク', ['「Googleタスク」→「＋」→「数学の課題」と入れる', `時計のマーク → 日付 ${S}、「時刻を設定」→ ${T}`, `「繰り返し」→「毎日」、終了 →「日付」${E}`, '「完了」→「保存」']),
    box('📅 Googleカレンダーの予定', ['「Googleカレンダー」→「＋」→「予定」→ タイトル「数学の課題」', `日付 ${S}、時刻 ${T}`, `「繰り返さない」を押す →「カスタム」→ 毎日、終了「日付」${E}`, '「通知を追加」→「カスタム」→「0分前」', '「保存」'])
  ].join('');
}
// コーナーの中だけを作り直す(画面全体を作り直すと、開いた見出しが閉じて一番上に戻るため)
function refreshRemind() {
  if (typeof document === 'undefined') return;   // 画面のないテストでは作らない
  const b = $('#remindBody');
  if (b) b.innerHTML = remindBodyHTML();
}
function remindPick(time) { RM.time = time; refreshRemind(); }
function keyLayout(keys) {
  const fn = keys.filter(v => !DIGIT_KEYS.includes(v));
  while (fn.length % 3) fn.push('');
  return [...fn, ...DIGIT_KEYS, 'クリア'];
}
// 回の名前。f′(x) の「′」はふつうの文字だと前後があくので、「′」をふくむ名前だけ KaTeX で表示する
// (ほかの名前は文字のまま。「√」だけ・「(1)」だけの名前を KaTeX にすると形がくずれるため)
const nameHTML = s => s.includes('′') ? mathHTML(s) : esc(s);
// 問題の図(図のない問題は空)
const figHTML = q => q.fig && typeof KFIG !== 'undefined' ? `<div class="qfig">${KFIG.draw(q.fig)}</div>` : '';
function quizHTML() {
  const c = current(), r = ROUNDS[c.n - 1], ty = r.types[c.t], q = c.q;
  const keys = keyLayout(r.keys).map(v => !v ? '<span></span>' : `<button type="button" data-key="${v}"${v === 'クリア' ? ' class="wide"' : ''}>${v}</button>`).join('');
  return testBar() +
    `<div class="qtop"><button class="back" data-go="home">◀ もどる</button><span class="group">第${c.n}回 ${nameHTML(r.name)}${P.rounds[c.n] ? '・解き直し' : ''}</span></div>` +
    `<p class="use">▶ ${mathHTML(r.use)}</p>` +
    `<div class="head"><span>問題 ${c.t + 1}/${N_TYPES}　${mathHTML(ty.name)}</span><span>正解 ${c.cleared}/${N_TYPES}</span></div>` +
    `<div class="bar"><i style="width:${c.cleared / N_TYPES * 100}%"></i></div>` +
    '<div id="quiz">' +
    `<div class="question"><div class="formula math" id="question">${questionHTML(q.q)}</div>${figHTML(q)}<div class="instruction" id="instruction">${instructionHTML(q.i)}</div></div>` +
    `<div id="normal" class="box${q.m === 'n' ? '' : ' hide'}"><div id="answer" class="field" data-field="answer" data-placeholder="答えを入力"></div></div>` +
    `<div id="fraction" class="frac${q.m === 'f' ? '' : ' hide'}"><div class="box"><div id="numerator" class="field" data-field="numerator" data-placeholder="分子"></div><div class="line"></div>` +
    '<div id="denominator" class="field" data-field="denominator" data-placeholder="分母"></div></div><div class="hint" id="fractionHint">分子を入力中(分母をタップすると分母に入力)</div></div>' +
    `<div class="keys" id="keys">${keys}</div><div id="feedback" class="hide"></div><button class="action" id="action" data-go="action" disabled>答え合わせ</button></div>`;
}
function finishHTML(f) {
  const next = f.n < N_ROUNDS ? f.n + 1 : 0, all = Object.keys(P.rounds).filter(k => P.rounds[k].done).length === N_ROUNDS;
  let msg;
  if (f.replay) msg = '解き直しができました。(解き直しでは、スタンプは増えません)';
  else if (f.stamp) msg = `今日(${mdOf(f.day, 1)})のスタンプを押しました。`;
  else if (f.inPeriod) msg = '今日のスタンプは、もう押してあります。';
  else if (f.day < KADAI.start) msg = '期間の前なので、スタンプは押せません。完了日時は「期間外」として記録しました。';
  else msg = '課題の期間が終わったので、スタンプは押せません。完了日時は「期間後」として記録しました。';
  let nx = '';
  if (!f.replay && all) nx = '<p><b>10回すべて完了しました！</b> 提出用の画面をスクリーンショットして提出しましょう。</p>';
  else if (!f.replay && next && !TEST_MODE) nx = `<p>第${next}回は、明日から解けます。</p>`;
  return testBar() + `<div class="finish"><div class="stamp">${f.stamp ? '⭐' : '✓'}</div><h2>第${f.n}回 完了！</h2><p>${msg}</p>${nx}${giftBoxHTML(f)}` +
    `<p class="count">完了 <b>${doneCount()}</b>/${N_ROUNDS}</p><button class="action" data-go="submit">提出用の画面</button>` +
    '<button class="action sub" data-go="home">はじめの画面へ</button></div>';
}
// 組・番号を選ぶ画面: はじめて「提出用の画面」を押したときと、直すときだけ出す。WH は選んでいる途中の組・番号
const WH = { k: '', n: 0, ask: false };
function whoHTML() {
  const old = whoOf(), ready = WH.k && WH.n;
  let h = testBar() + '<div class="who"><button class="back" data-go="home">◀ もどる</button><h2>組・番号を選ぼう</h2>' +
    '<p class="note">提出用の画面に出します。この端末の中だけに保存し、どこにも送りません。</p>';
  if (WH.ask && ready) {
    const w = whoText(WH);
    return h + `<div class="wask"><b>${w}</b> でよいですか？` +
      (old && (old.k !== WH.k || old.n !== WH.n) ? `<p>今は ${esc(whoText(old))} です。直すと、提出用の画面に「番号の変更」と出ます。</p>` : '') +
      '</div><button class="action" data-who="yes">はい</button><button class="action sub" data-who="no">選び直す</button></div>';
  }
  h += '<h3>組(' + KADAI.grade + '年)</h3><div class="wgrid wcls">' + WHO_CLASSES.map(k => `<button type="button" data-wk="${k}"${k === WH.k ? ' class="on"' : ''}>${k}</button>`).join('') + '</div>' +
    '<h3>番号</h3><div class="wgrid">' + Array.from({ length: WHO_MAX }, (_, i) => `<button type="button" data-wn="${i + 1}"${i + 1 === WH.n ? ' class="on"' : ''}>${i + 1}</button>`).join('') + '</div>';
  return h + `<button class="action" data-who="ask"${ready ? '' : ' disabled'}>${ready ? whoText(WH) + ' に決める' : '組と番号を選ぼう'}</button></div>`;
}
function openWho() {
  const w = whoOf();
  WH.k = w ? w.k : ''; WH.n = w ? w.n : 0; WH.ask = false;
  show('who');
}
// 提出用の画面: スマホ縦向きの1画面に収める。名前の入力欄は作らない
function submitHTML() {
  const now = nowDate(), td = dayOf(now);
  const [sy, sm, sd] = KADAI.start.split('-').map(Number), [ey, em, ed] = KADAI.end.split('-').map(Number);
  const first = new Date(sy, sm - 1, sd), last = new Date(ey, em - 1, ed);
  first.setDate(first.getDate() - first.getDay());          // 期間の最初の日の週の日曜日から
  last.setDate(last.getDate() + 6 - last.getDay());         // 期間の最後の日の週の土曜日まで
  let cal = WEEK.split('').map(w => `<div class="wk">${w}</div>`).join('');
  for (const d = new Date(first.getTime()); d <= last; d.setDate(d.getDate() + 1)) {
    const k = dayOf(d), inp = inPeriod(k), st = inp && P.stamps.includes(k);
    const label = d.getDate() === 1 || k === KADAI.start ? `${d.getMonth() + 1}/${d.getDate()}` : String(d.getDate());
    cal += `<div class="cd${inp ? '' : ' out'}${st ? ' stamp' : ''}${k === td ? ' today' : ''}"><small>${label}</small>${st ? '⭐' : ''}</div>`;
  }
  const rs = ROUNDS.map((r, i) => {
    const rec = P.rounds[i + 1];
    return `<li><span>第${i + 1}回</span>${rec && rec.done ? `<b>${mdhm(rec.at)}</b>${rec.inPeriod ? '' : `<em>${outOf(rec.day)}</em>`}` : '<i>－</i>'}</li>`;
  }).join('');
  const stamps = P.stamps.filter(inPeriod).length, w = whoOf();
  // 確認モードは、上の1行を切り取っても本物に見えないように、画面全体に文字を重ねる
  const mark = TEST_MODE ? `<div class="wmark" aria-hidden="true">${'<span>確認モード</span>'.repeat(6)}</div>` : '';
  return '<div class="submit">' + mark + (TEST_MODE ? '<p class="testmark">先生用 確認モード(提出には使えません)</p>' : '') +
    `<div class="swho"><b>${w ? esc(whoText(w)) : '組・番号 未設定'}</b>${w && w.changes ? `<em>番号の変更 ${Number(w.changes)}回(${esc(mdhm(String(w.changedAt)))})</em>` : ''}</div>` +
    `<div class="shead"><div><span class="tag">${KADAI.season}</span><h2>${KADAI.title}</h2><p>科目 ${KADAI.subjectName}　期間 ${mdOf(KADAI.start, 1)}〜${mdOf(KADAI.end, 1)}</p></div>` +
    `<div class="big">完了<b>${doneCount()}</b><small>/${N_ROUNDS}</small></div></div>` +
    `<div class="scal">${cal}</div><ol class="slist">${rs}</ol>` +
    `<p class="snote">スタンプ ${stamps}個　この画面を開いた日時 ${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()} ${pad2(now.getHours())}:${pad2(now.getMinutes())}</p>` +
    `<p class="snote reward">${REWARD}</p><div class="sbtns"><button class="back" data-go="home">◀ もどる</button><button class="back" data-go="who">組・番号を直す</button></div></div>`;
}

/* ============================================================
 * 7. 画面の動き
 * ============================================================ */
const $ = s => document.querySelector(s);
let view = 'home', checked = false, lastResult = null, finishInfo = null, active = 'answer';
const raw = { answer: '', numerator: '', denominator: '' };   // 入力欄ごとの、入力された文字

function show(v) {
  if (v === 'submit' && !whoOf()) return openWho();   // まだ組・番号を選んでいなければ、先に選んでもらう
  view = v;
  if (v === 'quiz') {
    checked = false;
    lastResult = null;
    raw.answer = raw.numerator = raw.denominator = '';
    active = current().q.m === 'f' ? 'numerator' : 'answer';
  }
  $('#app').innerHTML = v === 'home' ? homeHTML() : v === 'quiz' ? quizHTML() : v === 'finish' ? finishHTML(finishInfo) : v === 'who' ? whoHTML() : submitHTML();
  document.body.className = 'v-' + v;
  if (v === 'quiz') { drawFields(); updateAction(); }
  if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, 0);
}
function drawFields() {
  ['answer', 'numerator', 'denominator'].forEach(id => {
    const e = $('#' + id);
    if (!e) return;
    e.innerHTML = raw[id] ? `<span class="math">${visual(raw[id])}</span>` : '';
    if (e.classList) e.classList.toggle('on', id === active);
  });
  const h = $('#fractionHint');
  if (h) h.textContent = active === 'denominator' ? '分母を入力中(分子をタップすると分子に入力)' : '分子を入力中(分母をタップすると分母に入力)';
}
function filled() {
  const q = current().q;
  return q.m === 'f' ? raw.numerator && raw.denominator : raw.answer;
}
function updateAction() { $('#action').disabled = !checked && !filled(); }
// キーを押したとき(毎日3分数学と同じ動き。「上付き」は1回目で上付きを始め、2回目で終える)
function keyPress(v) {
  if (checked) return;
  const r = raw[active];
  if (v === '⌫') raw[active] = r.endsWith('^{') ? r.slice(0, -2) : r.slice(0, -1);
  else if (v === 'クリア') raw[active] = '';
  else if (v === '上付き') {
    const open = (r.match(/\^\{/g) || []).length > (r.match(/\}/g) || []).length;
    raw[active] = r + (open ? '}' : '^{');
  }
  else raw[active] = r + v;
  drawFields();
  updateAction();
}
function doCheck() {
  const q = current().q;
  lastResult = answer(q.m === 'f' ? { num: raw.numerator, den: raw.denominator } : { answer: raw.answer });
  checked = true;
  const fb = $('#feedback'), ok = lastResult.ok;
  fb.className = 'feedback ' + (ok ? 'ok' : 'ng');
  fb.innerHTML = (ok ? '✓ 正解です' : 'もう一歩。正解は ' + answerHTML(q.x)) + kaiHTML(q) +
    (ok ? '' : '<p class="retrynote">解説を読んだら、下のボタンで同じ型の別の問題を解きます。</p>');
  $('#action').textContent = ok ? (lastResult.last ? '完了！' : '次の問題') : '同じ型の別の問題で解き直す';
  $('#action').disabled = false;
  if (fb.scrollIntoView) fb.scrollIntoView({ block: 'nearest' });
}
function onAction() {
  if (!checked) return doCheck();
  if (lastResult.ok) {
    const res = nextQuestion();
    if (res) { finishInfo = res; show('finish'); } else show('quiz');
  } else { retrySame(); show('quiz'); }
}
function onClick(e) {
  const b = e.target.closest && e.target.closest('[data-key],[data-go],[data-round],[data-field],[data-rt],[data-ros],[data-wk],[data-wn],[data-who]');
  if (!b || b.disabled) return;
  const ds = b.dataset;
  if (ds.rt) remindPick(ds.rt);                               // わすれないように する: 時刻のボタン
  else if (ds.ros) { RM.os = ds.ros; refreshRemind(); }       // わすれないように する: iPhone・Android の切りかえ
  else if (ds.wk) { WH.k = ds.wk; refreshWho(); }             // 組・番号の画面
  else if (ds.wn) { WH.n = Number(ds.wn); refreshWho(); }
  else if (ds.who === 'ask') { WH.ask = true; show('who'); }
  else if (ds.who === 'no') { WH.ask = false; show('who'); }
  else if (ds.who === 'yes') { if (setWho(WH.k, WH.n)) show('submit'); }
  else if (ds.go === 'who') openWho();
  else if (ds.key !== undefined) keyPress(ds.key);
  else if (ds.field) { if (!checked) { active = ds.field; drawFields(); } }
  else if (ds.round) { if (beginRound(Number(ds.round))) show('quiz'); }
  else if (ds.go === 'action') onAction();
  else if (ds.go === 'reset') {
    if (TEST_MODE && confirm('確認モードの記録を消します(本番の記録は変わりません)。')) { P = blankState(); save(); show('home'); }
  }
  else show(ds.go);
}
// 選んだところだけを変える(画面の一番上に戻さない)
function refreshWho() { $('#app').innerHTML = whoHTML(); }
function startUI() {
  document.body.insertAdjacentHTML('afterbegin', '<main id="app"></main>');
  $('#app').addEventListener('click', onClick);
  $('#app').addEventListener('change', onChange);
  show('home');
}
// わすれないように する: 「ほかの時刻」(「07:05」→「7:05」)
function onChange(e) {
  const t = e.target;
  if (t && t.id === 'remindOther' && /^\d{2}:\d{2}$/.test(t.value || '')) remindPick(t.value.replace(/^0(?=\d)/, ''));
}
// テストでは KK_NO_UI を置いて、画面を作らずに読みこむ
if (typeof document !== 'undefined' && typeof KK_NO_UI === 'undefined') startUI();
