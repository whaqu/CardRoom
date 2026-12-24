'use strict';
const { RANKS, shuffle, deck52, pick, chance, log, nm } = require('./common');
const WINDOW = 8000;
const need = s => RANKS[s.rankIdx % 13];
const others = s => s.p.map((_, i) => i).filter(i => i !== s.last.by && !s.passed.includes(i));
function sortHand(h) { h.sort((a, b) => RANKS.indexOf(a.r) - RANKS.indexOf(b.r)); }
function endWindow(s) {
  if (!s.p[s.last.by].length) { s.over = { winners: [s.last.by] }; log(s, `{${s.last.by}} 승리!`); return; }
  s.turn = (s.last.by + 1) % s.p.length; s.rankIdx++; s.phase = 'play'; s.deadline = 0;
}
module.exports = {
  key: 'doubt', title: '다우트', min: 2, max: 5,
  create(n) {
    const d = shuffle(deck52()), p = Array.from({ length: n }, () => []);
    d.forEach((c, i) => p[i % n].push(c)); p.forEach(sortHand);
    return { p, pile: [], turn: 0, rankIdx: 0, phase: 'play', passed: [], last: null, reveal: null, log: [], deadline: 0 };
  },
  actors(s) { return s.over ? [] : s.phase === 'play' ? [s.turn] : others(s); },
  timer(s) { return !s.over && s.phase === 'challenge' ? s.deadline : 0; },
  timeout(s) { if (s.phase === 'challenge') endWindow(s); },
  act(s, i, a) {
    if (s.over) return '끝난 게임이에요';
    if (a.type === 'play') {
      if (s.phase !== 'play' || s.turn !== i) return '내 차례가 아니에요';
      const ids = [...new Set(a.cards || [])];
      const cs = ids.map(id => s.p[i].find(c => c.id === id));
      if (!cs.length || cs.length > 4 || cs.some(c => !c)) return '1~4장을 골라주세요';
      s.p[i] = s.p[i].filter(c => !ids.includes(c.id));
      s.pile.push(...cs); s.last = { by: i, cards: cs, rank: need(s) }; s.reveal = null;
      s.phase = 'challenge'; s.passed = []; s.deadline = Date.now() + WINDOW;
      log(s, `{${i}} "${need(s)} ${cs.length}장"`);
      return null;
    }
    if (s.phase !== 'challenge' || i === s.last.by || s.passed.includes(i)) return '지금은 안 돼요';
    if (a.type === 'pass') { s.passed.push(i); if (!others(s).length) endWindow(s); return null; }
    if (a.type !== 'doubt') return '알 수 없는 행동';
    const lie = s.last.cards.some(c => c.r !== s.last.rank);
    const loser = lie ? s.last.by : i;
    s.reveal = { cards: s.last.cards, lie, by: i };
    log(s, `{${i}} 다우트! ${s.last.cards.map(nm).join(' ')} → ${lie ? '거짓말' : '진짜'} · {${loser}} 더미 ${s.pile.length}장`);
    s.p[loser].push(...s.pile); sortHand(s.p[loser]); s.pile = [];
    endWindow(s);
    return null;
  },
  bot(s, i) {
    const h = s.p[i];
    if (s.phase === 'challenge') {
      const mine = h.filter(c => c.r === s.last.rank).length;
      const n = s.last.cards.length;
      const sure = mine + n > 4;
      const p = sure ? 1 : (n >= 3 ? 0.3 : 0.08) + mine * 0.07 + (s.p[s.last.by].length === 0 ? 0.6 : 0);
      return { type: chance(p) ? 'doubt' : 'pass' };
    }
    const real = h.filter(c => c.r === need(s));
    const junk = h.filter(c => c.r !== need(s));
    let cs = real.slice();
    if (!cs.length) cs = [pick(junk)];
    if (junk.length && cs.length < 4 && chance(real.length ? 0.15 : 0.25)) { const rest = junk.filter(c => !cs.includes(c)); if (rest.length) cs.push(pick(rest)); }
    return { type: 'play', cards: cs.map(c => c.id) };
  },
  view(s, i) {
    const mine = !s.over && s.phase === 'play' && s.turn === i;
    const chal = !s.over && s.phase === 'challenge' && s.last.by !== i && !s.passed.includes(i);
    const table = [{ label: `더미 ${s.pile.length}장`, cards: s.pile.length ? [{ back: 1 }] : [] }];
    if (s.reveal) table.push({ label: s.reveal.lie ? '거짓말 적발!' : '진짜였어요', cards: s.reveal.cards });
    return {
      over: s.over || null,
      message: s.over ? '게임 종료' : s.phase === 'play' ? `{${s.turn}} 차례 · 선언할 숫자 ${need(s)}` : `{${s.last.by}}: "${s.last.rank} ${s.last.cards.length}장" 냈어요`,
      pileCount: s.pile.length, reveal: s.reveal ? { lie: s.reveal.lie, cards: s.reveal.cards } : null,
      table, turn: s.over ? [] : s.phase === 'play' ? [s.turn] : [s.last.by],
      seats: s.p.map(h => ({ info: `${h.length}장` })),
      hand: s.p[i].map(c => ({ ...c, playable: mine })),
      select: mine ? { max: 4, label: `"${need(s)}"(으)로 내기` } : null,
      buttons: chal ? [{ label: '다우트!', action: { type: 'doubt' }, style: 'danger' }, { label: '믿기', action: { type: 'pass' } }] : [],
      deadline: s.phase === 'challenge' && !s.over ? s.deadline : 0,
      log: s.log,
    };
  },
};
