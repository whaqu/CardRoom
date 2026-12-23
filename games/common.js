'use strict';
const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const rnd = n => { const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function deck52() { const d = []; for (const s of SUITS) for (const r of RANKS) d.push({ id: r + s, r, s }); return d; }
const pick = a => a[rnd(a.length)];
const chance = p => rnd(10000) < p * 10000;
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const nm = c => c.r === 'JK' ? (c.s === 'R' ? '컬러 조커' : '흑백 조커') : SYM[c.s] + c.r;
function log(s, m) { s.log.push(m); if (s.log.length > 30) s.log.shift(); }
module.exports = { SUITS, RANKS, SYM, rnd, shuffle, deck52, pick, chance, nm, log };
