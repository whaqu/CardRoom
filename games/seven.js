'use strict';
// 세븐 포커 (국내 방식): 4장 받아 1장 버리고 1장 공개 → 4·5·6구 공개, 7구 비공개. 베팅 5번.
const { chance, rnd, log } = require('./common');
const poker = require('./poker');
const { best } = poker;
const { RV, START, HANDS_PER_LEVEL, BLINDS, alive, canAct, nextSeat, put, finish, legal, deck } = poker.kit;

// 공개된 카드의 세기 (먼저 행동할 사람 결정)
function openScore(cs) {
  const cnt = {}; for (const c of cs) cnt[RV[c.r]] = (cnt[RV[c.r]] || 0) + 1;
  const g = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a);
  let n = 0; for (let i = 0; i < 4; i++) n = n * 75 + (g[i] ? cnt[g[i]] * 15 + g[i] : 0);
  return n;
}
function handName(cs) {
  if (cs.length >= 5) return best(cs, true).name;
  const n = Object.values(cs.reduce((m, c) => (m[c.r] = (m[c.r] || 0) + 1, m), {})).sort((a, b) => b - a);
  return n[0] === 4 ? '포카드' : n[0] === 3 ? '트리플' : n[0] === 2 ? (n[1] === 2 ? '투 페어' : '원 페어') : '하이카드';
}

function deal(s) {
  for (const p of s.p) Object.assign(p, { out: p.chips <= 0, folded: false, bet: 0, total: 0, cards: [], acted: false, last: '', ready: false });
  const inGame = s.p.filter(p => !p.out);
  if (inGame.length < 2) { s.over = true; return; }
  s.handNo++;
  const lv = Math.min(BLINDS.length - 1, Math.floor((s.handNo - 1) / HANDS_PER_LEVEL));
  s.ante = BLINDS[lv]; s.bb = s.ante * 2;
  s.dealer = nextSeat(s, s.dealer, p => !p.out);
  s.deck = deck(); s.result = null; s.street = 0; s.cur = 0; s.minRaise = s.bb; s.turn = -1;
  for (const p of inGame) {
    p.cards = [0, 1, 2, 3].map(() => ({ ...s.deck.pop(), up: false }));
    put(s, s.p.indexOf(p), s.ante); p.bet = 0; // 기본금은 콜 금액에 넣지 않음
  }
  log(s, `${s.handNo}번째 판 · 기본금 ${s.ante}`);
}
function firstSeat(s) {
  let top = -1, who = -1;
  s.p.forEach((p, i) => { if (!canAct(p)) return; const x = openScore(p.cards.filter(c => c.up)); if (x > top) { top = x; who = i; } });
  return who;
}
function openBetting(s) {
  for (const p of s.p) { p.bet = 0; p.acted = false; if (canAct(p)) p.last = ''; }
  s.cur = 0; s.minRaise = s.bb;
  if (s.p.filter(canAct).length < 2) return nextStreet(s);
  s.turn = firstSeat(s);
}
function nextStreet(s) {
  if (s.street === 4) return finish(s, true);
  s.street++;
  for (const p of s.p) if (alive(p)) p.cards.push({ ...s.deck.pop(), up: s.street < 4 });
  openBetting(s);
}
function advance(s) {
  if (s.p.filter(alive).length === 1) return finish(s, false);
  const need = p => canAct(p) && (!p.acted || p.bet < s.cur);
  const able = s.p.filter(canAct);
  const lonely = able.length === 1 && able[0].bet >= s.cur;
  const j = lonely ? -1 : nextSeat(s, s.turn, need);
  if (j >= 0) { s.turn = j; return; }
  nextStreet(s);
}

// 남이 모르는 카드는 보지 않고 승률 추정
function equity(s, i, iters) {
  const me = s.p[i];
  const opps = s.p.filter((p, j) => j !== i && alive(p));
  const seen = new Set(me.cards.map(c => c.id));
  for (const p of s.p) for (const c of p.cards) if (c.up) seen.add(c.id);
  const rest = deck().filter(c => !seen.has(c.id));
  let w = 0;
  for (let t = 0; t < iters; t++) {
    let k = rest.length;
    const draw = () => { const j = rnd(k); k--; const c = rest[j]; rest[j] = rest[k]; rest[k] = c; return c; };
    const fill = cs => { const a = cs.slice(); while (a.length < 7) a.push(draw()); return best(a, true).score; };
    const mine = fill(me.cards);
    let lose = false, tie = 0;
    for (const o of opps) { const x = fill(o.cards.filter(c => c.up)); if (x > mine) { lose = true; break; } if (x === mine) tie++; }
    if (!lose) w += 1 / (tie + 1);
  }
  return w / iters;
}
// 3장의 잠재력 (버릴 카드 고르기)
function keep(cs) {
  const v = cs.map(c => RV[c.r]).sort((a, b) => a - b);
  const pairs = 3 - new Set(v).size;
  const suited = cs.every(c => c.s === cs[0].s) ? 40 : new Set(cs.map(c => c.s)).size === 2 ? 8 : 0;
  const run = pairs === 0 && v[2] - v[0] <= 4 ? 24 - (v[2] - v[0]) * 3 : 0;
  return pairs * 80 + suited + run + v.reduce((a, b) => a + b, 0) / 3;
}

module.exports = {
  key: 'seven', title: '세븐 포커', min: 2, max: 5, openScore,
  create(n) { const s = { kr: true, board: [], p: Array.from({ length: n }, () => ({ chips: START })), dealer: -1, handNo: 0, log: [] }; deal(s); return s; },
  actors(s) {
    if (s.result || s.over) return [];
    if (s.turn < 0) return s.p.map((p, i) => i).filter(i => alive(s.p[i]) && !s.p[i].ready);
    return [s.turn];
  },
  act(s, i, a) {
    if (a.type === 'next') { if (!s.result || s.over) return '지금은 안 돼요'; deal(s); return null; }
    const p = s.p[i];
    if (a.type === 'choose') {
      if (s.result || s.turn >= 0 || !alive(p) || p.ready) return '지금은 안 돼요';
      const d = p.cards.find(c => c.id === a.discard), o = p.cards.find(c => c.id === a.open);
      if (!d || !o || d === o) return '버릴 카드와 공개할 카드를 골라주세요';
      p.cards = p.cards.filter(c => c !== d && c !== o).concat({ ...o, up: true });
      p.ready = true;
      if (s.p.every(q => !alive(q) || q.ready)) openBetting(s);
      return null;
    }
    if (s.result || s.turn !== i) return '내 차례가 아니에요';
    const L = legal(s, i);
    if (a.type === 'fold') { p.folded = true; p.last = '다이'; }
    else if (a.type === 'call') { put(s, i, L.toCall); p.last = L.toCall ? (p.chips ? '콜' : '올인') : '체크'; }
    else if (a.type === 'raise') {
      if (!L.canRaise) return '레이즈할 수 없어요';
      const to = Math.floor(Number(a.amount));
      if (!(to >= L.min && to <= L.max && to > s.cur)) return '금액을 확인해 주세요';
      const size = to - s.cur, opened = s.cur > 0;
      put(s, i, to - p.bet);
      if (size >= s.minRaise) { s.minRaise = size; for (const q of s.p) q.acted = false; }
      s.cur = to;
      p.last = p.chips === 0 ? '올인' : opened ? '레이즈' : '벳';
    } else return '알 수 없는 행동';
    p.acted = true;
    log(s, `{${i}} ${p.last}${a.type === 'fold' || p.last === '체크' ? '' : ' ' + p.bet}`);
    advance(s);
    return null;
  },
  bot(s, i) {
    const p = s.p[i];
    if (s.turn < 0) {
      let top = null;
      for (const d of p.cards) { const rest = p.cards.filter(c => c !== d), x = keep(rest); if (!top || x > top.x) top = { x, d, rest }; }
      const rank = c => (top.rest.filter(y => y.r === c.r).length > 1 ? 100 : 0) + RV[c.r];
      const o = top.rest.slice().sort((a, b) => rank(a) - rank(b))[0]; // 페어가 아닌 낮은 카드를 공개
      return { type: 'choose', discard: top.d.id, open: o.id };
    }
    const L = legal(s, i);
    const opp = s.p.filter((q, j) => j !== i && alive(q)).length;
    const eq = equity(s, i, 80);
    const pot = s.p.reduce((a, q) => a + q.total, 0);
    const odds = L.toCall / (pot + L.toCall || 1);
    const strength = eq * (opp + 1);
    const raise = f => ({ type: 'raise', amount: Math.max(L.min, Math.min(L.max, s.cur + Math.round(Math.max(s.bb, pot * f) / 5) * 5)) });
    const big = L.toCall > p.chips * 0.4;
    if (L.canRaise && ((strength > 1.6 && eq > 0.4 && chance(0.6)) || eq > 0.85) && (!big || eq > 0.65)) return raise(eq > 0.75 ? 0.5 : 0.25);
    if (L.canRaise && !L.toCall && chance(0.08)) return raise(0.25);
    if (!L.toCall) return { type: 'call' };
    if (big && eq < 0.5) return { type: 'fold' };
    if (eq >= odds + 0.03 || (s.street === 0 && L.toCall <= s.bb)) return { type: 'call' };
    return chance(0.05) ? { type: 'call' } : { type: 'fold' };
  },
  view(s, i) {
    const res = s.result, me = s.p[i];
    const L = !res && s.turn === i ? legal(s, i) : null;
    const show = (p, j) => j === i || (res && res.showdown && alive(p));
    return {
      over: s.over ? { winners: s.p.map((p, j) => j).filter(j => s.p[j].chips > 0) } : null,
      poker: {
        seven: true, handNo: s.handNo, ante: s.ante, street: s.street, board: [], dealer: s.dealer, turn: res ? -1 : s.turn,
        pot: s.p.reduce((a, p) => a + p.total, 0), cur: s.cur, result: res, legal: L,
        choose: !res && s.turn < 0 && alive(me) && !me.ready ? me.cards : null,
        choosing: !res && s.turn < 0,
        myHand: me.cards.length && !me.folded ? handName(me.cards) : '',
        seats: s.p.map((p, j) => ({
          chips: p.chips, bet: p.bet, folded: p.folded, out: p.out, last: p.last,
          cards: p.cards.map(c => show(p, j) ? c : c.up && !(!res && s.turn < 0) ? c : { back: 1 }),
          hand: res && res.showdown && alive(p) ? best(p.cards, true).name : '',
        })),
      },
      log: s.log,
    };
  },
};
