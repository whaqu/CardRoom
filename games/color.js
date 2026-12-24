'use strict';
// 색깔 맞춰 내기 게임 (자체 이름·디자인)
const { shuffle, pick, chance, log } = require('./common');
const COLORS = ['R', 'Y', 'G', 'B'], KN = { R: '빨강', Y: '노랑', G: '초록', B: '파랑' };
const VN = { skip: '건너뛰기', rev: '방향전환', d2: '+2', wild: '색 바꾸기', w4: '+4' };
const label = c => `${c.c ? KN[c.c] + ' ' : ''}${VN[c.v] || c.v}`;
function deck() {
  const d = []; let n = 0; const add = (c, v) => d.push({ id: 'k' + n++, c, v });
  for (const c of COLORS) { add(c, '0'); for (let k = 0; k < 2; k++) for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', 'd2']) add(c, v); }
  for (let k = 0; k < 4; k++) { add('', 'wild'); add('', 'w4'); }
  return shuffle(d);
}
const top = s => s.pile[s.pile.length - 1];
const ok = (s, h, c) => c.v === 'w4' ? !h.some(x => x.c === s.color) : c.v === 'wild' || c.c === s.color || c.v === top(s).v;
function take(s, i, n) {
  for (let k = 0; k < n; k++) {
    if (!s.deck.length) { const t = s.pile.pop(); s.deck = shuffle(s.pile); s.pile = [t]; }
    if (s.deck.length) s.p[i].push(s.deck.pop());
  }
}
const step = (s, k = 1) => ((s.turn + s.dir * k) % s.p.length + s.p.length) % s.p.length;
function pass(s, k = 1) { s.turn = step(s, k); s.drawn = null; }
module.exports = {
  key: 'color', title: '컬러 카드', min: 2, max: 5,
  create(n) {
    const d = deck(), p = Array.from({ length: n }, () => d.splice(0, 7));
    const k = d.findIndex(c => c.c && /^\d$/.test(c.v)); const first = d.splice(k, 1)[0];
    return { p, deck: d, pile: [first], color: first.c, turn: 0, dir: 1, drawn: null, catchable: -1, said: [], log: [], stall: 0 };
  },
  actors(s) { return s.over ? [] : [s.turn]; },
  act(s, i, a) {
    if (s.over) return '끝난 게임이에요';
    if (a.type === 'call') { if (s.p[i].length > 2) return '아직이에요'; if (!s.said.includes(i)) { s.said.push(i); log(s, `{${i}} "마지막 한 장!"`); } if (s.catchable === i) s.catchable = -1; return null; }
    if (a.type === 'catch') { const t = s.catchable; if (t < 0 || t === i) return '잡을 사람이 없어요'; take(s, t, 2); s.catchable = -1; log(s, `{${i}} 지적! {${t}} 2장`); return null; }
    if (s.turn !== i) return '내 차례가 아니에요';
    const h = s.p[i];
    s.catchable = -1;
    if (a.type === 'draw') {
      if (s.drawn) return '이미 뽑았어요';
      const before = h.length; take(s, i, 1); s.said = s.said.filter(x => x !== i);
      log(s, `{${i}} 1장 뽑음`);
      const c = h[h.length - 1];
      if (h.length > before && ok(s, h, c)) s.drawn = c.id; else pass(s);
      return null;
    }
    if (a.type === 'pass') { if (!s.drawn) return '먼저 뽑아주세요'; pass(s); return null; }
    if (a.type !== 'play') return '알 수 없는 행동';
    const c = h.find(x => x.id === (a.cards || [])[0]);
    if (!c || (s.drawn && c.id !== s.drawn) || !ok(s, h, c)) return '낼 수 없는 카드예요';
    if (!c.c && !COLORS.includes(a.choice)) return '색을 골라주세요';
    h.splice(h.indexOf(c), 1); s.pile.push(c); s.color = c.c || a.choice;
    log(s, `{${i}} ${label(c)}${c.c ? '' : ' → ' + KN[s.color]}`);
    if (!h.length) { s.over = { winners: [i] }; log(s, `{${i}} 승리!`); return null; }
    if (h.length === 1 && !s.said.includes(i)) s.catchable = i;
    if (h.length > 1) s.said = s.said.filter(x => x !== i);
    let k = 1;
    if (c.v === 'skip') k = 2;
    if (c.v === 'rev') { s.dir *= -1; if (s.p.length === 2) k = 2; }
    if (c.v === 'd2' || c.v === 'w4') { take(s, step(s), c.v === 'd2' ? 2 : 4); s.said = s.said.filter(x => x !== step(s)); k = 2; }
    pass(s, k);
    return null;
  },
  bot(s, i) {
    const h = s.p[i];
    if (h.length === 2 && !s.said.includes(i) && chance(0.85) && h.some(c => ok(s, h, c))) return { type: 'call' };
    const can = h.filter(c => ok(s, h, c) && (!s.drawn || c.id === s.drawn));
    if (!can.length) return { type: s.drawn ? 'pass' : 'draw' };
    const colored = can.filter(c => c.c);
    const c = pick(colored.length ? colored : can);
    const count = k => h.filter(x => x.c === k && x !== c).length;
    return { type: 'play', cards: [c.id], choice: COLORS.slice().sort((a, b) => count(b) - count(a))[0] };
  },
  view(s, i) {
    const h = s.p[i], mine = !s.over && s.turn === i;
    const buttons = [];
    if (mine) buttons.push(s.drawn ? { label: '넘기기', action: { type: 'pass' } } : { label: '1장 뽑기', action: { type: 'draw' } });
    if (!s.over && h.length <= 2 && !s.said.includes(i)) buttons.push({ label: '마지막 한 장!', action: { type: 'call' }, style: 'primary' });
    if (!s.over && s.catchable >= 0 && s.catchable !== i) buttons.push({ label: '안 외쳤다!', action: { type: 'catch' }, style: 'danger' });
    const choose = COLORS.map(c => ({ label: KN[c], value: c }));
    return {
      over: s.over || null,
      message: s.over ? '게임 종료' : `{${s.turn}} 차례 · 지금 색 ${KN[s.color]} · ${s.dir > 0 ? '↻' : '↺'}`,
      pile: s.pile.slice(-7), pileCount: s.pile.length, deckCount: s.deck.length,
      table: [{ label: '낸 카드', cards: [top(s)] }, { label: `남은 더미 ${s.deck.length}`, cards: [{ back: 1 }] }],
      accent: s.color, turn: s.over ? [] : [s.turn],
      seats: s.p.map((x, j) => ({ info: `${x.length}장`, tag: s.said.includes(j) ? '한 장!' : '' })),
      hand: h.slice().sort((a, b) => (a.c || 'Z').localeCompare(b.c || 'Z') || a.v.localeCompare(b.v)).map(c => ({ ...c, playable: mine && ok(s, h, c) && (!s.drawn || c.id === s.drawn), choose: c.c ? null : choose })),
      select: mine ? { max: 1, label: '내기' } : null, buttons, log: s.log,
    };
  },
};
