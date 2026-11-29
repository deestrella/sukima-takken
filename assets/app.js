// 宅建プラス — 一問一答・まとめ・用語集をつなげた学習ページ
'use strict';

const STORE_KEY = 'tk-state';
const DAY = 24 * 60 * 60 * 1000;
// 正解するたびに箱が1つ上がり、次に出るまでの日数がのびる
const INTERVALS = [0, 1, 3, 7, 14, 30, 60];
const DAILY = 10; // 今日の問題の上限

let D = null;          // 読み込んだデータ
let st = { q: {} };    // 学習記録
let session = null;    // 一問一答の進行中の状態

// ---------- 保存 ----------
function load() {
  try { const s = JSON.parse(localStorage.getItem(STORE_KEY)); if (s && s.q) st = s; } catch (e) {}
}
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (e) {}
}
// 解いている途中の状態。まとめやホームに行っても、アプリを閉じても、続きから出す(12時間まで)
const SESSION_KEY = 'tk-session';
const SESSION_TTL = 12 * 60 * 60 * 1000;
function saveSession() {
  try {
    if (!session) { localStorage.removeItem(SESSION_KEY); return; }
    const { key, i, ok, answered, label } = session;
    localStorage.setItem(SESSION_KEY, JSON.stringify({ key, ids: session.list.map(q => q.id), i, ok, answered, label, at: Date.now() }));
  } catch (e) {}
}
function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (!s || !Array.isArray(s.ids) || Date.now() - s.at > SESSION_TTL) return null;
    const list = s.ids.map(id => byId(allQ(), id));
    if (list.some(q => !q) || s.i >= list.length) return null; // 問題が変わった・もう終わっている
    return { key: s.key, list, i: s.i, ok: s.ok, answered: s.answered, label: s.label };
  } catch (e) { return null; }
}
const inProgress = () => session && session.list.length && session.i < session.list.length;
// 記録を文字列(コード)にする・戻す。日本語がないので base64 でそのまま運べる
const CODE_HEAD = 'TK1:';
function exportCode() {
  // 数字の4択の ID には日本語が入るので、UTF-8 にしてから base64 にする(前の英数字だけのコードもそのまま読める)
  return CODE_HEAD + btoa(unescape(encodeURIComponent(JSON.stringify({ q: st.q, saves: st.saves || [], trap: st.trap || null, at: Date.now() }))));
}
function parseCode(text) {
  const s = String(text || '').replace(/\s+/g, '');
  if (!s.startsWith(CODE_HEAD)) return null;
  try { const o = JSON.parse(decodeURIComponent(escape(atob(s.slice(CODE_HEAD.length))))); return o && o.q && typeof o.q === 'object' ? o : null; } catch (e) { return null; }
}
// 読み込みは「合わせる」。同じ問題は、たくさん解いている方(同じならあとに出る方)を残す。今の記録は消さない
// セーブの控え(saves)は日時で重なりを除いて合わせ、ひっかけの数(trap)は多く数えている方を残す
function mergeRecords(o) {
  let n = 0;
  for (const [id, r] of Object.entries(o.q || {})) {
    if (!r || typeof r.box !== 'number' || typeof r.due !== 'number') continue;
    const cur = st.q[id];
    if (!cur || r.seen > cur.seen || (r.seen === cur.seen && r.due > cur.due)) { st.q[id] = { box: r.box, due: r.due, seen: r.seen || 0, wrong: r.wrong || 0 }; n++; }
  }
  if (Array.isArray(o.saves)) {
    const by = new Map((st.saves || []).map(s => [s.at, s]));
    for (const s of o.saves) if (s && typeof s.at === 'number' && s.f && s.k && !by.has(s.at)) by.set(s.at, s);
    st.saves = [...by.values()].sort((a, b) => a.at - b.at).slice(-SAVES_MAX);
  }
  const tn = t => t ? (t.xn || 0) + (t.on || 0) : -1;
  if (o.trap && tn(o.trap) > tn(st.trap)) st.trap = o.trap;
  save();
  return n;
}

// ---------- 復習の仕組み ----------
// ans: ○×の問題で押した答え(true=○)。ひっかけの数え上げに使う
function record(id, correct, now = Date.now(), ans) {
  if (typeof ans === 'boolean') {
    const t = st.trap = st.trap || { xn: 0, xo: 0, on: 0, ox: 0 };
    const rightIsO = correct ? ans : !ans;
    if (rightIsO) { t.on++; if (!ans) t.ox++; } else { t.xn++; if (ans) t.xo++; }
  }
  const r = st.q[id] || { box: 0, due: 0, seen: 0, wrong: 0 };
  r.seen++;
  if (correct) { r.box = Math.min(r.box + 1, INTERVALS.length - 1); }
  else { r.box = 0; r.wrong++; }
  // 間違えた問題は、すぐ次の回ではなく少し時間をおいて出す
  r.due = now + (correct ? INTERVALS[r.box] * DAY : WRONG_WAIT);
  st.q[id] = r;
  save();
}
const WRONG_WAIT = 20 * 60 * 1000; // 間違えた問題が次に出るまで(20分)
const REVIEW_MAX = 5;              // 1回のうち復習は多くてこれだけ。残りは新しい問題
const shuffle = xs => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 新しい問題を分野ごとにまぜ、分野を順にまわして1問ずつ取る(同じ分野ばかり続かないように)
function spread(qs) {
  const by = new Map();
  for (const q of shuffle(qs)) { const f = (topic(q.topic) || {}).field || ''; if (!by.has(f)) by.set(f, []); by.get(f).push(q); }
  const lanes = shuffle([...by.values()]), out = [];
  while (lanes.some(l => l.length)) for (const l of lanes) if (l.length) out.push(l.shift());
  return out;
}
// 今日のおまかせ: 復習の時期が来たもの(多くて5問) + 新しい問題。足りなければ復習を増やす。並びはまぜる
function todaySet(pool, now = Date.now()) {
  const due = pool.filter(q => st.q[q.id] && st.q[q.id].due <= now)
    .sort((a, b) => st.q[a.id].due - st.q[b.id].due);
  const fresh = spread(pool.filter(q => !st.q[q.id]));
  const review = due.slice(0, REVIEW_MAX);
  const list = review.concat(fresh.slice(0, DAILY - review.length));
  return shuffle(list.concat(due.slice(REVIEW_MAX, REVIEW_MAX + DAILY - list.length)));
}
// 範囲をえらんで解くとき: 上と同じ + 足りなければ残り(次に出る予定が近い順)
function pickSet(pool, now = Date.now()) {
  const first = todaySet(pool, now);
  if (first.length >= DAILY) return first;
  const rest = pool.filter(q => !first.includes(q)).sort((a, b) => st.q[a.id].due - st.q[b.id].due);
  return shuffle(first.concat(rest.slice(0, DAILY - first.length)));
}
// ---------- 数字の4択(数字まとめから自動で作る) ----------
// はずれは、正解の数字の1つを「まちがえやすい近い数字」に入れかえて作る
const LADDER = [0.1, 0.2, 0.25, 0.3, 0.5, 0.8, 1, 1.2, 1.4, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 20, 23, 25, 30, 31, 34, 40, 45, 50, 60, 66, 70, 80, 90, 100, 120, 150, 200, 250, 300, 400, 500, 600, 700, 800, 1000, 1500, 2000, 3000, 5000, 10000, 20000, 30000, 50000];
const DENOM = [2, 3, 4, 5, 6, 10]; // 「〇分の」の分母に使う数
// 日をもとにした決まった乱数(同じ日は同じ選択肢・並び。途中から再開しても変わらない)
function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
const cleanVal = v => v.replace(/[（(][^）)]*[）)]/g, '').trim();
function numChoices(value, seed) {
  const base = cleanVal(value);
  const re = /\d[\d,]*(?:\.\d+)?/g;
  const nums = [...base.matchAll(re)].map(m => ({ s: m[0], i: m.index, n: Number(m[0].replace(/,/g, '')) }))
    .filter(x => !/^[戸件]/.test(base.slice(x.i + x.s.length))); // 「1戸」「1件」の数は変えない
  if (!nums.length) return null;
  const rnd = seeded(seed), fmt = (n, like) => like.includes(',') || n >= 1000 && /,/.test(base) ? n.toLocaleString('en-US') : String(n);
  const all = nums.map(x => x.n), outs = new Set([base]);
  for (let tries = 0; outs.size < 4 && tries < 60; tries++) {
    const x = nums[Math.floor(rnd() * nums.length)];
    const isDen = base.slice(x.i + x.s.length).startsWith('分の');
    const near = (isDen ? DENOM : LADDER).filter(n => n !== x.n && n >= x.n / 4 && n <= x.n * 4 && !all.includes(n) && (Number.isInteger(x.n) ? Number.isInteger(n) : true));
    if (!near.length) continue;
    // 近い数字ほど選ばれやすく
    near.sort((a, b) => Math.abs(Math.log(a / x.n)) - Math.abs(Math.log(b / x.n)));
    const n = near[Math.floor(Math.pow(rnd(), 1.5) * Math.min(near.length, 6))];
    const s = base.slice(0, x.i) + fmt(n, x.s) + base.slice(x.i + x.s.length);
    if (/(\d+)分の(\d+)/.test(s) && s.match(/(\d+)分の(\d+)/g).some(f => { const [a, b] = f.split('分の').map(Number); return b >= a; })) continue; // 2分の3 のような形はださない
    outs.add(s);
  }
  if (outs.size < 4) return null;
  const xs = [...outs], out = [];
  while (xs.length) out.push(xs.splice(Math.floor(rnd() * xs.length), 1)[0]);
  return { choices: out, correct: base };
}
function buildNumQ(numbers) {
  return (numbers || []).flatMap(g => g.items.map(it => {
    const t = byId(D.topics, it.topic);
    return { id: 'num:' + it.label, kind: 'num', field: g.field, topic: it.topic, text: `${it.label}は?`, label: it.label, full: it.value, checked: t ? t.checked : null };
  })).filter(q => numChoices(q.full, q.id));
}
// ---------- 文章の4択(data/mc.json) ----------
function buildMcQ(mc) {
  return (mc || []).map(q => { const t = byId(D.topics, q.topic); return { ...q, kind: 'mc', field: t ? t.field : null }; });
}
// 並びは日ごとの乱数でまぜる(同じ日は同じ並び)
function mcChoices(q, seed) {
  const rnd = seeded(seed), xs = q.choices.slice(), out = [];
  while (xs.length) out.push(xs.splice(Math.floor(rnd() * xs.length), 1)[0]);
  return { choices: out, correct: q.choices[q.answer] };
}
const today = () => new Date().toLocaleDateString('ja-JP');
const choicesOf = q => q.kind === 'mc' ? mcChoices(q, q.id + today()) : numChoices(q.full, q.id + today());
const allQ = () => D.questions.concat(D.numq, D.mcq);
const NUM_MAX = 3; // 10問のうち、4択(数字と文章を合わせて)は多くてこれだけ
const MC_MAX = 2;  // そのうち文章の4択は多くてこれだけ

// まちがえたことがあって、まだ身についていない問題(箱の低い順)
const weakPool = () => allQ().filter(q => st.q[q.id] && st.q[q.id].wrong > 0 && st.q[q.id].box < 3)
  .sort((a, b) => st.q[a.id].box - st.q[b.id].box || st.q[b.id].wrong - st.q[a.id].wrong);
// ---------- 分析(結果をセーブの画面) ----------
const SAVES_MAX = 20;   // セーブの控えはこれだけ残す
const RADAR_MIN = 5;    // 分野の正解率を出すのに要る、解いた回数
const kindOf = q => q.kind || 'ox';
const fieldOf = q => q.field || (topic(q.topic) || {}).field;
// 正解率 = (解いた回数 − 間違えた回数) ÷ 解いた回数。a = [seen, wrong]
const rate = a => a && a[0] ? (a[0] - a[1]) / a[0] : null;
const pctText = r => r === null ? 'まだ' : Math.round(r * 100) + '%';
function stats() {
  const f = {}, k = { ox: [0, 0], num: [0, 0], mc: [0, 0] }, tp = {};
  for (const q of allQ()) {
    const r = st.q[q.id];
    if (!r || !r.seen) continue;
    const fid = fieldOf(q), kd = kindOf(q);
    f[fid] = f[fid] || [0, 0]; f[fid][0] += r.seen; f[fid][1] += r.wrong;
    k[kd][0] += r.seen; k[kd][1] += r.wrong;
    const t = tp[q.topic] = tp[q.topic] || { id: q.topic, seen: 0, wrong: 0, weak: 0 };
    t.seen += r.seen; t.wrong += r.wrong;
    if (r.wrong > 0 && r.box < 3) t.weak++;
  }
  return { f, k, topics: Object.values(tp) };
}
const totalOf = k => Object.values(k || {}).reduce((s, a) => [s[0] + a[0], s[1] + a[1]], [0, 0]);
// 苦手テーマ: 3回以上解いて間違いがあるもの。まだ身についていない問題が多い順 → 正解率の低い順
const weakTopics = s => s.topics.filter(t => t.seen >= 3 && t.wrong > 0 && topic(t.id))
  .sort((a, b) => b.weak - a.weak || rate([a.seen, a.wrong]) - rate([b.seen, b.wrong])).slice(0, 5);
const radarFields = () => D.fields.filter(x => fieldPool(x.id).length);
const shortName = n => n.replace(/[(（].*[)）]/, '');
function addSave(now = Date.now()) {
  const s = stats();
  // 前のセーブから1問も解いていなければ、前のセーブを置きかえる(同じ中身が並ばないように)
  const xs = (st.saves || []).slice();
  if (xs.length && totalOf(xs[xs.length - 1].k)[0] === totalOf(s.k)[0]) xs.pop();
  st.saves = xs.concat({ at: now, f: s.f, k: s.k }).slice(-SAVES_MAX);
  save();
}
// 比べる相手: いまと解いた回数がちがう、いちばん新しいセーブ
const prevSave = cur => (st.saves || []).slice().reverse().find(sv => totalOf(sv.k)[0] !== totalOf(cur.k)[0]) || null;
function radarSvg(cur, prev) {
  const fs = radarFields(), n = fs.length, cx = 180, cy = 150, R = 92;
  const pt = (i, v) => { const a = -Math.PI / 2 + 2 * Math.PI * i / n; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
  const poly = vs => vs.map((v, i) => pt(i, v || 0).map(x => x.toFixed(1)).join(',')).join(' ');
  const val = src => fs.map(x => { const a = src && src[x.id]; return a && a[0] >= RADAR_MIN ? rate(a) : null; });
  const cv = val(cur), pv = prev ? val(prev) : null;
  const grid = [0.25, 0.5, 0.75, 1].map(g => `<polygon class="rd-grid" points="${poly(fs.map(() => g))}"/>`).join('')
    + fs.map((_, i) => { const [x, y] = pt(i, 1); return `<line class="rd-grid" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
  const labels = fs.map((x, i) => {
    const [px, py] = pt(i, 1.2), anc = px < cx - 8 ? 'end' : px > cx + 8 ? 'start' : 'middle';
    return `<text class="rd-l" x="${px.toFixed(1)}" y="${(py - 4).toFixed(1)}" text-anchor="${anc}">${esc(x.icon)}${esc(shortName(x.name))}<tspan class="rd-v${cv[i] === null ? ' rd-na' : ''}" x="${px.toFixed(1)}" dy="1.25em">${pctText(cv[i])}</tspan></text>`;
  }).join('');
  const dots = cv.map((v, i) => v === null ? '' : (([x, y]) => `<circle class="rd-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>`)(pt(i, v))).join('');
  return `<svg class="radar" viewBox="0 0 360 300" role="img" aria-label="分野ごとの正解率のレーダーチャート">
    ${grid}${pv && pv.some(v => v !== null) ? `<polygon class="rd-prev" points="${poly(pv)}"/>` : ''}
    ${cv.some(v => v !== null) ? `<polygon class="rd-cur" points="${poly(cv)}"/>` : ''}${dots}${labels}</svg>`;
}
// セーブごとの全体の正解率の線
function lineSvg(saves) {
  const ps = saves.map(s => ({ at: s.at, r: rate(totalOf(s.k)) })).filter(p => p.r !== null);
  if (ps.length < 2) return '';
  const W = 320, H = 130, L = 34, T = 12, B = 24, w = W - L - 10, h = H - T - B;
  const xy = (p, i) => [L + w * i / (ps.length - 1), T + h * (1 - p.r)];
  const d = (at => new Date(at).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }));
  return `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="セーブごとの正解率">
    ${[0, 0.5, 1].map(g => `<line class="rd-grid" x1="${L}" x2="${W - 10}" y1="${T + h * (1 - g)}" y2="${T + h * (1 - g)}"/><text class="ln-y" x="${L - 4}" y="${T + h * (1 - g) + 4}" text-anchor="end">${g * 100}%</text>`).join('')}
    <polyline class="ln" points="${ps.map((p, i) => xy(p, i).map(x => x.toFixed(1)).join(',')).join(' ')}"/>
    ${ps.map((p, i) => { const [x, y] = xy(p, i); return `<circle class="rd-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3"/>`; }).join('')}
    <text class="ln-y" x="${L}" y="${H - 6}">${d(ps[0].at)}</text><text class="ln-y" x="${W - 10}" y="${H - 6}" text-anchor="end">${d(ps[ps.length - 1].at)}</text></svg>`;
}
function analysisHtml() {
  const cur = stats(), tot = totalOf(cur.k);
  if (tot[0] < 10) return shiba('think', `<p>分析するには、もう少し解いてほしいワン。まず10問いってみよう(いま${tot[0]}回)</p>`, 'mini')
    + `<a class="btn wide" href="#/quiz">今日の問題をはじめる ▶</a>`;
  const prev = prevSave(cur), fs = radarFields();
  const ok = id => cur.f[id] && cur.f[id][0] >= RADAR_MIN;
  // 柴犬のひとこと: 前回からいちばんのびた分野 → なければ、いちばん低い分野
  let best = null;
  if (prev) for (const x of fs) { const a = rate(prev.f[x.id]), b = rate(cur.f[x.id]); if (ok(x.id) && prev.f[x.id] && prev.f[x.id][0] >= RADAR_MIN && b - a >= 0.03 && (!best || b - a > best.d)) best = { x, a, b, d: b - a }; }
  const low = fs.filter(x => ok(x.id)).sort((a, b) => rate(cur.f[a.id]) - rate(cur.f[b.id]))[0];
  const msg = best ? `<p>前のセーブより、<strong>${esc(shortName(best.x.name))}</strong>が ${pctText(best.a)} → ${pctText(best.b)} にのびたワン!</p>`
    : low ? `<p><strong>${esc(shortName(low.name))}</strong>(${pctText(rate(cur.f[low.id]))})が、ちょっと苦手かもワン。下のテーマから解いてみよう</p>`
    : '<p>分野ごとに5回ずつ解くと、チャートの形が見えてくるワン</p>';
  const kinds = [['ox', '○×'], ['num', '数字の4択'], ['mc', '文章の4択']].map(([id, name]) => {
    const r = rate(cur.k[id]);
    return `<li><span class="bar-l">${name}</span><span class="kbar"><span style="width:${r === null ? 0 : Math.round(r * 100)}%"></span></span><span class="bar-v">${pctText(r)}</span></li>`;
  }).join('');
  const t = st.trap, xr = t && t.xn >= 10 ? t.xo / t.xn : null, or = t && t.on >= 10 ? t.ox / t.on : null;
  const trap = xr === null ? '<p class="muted small">ひっかけの傾向: ○×を「×が正解」の問題で10問ほど解くと出ます(11/29から記録)</p>'
    : `<p class="small">「×が正解」の問題で○と答えた: <strong>${Math.round(xr * 100)}%</strong>(${t.xo}/${t.xn})${or !== null ? ` / 「○が正解」で×と答えた: ${Math.round(or * 100)}%` : ''}</p>
      ${or !== null && xr - or >= 0.1 ? '<p class="small">→ <mark class="diff">ひっかけ(一部だけ入れかえた文)に乗りやすい</mark>かも。「どこが違うか」を探しながら読もう</p>' : ''}`;
  const wt = weakTopics(cur);
  const line = lineSvg(st.saves || []);
  return `
    ${shiba('say', msg, 'mini')}
    <div class="card">${radarSvg(cur.f, prev && prev.f)}
      <p class="muted small rd-key"><span class="rd-k-cur"></span>いま ${prev ? `<span class="rd-k-prev"></span>前のセーブ(${new Date(prev.at).toLocaleDateString('ja-JP')})` : ''} ・解いた回数が${RADAR_MIN}回未満の分野は「まだ」</p></div>
    <h2>📈 傾向</h2>
    <div class="card">
      ${line ? `<p class="small"><b>セーブごとの正解率</b></p>${line}` : '<p class="muted small">セーブを2回すると、正解率の移り変わりが線で出ます</p>'}
      <p class="small"><b>問題の形ごとの正解率</b></p><ul class="bars">${kinds}</ul>
      ${trap}
    </div>
    <h2>🎯 ここが分かってないかも</h2>
    ${wt.length ? `<ul class="weak">${wt.map(x => { const tp = topic(x.id); return `
      <li><p><b>${esc(tp.title)}</b> <span class="muted small">${esc(shortName(field(tp.field)?.name || ''))}</span></p>
        <p class="muted small">正解率 ${pctText(rate([x.seen, x.wrong]))}(${x.seen}回中 ${x.wrong}回まちがい)${x.weak ? `・まだ身についていない問題 ${x.weak}問` : ''}</p>
        <p class="weak-btns"><a class="chip" href="#/topic/${tp.id}">まとめを読む</a><a class="chip" aria-pressed="true" href="#/quiz?w=${tp.id}">ここを解く ▶</a></p></li>`; }).join('')}</ul>`
      : '<p class="muted">いまのところ、苦手なテーマは見つかっていないワン。</p>'}`;
}

const freqPool = () => D.questions.filter(q => { const t = byId(D.topics, q.topic); return t && t.freq; });
const fieldPool = f => D.questions.filter(q => { const t = byId(D.topics, q.topic); return t && t.field === f; });

// ---------- 道具 ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s ?? '').normalize('NFKC').toLowerCase();
const byId = (arr, id) => arr.find(x => x.id === id);
const field = id => byId(D.fields, id);
const topic = id => byId(D.topics, id);
const term = id => byId(D.terms, id);
const draft = item => item.checked ? '' : '<span class="draft">下書き・未確認</span>';
// 宅建の過去問でよく出るテーマの印。freq: 'a'(毎年出る) / 'b'(よく出る)
const hindo = t => t && t.freq ? `<span class="hindo hindo-${t.freq}">${t.freq === 'a' ? '🔥毎年出る' : '⭐よく出る'}</span>` : '';
const figure = id => {
  const f = (window.TK_FIGS || {})[id];
  return f ? `<figure class="fig" data-fig="${esc(id)}">${f.svg}<figcaption>${esc(f.caption)}</figcaption></figure>` : '';
};
const table = t => t ? `<div class="tbl"><table><thead><tr>${t.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
  <tbody>${t.rows.map(r => `<tr>${r.map((c, i) => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
// ○×の早見表(用途地域など)。cells は '○' / '×' / '△数字'
const mxCell = c => c === '○' ? '<td class="mx-o">○</td>' : c === '×' ? '<td class="mx-x">×</td>'
  : `<td class="mx-t">△<small>${esc(c.slice(1))}</small></td>`;
const matrix = m => {
  if (!m) return '';
  const gOf = []; m.groups.forEach(([n, , cls]) => { for (let i = 0; i < n; i++) gOf.push(cls); });
  return `<h2>どこに何が建てられる?</h2>
  <p class="muted"><span class="mx-o mx-key">○</span>建てられる <span class="mx-x mx-key">×</span>建てられない <span class="mx-t mx-key">△</span>条件つき(数字は床面積の上限㎡)。表は横にずらせます</p>
  <div class="mx-wrap"><table class="mx"><thead>
    <tr><th class="mx-corner" rowspan="2">建物</th>${m.groups.map(([n, name, cls]) => `<th colspan="${n}" class="mx-g ${cls}">${esc(name)}</th>`).join('')}</tr>
    <tr>${m.cols.map((c, i) => `<th class="mx-c ${gOf[i]}">${esc(c)}</th>`).join('')}</tr>
  </thead><tbody>${m.rows.map(r => `<tr><th>${esc(r.label)}</th>${r.cells.map(mxCell).join('')}</tr>`).join('')}</tbody></table></div>
  ${m.notes && m.notes.length ? `<ul class="mx-notes">${m.notes.map(n => `<li>${rich(n)}</li>`).join('')}</ul>` : ''}`;
};
// 柴犬が吹き出しで話す。kind: 'say'(説明) / 'think'(悩む)
// genba(現場・ヘルメット) / joy(喜ぶ)
const SHIBA = { say: 'assets/shiba.webp', think: 'assets/shiba-think.webp', genba: 'assets/shiba-genba.webp', joy: 'assets/shiba-yorokobi.webp' };
const shiba = (kind, inner, cls = '') => `<div class="shiba-say ${cls}">
  <img class="shiba" src="${SHIBA[kind]}" alt="" width="84" height="110">
  <div class="bubble">${inner}</div></div>`;
const chui = text => text ? `<div class="chui"><p class="chui-h"><img src="${SHIBA.think}" alt="" width="34" height="44">まちがえやすいポイント</p><p>${rich(text)}</p></div>` : '';
const fyi = (lines, genba = false) => {
  const xs = [].concat(lines || []);
  const head = genba ? `<img class="fyi-shiba" src="${SHIBA.genba}" alt="" width="34" height="44">` : '💬';
  return xs.length ? `<div class="fyi"><p class="fyi-h">${head} 現場ではこう言う・実務メモ <span>FYI</span></p>
    <ul>${xs.map(x => `<li>${rich(x)}</li>`).join('')}</ul>
    <p class="fyi-note">言い方や運用は、職場や地域によって違うことがあります。</p></div>` : '';
};
// 強調: **大事** → 太字、==ちがい== → マーカー(文字を安全にしてから置きかえる)
const rich = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/==(.+?)==/g, '<mark class="diff">$1</mark>');
// ○×の短い解説: 強調がなければ、数字(単位つき)と「できない」などの結論を2か所まで自動で太字にする
const AUTO_NUM = /\d[\d,.]*(?:週間に\d+回|分の\d+|㎡|ha|cm|m|年|か月|日|週間|万円|円|%)(?:以上|以下|未満|以内|まで|をこえる)?/g;
const AUTO_END = /(できない|できません|いらない|いりません|不要|無効|取り消せない|取り消せません|かからない|かかりません|あたらない|あたりません|問わない|建てられない|建てられません)/g;
function autoEm(s) {
  if (!s || /\*\*|==/.test(s)) return s;
  const hits = [...s.matchAll(AUTO_NUM)].concat([...s.matchAll(AUTO_END)]).slice(0, 2).sort((a, b) => b.index - a.index);
  for (const m of hits) s = s.slice(0, m.index) + '**' + m[0] + '**' + s.slice(m.index + m[0].length);
  return s;
}
// 一般(法律)と川崎市を並べて比べる
const hikaku = rows => rows && rows.length ? `<h2>一般と川崎市のちがい</h2><div class="hikaku">${rows.map(r => `
  <div class="hk-row"><p class="hk-pt">${esc(r.point)}</p>
    <div class="hk-pair"><div class="hk-ippan"><span class="hk-lbl">一般(法律)</span>${rich(r.ippan)}</div>
    <div class="hk-kawa"><span class="hk-lbl">🏙️ 川崎市</span>${rich(r.kawasaki)}</div></div></div>`).join('')}</div>
  <p class="fyi-note"><mark class="diff">色の帯</mark> は、一般とちがうところです。</p>` : '';
// 出どころ(公式ページへのリンク)
const sources = xs => xs && xs.length ? `<div class="src"><p class="src-h">📎 出どころ(公式ページ)</p><ul>${xs.map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)} ↗</a></li>`).join('')}</ul><p class="fyi-note">開くには電波が必要です。</p></div>` : '';
const basisLine = b => b ? `<p class="basis">根拠: ${esc([].concat(b).join(' / '))}</p>` : '';

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { parts, params: new URLSearchParams(qs || '') };
}

// ---------- 画面 ----------
function viewHome() {
  const now = Date.now();
  const today = todaySet(D.questions, now).length;
  const all = allQ();
  const learned = all.filter(q => st.q[q.id] && st.q[q.id].box >= 3).length;
  const pct = all.length ? Math.round(learned / all.length * 100) : 0;
  const h = new Date().getHours();
  const hello = h < 11 ? 'おはよう!' : h < 17 ? 'こんにちは!' : 'おつかれさま!';
  const msg = today ? `今日は${today}問いってみよう。1問30秒で大丈夫だワン` : '今日の問題はぜんぶ終わったワン。まとめを読んでみる?';
  return `
    ${shiba('say', `<p class="tatoe-h">${hello}</p><p>${msg}</p>`, 'home-say')}
    <h1>きょうの学習</h1>
    <div class="card">
      <div class="stat">
        <div><b>${today}</b><span class="muted">今日の問題</span></div>
        <div><b>${learned}</b><span class="muted">身についた</span></div>
        <div><b>${all.length}</b><span class="muted">全部の問題</span></div>
      </div>
      <div class="progress" aria-label="身についた割合 ${pct}%"><span style="width:${pct}%"></span></div>
      <p class="muted small q-breakdown">○× ${D.questions.length}問・数字の4択 ${D.numq.length}問・文章の4択 ${D.mcq.length}問</p>
    </div>
    ${inProgress() ? `<a class="btn wide" href="${esc(session.key)}">続きから解く(${session.i + 1} / ${session.list.length}) ▶</a>`
      : `<a class="btn wide" href="#/quiz">今日の問題をはじめる ▶</a>`}
    <div class="quick">
      <a href="#/practice"><span>🎯</span>解き方をえらぶ</a>
      <a href="#/numbers"><span>🔢</span>数字まとめ</a>
      <a href="#/kiroku"><span>💾</span>結果をセーブ</a>
    </div>
    ${needBackup() ? `<p class="kiroku-nudge"><a href="#/kiroku">💾 しばらく結果をセーブしていません。セーブすると分析も見られます</a></p>` : ''}
    ${(w => w ? `<a class="weak-card" href="#/kiroku"><span>🎯</span><span><b>苦手かも: ${esc(topic(w.id).title)}</b><small>正解率 ${pctText(rate([w.seen, w.wrong]))} ・押すと分析へ</small></span></a>` : '')(weakTopics(stats())[0])}
    <h2>分野からえらぶ</h2>
    <ul class="fields">${D.fields.map(f => {
      const n = D.topics.filter(t => t.field === f.id).length;
      return `
      <li><a href="#/topics?f=${f.id}" style="--fc:${esc(f.color)}"><span class="ico">${esc(f.icon)}</span>
        <span><b>${esc(f.name)}</b><small>${esc(f.desc)}</small></span>
        <span class="cnt">${n ? n + 'テーマ' : '準備中'}</span></a></li>`;
    }).join('')}
    </ul>
    <h2>場面からえらぶ</h2>
    <div class="chips">${D.scenes.map(s => `<a class="chip" href="#/topics?s=${s.id}">${esc(s.name)}</a>`).join('')}</div>`;
}

function viewTopics(params) {
  const f = params.get('f'), s = params.get('s');
  let list = D.topics;
  if (f) list = list.filter(t => t.field === f);
  if (s) list = list.filter(t => (t.scenes || []).includes(s));
  const chips = D.scenes.map(x =>
    `<a class="chip" aria-pressed="${x.id === s}" href="#/topics?${f ? 'f=' + f + '&' : ''}${x.id === s ? '' : 's=' + x.id}">${esc(x.name)}</a>`).join('');
  const groups = D.fields.filter(x => !f || x.id === f).map(x => {
    const ts = list.filter(t => t.field === x.id);
    if (!ts.length) return '';
    return `<h2 class="fh" style="--fc:${esc(x.color)}">${esc(x.icon)} ${esc(x.name)}</h2><ul class="list">${ts.map(t => `
      <li><a href="#/topic/${t.id}">${esc(t.title)}${hindo(t)}${draft(t)}<small>${esc((t.aliases || []).join('・'))}</small></a></li>`).join('')}</ul>`;
  }).join('');
  return `<h1>まとめ</h1><div class="chips">${chips}</div>${groups || '<p class="muted">この条件のまとめはまだありません。</p>'}`;
}

function viewTopic(id) {
  const t = topic(id);
  if (!t) return '<p>見つかりませんでした。</p>';
  const qs = D.questions.filter(q => q.topic === t.id);
  const terms = (t.terms || []).map(term).filter(Boolean);
  // 川崎市のテーマ: 国のまとめ(ref)へ戻るリンク / 国のまとめ: 川崎市のテーマへのリンク
  const base = t.ref ? topic(t.ref) : null;
  const local = D.topics.filter(x => x.ref === t.id);
  return `
    <p class="muted">${esc(field(t.field)?.name)}</p>
    <h1>${esc(t.title)}${hindo(t)}${draft(t)}</h1>
    ${base ? `<p class="k-base">国の決まりのまとめ: <a href="#/topic/${base.id}">${esc(base.title)}</a></p>` : ''}
    ${t.field === 'fk' ? shiba('genba', '<p>川崎市の決まりだワン。<mark class="diff">黄色い帯</mark>が、一般とちがうところだよ</p>', 'mini') : ''}
    <div class="card"><ul>${t.summary.map(line => `<li>${rich(line)}</li>`).join('')}</ul>${basisLine(t.basis)}${t.checked ? `<p class="basis">原文で確認: ${esc(t.checked)}</p>` : ''}</div>
    ${matrix(t.matrix || (t.matrixRef && topic(t.matrixRef) || {}).matrix)}
    ${t.matrixRef ? `<p class="fyi-note">この表は「<a href="#/topic/${esc(t.matrixRef)}">${esc(topic(t.matrixRef)?.title)}</a>」と同じものです。</p>` : ''}
    ${hikaku(t.hikaku)}
    ${local.length ? `<div class="k-local"><p class="k-local-h">🏙️ 川崎市ではこうなる</p><ul>${local.map(x => `<li><a href="#/topic/${x.id}">${esc(x.title)}</a></li>`).join('')}</ul></div>` : ''}
    ${chui(t.chui)}
    ${t.tatoe ? shiba('say', `<p class="tatoe-h">たとえるなら…</p><p>${esc(t.tatoe)}</p>`, 'tatoe') + `<p class="fyi-note tatoe-note">イメージをつかむためのたとえです。正確な決まりは上のまとめを見てください。</p>` : ''}
    ${(t.figs || []).map(figure).join('')}
    ${table(t.table)}
    ${fyi(t.fyi, t.field === 'fk')}
    ${sources(t.links)}
    ${terms.length ? `<h2>関係する言葉</h2><div class="chips">${terms.map(x => `<a class="chip" href="#/term/${x.id}">${esc(x.word)}</a>`).join('')}</div>` : ''}
    ${qs.length ? `<a class="btn wide" href="#/quiz?t=${t.id}">このテーマの問題を解く(${qs.length}問)</a>` : ''}`;
}

function viewTerms() {
  const list = D.terms.slice().sort((a, b) => a.reading.localeCompare(b.reading, 'ja'));
  return `<h1>用語集</h1><p class="muted">${list.length}語・押すとくわしい説明へ</p><ul class="terms">${list.map(x => `
    <li><a href="#/term/${x.id}">
      <span class="t-word">${esc(x.word)}</span><span class="t-read">${esc(x.reading)}</span>${draft(x)}
      <span class="t-mean">${esc(x.meaning)}</span></a></li>`).join('')}</ul>`;
}

function viewTerm(id) {
  const x = term(id);
  if (!x) return '<p>見つかりませんでした。</p>';
  const ts = D.topics.filter(t => (t.terms || []).includes(x.id));
  return `
    <p class="muted">用語集</p>
    <h1 class="term-h">${esc(x.word)}<span class="t-read">${esc(x.reading)}</span>${draft(x)}</h1>
    <div class="card mean"><p class="lbl">📖 意味</p><p>${esc(x.meaning)}</p>${basisLine(x.basis)}</div>
    ${fyi(x.fyi)}
    ${ts.length ? `<h2>くわしいまとめ</h2><ul class="list">${ts.map(t => `<li><a href="#/topic/${t.id}">${esc(t.title)}</a></li>`).join('')}</ul>` : ''}`;
}

function search(q) {
  const k = norm(q).trim();
  if (!k) return { topics: [], terms: [], questions: [] };
  const hit = (...xs) => xs.some(x => norm([].concat(x ?? []).join(' ')).includes(k));
  return {
    topics: D.topics.filter(t => hit(t.title, t.aliases, t.summary, t.basis, t.fyi)),
    terms: D.terms.filter(x => hit(x.word, x.reading, x.meaning, x.basis, x.fyi)),
    questions: D.questions.filter(x => hit(x.text, x.explain, x.basis)),
  };
}

function viewSearch(params) {
  const q = params.get('q') || '';
  const r = search(q);
  const n = r.topics.length + r.terms.length + r.questions.length;
  return `
    <h1>さがす</h1>
    <form id="sform"><input type="search" name="q" value="${esc(q)}" placeholder="例: 42条、セットバック、開発許可" autocomplete="off"></form>
    ${q ? (n ? `<p class="muted">${n}件</p>` : shiba('think', `<p>「${esc(q)}」は見つからなかったワン…。別の言葉や、条文の番号でさがしてみて。</p>`)) : '<p class="muted">条文の番号や言葉で探せます。</p>'}
    ${r.terms.length ? `<h2>用語</h2><ul class="terms">${r.terms.map(x => `<li><a href="#/term/${x.id}"><span class="t-word">${esc(x.word)}</span><span class="t-read">${esc(x.reading)}</span><span class="t-mean">${esc(x.meaning)}</span></a></li>`).join('')}</ul>` : ''}
    ${r.topics.length ? `<h2>まとめ</h2><ul class="list">${r.topics.map(t => `<li><a href="#/topic/${t.id}">${esc(t.title)}</a></li>`).join('')}</ul>` : ''}
    ${r.questions.length ? `<h2>問題</h2><ul class="list">${r.questions.map(x => `<li><a href="#/topic/${x.topic}">${esc(x.text)}</a></li>`).join('')}</ul>` : ''}`;
}

// ---------- 解き方をえらぶ ----------
function viewPractice() {
  const now = Date.now();
  const today = todaySet(D.questions, now).length;
  const weak = weakPool().length, freq = freqPool().length;
  const row = (href, ico, name, sub, n, cls = '') => `
    <li><a class="${cls}" href="${href}"${n === 0 ? ' aria-disabled="true"' : ''}><span class="ico">${ico}</span>
      <span><b>${name}</b><small>${sub}</small></span><span class="cnt">${n}問</span></a></li>`;
  return `
    <h1>解き方をえらぶ</h1>
    <p class="muted">どれも1回10問まで。答えた結果は、復習の記録に入ります。</p>
    <ul class="fields modes">
      ${row('#/quiz', '📅', '今日のおまかせ', '復習の時期が来た問題と、新しい問題', today)}
      ${row('#/quiz?m=freq', '🔥', '頻出だけ', '🔥毎年出る・⭐よく出るテーマの問題', freq)}
      ${row('#/quiz?m=weak', '😣', 'まちがえた問題', 'まちがえたことがあって、まだ身についていない問題', weak)}
      ${row('#/quiz?m=num', '🔢', '数字の4択だけ', '数字まとめから。似た数字から正しいものをえらぶ', D.numq.length)}
      ${row('#/quiz?m=mc', '📝', '文章の4択だけ', '本番の試験と同じ形。4つの文から正しい(誤っている)ものをえらぶ', D.mcq.length)}
    </ul>
    ${weak ? '' : shiba('think', '<p>まちがえた問題は、まだないワン。たくさん解くと、ここにたまっていくよ</p>', 'mini')}
    <h2>分野をえらんで解く</h2>
    <ul class="fields">${D.fields.map(f => {
      const n = fieldPool(f.id).length;
      return `<li><a href="#/quiz?f=${f.id}" style="--fc:${esc(f.color)}"><span class="ico">${esc(f.icon)}</span>
        <span><b>${esc(f.name)}</b></span><span class="cnt">${n}問</span></a></li>`;
    }).join('')}</ul>`;
}

// ---------- 数字まとめ ----------
let hideNums = false;
function viewNumbers(params) {
  const f = params.get('f');
  const groups = (D.numbers || []).filter(g => !f || g.field === f);
  const chips = [`<a class="chip" aria-pressed="${!f}" href="#/numbers">すべて</a>`]
    .concat((D.numbers || []).map(g => { const x = field(g.field); return `<a class="chip" aria-pressed="${g.field === f}" href="#/numbers?f=${g.field}">${esc(x?.icon)} ${esc(x?.name.replace(/\(.*\)/, ''))}</a>`; })).join('');
  return `
    <h1>数字まとめ</h1>
    <p class="muted">試験と実務によく出る数字。電車でながめる用。</p>
    <div class="chips">${chips}</div>
    <label class="hide-sw"><input type="checkbox" id="hideNums" ${hideNums ? 'checked' : ''}> 数字をかくす(押すと見える)</label>
    ${groups.map(g => { const x = field(g.field); return `
      <h2 class="fh" style="--fc:${esc(x?.color)}">${esc(x?.icon)} ${esc(x?.name)}</h2>
      <ul class="nums ${hideNums ? 'hidden' : ''}">${g.items.map(it => { const t = topic(it.topic); return `
        <li><button type="button" class="num-row"><span class="n-label">${esc(it.label)}</span><span class="n-val">${esc(it.value)}</span></button>
          ${t ? `<a class="n-link" href="#/topic/${t.id}">${esc(t.title)}${t.checked ? '' : ' ・未確認'}</a>` : ''}</li>`; }).join('')}</ul>`; }).join('')}`;
}
function bindNumbers() {
  const sw = $('#hideNums');
  if (sw) sw.addEventListener('change', () => { hideNums = sw.checked; document.querySelectorAll('.nums').forEach(u => u.classList.toggle('hidden', hideNums)); document.querySelectorAll('.num-row').forEach(b => b.classList.remove('show')); });
  document.querySelectorAll('.num-row').forEach(b => b.addEventListener('click', () => b.classList.toggle('show')));
}

// ---------- 一問一答 ----------
function startSession(params) {
  const t = params.get('t'), f = params.get('f'), m = params.get('m'), w = params.get('w');
  let list, label = '';
  // ○×に4択を3問までまぜる(文章の4択を2問まで先に、残りを数字の4択。足りなければ○×で埋める)
  const mixed = (oxPool, nPool, pick) => {
    const mcs = pick(nPool.filter(q => q.kind === 'mc')).slice(0, MC_MAX);
    const nums = mcs.concat(pick(nPool.filter(q => q.kind !== 'mc')).slice(0, NUM_MAX - mcs.length));
    const ox = pick(oxPool).slice(0, DAILY - nums.length);
    return shuffle(ox.concat(nums.length + ox.length < DAILY ? pick(nPool).filter(q => !nums.includes(q)).slice(0, DAILY - ox.length - nums.length) : []).concat(nums));
  };
  const freqT = q => { const x = topic(q.topic); return x && x.freq; };
  const quad = () => D.numq.concat(D.mcq);
  if (t) { list = D.questions.filter(q => q.topic === t); }
  else if (w) {
    // 苦手テーマを集中して: ○×・数字・文章の4択をまぜ、まだ身についていない問題 → まだ解いていない問題 → 残り の順に10問まで
    const r = q => st.q[q.id], rank = q => r(q) && r(q).wrong > 0 && r(q).box < 3 ? 0 : !r(q) ? 1 : 2;
    list = shuffle(shuffle(allQ().filter(q => q.topic === w)).sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? r(a).due - r(b).due : 0)).slice(0, DAILY));
    label = 'ここを集中: ' + (topic(w)?.title || '');
  }
  else if (f) { list = mixed(fieldPool(f), quad().filter(q => q.field === f), pickSet); label = field(f)?.name || ''; }
  else if (m === 'freq') { list = mixed(freqPool(), quad().filter(freqT), pickSet); label = '頻出だけ'; }
  else if (m === 'weak') { list = weakPool().slice(0, DAILY); label = 'まちがえた問題'; }
  else if (m === 'num') { list = pickSet(D.numq); label = '数字の4択'; }
  else if (m === 'mc') { list = pickSet(D.mcq); label = '文章の4択'; }
  else { list = mixed(D.questions, quad(), todaySet); }
  session = { key: location.hash, list, i: 0, ok: 0, answered: null, label };
  saveSession();
}

function viewQuiz(params) {
  if (!session || session.key !== location.hash) startSession(params);
  const s = session;
  if (!s.list.length) return `<h1>一問一答</h1><div class="card"><p>${s.label ? `「${esc(s.label)}」の問題はいまありません。` : '今日の問題は終わりました。おつかれさまでした。'}</p></div>
    <a class="btn wide" href="#/practice">ほかの解き方をえらぶ</a>`;
  if (s.i >= s.list.length) {
    const all = s.ok === s.list.length;
    return `<h1>${all ? '全問正解! 🎊' : 'おつかれさまでした 🍵'}</h1>
      ${all ? shiba('joy', '<p>ぜんぶ正解だワン! すごい!</p>', 'joy') : ''}<div class="card"><p>${s.list.length}問中 ${s.ok}問 正解でした。</p><p class="muted">間違えた問題は、また近いうちに出ます。</p></div>
      <div class="save-nudge"><p class="save-h">💾 結果をセーブしておこう</p>
        <p class="small">セーブすると、<strong>苦手なところ</strong>がレーダーチャートで分かって、そこだけ<strong>集中して解ける</strong>ワン。前のセーブと比べて、<mark class="diff">どれだけのびたか</mark>も見られるよ</p>
        <button class="btn wide" id="qsave" type="button">セーブして分析を見る</button></div>
      <a class="btn wide sub" href="#/practice">続けて解く</a>
      <p class="center"><a href="#/">ホームへ</a></p>`;
  }
  const q = s.list[s.i];
  const t = topic(q.topic);
  if (q.kind === 'num' || q.kind === 'mc') return viewNumQ(s, q, t);
  let res = '';
  if (s.answered !== null) {
    const good = s.answered === q.answer;
    res = (good ? shiba('say', '<p>その調子!正解だワン</p>', 'mini')
                : shiba('think', '<p>ここ、まちがえやすいところだワン。解説をいっしょに見よう</p>', 'mini')) + `
    <div class="result ${good ? 'ok' : 'ng'}">
      <p class="mark">${good ? '正解' : '不正解'} — 答えは ${q.answer ? '○' : '×'}</p>
      <p>${rich(autoEm(q.explain))}</p>${q.fig ? figure(q.fig) : ''}${basisLine(q.basis)}
      ${t ? `<p><a href="#/topic/${t.id}">まとめ「${esc(t.title)}」を読む</a></p>` : ''}
    </div>
    <p><button class="btn wide" id="next">次へ</button></p>`;
  }
  return `
    <div class="q-bar"><span style="width:${Math.round(s.i / s.list.length * 100)}%"></span></div>
    <p class="muted">${s.label ? `<span class="mode-l">${esc(s.label)}</span> ` : ''}${s.i + 1} / ${s.list.length}${t ? '・' + esc(t.title) : ''}${hindo(t)}${draft(q)}</p>
    <div class="card q-text">${esc(q.text)}</div>
    ${s.answered === null ? `<div class="answer"><button data-a="1" aria-label="まる">○</button><button data-a="0" aria-label="ばつ">×</button></div>` : res}`;
}

// 4択の画面(数字・文章)。answered は選んだ選択肢の番号
function viewNumQ(s, q, t) {
  const c = choicesOf(q), mc = q.kind === 'mc';
  const done = s.answered !== null, good = done && c.choices[s.answered] === c.correct;
  const btns = c.choices.map((x, i) => {
    const cls = !done ? '' : x === c.correct ? ' class="c-ok"' : i === s.answered ? ' class="c-ng"' : '';
    return `<button type="button" data-c="${i}"${cls}${done ? ' disabled' : ''}>${esc(x)}</button>`;
  }).join('');
  const okMsg = mc ? '<p>よく読めたワン!</p>' : '<p>数字もばっちりだワン</p>';
  const ngMsg = mc ? '<p>どこが入れかわっているか、解説で見てみよう</p>' : '<p>数字は似たものが多いワン。まとめで見なおそう</p>';
  const res = !done ? '' : (good ? shiba('say', okMsg, 'mini') : shiba('think', ngMsg, 'mini')) + `
    <div class="result ${good ? 'ok' : 'ng'}">
      <p class="mark">${good ? '正解' : '不正解'}${mc ? '' : ` — 答えは「${esc(c.correct)}」`}</p>
      ${mc ? `<p>${rich(q.explain)}</p>${basisLine(q.basis)}` : cleanVal(q.full) !== q.full ? `<p>くわしくは: ${esc(q.full)}</p>` : ''}
      ${t ? `<p><a href="#/topic/${t.id}">まとめ「${esc(t.title)}」を読む</a></p>` : ''}
      ${mc ? '' : `<p class="basis"><a href="#/numbers?f=${esc(q.field)}">🔢 数字まとめ</a>から出題</p>`}
    </div>
    <p><button class="btn wide" id="next">次へ</button></p>`;
  return `
    <div class="q-bar"><span style="width:${Math.round(s.i / s.list.length * 100)}%"></span></div>
    <p class="muted">${s.label ? `<span class="mode-l">${esc(s.label)}</span> ` : ''}${s.i + 1} / ${s.list.length}・${mc ? '📝 文章の4択' : '🔢 数字の4択'}${hindo(t)}${draft(q)}</p>
    <div class="card q-text">${esc(q.text)}</div>
    <div class="choices${mc ? ' long' : ''}">${btns}</div>${res}`;
}

function bindQuiz() {
  document.querySelectorAll('.choices button:not([disabled])').forEach(b => b.addEventListener('click', () => {
    const q = session.list[session.i], c = choicesOf(q);
    session.answered = Number(b.dataset.c);
    const good = c.choices[session.answered] === c.correct;
    if (good) session.ok++;
    record(q.id, good);
    saveSession();
    render();
  }));
  document.querySelectorAll('.answer button').forEach(b => b.addEventListener('click', () => {
    const q = session.list[session.i];
    session.answered = b.dataset.a === '1';
    if (session.answered === q.answer) session.ok++;
    record(q.id, session.answered === q.answer, Date.now(), session.answered);
    saveSession();
    render();
  }));
  const qs = $('#qsave');
  if (qs) qs.addEventListener('click', () => { addSave(); location.hash = '#/kiroku?saved=1'; });
  const n = $('#next');
  if (n) n.addEventListener('click', () => { session.i++; session.answered = null; saveSession(); render(); window.scrollTo(0, 0); });
}

// ---------- 記録を守る ----------
// 10問以上解いていて、2週間以上書き出していなければ、ホームで知らせる
const needBackup = () => Object.keys(st.q).length >= 10 && (!st.backupAt || Date.now() - st.backupAt > 14 * DAY);
function viewKiroku(params) {
  const saved = params && params.get('saved');
  const n = Object.keys(st.q).length;
  const last = st.backupAt ? new Date(st.backupAt).toLocaleDateString('ja-JP') : 'まだ';
  return `
    <h1>💾 回答結果のセーブと分析</h1>
    ${saved ? '<p class="saved-msg">✅ セーブしました。下が、いまの分析です</p>' : ''}
    <div class="card save-what"><p class="save-h">セーブすると、できること</p><ul>
      <li><strong>苦手なところが分かる</strong>: 分野ごとの正解率をレーダーチャートで出し、まちがえやすいテーマを教えます</li>
      <li><strong>集中して対策できる</strong>: 苦手なテーマだけを「ここを解く ▶」で10問まで解けます</li>
      <li><mark class="diff">のびが見える</mark>: 前のセーブと重ねて比べ、正解率の移り変わりを線で出します</li>
      <li><strong>記録の控えになる</strong>: コードを残しておけば、機種を変えても戻せます</li></ul>
      <p class="fyi-note">記録は、このスマホのこのブラウザの中だけに入っています。問題を解き終えた画面からもセーブできます。</p></div>
    <div class="card">
      <h2>① セーブする</h2>
      <p class="muted">いまの記録: ${n}問ぶん / 前にセーブした日: ${esc(last)}</p>
      <button class="btn wide" id="kcopy" type="button">セーブしてコードをコピー</button>
      <textarea id="kout" class="kcode" readonly rows="3" aria-label="記録のコード" hidden></textarea>
      <p class="muted" id="kmsg1" aria-live="polite"></p>
      <p class="fyi-note">コピーしたら、メモ帳や自分あてのメッセージに貼っておいてください。機種を変えたときに戻せます。</p>
    </div>
    <div id="kana">${analysisHtml()}</div>
    <h2>記録を戻す・消えにくくする</h2>
    <div class="card">
      <h2>② 読み込む(戻す)</h2>
      <textarea id="kin" class="kcode" rows="3" placeholder="TK1: ではじまるコードを貼る" aria-label="読み込むコード"></textarea>
      <button class="btn wide" id="kload" type="button">読み込む</button>
      <p class="muted" id="kmsg2" aria-live="polite"></p>
      <p class="fyi-note">いまの記録は消しません。同じ問題は、たくさん解いている方を残します。</p>
    </div>
    <div class="card">
      <h2>③ 消えにくくする</h2>
      <p>iPhone の Safari は、<strong>しばらく開かないとデータを消す</strong>ことがあります。共有ボタン →「<strong>ホーム画面に追加</strong>」から開くと、消えにくくなります。</p>
      <p class="muted" id="kpersist"></p>
    </div>`;
}
function bindKiroku() {
  const out = $('#kout'), m1 = $('#kmsg1');
  $('#kcopy').addEventListener('click', () => {
    if (totalOf(stats().k)[0]) addSave();
    $('#kana').innerHTML = analysisHtml();
    const code = exportCode();
    out.value = code; out.hidden = false;
    const done = () => { st.backupAt = Date.now(); save(); };
    const fallback = () => { out.focus(); out.select(); m1.textContent = 'コードを選びました。長押しでコピーしてください。'; done(); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => { m1.textContent = 'コピーしました。'; done(); }, fallback);
    } else fallback();
  });
  $('#kload').addEventListener('click', () => {
    const o = parseCode($('#kin').value);
    if (!o) { $('#kmsg2').textContent = 'コードが読めませんでした。TK1: から最後まで貼ってください。'; return; }
    const n = mergeRecords(o);
    $('#kmsg2').textContent = `${n}問ぶんの記録を戻しました。`;
    $('#kana').innerHTML = analysisHtml();
  });
  const p = $('#kpersist');
  if (navigator.storage && navigator.storage.persisted) {
    navigator.storage.persisted().then(ok => { p.textContent = ok ? 'このブラウザでは、記録を消さないよう設定できています。' : ''; }).catch(() => {});
  }
}
// ブラウザに「この記録は消さないで」と頼む(聞いてもらえないこともある)
function askPersist() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
}

// ---------- 切り替え ----------
function render() {
  const { parts, params } = parseHash();
  const tab = parts[0] === 'topic' ? 'topics' : parts[0] === 'term' ? 'terms' : parts[0] === 'practice' ? 'quiz' : (parts[0] === 'numbers' || parts[0] === 'kiroku') ? 'home' : (parts[0] || 'home');
  let html;
  switch (parts[0]) {
    case 'quiz': html = viewQuiz(params); break;
    case 'practice': html = viewPractice(); break;
    case 'numbers': html = viewNumbers(params); break;
    case 'topics': html = viewTopics(params); break;
    case 'topic': html = viewTopic(parts[1]); break;
    case 'terms': html = viewTerms(); break;
    case 'term': html = viewTerm(parts[1]); break;
    case 'search': html = viewSearch(params); break;
    case 'kiroku': html = viewKiroku(params); break;
    default: html = viewHome();
  }
  $('#view').innerHTML = html;
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  if (parts[0] === 'quiz') bindQuiz();
  if (parts[0] === 'numbers') bindNumbers();
  if (parts[0] === 'kiroku') bindKiroku();
  const f = $('#sform');
  if (f) f.addEventListener('submit', e => {
    e.preventDefault();
    location.hash = '#/search?q=' + encodeURIComponent(f.q.value);
  });
}

// データを直したら上げる(ブラウザに古いデータが残らないように。sw.js の VERSION と同じ数字にする)
const DATA_V = 35;
async function init() {
  load();
  try {
    const [t, terms, questions, numbers, mc] = await Promise.all(
      ['data/topics.json', 'data/terms.json', 'data/questions.json', 'data/numbers.json', 'data/mc.json'].map(u => fetch(u + '?v=' + DATA_V, { cache: 'no-cache' }).then(r => r.json())));
    D = { fields: t.fields, scenes: t.scenes, topics: t.topics, terms, questions, numbers };
    D.numq = buildNumQ(numbers);
    D.mcq = buildMcQ(mc);
  } catch (e) {
    $('#view').innerHTML = '<p>データを読み込めませんでした。電波のよいところで一度開いてください。</p>';
    return;
  }
  session = loadSession();
  // 問題の画面を離れても、途中なら状態を取っておく(終わっていたら捨てる)
  window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#/quiz') && !inProgress()) { session = null; saveSession(); } render(); });
  render();
  askPersist();
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
