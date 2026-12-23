'use strict';
const { shuffle, deck52, log, nm } = require('./common');
function total(cs) {
  let t = 0, a = 0;
  for (const c of cs) { if (c.r === 'A') { a++; t += 11; } else t += ['J', 'Q', 'K'].includes(c.r) ? 10 : +c.r; }
  while (t > 21 && a) { t -= 10; a--; }
  return { t, soft: a > 0 };
}
const natural = c => c.length === 2 && total(c).t === 21;
const draw = s => { if (s.deck.length < 20) s.deck = shuffle([...deck52(), ...deck52(), ...deck52(), ...deck52()].map((c, i) => ({ ...c, id: c.id + '_' + i }))); return s.deck.pop(); };
function startBet(s) {
  s.phase = 'bet'; s.round = (s.round || 0) + 1; s.dealer = []; s.turn = -1;
  for (const p of s.p) Object.assign(p, { cards: [], bet: 0, done: false, res: '' });
  if (s.p.every(p => p.chips <= 0)) s.over = true;
}
function deal(s) {
  for (let k = 0; k < 2; k++) { for (const p of s.p) if (p.bet) p.cards.push(draw(s)); s.dealer.push(draw(s)); }
  s.phase = 'play'; s.turn = -1;
  if (natural(s.dealer)) return settle(s);
  nextTurn(s);
}
function nextTurn(s) {
  for (let j = s.turn + 1; j < s.p.length; j++) { const p = s.p[j]; if (p.bet && !p.done && !natural(p.cards)) { s.turn = j; return; } }
  dealerPlay(s);
}
function dealerPlay(s) {
  if (s.p.some(p => p.bet && total(p.cards).t <= 21 && !natural(p.cards))) while (total(s.dealer).t < 17) s.dealer.push(draw(s));
  settle(s);
}
function settle(s) {
  s.phase = 'done'; s.turn = -1;
  const d = total(s.dealer).t, dn = natural(s.dealer);
  s.p.forEach((p, i) => {
    if (!p.bet) return;
    const t = total(p.cards).t, pn = natural(p.cards);
    let back = 0, r;
    if (t > 21) r = '버스트';
    else if (pn && !dn) { back = p.bet + Math.floor(p.bet * 1.5); r = '블랙잭!'; }
    else if (dn && !pn) r = '패배';
    else if (d > 21 || t > d) { back = p.bet * 2; r = '승리'; }
    else if (t === d) { back = p.bet; r = '무승부'; }
    else r = '패배';
    p.chips += back; p.res = `${r} ${back - p.bet >= 0 ? '+' : ''}${back - p.bet}`;
    log(s, `{${i}} ${p.res}`);
  });
  if (s.p.every(p => p.chips <= 0)) s.over = true;
}
module.exports = {
  key: 'blackjack', title: '블랙잭', min: 1, max: 5, total,
  create(n) { const s = { p: Array.from({ length: n }, () => ({ chips: 1000 })), deck: [], log: [] }; startBet(s); return s; },
  actors(s) {
    if (s.over) return [];
    if (s.phase === 'bet') return s.p.map((p, i) => i).filter(i => !s.p[i].bet && s.p[i].chips > 0);
    return s.phase === 'play' ? [s.turn] : [];
  },
  act(s, i, a) {
    const p = s.p[i];
    if (a.type === 'next') { if (s.phase !== 'done') return '지금은 안 돼요'; startBet(s); return null; }
    if (a.type === 'bet') {
      const v = Math.floor(+a.amount);
      if (s.phase !== 'bet' || p.bet || !(v >= 1 && v <= p.chips)) return '베팅 금액을 확인해 주세요';
      p.bet = v; p.chips -= v;
      if (s.p.every(q => q.bet || q.chips <= 0)) deal(s);
      return null;
    }
    if (s.phase !== 'play' || s.turn !== i) return '내 차례가 아니에요';
    if (a.type === 'double') {
      if (p.cards.length !== 2 || p.chips < p.bet) return '더블할 수 없어요';
      p.chips -= p.bet; p.bet *= 2; p.cards.push(draw(s)); p.done = true;
    } else if (a.type === 'hit') { p.cards.push(draw(s)); if (total(p.cards).t >= 21) p.done = true; }
    else if (a.type === 'stand') p.done = true;
    else return '알 수 없는 행동';
    if (p.done) nextTurn(s);
    return null;
  },
  bot(s, i) {
    const p = s.p[i];
    if (s.phase === 'bet') return { type: 'bet', amount: Math.min(p.chips, 50) };
    const { t, soft } = total(p.cards), up = total([s.dealer[0]]).t;
    if (p.cards.length === 2 && p.chips >= p.bet && !soft && (t === 11 || (t === 10 && up < 10))) return { type: 'double' };
    const hit = soft ? t < 18 || (t === 18 && up >= 9) : t < 12 || (t < 17 && up >= 7) || (t === 12 && up < 4);
    return { type: hit ? 'hit' : 'stand' };
  },
  view(s, i) {
    const p = s.p[i], mine = s.phase === 'play' && s.turn === i;
    const dealer = s.phase === 'play' ? [s.dealer[0], { back: 1 }] : s.dealer;
    const buttons = [];
    if (s.phase === 'bet' && !p.bet && p.chips > 0) for (const v of [10, 50, 100, 500, p.chips]) { if (v <= p.chips && !buttons.some(b => b.action.amount === v)) buttons.push({ label: v === p.chips ? '올인' : `${v} 베팅`, action: { type: 'bet', amount: v } }); }
    if (mine) { buttons.push({ label: '히트', action: { type: 'hit' }, style: 'primary' }, { label: '스탠드', action: { type: 'stand' } }); if (p.cards.length === 2 && p.chips >= p.bet) buttons.push({ label: '더블', action: { type: 'double' } }); }
    if (s.phase === 'done' && !s.over) buttons.push({ label: '다음 판', action: { type: 'next' }, style: 'primary' });
    return {
      over: s.over ? { winners: [] } : null,
      message: s.phase === 'bet' ? '베팅하세요' : s.phase === 'play' ? `{${s.turn}} 차례` : '결과 확인',
      table: [{ label: '딜러' + (s.dealer.length && s.phase !== 'play' ? ` · ${total(s.dealer).t}` : ''), cards: dealer }],
      seats: s.p.map((q, j) => ({ info: `칩 ${q.chips}${q.bet ? ' · 베팅 ' + q.bet : ''}`, cards: q.cards, tag: q.res || (q.cards.length ? String(total(q.cards).t) : '') })),
      turn: s.phase === 'play' ? [s.turn] : [],
      hand: p.cards, handLabel: p.cards.length ? `내 합계 ${total(p.cards).t}` : '', buttons, log: s.log,
    };
  },
};
