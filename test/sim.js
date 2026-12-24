'use strict';
const assert = require('assert');
const poker = require('../games/poker');
for (const key of ['poker', 'seven', 'blackjack', 'doubt', 'color', 'onecard']) {
  const G = require('../games/' + key);
  const N = key === 'poker' ? 40 : key === 'seven' ? 8 : 300;
  let finished = 0, steps = 0;
  for (let g = 0; g < N; g++) {
    const n = Math.max(2, G.min) + g % (G.max - Math.max(2, G.min) + 1);
    const s = G.create(n);
    for (let k = 0; k < 6000 && !s.over; k++) {
      const a = G.actors(s);
      let err;
      if (!a.length) { if (G.timer && G.timer(s)) { G.timeout(s); continue; } err = G.act(s, 0, { type: 'next' }); }
      else { const i = a[Math.floor(Math.random() * a.length)]; err = G.act(s, i, G.bot(s, i)); }
      assert.strictEqual(err, null, `${key}: ${err}`);
      steps++;
      for (let i = 0; i < n; i++) JSON.stringify(G.view(s, i));
      if (key === 'poker' || key === 'seven') assert.strictEqual(s.p.reduce((x, p) => x + p.chips + (s.result ? 0 : p.total), 0), n * 1000, 'chips');
      if (key === 'color') assert.strictEqual(s.deck.length + s.pile.length + s.p.flat().length, 108);
      if (key === 'onecard') assert.strictEqual(s.deck.length + s.pile.length + s.p.flat().length, 54);
      if (key === 'doubt') assert.strictEqual(s.pile.length + s.p.flat().length, 52);
    }
    if (s.over) finished++;
    if (key === 'blackjack' && g > 30) break;
  }
  console.log(key, 'finished', finished, 'steps', steps);
}
const C = str => str.split(' ').map(x => ({ r: x.slice(0, -1), s: x.slice(-1) }));
assert.strictEqual(poker.best(C('AS KS QS JS 10S 2H 3D')).name, '로열 스트레이트 플러시');
assert.strictEqual(poker.best(C('AS 2H 3D 4C 5S 9H KD')).name, '스트레이트');
assert.strictEqual(poker.best(C('KS KH KD 2C 2S 9H 4D')).name, '풀하우스');
// 사이드팟: 숏스택이 이기면 메인팟만
const s = poker.create(3);
s.p.forEach((p, i) => Object.assign(p, { chips: [100, 500, 500][i], total: 0, bet: 0, folded: false, out: false, acted: false }));
s.dealer = 0; s.turn = 0; s.cur = 0; s.minRaise = s.bb; s.street = 0; s.result = null; s.board = [];
s.p[0].cards = C('AS AH'); s.p[1].cards = C('KS KH'); s.p[2].cards = C('QS QH');
s.deck = C('2C 7D 9H 3C 4S 5C 8D 6C').reverse();
s.deck = [...C('2D'), ...C('8C'), ...C('5D'), ...C('4S'), ...C('3C'), ...C('9H'), ...C('7D'), ...C('2C')];
assert.strictEqual(poker.act(s, 0, { type: 'raise', amount: 100 }), null);
assert.strictEqual(poker.act(s, 1, { type: 'raise', amount: 500 }), null);
assert.strictEqual(poker.act(s, 2, { type: 'call' }), null);
assert.deepStrictEqual(s.p.map(p => p.chips), [300, 800, 0]);
assert.strictEqual(poker.best(C('AS KH QD JC 10S 2H 3D'), true).name, '마운틴');
assert.strictEqual(poker.best(C('AS 2H 3D 4C 5S 9H JD'), true).name, '백스트레이트');
assert(poker.best(C('AS 2H 3D 4C 5S'), true).score > poker.best(C('KS QH JD 10C 9S'), true).score);
assert(poker.best(C('AS 2H 3D 4C 5S'), false).score < poker.best(C('KS QH JD 10C 9S'), false).score);
assert.deepStrictEqual(poker.made(C('KS KH')).name, '원 페어');
assert.deepStrictEqual(poker.made(C('AS 9H')).detail, 'A');
assert.strictEqual(poker.made(C('KS KH 9D 9C 2S')).detail, 'K·9');
assert.strictEqual(poker.made(C('AS 2S 3S 4S 5S KD KC'), true).name, '백스트레이트 플러시');
console.log('all ok');
