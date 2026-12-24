// AI 실력 확인: node test/strength.js [판수]  — 여러 유형의 사람을 흉내 내 10판 승부(칩이 가장 많은 쪽이 승)를 반복
const { deck52, shuffle, chance } = require('../games/common'), poker = require('../games/poker'), seven = require('../games/seven'), { strength, enc } = require('../games/pokerbot');
for (let k = 0; k < 20000; k++) { const c = shuffle(deck52()), n = 5 + k % 3, kr = k % 2 === 0, a = c.slice(0, n); if (strength(a.map(enc), n, kr) !== poker.best(a, kr).score) throw new Error('족보 계산 불일치 ' + a.map(x => x.id)); }
console.log('족보 계산 일치');
// 예전 AI와 비교하려면 OLD_AI_DIR 에 이전 버전 poker_old.js, seven_old.js 를 둠. 두 번째 인자는 골라 돌리기
const N = +process.argv[2] || 200, old = process.env.OLD_AI_DIR ? { poker: require(process.env.OLD_AI_DIR + '/poker_old.js'), seven: require(process.env.OLD_AI_DIR + '/seven_old.js') } : null;
const people = {
  '체크·콜만': () => ({ type: 'call' }),
  '체크, 걸면 다이': (s, i, L) => ({ type: L.toCall ? 'fold' : 'call' }),
  '마구 레이즈': (s, i, L) => L.canRaise && chance(.6) ? { type: 'raise', amount: Math.max(L.min, Math.min(L.max, s.cur + s.p.reduce((a, q) => a + q.total, 0))) } : { type: 'call' },
  '예전 AI': null,
};
for (const [key, G] of [['poker', poker], ['seven', seven]]) for (const n of [2, 5]) for (const who in people) {
  for (const bots of old ? ['old', 'new'] : ['new']) {
    if (who === '예전 AI' && (!old || bots === 'old')) continue;
    if (process.argv[3] && !process.argv[3].split(',').includes(`${key}${n}:${who}:${bots}`)) continue;
    const B = bots === 'old' ? old[key] : G; let win = 0, chips = 0, ms = 0, acts = 0, worst = 0;
    for (let g = 0; g < N; g++) {
      const s = G.create(n);
      for (;;) {
        if (s.result) { if (s.over || s.handNo >= 10 || !s.p[0].chips) break; G.act(s, 0, { type: 'next' }); continue; }
        const i = G.actors(s)[0], me = i === 0; let a;
        if (key === 'seven' && s.turn < 0) a = G.bot(s, i);
        else if (me) a = who === '예전 AI' ? old[key].bot(s, i) : people[who](s, i, poker.kit.legal(s, i));
        else { const t = performance.now(); a = B.bot(s, i); const d = performance.now() - t; ms += d; acts++; worst = Math.max(worst, d); }
        const e = G.act(s, i, a); if (e) throw new Error(e + JSON.stringify(a));
      }
      const top = Math.max(...s.p.map(p => p.chips)); if (s.p[0].chips === top) win++; chips += s.p[0].chips;
    }
    console.log(key.padEnd(6), n + '명', who.padEnd(10), bots === 'old' ? '예전 AI 상대' : '새 AI 상대  ', `우승 ${(win / N * 100).toFixed(0)}% (공평 ${100 / n}%)  평균 칩 ${Math.round(chips / N)}  AI ${(ms / acts).toFixed(1)}ms 최대 ${worst.toFixed(0)}ms`);
  }
}
