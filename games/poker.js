'use strict';
// 텍사스 홀덤 (노리밋). 칩은 게임용 점수이며 현금 가치가 없습니다.
const { shuffle, chance, rnd, log, SUITS } = require('./common');
const RV = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14 };
const NAMES = ['하이카드', '원 페어', '투 페어', '트리플', '스트레이트', '플러시', '풀하우스', '포카드', '스트레이트 플러시'];
const START = 1000, HANDS_PER_LEVEL = 8, BLINDS = [10, 15, 25, 40, 60, 100, 150, 250, 400];

function score5(cs, kr) {
  const v = cs.map(c => RV[c.r]).sort((a, b) => b - a);
  const flush = cs.every(c => c.s === cs[0].s);
  const cnt = {}; for (const x of v) cnt[x] = (cnt[x] || 0) + 1;
  const g = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a);
  let st = 0;
  if (g.length === 5) { if (v[0] - v[4] === 4) st = v[0]; else if (v[0] === 14 && v[1] === 5) st = kr ? 13.5 : 5; } // 국내 세븐: A2345는 마운틴 다음
  let cat, k = g;
  if (st && flush) { cat = 8; k = [st]; }
  else if (cnt[g[0]] === 4) cat = 7;
  else if (cnt[g[0]] === 3 && cnt[g[1]] === 2) cat = 6;
  else if (flush) cat = 5;
  else if (st) { cat = 4; k = [st]; }
  else if (cnt[g[0]] === 3) cat = 3;
  else if (cnt[g[0]] === 2 && cnt[g[1]] === 2) cat = 2;
  else if (cnt[g[0]] === 2) cat = 1;
  else cat = 0;
  let n = cat; for (let i = 0; i < 5; i++) n = n * 15 + (k[i] || 0);
  return n;
}
function best(cards, kr) {
  let top = -1, five = null;
  const n = cards.length;
  if (n < 5) return null;
  const go = (start, acc) => {
    if (acc.length === 5) { const x = score5(acc, kr); if (x > top) { top = x; five = acc.slice(); } return; }
    for (let i = start; i <= n - (5 - acc.length); i++) { acc.push(cards[i]); go(i + 1, acc); acc.pop(); }
  };
  go(0, []);
  const cat = Math.floor(top / 15 ** 5);
  const hi = (top - cat * 15 ** 5) / 15 ** 4;
  let name = NAMES[cat];
  if (cat === 8) name = hi >= 14 ? '로열 스트레이트 플러시' : kr && hi >= 13.5 && hi < 14 ? '백스트레이트 플러시' : name;
  if (cat === 4 && kr) name = hi >= 14 ? '마운틴' : hi >= 13.5 ? '백스트레이트' : name;
  return { score: top, cat, five, name };
}
// 지금 가진 카드로 만든 족보: 이름, 핵심 숫자, 족보를 이루는 카드
function made(cards, kr) {
  if (!cards.length) return { name: '', detail: '', ids: [] };
  const b = best(cards, kr), pool = b ? b.five : cards, by = {};
  for (const c of pool) (by[c.r] = by[c.r] || []).push(c);
  const g = Object.values(by).sort((x, y) => y.length - x.length || RV[y[0].r] - RV[x[0].r]);
  const name = b ? b.name : g[0].length === 4 ? '포카드' : g[0].length === 3 ? '트리플' : g[0].length === 2 ? (g[1] && g[1].length === 2 ? '투 페어' : '원 페어') : '하이카드';
  const multi = g.filter(x => x.length > 1);
  if (multi.length) return { name, detail: multi.map(x => x[0].r).join('·'), ids: multi.flat().map(c => c.id) };
  if (name === '하이카드') return { name, detail: g[0][0].r, ids: [g[0][0].id] };
  const low = g[0][0].r === 'A' && g[1][0].r === '5';
  return { name, detail: low ? 'A~5' : g[0][0].r, ids: pool.map(c => c.id) };
}
function deck() { const d = []; for (const s of SUITS) for (const r of Object.keys(RV)) d.push({ id: r + s, r, s }); return shuffle(d); }

const alive = p => !p.folded && !p.out;
const canAct = p => alive(p) && p.chips > 0;
function nextSeat(s, i, f) { const n = s.p.length; for (let k = 1; k <= n; k++) { const j = (i + k) % n; if (f(s.p[j])) return j; } return -1; }
function put(s, i, amt) {
  const p = s.p[i]; amt = Math.min(amt, p.chips);
  p.chips -= amt; p.bet += amt; p.total += amt;
  return amt;
}

function deal(s) {
  for (const p of s.p) Object.assign(p, { out: p.chips <= 0, folded: false, bet: 0, total: 0, cards: [], acted: false, last: '' });
  const inGame = s.p.filter(p => !p.out);
  if (inGame.length < 2) { s.over = true; return; }
  s.handNo++;
  const lv = Math.min(BLINDS.length - 1, Math.floor((s.handNo - 1) / HANDS_PER_LEVEL));
  s.sb = BLINDS[lv]; s.bb = s.sb * 2;
  s.dealer = nextSeat(s, s.dealer, p => !p.out);
  s.deck = deck(); s.board = []; s.result = null; s.street = 0;
  for (const p of inGame) p.cards = [s.deck.pop(), s.deck.pop()];
  const sbSeat = inGame.length === 2 ? s.dealer : nextSeat(s, s.dealer, p => !p.out);
  const bbSeat = nextSeat(s, sbSeat, p => !p.out);
  put(s, sbSeat, s.sb); s.p[sbSeat].last = 'SB';
  put(s, bbSeat, s.bb); s.p[bbSeat].last = 'BB';
  s.cur = s.bb; s.minRaise = s.bb;
  log(s, `${s.handNo}번째 판 · 블라인드 ${s.sb}/${s.bb}`);
  s.turn = bbSeat;
  advance(s);
}

// s.turn(방금 행동한 자리) 다음으로 진행
function advance(s) {
  const live = s.p.filter(alive);
  if (live.length === 1) return finish(s, false);
  const need = p => canAct(p) && (!p.acted || p.bet < s.cur);
  const able = s.p.filter(canAct);
  const lonely = able.length === 1 && able[0].bet >= s.cur; // 상대가 모두 올인
  const j = lonely ? -1 : nextSeat(s, s.turn, need);
  if (j >= 0) { s.turn = j; return; }
  // 베팅 라운드 종료
  for (const p of s.p) { p.bet = 0; p.acted = false; if (alive(p) && p.chips > 0) p.last = ''; }
  s.cur = 0; s.minRaise = s.bb;
  if (s.street === 3) return finish(s, true);
  s.street++;
  s.deck.pop();
  const n = s.street === 1 ? 3 : 1;
  for (let i = 0; i < n; i++) s.board.push(s.deck.pop());
  if (s.p.filter(canAct).length < 2) return advance(s);
  s.turn = s.dealer;
  advance(s);
}

function finish(s, showdown) {
  s.turn = -1;
  const win = s.p.map(() => 0);
  const ranks = s.p.map(p => showdown && alive(p) ? best(p.cards.concat(s.board), s.kr) : null);
  const levels = [...new Set(s.p.filter(p => p.total > 0).map(p => p.total))].sort((a, b) => a - b);
  let prev = 0, carry = 0;
  for (const lv of levels) {
    let pot = carry; carry = 0;
    for (const p of s.p) pot += Math.max(0, Math.min(p.total, lv) - prev);
    prev = lv;
    let elig = s.p.map((p, i) => i).filter(i => alive(s.p[i]) && s.p[i].total >= lv);
    if (!elig.length) { carry = pot; continue; }
    if (showdown && elig.length > 1) { const m = Math.max(...elig.map(i => ranks[i].score)); elig = elig.filter(i => ranks[i].score === m); }
    const share = Math.floor(pot / elig.length); let rem = pot - share * elig.length;
    const n = s.p.length;
    elig.sort((a, b) => (a - s.dealer - 1 + n) % n - (b - s.dealer - 1 + n) % n);
    for (const i of elig) { win[i] += share + (rem > 0 ? 1 : 0); rem--; }
  }
  if (carry) win[s.p.findIndex(alive)] += carry;
  // 콜받지 못한 초과 베팅 환불분은 '승리'로 표시하지 않음
  const sorted = s.p.map(p => p.total).sort((a, b) => b - a);
  const top = s.p.findIndex(p => p.total === sorted[0]);
  const refund = sorted[0] - (sorted[1] || 0);
  s.p.forEach((p, i) => p.chips += win[i]);
  const winners = win.map((w, i) => ({ i, amt: w, name: ranks[i] ? ranks[i].name : '' })).filter(w => w.amt > (w.i === top ? refund : 0));
  const bestCards = showdown && winners.length ? ranks[winners[0].i].five.map(c => c.id) : [];
  s.result = { showdown, winners, bestCards, pot: s.p.reduce((a, p) => a + p.total, 0) };
  for (const w of winners) log(s, `{${w.i}} +${w.amt}${w.name ? ' · ' + w.name : ''}`);
  for (const p of s.p) p.bet = 0;
  if (s.p.filter(p => p.chips > 0).length < 2) s.over = true;
}

function legal(s, i) {
  const p = s.p[i];
  const toCall = Math.min(p.chips, s.cur - p.bet);
  const max = p.bet + p.chips;
  const min = Math.min(max, s.cur + s.minRaise);
  const others = s.p.some((q, j) => j !== i && canAct(q));
  return { toCall, min, max, canRaise: !p.acted && p.chips > toCall && others };
}

// 상대 패를 모르는 상태에서의 승률 추정 (AI는 자기 패와 공개 카드만 봄)
function equity(hole, board, opp, iters) {
  const known = new Set(hole.concat(board).map(c => c.id));
  const rest = deck().filter(c => !known.has(c.id));
  let w = 0;
  for (let t = 0; t < iters; t++) {
    let k = rest.length;
    const draw = () => { const j = rnd(k); k--; const c = rest[j]; rest[j] = rest[k]; rest[k] = c; return c; };
    const b = board.slice(); while (b.length < 5) b.push(draw());
    const mine = best(hole.concat(b)).score;
    let lose = false, tie = 0;
    for (let o = 0; o < opp; o++) { const x = best([draw(), draw()].concat(b)).score; if (x > mine) { lose = true; break; } if (x === mine) tie++; }
    if (!lose) w += 1 / (tie + 1);
  }
  return w / iters;
}

module.exports = {
  key: 'poker', title: '텍사스 홀덤', min: 2, max: 5, best, score5, made, kit: { RV, START, HANDS_PER_LEVEL, BLINDS, NAMES, alive, canAct, nextSeat, put, finish, legal, deck },
  create(n) { const s = { p: Array.from({ length: n }, () => ({ chips: START })), dealer: -1, handNo: 0, log: [] }; deal(s); return s; },
  actors(s) { return s.turn >= 0 && !s.result ? [s.turn] : []; },
  act(s, i, a) {
    if (a.type === 'next') { if (!s.result || s.over) return '지금은 안 돼요'; deal(s); return null; }
    if (s.result || s.turn !== i) return '내 차례가 아니에요';
    const p = s.p[i], L = legal(s, i);
    if (a.type === 'fold') { p.folded = true; p.last = '폴드'; }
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
    const p = s.p[i], L = legal(s, i);
    const opp = s.p.filter((q, j) => j !== i && alive(q)).length;
    const eq = equity(p.cards, s.board, opp, s.board.length ? 250 : 180);
    const pot = s.p.reduce((a, q) => a + q.total, 0);
    const odds = L.toCall / (pot + L.toCall || 1);
    const strength = eq * (opp + 1); // 1 = 평균
    const raise = f => ({ type: 'raise', amount: Math.max(L.min, Math.min(L.max, s.cur + Math.round(Math.max(s.bb * 2, pot * f) / 5) * 5)) });
    const big = L.toCall > p.chips * 0.4;
    if (L.canRaise && ((strength > 1.55 && eq > 0.4 && chance(0.7)) || eq > 0.85)) {
      if (!big || eq > 0.65) return raise(eq > 0.75 ? 1 : 0.6);
    }
    if (L.canRaise && !L.toCall && chance(0.1)) return raise(0.5); // 블러프
    if (!L.toCall) return { type: 'call' };
    if (big && eq < 0.5) return { type: 'fold' };
    if (eq >= odds + 0.04 || (L.toCall <= s.bb && strength > 0.7)) return { type: 'call' };
    return chance(0.06) ? { type: 'call' } : { type: 'fold' };
  },
  view(s, i) {
    const res = s.result;
    const me = s.p[i], mine = made(me.folded || !me.cards.length ? [] : me.cards.concat(s.board));
    const reveal = j => j === i || (res && res.showdown && alive(s.p[j])) || (!res && s.p.filter(canAct).length < 2 && alive(s.p[j]) && s.p.every(q => !canAct(q) || q.bet >= s.cur));
    const L = !res && s.turn === i ? legal(s, i) : null;
    return {
      over: s.over ? { winners: s.p.map((p, j) => j).filter(j => s.p[j].chips > 0) } : null,
      poker: {
        handNo: s.handNo, sb: s.sb, bb: s.bb, street: s.street, board: s.board, dealer: s.dealer, turn: res ? -1 : s.turn,
        pot: s.p.reduce((a, p) => a + p.total, 0), cur: s.cur, result: res, legal: L,
        myHand: mine.name, myDetail: mine.detail, myCards: mine.ids,
        seats: s.p.map((p, j) => ({
          chips: p.chips, bet: p.bet, folded: p.folded, out: p.out, last: p.last,
          cards: p.cards.length ? (reveal(j) ? p.cards : [{ back: 1 }, { back: 1 }]) : [],
          hand: res && res.showdown && alive(p) ? best(p.cards.concat(s.board)).name : '',
        })),
      },
      log: s.log,
    };
  },
};
