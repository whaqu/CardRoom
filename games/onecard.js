'use strict';
const { SUITS, SYM, shuffle, deck52, pick, log, nm } = require('./common');
const LIMIT = 20;
const top = s => s.pile[s.pile.length - 1];
function power(c) { if (c.r === 'JK') return c.s === 'R' ? 7 : 5; if (c.r === 'A') return c.s === 'S' ? 5 : 3; return c.r === '2' ? 2 : 0; }
function ok(s, c) {
  const t = top(s);
  const match = c.r === 'JK' || c.s === s.suit || c.r === t.r;
  if (s.attack) return power(c) >= power(t) && power(c) > 0 && match;
  return match || t.r === 'JK';
}
const alive = (s, i) => !s.out[i];
function next(s, from, k = 1) { let j = from; while (k > 0) { j = (j + s.dir + s.p.length) % s.p.length; if (alive(s, j)) k--; } return j; }
function take(s, i, n) {
  for (let k = 0; k < n; k++) {
    if (!s.deck.length) { const t = s.pile.pop(); s.deck = shuffle(s.pile); s.pile = [t]; }
    if (s.deck.length) s.p[i].push(s.deck.pop());
  }
}
function checkOut(s, i) {
  if (s.p[i].length < LIMIT) return;
  s.out[i] = true; s.deck.unshift(...s.p[i]); s.p[i] = []; log(s, `{${i}} 파산`);
  const left = s.p.map((_, j) => j).filter(j => alive(s, j));
  if (left.length === 1) { s.over = { winners: left }; log(s, `{${left[0]}} 승리!`); }
}
module.exports = {
  key: 'onecard', title: '원카드', min: 2, max: 5, LIMIT,
  create(n) {
    const d = shuffle([...deck52(), { id: 'JKB', r: 'JK', s: 'B' }, { id: 'JKR', r: 'JK', s: 'R' }]);
    const p = Array.from({ length: n }, () => d.splice(0, 7));
    const k = d.findIndex(c => c.r !== 'JK' && !['A', '2', '7', 'J', 'Q', 'K'].includes(c.r)); const first = d.splice(k, 1)[0];
    return { p, out: p.map(() => false), deck: d, pile: [first], suit: first.s, attack: 0, turn: 0, dir: 1, log: [] };
  },
  actors(s) { return s.over ? [] : [s.turn]; },
  act(s, i, a) {
    if (s.over) return '끝난 게임이에요';
    if (s.turn !== i) return '내 차례가 아니에요';
    const h = s.p[i];
    if (a.type === 'draw') {
      const n = s.attack || 1; take(s, i, n); s.attack = 0; log(s, `{${i}} ${n}장 먹음`);
      s.turn = next(s, i); checkOut(s, i); return null;
    }
    if (a.type !== 'play') return '알 수 없는 행동';
    const c = h.find(x => x.id === (a.cards || [])[0]);
    if (!c || !ok(s, c)) return '낼 수 없는 카드예요';
    if (c.r === '7' && !SUITS.includes(a.choice)) return '무늬를 골라주세요';
    h.splice(h.indexOf(c), 1); s.pile.push(c);
    s.suit = c.r === '7' ? a.choice : c.r === 'JK' ? s.suit : c.s;
    s.attack += power(c);
    log(s, `{${i}} ${nm(c)}${c.r === '7' ? ' → ' + SYM[s.suit] : ''}${power(c) ? ` (공격 ${s.attack}장)` : ''}`);
    if (!h.length) { s.over = { winners: [i] }; log(s, `{${i}} 승리!`); return null; }
    if (h.length === 1) log(s, `{${i}} 원카드!`);
    if (c.r === 'Q') s.dir *= -1;
    const living = s.out.filter(x => !x).length;
    if (c.r === 'K' || (c.r === 'Q' && living === 2)) return null; // 한 번 더
    s.turn = next(s, i, c.r === 'J' ? 2 : 1);
    return null;
  },
  bot(s, i) {
    const h = s.p[i], can = h.filter(c => ok(s, c));
    if (!can.length) return { type: 'draw' };
    const plain = can.filter(c => !power(c));
    const danger = s.p.some((x, j) => j !== i && alive(s, j) && x.length <= 2);
    const atk = can.filter(c => power(c));
    const c = s.attack || (danger && atk.length) ? pick(atk) : pick(plain.length ? plain : can);
    const count = k => h.filter(x => x.s === k && x !== c).length;
    return { type: 'play', cards: [c.id], choice: SUITS.slice().sort((a, b) => count(b) - count(a))[0] };
  },
  view(s, i) {
    const mine = !s.over && s.turn === i;
    const choose = SUITS.map(x => ({ label: SYM[x], value: x }));
    return {
      over: s.over || null,
      message: s.over ? '게임 종료' : `{${s.turn}} 차례 · 무늬 ${SYM[s.suit]}${s.attack ? ` · ${s.attack}장 공격 중` : ''}`,
      pile: s.pile.slice(-7), pileCount: s.pile.length, deckCount: s.deck.length,
      table: [{ label: '낸 카드', cards: [top(s)] }, { label: `남은 더미 ${s.deck.length}`, cards: [{ back: 1 }] }],
      turn: s.over ? [] : [s.turn],
      seats: s.p.map((x, j) => ({ info: s.out[j] ? '파산' : `${x.length}장`, tag: x.length === 1 ? '원카드!' : '' })),
      hand: s.p[i].slice().sort((a, b) => a.s.localeCompare(b.s) || a.r.localeCompare(b.r)).map(c => ({ ...c, playable: mine && ok(s, c), choose: c.r === '7' ? choose : null })),
      select: mine ? { max: 1, label: '내기' } : null,
      buttons: mine ? [{ label: s.attack ? `${s.attack}장 먹기` : '1장 뽑기', action: { type: 'draw' } }] : [],
      log: s.log,
    };
  },
};
