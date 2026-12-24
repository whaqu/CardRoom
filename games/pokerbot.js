'use strict';
// 포커 AI (홀덤·세븐 공용). 남의 비공개 카드는 보지 않고, 공개된 카드와 지금까지의 행동만으로 판단한다.
// 1) 상대의 행동으로 있을 법한 패의 범위를 좁히고  2) 그 범위를 상대로 승률을 구한 뒤
// 3) 체크/콜/폴드/여러 크기의 레이즈 중 기대값이 가장 큰 행동을 고른다. 상대가 얼마나 자주 죽는지도 기억한다.
const { rnd } = require('./common');
const RV = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14 }, SV = { S: 0, H: 1, D: 2, C: 3 };
const P5 = 15 ** 5, P4 = 15 ** 4, P3 = 15 ** 3, P2 = 225;
const enc = c => RV[c.r] * 4 + SV[c.s];

// 카드 n장(1~7)의 세기. 5장 이상이면 best().score와 같은 값
const cnt = new Uint8Array(15), sc = new Uint8Array(4);
function strength(a, n, kr) {
  cnt.fill(0); sc.fill(0);
  let mask = 0;
  for (let i = 0; i < n; i++) { const r = a[i] >> 2; cnt[r]++; sc[a[i] & 3]++; mask |= 1 << r; }
  const run = m => { if (kr && (m & 0x403c) === 0x403c && (m & 0x7c00) !== 0x7c00) return 13.5; for (let h = 14; h >= 6; h--) if (((m >> (h - 4)) & 31) === 31) return h; return (m & 0x403c) === 0x403c ? 5 : 0; };
  let fs = -1; for (let k = 0; k < 4; k++) if (sc[k] >= 5) fs = k;
  if (fs >= 0) { let m = 0; for (let i = 0; i < n; i++) if ((a[i] & 3) === fs) m |= 1 << (a[i] >> 2); const h = run(m); if (h) return 8 * P5 + h * P4; }
  let q = 0, t1 = 0, t2 = 0, p1 = 0, p2 = 0;
  for (let r = 14; r >= 2; r--) { const c = cnt[r]; if (c === 4) q = q || r; else if (c === 3) { if (!t1) t1 = r; else if (!t2) t2 = r; } else if (c === 2) { if (!p1) p1 = r; else if (!p2) p2 = r; } }
  const kick = (x, y, k, base) => { let v = 0, m = base; for (let r = 14; r >= 2 && k; r--) if (cnt[r] && r !== x && r !== y) { v += r * m; m /= 15; k--; } return v; };
  if (q) return 7 * P5 + q * P4 + kick(q, 0, 1, P3);
  if (t1 && (t2 || p1)) return 6 * P5 + t1 * P4 + Math.max(t2, p1) * P3;
  if (fs >= 0) { let v = 5 * P5, m = P4, k = 5; for (let r = 14; r >= 2 && k; r--) for (let i = 0; i < n; i++) if (a[i] === r * 4 + fs) { v += r * m; m /= 15; k--; break; } return v; }
  const st = run(mask); if (st) return 4 * P5 + st * P4;
  if (t1) return 3 * P5 + t1 * P4 + kick(t1, 0, 2, P3);
  if (p2) return 2 * P5 + p1 * P4 + p2 * P3 + kick(p1, p2, 1, P2);
  if (p1) return P5 + p1 * P4 + kick(p1, 0, 3, P3);
  return kick(0, 0, 5, P4);
}
// 아직 덜 완성된 패의 가치 (범위를 줄 세울 때 사용): 지금 족보 + 플러시·스트레이트 가능성
function promise(a, n, kr, left) {
  if (n === 2) { // 홀덤 첫 두 장
    const x = Math.max(a[0] >> 2, a[1] >> 2), y = Math.min(a[0] >> 2, a[1] >> 2), gap = x - y;
    return x === y ? 30 + x * 3 : x * 2 + y + ((a[0] & 3) === (a[1] & 3) ? 5 : 0) + (gap === 1 ? 4 : gap === 2 ? 2 : 0);
  }
  let v = strength(a, n, kr);
  if (left && v < 4 * P5) {
    let f = 0; for (let k = 0; k < 4; k++) f = Math.max(f, sc[k]);
    let w = 0, m = 0; for (let r = 2; r <= 14; r++) if (cnt[r]) m |= 1 << r; if (m & 0x4000) m |= 2;
    for (let h = 5; h <= 14; h++) { let c = 0; for (let k = 0; k < 5; k++) c += (m >> (h - k)) & 1; if (c > w) w = c; }
    if (f === 4) v += P5 * (left > 1 ? 1.5 : .9); else if (f === 3 && n <= 5) v += P5 * .5;
    if (w === 4) v += P5 * (left > 1 ? 1 : .6); else if (w === 3 && n <= 4) v += P5 * .3;
  }
  return v;
}

/* ---------- 상대 기억 ---------- */
// 공개된 행동만 기록: 베팅을 마주한 횟수, 그중 다이한 횟수, 공격한 횟수
const fresh = () => ({ faced: 0, fold: 0, acts: 0, raise: 0 });
const foldRate = p => { const t = p.st || fresh(); return (t.fold + 2.2) / (t.faced + 6); };
const raiseRate = p => { const t = p.st || fresh(); return (t.raise + 1.3) / (t.acts + 6); };
// 행동 직전에 호출. 범위(rng)는 1 = 아무 패나, 0.1 = 상위 10%
function note(s, i, type) {
  const p = s.p[i], t = p.st = p.st || fresh(), facing = Math.min(p.chips, s.cur - p.bet) > 0;
  const fr = foldRate(p), rr = raiseRate(p);
  t.acts++; if (facing) t.faced++;
  if (type === 'fold') t.fold++;
  // 아무 때나 올리는 사람의 레이즈는 덜 믿음
  else if (type === 'raise') { t.raise++; p.rng = Math.max(.06, Math.min(.85, rr * rr * 1.7), (p.rng || 1) * Math.min(.9, Math.max(.2, rr ** .75))); }
  else if (facing) p.rng = Math.max(.1, (p.rng || 1) * Math.max(.45, 1 - fr) ** .8);
}

/* ---------- 승률 ---------- */
function setup(s, i) {
  const kr = !!s.kr, me = s.p[i], board = s.board.map(enc), used = new Uint8Array(64);
  const mine = me.cards.map(enc); for (const c of mine.concat(board)) used[c] = 1;
  const foes = s.p.map((p, j) => ({ p, j })).filter(x => x.j !== i && !x.p.folded && !x.p.out).map(x => ({ ...x, up: x.p.cards.filter(c => c.up).map(enc) }));
  for (const f of foes) for (const c of f.up) used[c] = 1;
  if (kr) for (const p of s.p) if (p.folded) for (const c of p.cards) if (c.up) used[enc(c)] = 1; // 죽은 사람이 펼쳤던 카드도 기억
  const rest = []; for (let c = 8; c < 60; c++) if (!used[c]) rest.push(c);
  const left = kr ? 7 - me.cards.length : 5 - board.length;
  // 상대마다 있을 법한 비공개 카드 후보를 센 순서로 준비
  for (const f of foes) {
    const h = f.p.cards.length - f.up.length, base = f.up.concat(board), list = [];
    for (let k = 0; k < 170; k++) {
      const pick = []; while (pick.length < h) { const c = rest[rnd(rest.length)]; if (!pick.includes(c)) pick.push(c); }
      const all = kr || board.length ? base.concat(pick) : pick;
      list.push({ pick, v: promise(all, all.length, kr, left) });
    }
    f.list = list.sort((a, b) => b.v - a.v);
  }
  return { kr, mine, board, rest, left, foes };
}
function equity(q, foes, ranges, iters) {
  const { kr, mine, board, rest, left } = q, used = new Uint8Array(64), hand = new Array(7), touched = [];
  const sims = foes.map((f, k) => ({ f, top: Math.max(6, Math.round(f.list.length * ranges[k])) }));
  const take = () => { let c; do c = rest[rnd(rest.length)]; while (used[c]); used[c] = 1; touched.push(c); return c; };
  let w = 0;
  for (let t = 0; t < iters; t++) {
    touched.length = 0;
    const hid = [];
    for (const x of sims) {
      // 가끔(12%)은 범위 밖의 패도 가정해 속임수를 놓치지 않음
      let pick = null;
      for (let tr = 0; tr < 8; tr++) { const g = x.f.list[rnd(rnd(100) < 12 ? x.f.list.length : x.top)].pick; if (g.every(c => !used[c])) { pick = g; break; } }
      if (!pick) { pick = []; for (let k = x.f.list[0].pick.length; k--;) pick.push(take()); } else for (const c of pick) { used[c] = 1; touched.push(c); }
      hid.push(pick);
    }
    let lose = false, tie = 0, n = 0;
    const shared = kr ? null : board.slice(); if (!kr) while (shared.length < 5) shared.push(take());
    for (const c of mine) hand[n++] = c; if (kr) while (n < 7) hand[n++] = take(); else for (const c of shared) hand[n++] = c;
    const my = strength(hand, 7, kr);
    for (let k = 0; k < sims.length && !lose; k++) {
      n = 0; for (const c of hid[k]) hand[n++] = c; for (const c of kr ? sims[k].f.up : shared) hand[n++] = c; while (n < 7) hand[n++] = take();
      const v = strength(hand, 7, kr); if (v > my) lose = true; else if (v === my) tie++;
    }
    if (!lose) w += 1 / (tie + 1);
    for (const c of touched) used[c] = 0;
  }
  return w / iters;
}

/* ---------- 결정 ---------- */
function decide(s, i, L) {
  const p = s.p[i], q = setup(s, i), foes = q.foes, pot = s.p.reduce((a, x) => a + x.total, 0);
  const rng = foes.map(f => f.p.rng || 1), eq = equity(q, foes, rng, 420);
  const R = q.left ? .93 : 1; // 뒤에 카드가 남았으면 승률을 다 살리지 못함
  const risk = c => .05 * c * (c / p.chips || 0);
  const opts = [];
  if (!L.toCall) opts.push({ a: { type: 'call' }, ev: eq * pot * R });
  else {
    opts.push({ a: { type: 'fold' }, ev: 0 });
    opts.push({ a: { type: 'call' }, ev: eq * R * (pot + L.toCall) - L.toCall - risk(L.toCall) });
  }
  if (L.canRaise) {
    const base = pot + L.toCall, tried = new Set();
    const sizes = [.4, .7, 1.1]; if (p.chips < base * 2.2 || eq > .8) sizes.push(9);
    for (const z of sizes) {
      const to = z === 9 ? L.max : Math.max(L.min, Math.min(L.max, s.cur + Math.round(Math.max(s.bb, base * z) / 5) * 5));
      if (tried.has(to) || to <= s.cur) continue; tried.add(to);
      const cost = to - p.bet, x = (to - s.cur) / base;
      const pf = foes.map(f => f.p.chips ? Math.max(.02, Math.min(.88, foldRate(f.p) * (.5 + .75 * Math.min(1.6, x)) * (.55 + .45 * Math.min(1, f.p.rng || 1)))) : 0);
      const fe = pf.reduce((a, b) => a * b, 1);
      const order = foes.map((f, k) => k).sort((a, b) => pf[a] - pf[b]), nc = Math.max(1, Math.round(pf.reduce((a, b) => a + 1 - b, 0)));
      const callers = order.slice(0, nc), eqc = equity(q, callers.map(k => foes[k]), callers.map(k => rng[k] * (1 - pf[k])), 240);
      const add = callers.reduce((a, k) => a + Math.min(foes[k].p.chips, to - foes[k].p.bet), 0), stake = Math.min(cost, Math.max(...callers.map(k => foes[k].p.chips + foes[k].p.bet)) - p.bet);
      opts.push({ a: { type: 'raise', amount: to }, ev: fe * pot + (1 - fe) * (eqc * (q.left ? .97 : 1) * (pot + stake + add) - stake) - risk(stake) });
    }
  }
  // 비슷한 선택지는 섞어서 읽히지 않게
  const top = Math.max(...opts.map(o => o.ev)), heat = Math.max(1, pot * .035), w = opts.map(o => Math.exp((o.ev - top) / heat)), sum = w.reduce((a, b) => a + b, 0);
  let r = rnd(1e6) / 1e6 * sum;
  for (let k = 0; k < opts.length; k++) { r -= w[k]; if (r <= 0) return opts[k].a; }
  return opts[0].a;
}
module.exports = { decide, note, strength, enc };
