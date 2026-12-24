// @ts-nocheck
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf, __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from == "object" || typeof from == "function")
    for (let key of __getOwnPropNames(from))
      !__hasOwnProp.call(to, key) && key !== except && __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: !0 }) : target,
  mod
));

// games/common.js
var require_common = __commonJS({
  "games/common.js"(exports, module) {
    "use strict";
    var SUITS = ["S", "H", "D", "C"], RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], rnd = (n) => {
      let a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
      do
        crypto.getRandomValues(a);
      while (a[0] >= lim);
      return a[0] % n;
    };
    function shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) {
        let j = rnd(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    function deck52() {
      let d = [];
      for (let s of SUITS) for (let r of RANKS) d.push({ id: r + s, r, s });
      return d;
    }
    var pick = (a) => a[rnd(a.length)], chance = (p) => rnd(1e4) < p * 1e4, SYM = { S: "♠", H: "♥", D: "♦", C: "♣" }, nm = (c) => c.r === "JK" ? c.s === "R" ? "컬러 조커" : "흑백 조커" : SYM[c.s] + c.r;
    function log(s, m) {
      s.log.push(m), s.log.length > 30 && s.log.shift();
    }
    module.exports = { SUITS, RANKS, SYM, rnd, shuffle, deck52, pick, chance, nm, log };
  }
});

// games/pokerbot.js
var require_pokerbot = __commonJS({
  "games/pokerbot.js"(exports, module) {
    "use strict";
    var { rnd } = require_common(), RV = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14 }, SV = { S: 0, H: 1, D: 2, C: 3 }, P5 = 15 ** 5, P4 = 15 ** 4, P3 = 15 ** 3, P2 = 225, enc = (c) => RV[c.r] * 4 + SV[c.s], cnt = new Uint8Array(15), sc = new Uint8Array(4);
    function strength(a, n, kr) {
      cnt.fill(0), sc.fill(0);
      let mask = 0;
      for (let i = 0; i < n; i++) {
        let r = a[i] >> 2;
        cnt[r]++, sc[a[i] & 3]++, mask |= 1 << r;
      }
      let run = (m) => {
        if (kr && (m & 16444) === 16444 && (m & 31744) !== 31744) return 13.5;
        for (let h = 14; h >= 6; h--) if ((m >> h - 4 & 31) === 31) return h;
        return (m & 16444) === 16444 ? 5 : 0;
      }, fs = -1;
      for (let k = 0; k < 4; k++) sc[k] >= 5 && (fs = k);
      if (fs >= 0) {
        let m = 0;
        for (let i = 0; i < n; i++) (a[i] & 3) === fs && (m |= 1 << (a[i] >> 2));
        let h = run(m);
        if (h) return 8 * P5 + h * P4;
      }
      let q = 0, t1 = 0, t2 = 0, p1 = 0, p2 = 0;
      for (let r = 14; r >= 2; r--) {
        let c = cnt[r];
        c === 4 ? q = q || r : c === 3 ? t1 ? t2 || (t2 = r) : t1 = r : c === 2 && (p1 ? p2 || (p2 = r) : p1 = r);
      }
      let kick = (x, y, k, base) => {
        let v = 0, m = base;
        for (let r = 14; r >= 2 && k; r--) cnt[r] && r !== x && r !== y && (v += r * m, m /= 15, k--);
        return v;
      };
      if (q) return 7 * P5 + q * P4 + kick(q, 0, 1, P3);
      if (t1 && (t2 || p1)) return 6 * P5 + t1 * P4 + Math.max(t2, p1) * P3;
      if (fs >= 0) {
        let v = 5 * P5, m = P4, k = 5;
        for (let r = 14; r >= 2 && k; r--) for (let i = 0; i < n; i++) if (a[i] === r * 4 + fs) {
          v += r * m, m /= 15, k--;
          break;
        }
        return v;
      }
      let st = run(mask);
      return st ? 4 * P5 + st * P4 : t1 ? 3 * P5 + t1 * P4 + kick(t1, 0, 2, P3) : p2 ? 2 * P5 + p1 * P4 + p2 * P3 + kick(p1, p2, 1, P2) : p1 ? P5 + p1 * P4 + kick(p1, 0, 3, P3) : kick(0, 0, 5, P4);
    }
    function promise(a, n, kr, left) {
      if (n === 2) {
        let x = Math.max(a[0] >> 2, a[1] >> 2), y = Math.min(a[0] >> 2, a[1] >> 2), gap = x - y;
        return x === y ? 30 + x * 3 : x * 2 + y + ((a[0] & 3) === (a[1] & 3) ? 5 : 0) + (gap === 1 ? 4 : gap === 2 ? 2 : 0);
      }
      let v = strength(a, n, kr);
      if (left && v < 4 * P5) {
        let f = 0;
        for (let k = 0; k < 4; k++) f = Math.max(f, sc[k]);
        let w = 0, m = 0;
        for (let r = 2; r <= 14; r++) cnt[r] && (m |= 1 << r);
        m & 16384 && (m |= 2);
        for (let h = 5; h <= 14; h++) {
          let c = 0;
          for (let k = 0; k < 5; k++) c += m >> h - k & 1;
          c > w && (w = c);
        }
        f === 4 ? v += P5 * (left > 1 ? 1.5 : 0.9) : f === 3 && n <= 5 && (v += P5 * 0.5), w === 4 ? v += P5 * (left > 1 ? 1 : 0.6) : w === 3 && n <= 4 && (v += P5 * 0.3);
      }
      return v;
    }
    var fresh = () => ({ faced: 0, fold: 0, acts: 0, raise: 0 }), foldRate = (p) => {
      let t = p.st || fresh();
      return (t.fold + 2.2) / (t.faced + 6);
    }, raiseRate = (p) => {
      let t = p.st || fresh();
      return (t.raise + 1.3) / (t.acts + 6);
    };
    function note(s, i, type) {
      let p = s.p[i], t = p.st = p.st || fresh(), facing = Math.min(p.chips, s.cur - p.bet) > 0, fr = foldRate(p), rr = raiseRate(p);
      t.acts++, facing && t.faced++, type === "fold" ? t.fold++ : type === "raise" ? (t.raise++, p.rng = Math.max(0.06, Math.min(0.85, rr * rr * 1.7), (p.rng || 1) * Math.min(0.9, Math.max(0.2, rr ** 0.75)))) : facing && (p.rng = Math.max(0.1, (p.rng || 1) * Math.max(0.45, 1 - fr) ** 0.8));
    }
    function setup(s, i) {
      let kr = !!s.kr, me = s.p[i], board = s.board.map(enc), used = new Uint8Array(64), mine = me.cards.map(enc);
      for (let c of mine.concat(board)) used[c] = 1;
      let foes = s.p.map((p, j) => ({ p, j })).filter((x) => x.j !== i && !x.p.folded && !x.p.out).map((x) => ({ ...x, up: x.p.cards.filter((c) => c.up).map(enc) }));
      for (let f of foes) for (let c of f.up) used[c] = 1;
      if (kr) {
        for (let p of s.p) if (p.folded) for (let c of p.cards) c.up && (used[enc(c)] = 1);
      }
      let rest = [];
      for (let c = 8; c < 60; c++) used[c] || rest.push(c);
      let left = kr ? 7 - me.cards.length : 5 - board.length;
      for (let f of foes) {
        let h = f.p.cards.length - f.up.length, base = f.up.concat(board), list = [];
        for (let k = 0; k < 170; k++) {
          let pick = [];
          for (; pick.length < h; ) {
            let c = rest[rnd(rest.length)];
            pick.includes(c) || pick.push(c);
          }
          let all = kr || board.length ? base.concat(pick) : pick;
          list.push({ pick, v: promise(all, all.length, kr, left) });
        }
        f.list = list.sort((a, b) => b.v - a.v);
      }
      return { kr, mine, board, rest, left, foes };
    }
    function equity(q, foes, ranges, iters) {
      let { kr, mine, board, rest, left } = q, used = new Uint8Array(64), hand = new Array(7), touched = [], sims = foes.map((f, k) => ({ f, top: Math.max(6, Math.round(f.list.length * ranges[k])) })), take = () => {
        let c;
        do
          c = rest[rnd(rest.length)];
        while (used[c]);
        return used[c] = 1, touched.push(c), c;
      }, w = 0;
      for (let t = 0; t < iters; t++) {
        touched.length = 0;
        let hid = [];
        for (let x of sims) {
          let pick = null;
          for (let tr = 0; tr < 8; tr++) {
            let g = x.f.list[rnd(rnd(100) < 12 ? x.f.list.length : x.top)].pick;
            if (g.every((c) => !used[c])) {
              pick = g;
              break;
            }
          }
          if (pick)
            for (let c of pick)
              used[c] = 1, touched.push(c);
          else {
            pick = [];
            for (let k = x.f.list[0].pick.length; k--; ) pick.push(take());
          }
          hid.push(pick);
        }
        let lose = !1, tie = 0, n = 0, shared = kr ? null : board.slice();
        if (!kr) for (; shared.length < 5; ) shared.push(take());
        for (let c of mine) hand[n++] = c;
        if (kr) for (; n < 7; ) hand[n++] = take();
        else for (let c of shared) hand[n++] = c;
        let my = strength(hand, 7, kr);
        for (let k = 0; k < sims.length && !lose; k++) {
          n = 0;
          for (let c of hid[k]) hand[n++] = c;
          for (let c of kr ? sims[k].f.up : shared) hand[n++] = c;
          for (; n < 7; ) hand[n++] = take();
          let v = strength(hand, 7, kr);
          v > my ? lose = !0 : v === my && tie++;
        }
        lose || (w += 1 / (tie + 1));
        for (let c of touched) used[c] = 0;
      }
      return w / iters;
    }
    function decide(s, i, L) {
      let p = s.p[i], q = setup(s, i), foes = q.foes, pot = s.p.reduce((a, x) => a + x.total, 0), rng = foes.map((f) => f.p.rng || 1), eq = equity(q, foes, rng, 420), R = q.left ? 0.93 : 1, risk = (c) => 0.05 * c * (c / p.chips || 0), opts = [];
      if (L.toCall ? (opts.push({ a: { type: "fold" }, ev: 0 }), opts.push({ a: { type: "call" }, ev: eq * R * (pot + L.toCall) - L.toCall - risk(L.toCall) })) : opts.push({ a: { type: "call" }, ev: eq * pot * R }), L.canRaise) {
        let base = pot + L.toCall, tried = /* @__PURE__ */ new Set(), sizes = [0.4, 0.7, 1.1];
        (p.chips < base * 2.2 || eq > 0.8) && sizes.push(9);
        for (let z of sizes) {
          let to = z === 9 ? L.max : Math.max(L.min, Math.min(L.max, s.cur + Math.round(Math.max(s.bb, base * z) / 5) * 5));
          if (tried.has(to) || to <= s.cur) continue;
          tried.add(to);
          let cost = to - p.bet, x = (to - s.cur) / base, pf = foes.map((f) => f.p.chips ? Math.max(0.02, Math.min(0.88, foldRate(f.p) * (0.5 + 0.75 * Math.min(1.6, x)) * (0.55 + 0.45 * Math.min(1, f.p.rng || 1)))) : 0), fe = pf.reduce((a, b) => a * b, 1), order = foes.map((f, k) => k).sort((a, b) => pf[a] - pf[b]), nc = Math.max(1, Math.round(pf.reduce((a, b) => a + 1 - b, 0))), callers = order.slice(0, nc), eqc = equity(q, callers.map((k) => foes[k]), callers.map((k) => rng[k] * (1 - pf[k])), 240), add = callers.reduce((a, k) => a + Math.min(foes[k].p.chips, to - foes[k].p.bet), 0), stake = Math.min(cost, Math.max(...callers.map((k) => foes[k].p.chips + foes[k].p.bet)) - p.bet);
          opts.push({ a: { type: "raise", amount: to }, ev: fe * pot + (1 - fe) * (eqc * (q.left ? 0.97 : 1) * (pot + stake + add) - stake) - risk(stake) });
        }
      }
      let top = Math.max(...opts.map((o) => o.ev)), heat = Math.max(1, pot * 0.035), w = opts.map((o) => Math.exp((o.ev - top) / heat)), sum = w.reduce((a, b) => a + b, 0), r = rnd(1e6) / 1e6 * sum;
      for (let k = 0; k < opts.length; k++)
        if (r -= w[k], r <= 0) return opts[k].a;
      return opts[0].a;
    }
    module.exports = { decide, note, strength, enc };
  }
});

// games/poker.js
var require_poker = __commonJS({
  "games/poker.js"(exports, module) {
    "use strict";
    var { shuffle, log, SUITS } = require_common(), { decide, note } = require_pokerbot(), RV = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14 }, NAMES = ["하이카드", "원 페어", "투 페어", "트리플", "스트레이트", "플러시", "풀하우스", "포카드", "스트레이트 플러시"], START = 1e3, HANDS_PER_LEVEL = 8, BLINDS = [10, 15, 25, 40, 60, 100, 150, 250, 400];
    function score5(cs, kr) {
      let v = cs.map((c) => RV[c.r]).sort((a, b) => b - a), flush = cs.every((c) => c.s === cs[0].s), cnt = {};
      for (let x of v) cnt[x] = (cnt[x] || 0) + 1;
      let g = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a), st = 0;
      g.length === 5 && (v[0] - v[4] === 4 ? st = v[0] : v[0] === 14 && v[1] === 5 && (st = kr ? 13.5 : 5));
      let cat, k = g;
      st && flush ? (cat = 8, k = [st]) : cnt[g[0]] === 4 ? cat = 7 : cnt[g[0]] === 3 && cnt[g[1]] === 2 ? cat = 6 : flush ? cat = 5 : st ? (cat = 4, k = [st]) : cnt[g[0]] === 3 ? cat = 3 : cnt[g[0]] === 2 && cnt[g[1]] === 2 ? cat = 2 : cnt[g[0]] === 2 ? cat = 1 : cat = 0;
      let n = cat;
      for (let i = 0; i < 5; i++) n = n * 15 + (k[i] || 0);
      return n;
    }
    function best2(cards, kr) {
      let top = -1, five = null, n = cards.length;
      if (n < 5) return null;
      let go = (start, acc) => {
        if (acc.length === 5) {
          let x = score5(acc, kr);
          x > top && (top = x, five = acc.slice());
          return;
        }
        for (let i = start; i <= n - (5 - acc.length); i++)
          acc.push(cards[i]), go(i + 1, acc), acc.pop();
      };
      go(0, []);
      let cat = Math.floor(top / 15 ** 5), hi = (top - cat * 15 ** 5) / 15 ** 4, name = NAMES[cat];
      return cat === 8 && (name = hi >= 14 ? "로열 스트레이트 플러시" : kr && hi >= 13.5 && hi < 14 ? "백스트레이트 플러시" : name), cat === 4 && kr && (name = hi >= 14 ? "마운틴" : hi >= 13.5 ? "백스트레이트" : name), { score: top, cat, five, name };
    }
    function made(cards, kr) {
      if (!cards.length) return { name: "", detail: "", ids: [] };
      let b = best2(cards, kr), pool = b ? b.five : cards, by = {};
      for (let c of pool) (by[c.r] = by[c.r] || []).push(c);
      let g = Object.values(by).sort((x, y) => y.length - x.length || RV[y[0].r] - RV[x[0].r]), name = b ? b.name : g[0].length === 4 ? "포카드" : g[0].length === 3 ? "트리플" : g[0].length === 2 ? g[1] && g[1].length === 2 ? "투 페어" : "원 페어" : "하이카드", multi = g.filter((x) => x.length > 1);
      if (multi.length) return { name, detail: multi.map((x) => x[0].r).join("·"), ids: multi.flat().map((c) => c.id) };
      if (name === "하이카드") return { name, detail: g[0][0].r, ids: [g[0][0].id] };
      let low = g[0][0].r === "A" && g[1][0].r === "5";
      return { name, detail: low ? "A~5" : g[0][0].r, ids: pool.map((c) => c.id) };
    }
    function deck() {
      let d = [];
      for (let s of SUITS) for (let r of Object.keys(RV)) d.push({ id: r + s, r, s });
      return shuffle(d);
    }
    var alive = (p) => !p.folded && !p.out, canAct = (p) => alive(p) && p.chips > 0;
    function nextSeat(s, i, f) {
      let n = s.p.length;
      for (let k = 1; k <= n; k++) {
        let j = (i + k) % n;
        if (f(s.p[j])) return j;
      }
      return -1;
    }
    function put(s, i, amt) {
      let p = s.p[i];
      return amt = Math.min(amt, p.chips), p.chips -= amt, p.bet += amt, p.total += amt, amt;
    }
    function deal(s) {
      for (let p of s.p) Object.assign(p, { out: p.chips <= 0, folded: !1, bet: 0, total: 0, cards: [], acted: !1, last: "", rng: 1 });
      let inGame = s.p.filter((p) => !p.out);
      if (inGame.length < 2) {
        s.over = !0;
        return;
      }
      s.handNo++;
      let lv = Math.min(BLINDS.length - 1, Math.floor((s.handNo - 1) / HANDS_PER_LEVEL));
      s.sb = BLINDS[lv], s.bb = s.sb * 2, s.dealer = nextSeat(s, s.dealer, (p) => !p.out), s.deck = deck(), s.board = [], s.result = null, s.street = 0;
      for (let p of inGame) p.cards = [s.deck.pop(), s.deck.pop()];
      let sbSeat = inGame.length === 2 ? s.dealer : nextSeat(s, s.dealer, (p) => !p.out), bbSeat = nextSeat(s, sbSeat, (p) => !p.out);
      put(s, sbSeat, s.sb), s.p[sbSeat].last = "SB", put(s, bbSeat, s.bb), s.p[bbSeat].last = "BB", s.cur = s.bb, s.minRaise = s.bb, log(s, `${s.handNo}번째 판 · 블라인드 ${s.sb}/${s.bb}`), s.turn = bbSeat, advance(s);
    }
    function advance(s) {
      if (s.p.filter(alive).length === 1) return finish(s, !1);
      let need = (p) => canAct(p) && (!p.acted || p.bet < s.cur), able = s.p.filter(canAct), j = able.length === 1 && able[0].bet >= s.cur ? -1 : nextSeat(s, s.turn, need);
      if (j >= 0) {
        s.turn = j;
        return;
      }
      for (let p of s.p)
        p.bet = 0, p.acted = !1, alive(p) && p.chips > 0 && (p.last = "");
      if (s.cur = 0, s.minRaise = s.bb, s.street === 3) return finish(s, !0);
      s.street++, s.deck.pop();
      let n = s.street === 1 ? 3 : 1;
      for (let i = 0; i < n; i++) s.board.push(s.deck.pop());
      if (s.p.filter(canAct).length < 2) return advance(s);
      s.turn = s.dealer, advance(s);
    }
    function finish(s, showdown) {
      s.turn = -1;
      let win = s.p.map(() => 0), ranks = s.p.map((p) => showdown && alive(p) ? best2(p.cards.concat(s.board), s.kr) : null), levels = [...new Set(s.p.filter((p) => p.total > 0).map((p) => p.total))].sort((a, b) => a - b), prev = 0, carry = 0;
      for (let lv of levels) {
        let pot = carry;
        carry = 0;
        for (let p of s.p) pot += Math.max(0, Math.min(p.total, lv) - prev);
        prev = lv;
        let elig = s.p.map((p, i) => i).filter((i) => alive(s.p[i]) && s.p[i].total >= lv);
        if (!elig.length) {
          carry = pot;
          continue;
        }
        if (showdown && elig.length > 1) {
          let m = Math.max(...elig.map((i) => ranks[i].score));
          elig = elig.filter((i) => ranks[i].score === m);
        }
        let share = Math.floor(pot / elig.length), rem = pot - share * elig.length, n = s.p.length;
        elig.sort((a, b) => (a - s.dealer - 1 + n) % n - (b - s.dealer - 1 + n) % n);
        for (let i of elig)
          win[i] += share + (rem > 0 ? 1 : 0), rem--;
      }
      carry && (win[s.p.findIndex(alive)] += carry);
      let sorted = s.p.map((p) => p.total).sort((a, b) => b - a), top = s.p.findIndex((p) => p.total === sorted[0]), refund = sorted[0] - (sorted[1] || 0);
      s.p.forEach((p, i) => p.chips += win[i]);
      let winners = win.map((w, i) => ({ i, amt: w, name: ranks[i] ? ranks[i].name : "" })).filter((w) => w.amt > (w.i === top ? refund : 0)), bestCards = showdown && winners.length ? ranks[winners[0].i].five.map((c) => c.id) : [];
      s.result = { showdown, winners, bestCards, pot: s.p.reduce((a, p) => a + p.total, 0) };
      for (let w of winners) log(s, `{${w.i}} +${w.amt}${w.name ? " · " + w.name : ""}`);
      for (let p of s.p) p.bet = 0;
      s.p.filter((p) => p.chips > 0).length < 2 && (s.over = !0);
    }
    function legal(s, i) {
      let p = s.p[i], toCall = Math.min(p.chips, s.cur - p.bet), max = p.bet + p.chips, min = Math.min(max, s.cur + s.minRaise), others = s.p.some((q, j) => j !== i && canAct(q));
      return { toCall, min, max, canRaise: !p.acted && p.chips > toCall && others };
    }
    module.exports = {
      key: "poker",
      title: "텍사스 홀덤",
      min: 2,
      max: 5,
      best: best2,
      score5,
      made,
      kit: { RV, START, HANDS_PER_LEVEL, BLINDS, NAMES, alive, canAct, nextSeat, put, finish, legal, deck },
      create(n) {
        let s = { p: Array.from({ length: n }, () => ({ chips: START })), dealer: -1, handNo: 0, log: [] };
        return deal(s), s;
      },
      actors(s) {
        return s.turn >= 0 && !s.result ? [s.turn] : [];
      },
      act(s, i, a) {
        if (a.type === "next")
          return !s.result || s.over ? "지금은 안 돼요" : (deal(s), null);
        if (s.result || s.turn !== i) return "내 차례가 아니에요";
        let p = s.p[i], L = legal(s, i);
        if (a.type === "fold")
          note(s, i, "fold"), p.folded = !0, p.last = "폴드";
        else if (a.type === "call")
          note(s, i, "call"), put(s, i, L.toCall), p.last = L.toCall ? p.chips ? "콜" : "올인" : "체크";
        else if (a.type === "raise") {
          if (!L.canRaise) return "레이즈할 수 없어요";
          let to = Math.floor(Number(a.amount));
          if (!(to >= L.min && to <= L.max && to > s.cur)) return "금액을 확인해 주세요";
          let size = to - s.cur, opened = s.cur > 0;
          if (note(s, i, "raise"), put(s, i, to - p.bet), size >= s.minRaise) {
            s.minRaise = size;
            for (let q of s.p) q.acted = !1;
          }
          s.cur = to, p.last = p.chips === 0 ? "올인" : opened ? "레이즈" : "벳";
        } else return "알 수 없는 행동";
        return p.acted = !0, log(s, `{${i}} ${p.last}${a.type === "fold" || p.last === "체크" ? "" : " " + p.bet}`), advance(s), null;
      },
      bot(s, i) {
        return decide(s, i, legal(s, i));
      },
      view(s, i) {
        let res = s.result, me = s.p[i], mine = made(me.folded || !me.cards.length ? [] : me.cards.concat(s.board)), reveal = (j) => j === i || res && res.showdown && alive(s.p[j]) || !res && s.p.filter(canAct).length < 2 && alive(s.p[j]) && s.p.every((q) => !canAct(q) || q.bet >= s.cur), L = !res && s.turn === i ? legal(s, i) : null;
        return {
          over: s.over ? { winners: s.p.map((p, j) => j).filter((j) => s.p[j].chips > 0) } : null,
          poker: {
            handNo: s.handNo,
            sb: s.sb,
            bb: s.bb,
            street: s.street,
            board: s.board,
            dealer: s.dealer,
            turn: res ? -1 : s.turn,
            pot: s.p.reduce((a, p) => a + p.total, 0),
            cur: s.cur,
            result: res,
            legal: L,
            myHand: mine.name,
            myDetail: mine.detail,
            myCards: mine.ids,
            seats: s.p.map((p, j) => ({
              chips: p.chips,
              bet: p.bet,
              folded: p.folded,
              out: p.out,
              last: p.last,
              cards: p.cards.length ? reveal(j) ? p.cards : [{ back: 1 }, { back: 1 }] : [],
              hand: res && res.showdown && alive(p) ? best2(p.cards.concat(s.board)).name : ""
            }))
          },
          log: s.log
        };
      }
    };
  }
});

// games/blackjack.js
var require_blackjack = __commonJS({
  "games/blackjack.js"(exports, module) {
    "use strict";
    var { shuffle, deck52, log, nm } = require_common();
    function total(cs) {
      let t = 0, a = 0;
      for (let c of cs)
        c.r === "A" ? (a++, t += 11) : t += ["J", "Q", "K"].includes(c.r) ? 10 : +c.r;
      for (; t > 21 && a; )
        t -= 10, a--;
      return { t, soft: a > 0 };
    }
    var natural = (c) => c.length === 2 && total(c).t === 21, draw = (s) => (s.deck.length < 20 && (s.deck = shuffle([...deck52(), ...deck52(), ...deck52(), ...deck52()].map((c, i) => ({ ...c, id: c.id + "_" + i })))), s.deck.pop());
    function startBet(s) {
      s.phase = "bet", s.round = (s.round || 0) + 1, s.dealer = [], s.turn = -1;
      for (let p of s.p) Object.assign(p, { cards: [], bet: 0, done: !1, res: "" });
      s.p.every((p) => p.chips <= 0) && (s.over = !0);
    }
    function deal(s) {
      for (let k = 0; k < 2; k++) {
        for (let p of s.p) p.bet && p.cards.push(draw(s));
        s.dealer.push(draw(s));
      }
      if (s.phase = "play", s.turn = -1, natural(s.dealer)) return settle(s);
      nextTurn(s);
    }
    function nextTurn(s) {
      for (let j = s.turn + 1; j < s.p.length; j++) {
        let p = s.p[j];
        if (p.bet && !p.done && !natural(p.cards)) {
          s.turn = j;
          return;
        }
      }
      dealerPlay(s);
    }
    function dealerPlay(s) {
      if (s.p.some((p) => p.bet && total(p.cards).t <= 21 && !natural(p.cards))) for (; total(s.dealer).t < 17; ) s.dealer.push(draw(s));
      settle(s);
    }
    function settle(s) {
      s.phase = "done", s.turn = -1;
      let d = total(s.dealer).t, dn = natural(s.dealer);
      s.p.forEach((p, i) => {
        if (!p.bet) return;
        let t = total(p.cards).t, pn = natural(p.cards), back = 0, r;
        t > 21 ? r = "버스트" : pn && !dn ? (back = p.bet + Math.floor(p.bet * 1.5), r = "블랙잭!") : dn && !pn ? r = "패배" : d > 21 || t > d ? (back = p.bet * 2, r = "승리") : t === d ? (back = p.bet, r = "무승부") : r = "패배", p.chips += back, p.res = `${r} ${back - p.bet >= 0 ? "+" : ""}${back - p.bet}`, log(s, `{${i}} ${p.res}`);
      }), s.p.every((p) => p.chips <= 0) && (s.over = !0);
    }
    module.exports = {
      key: "blackjack",
      title: "블랙잭",
      min: 1,
      max: 5,
      total,
      create(n) {
        let s = { p: Array.from({ length: n }, () => ({ chips: 1e3 })), deck: [], log: [] };
        return startBet(s), s;
      },
      actors(s) {
        return s.over ? [] : s.phase === "bet" ? s.p.map((p, i) => i).filter((i) => !s.p[i].bet && s.p[i].chips > 0) : s.phase === "play" ? [s.turn] : [];
      },
      act(s, i, a) {
        let p = s.p[i];
        if (a.type === "next")
          return s.phase !== "done" ? "지금은 안 돼요" : (startBet(s), null);
        if (a.type === "bet") {
          let v = Math.floor(+a.amount);
          return s.phase !== "bet" || p.bet || !(v >= 1 && v <= p.chips) ? "베팅 금액을 확인해 주세요" : (p.bet = v, p.chips -= v, s.p.every((q) => q.bet || q.chips <= 0) && deal(s), null);
        }
        if (s.phase !== "play" || s.turn !== i) return "내 차례가 아니에요";
        if (a.type === "double") {
          if (p.cards.length !== 2 || p.chips < p.bet) return "더블할 수 없어요";
          p.chips -= p.bet, p.bet *= 2, p.cards.push(draw(s)), p.done = !0;
        } else if (a.type === "hit")
          p.cards.push(draw(s)), total(p.cards).t >= 21 && (p.done = !0);
        else if (a.type === "stand") p.done = !0;
        else return "알 수 없는 행동";
        return p.done && nextTurn(s), null;
      },
      bot(s, i) {
        let p = s.p[i];
        if (s.phase === "bet") return { type: "bet", amount: Math.min(p.chips, 50) };
        let { t, soft } = total(p.cards), up = total([s.dealer[0]]).t;
        return p.cards.length === 2 && p.chips >= p.bet && !soft && (t === 11 || t === 10 && up < 10) ? { type: "double" } : { type: (soft ? t < 18 || t === 18 && up >= 9 : t < 12 || t < 17 && up >= 7 || t === 12 && up < 4) ? "hit" : "stand" };
      },
      view(s, i) {
        let p = s.p[i], mine = s.phase === "play" && s.turn === i, dealer = s.phase === "play" ? [s.dealer[0], { back: 1 }] : s.dealer, buttons = [];
        if (s.phase === "bet" && !p.bet && p.chips > 0) for (let v of [10, 50, 100, 500, p.chips])
          v <= p.chips && !buttons.some((b) => b.action.amount === v) && buttons.push({ label: v === p.chips ? "올인" : `${v} 베팅`, action: { type: "bet", amount: v } });
        return mine && (buttons.push({ label: "히트", action: { type: "hit" }, style: "primary" }, { label: "스탠드", action: { type: "stand" } }), p.cards.length === 2 && p.chips >= p.bet && buttons.push({ label: "더블", action: { type: "double" } })), s.phase === "done" && !s.over && buttons.push({ label: "다음 판", action: { type: "next" }, style: "primary" }), {
          over: s.over ? { winners: [] } : null,
          message: s.phase === "bet" ? "베팅하세요" : s.phase === "play" ? `{${s.turn}} 차례` : "결과 확인",
          table: [{ label: "딜러" + (s.dealer.length && s.phase !== "play" ? ` · ${total(s.dealer).t}` : ""), cards: dealer }],
          seats: s.p.map((q, j) => ({ info: `칩 ${q.chips}`, bet: q.bet || 0, cards: q.cards, tag: q.res || (q.cards.length ? String(total(q.cards).t) : "") })),
          turn: s.phase === "play" ? [s.turn] : [],
          hand: p.cards,
          handLabel: p.cards.length ? `내 합계 ${total(p.cards).t}` : "",
          buttons,
          log: s.log
        };
      }
    };
  }
});

// games/doubt.js
var require_doubt = __commonJS({
  "games/doubt.js"(exports, module) {
    "use strict";
    var { RANKS, shuffle, deck52, pick, chance, log, nm } = require_common(), WINDOW = 8e3, need = (s) => RANKS[s.rankIdx % 13], others = (s) => s.p.map((_, i) => i).filter((i) => i !== s.last.by && !s.passed.includes(i));
    function sortHand(h) {
      h.sort((a, b) => RANKS.indexOf(a.r) - RANKS.indexOf(b.r));
    }
    function endWindow(s) {
      if (!s.p[s.last.by].length) {
        s.over = { winners: [s.last.by] }, log(s, `{${s.last.by}} 승리!`);
        return;
      }
      s.turn = (s.last.by + 1) % s.p.length, s.rankIdx++, s.phase = "play", s.deadline = 0;
    }
    module.exports = {
      key: "doubt",
      title: "다우트",
      min: 2,
      max: 5,
      create(n) {
        let d = shuffle(deck52()), p = Array.from({ length: n }, () => []);
        return d.forEach((c, i) => p[i % n].push(c)), p.forEach(sortHand), { p, pile: [], turn: 0, rankIdx: 0, phase: "play", passed: [], last: null, reveal: null, log: [], deadline: 0 };
      },
      actors(s) {
        return s.over ? [] : s.phase === "play" ? [s.turn] : others(s);
      },
      timer(s) {
        return !s.over && s.phase === "challenge" ? s.deadline : 0;
      },
      timeout(s) {
        s.phase === "challenge" && endWindow(s);
      },
      act(s, i, a) {
        if (s.over) return "끝난 게임이에요";
        if (a.type === "play") {
          if (s.phase !== "play" || s.turn !== i) return "내 차례가 아니에요";
          let ids = [...new Set(a.cards || [])], cs = ids.map((id) => s.p[i].find((c) => c.id === id));
          return !cs.length || cs.length > 4 || cs.some((c) => !c) ? "1~4장을 골라주세요" : (s.p[i] = s.p[i].filter((c) => !ids.includes(c.id)), s.pile.push(...cs), s.last = { by: i, cards: cs, rank: need(s) }, s.reveal = null, s.phase = "challenge", s.passed = [], s.deadline = Date.now() + WINDOW, log(s, `{${i}} "${need(s)} ${cs.length}장"`), null);
        }
        if (s.phase !== "challenge" || i === s.last.by || s.passed.includes(i)) return "지금은 안 돼요";
        if (a.type === "pass")
          return s.passed.push(i), others(s).length || endWindow(s), null;
        if (a.type !== "doubt") return "알 수 없는 행동";
        let lie = s.last.cards.some((c) => c.r !== s.last.rank), loser = lie ? s.last.by : i;
        return s.reveal = { cards: s.last.cards, lie, by: i }, log(s, `{${i}} 다우트! ${s.last.cards.map(nm).join(" ")} → ${lie ? "거짓말" : "진짜"} · {${loser}} 더미 ${s.pile.length}장`), s.p[loser].push(...s.pile), sortHand(s.p[loser]), s.pile = [], endWindow(s), null;
      },
      bot(s, i) {
        let h = s.p[i];
        if (s.phase === "challenge") {
          let mine = h.filter((c) => c.r === s.last.rank).length, n = s.last.cards.length, p = mine + n > 4 ? 1 : (n >= 3 ? 0.3 : 0.08) + mine * 0.07 + (s.p[s.last.by].length === 0 ? 0.6 : 0);
          return { type: chance(p) ? "doubt" : "pass" };
        }
        let real = h.filter((c) => c.r === need(s)), junk = h.filter((c) => c.r !== need(s)), cs = real.slice();
        if (cs.length || (cs = [pick(junk)]), junk.length && cs.length < 4 && chance(real.length ? 0.15 : 0.25)) {
          let rest = junk.filter((c) => !cs.includes(c));
          rest.length && cs.push(pick(rest));
        }
        return { type: "play", cards: cs.map((c) => c.id) };
      },
      view(s, i) {
        let mine = !s.over && s.phase === "play" && s.turn === i, chal = !s.over && s.phase === "challenge" && s.last.by !== i && !s.passed.includes(i), table = [{ label: `더미 ${s.pile.length}장`, cards: s.pile.length ? [{ back: 1 }] : [] }];
        return s.reveal && table.push({ label: s.reveal.lie ? "거짓말 적발!" : "진짜였어요", cards: s.reveal.cards }), {
          over: s.over || null,
          message: s.over ? "게임 종료" : s.phase === "play" ? `{${s.turn}} 차례 · 선언할 숫자 ${need(s)}` : `{${s.last.by}}: "${s.last.rank} ${s.last.cards.length}장" 냈어요`,
          pileCount: s.pile.length,
          reveal: s.reveal ? { lie: s.reveal.lie, cards: s.reveal.cards } : null,
          table,
          turn: s.over ? [] : s.phase === "play" ? [s.turn] : [s.last.by],
          seats: s.p.map((h) => ({ info: `${h.length}장` })),
          hand: s.p[i].map((c) => ({ ...c, playable: mine })),
          select: mine ? { max: 4, label: `"${need(s)}"(으)로 내기` } : null,
          buttons: chal ? [{ label: "다우트!", action: { type: "doubt" }, style: "danger" }, { label: "믿기", action: { type: "pass" } }] : [],
          deadline: s.phase === "challenge" && !s.over ? s.deadline : 0,
          log: s.log
        };
      }
    };
  }
});

// games/color.js
var require_color = __commonJS({
  "games/color.js"(exports, module) {
    "use strict";
    var { shuffle, pick, chance, log } = require_common(), COLORS = ["R", "Y", "G", "B"], KN = { R: "빨강", Y: "노랑", G: "초록", B: "파랑" }, VN = { skip: "건너뛰기", rev: "방향전환", d2: "+2", wild: "색 바꾸기", w4: "+4" }, label = (c) => `${c.c ? KN[c.c] + " " : ""}${VN[c.v] || c.v}`;
    function deck() {
      let d = [], n = 0, add = (c, v) => d.push({ id: "k" + n++, c, v });
      for (let c of COLORS) {
        add(c, "0");
        for (let k = 0; k < 2; k++) for (let v of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "rev", "d2"]) add(c, v);
      }
      for (let k = 0; k < 4; k++)
        add("", "wild"), add("", "w4");
      return shuffle(d);
    }
    var top = (s) => s.pile[s.pile.length - 1], ok = (s, h, c) => c.v === "w4" ? !h.some((x) => x.c === s.color) : c.v === "wild" || c.c === s.color || c.v === top(s).v;
    function take(s, i, n) {
      for (let k = 0; k < n; k++) {
        if (!s.deck.length) {
          let t = s.pile.pop();
          s.deck = shuffle(s.pile), s.pile = [t];
        }
        s.deck.length && s.p[i].push(s.deck.pop());
      }
    }
    var step = (s, k = 1) => ((s.turn + s.dir * k) % s.p.length + s.p.length) % s.p.length;
    function pass(s, k = 1) {
      s.turn = step(s, k), s.drawn = null;
    }
    module.exports = {
      key: "color",
      title: "컬러 카드",
      min: 2,
      max: 5,
      create(n) {
        let d = deck(), p = Array.from({ length: n }, () => d.splice(0, 7)), k = d.findIndex((c) => c.c && /^\d$/.test(c.v)), first = d.splice(k, 1)[0];
        return { p, deck: d, pile: [first], color: first.c, turn: 0, dir: 1, drawn: null, catchable: -1, said: [], log: [], stall: 0 };
      },
      actors(s) {
        return s.over ? [] : [s.turn];
      },
      act(s, i, a) {
        if (s.over) return "끝난 게임이에요";
        if (a.type === "call")
          return s.p[i].length > 2 ? "아직이에요" : (s.said.includes(i) || (s.said.push(i), log(s, `{${i}} "마지막 한 장!"`)), s.catchable === i && (s.catchable = -1), null);
        if (a.type === "catch") {
          let t = s.catchable;
          return t < 0 || t === i ? "잡을 사람이 없어요" : (take(s, t, 2), s.catchable = -1, log(s, `{${i}} 지적! {${t}} 2장`), null);
        }
        if (s.turn !== i) return "내 차례가 아니에요";
        let h = s.p[i];
        if (s.catchable = -1, a.type === "draw") {
          if (s.drawn) return "이미 뽑았어요";
          let before = h.length;
          take(s, i, 1), s.said = s.said.filter((x) => x !== i), log(s, `{${i}} 1장 뽑음`);
          let c2 = h[h.length - 1];
          return h.length > before && ok(s, h, c2) ? s.drawn = c2.id : pass(s), null;
        }
        if (a.type === "pass")
          return s.drawn ? (pass(s), null) : "먼저 뽑아주세요";
        if (a.type !== "play") return "알 수 없는 행동";
        let c = h.find((x) => x.id === (a.cards || [])[0]);
        if (!c || s.drawn && c.id !== s.drawn || !ok(s, h, c)) return "낼 수 없는 카드예요";
        if (!c.c && !COLORS.includes(a.choice)) return "색을 골라주세요";
        if (h.splice(h.indexOf(c), 1), s.pile.push(c), s.color = c.c || a.choice, log(s, `{${i}} ${label(c)}${c.c ? "" : " → " + KN[s.color]}`), !h.length)
          return s.over = { winners: [i] }, log(s, `{${i}} 승리!`), null;
        h.length === 1 && !s.said.includes(i) && (s.catchable = i), h.length > 1 && (s.said = s.said.filter((x) => x !== i));
        let k = 1;
        return c.v === "skip" && (k = 2), c.v === "rev" && (s.dir *= -1, s.p.length === 2 && (k = 2)), (c.v === "d2" || c.v === "w4") && (take(s, step(s), c.v === "d2" ? 2 : 4), s.said = s.said.filter((x) => x !== step(s)), k = 2), pass(s, k), null;
      },
      bot(s, i) {
        let h = s.p[i];
        if (h.length === 2 && !s.said.includes(i) && chance(0.85) && h.some((c2) => ok(s, h, c2))) return { type: "call" };
        let can = h.filter((c2) => ok(s, h, c2) && (!s.drawn || c2.id === s.drawn));
        if (!can.length) return { type: s.drawn ? "pass" : "draw" };
        let colored = can.filter((c2) => c2.c), c = pick(colored.length ? colored : can), count = (k) => h.filter((x) => x.c === k && x !== c).length;
        return { type: "play", cards: [c.id], choice: COLORS.slice().sort((a, b) => count(b) - count(a))[0] };
      },
      view(s, i) {
        let h = s.p[i], mine = !s.over && s.turn === i, buttons = [];
        mine && buttons.push(s.drawn ? { label: "넘기기", action: { type: "pass" } } : { label: "1장 뽑기", action: { type: "draw" } }), !s.over && h.length <= 2 && !s.said.includes(i) && buttons.push({ label: "마지막 한 장!", action: { type: "call" }, style: "primary" }), !s.over && s.catchable >= 0 && s.catchable !== i && buttons.push({ label: "안 외쳤다!", action: { type: "catch" }, style: "danger" });
        let choose = COLORS.map((c) => ({ label: KN[c], value: c }));
        return {
          over: s.over || null,
          message: s.over ? "게임 종료" : `{${s.turn}} 차례 · 지금 색 ${KN[s.color]} · ${s.dir > 0 ? "↻" : "↺"}`,
          pile: s.pile.slice(-7),
          pileCount: s.pile.length,
          deckCount: s.deck.length,
          table: [{ label: "낸 카드", cards: [top(s)] }, { label: `남은 더미 ${s.deck.length}`, cards: [{ back: 1 }] }],
          accent: s.color,
          turn: s.over ? [] : [s.turn],
          seats: s.p.map((x, j) => ({ info: `${x.length}장`, tag: s.said.includes(j) ? "한 장!" : "" })),
          hand: h.slice().sort((a, b) => (a.c || "Z").localeCompare(b.c || "Z") || a.v.localeCompare(b.v)).map((c) => ({ ...c, playable: mine && ok(s, h, c) && (!s.drawn || c.id === s.drawn), choose: c.c ? null : choose })),
          select: mine ? { max: 1, label: "내기" } : null,
          buttons,
          log: s.log
        };
      }
    };
  }
});

// games/onecard.js
var require_onecard = __commonJS({
  "games/onecard.js"(exports, module) {
    "use strict";
    var { SUITS, SYM, shuffle, deck52, pick, log, nm } = require_common(), LIMIT = 20, top = (s) => s.pile[s.pile.length - 1];
    function power(c) {
      return c.r === "JK" ? c.s === "R" ? 7 : 5 : c.r === "A" ? c.s === "S" ? 5 : 3 : c.r === "2" ? 2 : 0;
    }
    function ok(s, c) {
      let t = top(s), match = c.r === "JK" || c.s === s.suit || c.r === t.r;
      return s.attack ? power(c) >= power(t) && power(c) > 0 && match : match || t.r === "JK";
    }
    var alive = (s, i) => !s.out[i];
    function next(s, from, k = 1) {
      let j = from;
      for (; k > 0; )
        j = (j + s.dir + s.p.length) % s.p.length, alive(s, j) && k--;
      return j;
    }
    function take(s, i, n) {
      for (let k = 0; k < n; k++) {
        if (!s.deck.length) {
          let t = s.pile.pop();
          s.deck = shuffle(s.pile), s.pile = [t];
        }
        s.deck.length && s.p[i].push(s.deck.pop());
      }
    }
    function checkOut(s, i) {
      if (s.p[i].length < LIMIT) return;
      s.out[i] = !0, s.deck.unshift(...s.p[i]), s.p[i] = [], log(s, `{${i}} 파산`);
      let left = s.p.map((_, j) => j).filter((j) => alive(s, j));
      left.length === 1 && (s.over = { winners: left }, log(s, `{${left[0]}} 승리!`));
    }
    module.exports = {
      key: "onecard",
      title: "원카드",
      min: 2,
      max: 5,
      LIMIT,
      create(n) {
        let d = shuffle([...deck52(), { id: "JKB", r: "JK", s: "B" }, { id: "JKR", r: "JK", s: "R" }]), p = Array.from({ length: n }, () => d.splice(0, 7)), k = d.findIndex((c) => c.r !== "JK" && !["A", "2", "7", "J", "Q", "K"].includes(c.r)), first = d.splice(k, 1)[0];
        return { p, out: p.map(() => !1), deck: d, pile: [first], suit: first.s, attack: 0, turn: 0, dir: 1, log: [] };
      },
      actors(s) {
        return s.over ? [] : [s.turn];
      },
      act(s, i, a) {
        if (s.over) return "끝난 게임이에요";
        if (s.turn !== i) return "내 차례가 아니에요";
        let h = s.p[i];
        if (a.type === "draw") {
          let n = s.attack || 1;
          return take(s, i, n), s.attack = 0, log(s, `{${i}} ${n}장 먹음`), s.turn = next(s, i), checkOut(s, i), null;
        }
        if (a.type !== "play") return "알 수 없는 행동";
        let c = h.find((x) => x.id === (a.cards || [])[0]);
        if (!c || !ok(s, c)) return "낼 수 없는 카드예요";
        if (c.r === "7" && !SUITS.includes(a.choice)) return "무늬를 골라주세요";
        if (h.splice(h.indexOf(c), 1), s.pile.push(c), s.suit = c.r === "7" ? a.choice : c.r === "JK" ? s.suit : c.s, s.attack += power(c), log(s, `{${i}} ${nm(c)}${c.r === "7" ? " → " + SYM[s.suit] : ""}${power(c) ? ` (공격 ${s.attack}장)` : ""}`), !h.length)
          return s.over = { winners: [i] }, log(s, `{${i}} 승리!`), null;
        h.length === 1 && log(s, `{${i}} 원카드!`), c.r === "Q" && (s.dir *= -1);
        let living = s.out.filter((x) => !x).length;
        return c.r === "K" || c.r === "Q" && living === 2 || (s.turn = next(s, i, c.r === "J" ? 2 : 1)), null;
      },
      bot(s, i) {
        let h = s.p[i], can = h.filter((c2) => ok(s, c2));
        if (!can.length) return { type: "draw" };
        let plain = can.filter((c2) => !power(c2)), danger = s.p.some((x, j) => j !== i && alive(s, j) && x.length <= 2), atk = can.filter((c2) => power(c2)), c = s.attack || danger && atk.length ? pick(atk) : pick(plain.length ? plain : can), count = (k) => h.filter((x) => x.s === k && x !== c).length;
        return { type: "play", cards: [c.id], choice: SUITS.slice().sort((a, b) => count(b) - count(a))[0] };
      },
      view(s, i) {
        let mine = !s.over && s.turn === i, choose = SUITS.map((x) => ({ label: SYM[x], value: x }));
        return {
          over: s.over || null,
          message: s.over ? "게임 종료" : `{${s.turn}} 차례 · 무늬 ${SYM[s.suit]}${s.attack ? ` · ${s.attack}장 공격 중` : ""}`,
          pile: s.pile.slice(-7),
          pileCount: s.pile.length,
          deckCount: s.deck.length,
          table: [{ label: "낸 카드", cards: [top(s)] }, { label: `남은 더미 ${s.deck.length}`, cards: [{ back: 1 }] }],
          turn: s.over ? [] : [s.turn],
          seats: s.p.map((x, j) => ({ info: s.out[j] ? "파산" : `${x.length}장`, tag: x.length === 1 ? "원카드!" : "" })),
          hand: s.p[i].slice().sort((a, b) => a.s.localeCompare(b.s) || a.r.localeCompare(b.r)).map((c) => ({ ...c, playable: mine && ok(s, c), choose: c.r === "7" ? choose : null })),
          select: mine ? { max: 1, label: "내기" } : null,
          buttons: mine ? [{ label: s.attack ? `${s.attack}장 먹기` : "1장 뽑기", action: { type: "draw" } }] : [],
          log: s.log
        };
      }
    };
  }
});

// games/seven.js
var require_seven = __commonJS({
  "games/seven.js"(exports, module) {
    "use strict";
    var { log } = require_common(), { decide, note } = require_pokerbot(), poker2 = require_poker(), { best: best2 } = poker2, { RV, START, HANDS_PER_LEVEL, BLINDS, alive, canAct, nextSeat, put, finish, legal, deck } = poker2.kit;
    function openScore(cs) {
      let cnt = {};
      for (let c of cs) cnt[RV[c.r]] = (cnt[RV[c.r]] || 0) + 1;
      let g = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a), n = 0;
      for (let i = 0; i < 4; i++) n = n * 75 + (g[i] ? cnt[g[i]] * 15 + g[i] : 0);
      return n;
    }
    function deal(s) {
      for (let p of s.p) Object.assign(p, { out: p.chips <= 0, folded: !1, bet: 0, total: 0, cards: [], acted: !1, last: "", ready: !1, rng: 1 });
      let inGame = s.p.filter((p) => !p.out);
      if (inGame.length < 2) {
        s.over = !0;
        return;
      }
      s.handNo++;
      let lv = Math.min(BLINDS.length - 1, Math.floor((s.handNo - 1) / HANDS_PER_LEVEL));
      s.ante = BLINDS[lv], s.bb = s.ante * 2, s.dealer = nextSeat(s, s.dealer, (p) => !p.out), s.deck = deck(), s.result = null, s.street = 0, s.cur = 0, s.minRaise = s.bb, s.turn = -1;
      for (let p of inGame)
        p.cards = [0, 1, 2, 3].map(() => ({ ...s.deck.pop(), up: !1 })), put(s, s.p.indexOf(p), s.ante), p.bet = 0;
      log(s, `${s.handNo}번째 판 · 기본금 ${s.ante}`);
    }
    function firstSeat(s) {
      let top = -1, who = -1;
      return s.p.forEach((p, i) => {
        if (!canAct(p)) return;
        let x = openScore(p.cards.filter((c) => c.up));
        x > top && (top = x, who = i);
      }), who;
    }
    function openBetting(s) {
      for (let p of s.p)
        p.bet = 0, p.acted = !1, canAct(p) && (p.last = "");
      if (s.cur = 0, s.minRaise = s.bb, s.p.filter(canAct).length < 2) return nextStreet(s);
      s.turn = firstSeat(s);
    }
    function nextStreet(s) {
      if (s.street === 4) return finish(s, !0);
      s.street++;
      for (let p of s.p) alive(p) && p.cards.push({ ...s.deck.pop(), up: s.street < 4 });
      openBetting(s);
    }
    function advance(s) {
      if (s.p.filter(alive).length === 1) return finish(s, !1);
      let need = (p) => canAct(p) && (!p.acted || p.bet < s.cur), able = s.p.filter(canAct), j = able.length === 1 && able[0].bet >= s.cur ? -1 : nextSeat(s, s.turn, need);
      if (j >= 0) {
        s.turn = j;
        return;
      }
      nextStreet(s);
    }
    function keep(cs) {
      let v = cs.map((c) => RV[c.r]).sort((a, b) => a - b), pairs = 3 - new Set(v).size, suited = cs.every((c) => c.s === cs[0].s) ? 40 : new Set(cs.map((c) => c.s)).size === 2 ? 8 : 0, run = pairs === 0 && v[2] - v[0] <= 4 ? 24 - (v[2] - v[0]) * 3 : 0;
      return pairs * 80 + suited + run + v.reduce((a, b) => a + b, 0) / 3;
    }
    module.exports = {
      key: "seven",
      title: "세븐 포커",
      min: 2,
      max: 5,
      openScore,
      create(n) {
        let s = { kr: !0, board: [], p: Array.from({ length: n }, () => ({ chips: START })), dealer: -1, handNo: 0, log: [] };
        return deal(s), s;
      },
      actors(s) {
        return s.result || s.over ? [] : s.turn < 0 ? s.p.map((p, i) => i).filter((i) => alive(s.p[i]) && !s.p[i].ready) : [s.turn];
      },
      act(s, i, a) {
        if (a.type === "next")
          return !s.result || s.over ? "지금은 안 돼요" : (deal(s), null);
        let p = s.p[i];
        if (a.type === "choose") {
          if (s.result || s.turn >= 0 || !alive(p) || p.ready) return "지금은 안 돼요";
          let d = p.cards.find((c) => c.id === a.discard), o = p.cards.find((c) => c.id === a.open);
          return !d || !o || d === o ? "버릴 카드와 공개할 카드를 골라주세요" : (p.cards = p.cards.filter((c) => c !== d && c !== o).concat({ ...o, up: !0 }), p.ready = !0, s.p.every((q) => !alive(q) || q.ready) && openBetting(s), null);
        }
        if (s.result || s.turn !== i) return "내 차례가 아니에요";
        let L = legal(s, i);
        if (a.type === "fold")
          note(s, i, "fold"), p.folded = !0, p.last = "다이";
        else if (a.type === "call")
          note(s, i, "call"), put(s, i, L.toCall), p.last = L.toCall ? p.chips ? "콜" : "올인" : "체크";
        else if (a.type === "raise") {
          if (!L.canRaise) return "레이즈할 수 없어요";
          let to = Math.floor(Number(a.amount));
          if (!(to >= L.min && to <= L.max && to > s.cur)) return "금액을 확인해 주세요";
          let size = to - s.cur, opened = s.cur > 0;
          if (note(s, i, "raise"), put(s, i, to - p.bet), size >= s.minRaise) {
            s.minRaise = size;
            for (let q of s.p) q.acted = !1;
          }
          s.cur = to, p.last = p.chips === 0 ? "올인" : opened ? "레이즈" : "벳";
        } else return "알 수 없는 행동";
        return p.acted = !0, log(s, `{${i}} ${p.last}${a.type === "fold" || p.last === "체크" ? "" : " " + p.bet}`), advance(s), null;
      },
      bot(s, i) {
        let p = s.p[i];
        if (s.turn < 0) {
          let top = null;
          for (let d of p.cards) {
            let rest = p.cards.filter((c) => c !== d), x = keep(rest);
            (!top || x > top.x) && (top = { x, d, rest });
          }
          let rank = (c) => (top.rest.filter((y) => y.r === c.r).length > 1 ? 100 : 0) + RV[c.r], o = top.rest.slice().sort((a, b) => rank(a) - rank(b))[0];
          return { type: "choose", discard: top.d.id, open: o.id };
        }
        return decide(s, i, legal(s, i));
      },
      view(s, i) {
        let res = s.result, me = s.p[i], mine = poker2.made(me.folded ? [] : me.cards, !0), L = !res && s.turn === i ? legal(s, i) : null, show = (p, j) => j === i || res && res.showdown && alive(p);
        return {
          over: s.over ? { winners: s.p.map((p, j) => j).filter((j) => s.p[j].chips > 0) } : null,
          poker: {
            seven: !0,
            handNo: s.handNo,
            ante: s.ante,
            street: s.street,
            board: [],
            dealer: s.dealer,
            turn: res ? -1 : s.turn,
            pot: s.p.reduce((a, p) => a + p.total, 0),
            cur: s.cur,
            result: res,
            legal: L,
            choose: !res && s.turn < 0 && alive(me) && !me.ready ? me.cards : null,
            choosing: !res && s.turn < 0,
            myHand: mine.name,
            myDetail: mine.detail,
            myCards: mine.ids,
            seats: s.p.map((p, j) => ({
              chips: p.chips,
              bet: p.bet,
              folded: p.folded,
              out: p.out,
              last: p.last,
              cards: p.cards.map((c) => show(p, j) || c.up && !(!res && s.turn < 0) ? c : { back: 1 }),
              hand: res && res.showdown && alive(p) ? best2(p.cards, !0).name : ""
            }))
          },
          log: s.log
        };
      }
    };
  }
});

// src/edge.js
var import_poker = __toESM(require_poker()), import_blackjack = __toESM(require_blackjack()), import_doubt = __toESM(require_doubt()), import_color = __toESM(require_color()), import_onecard = __toESM(require_onecard()), import_seven = __toESM(require_seven()), sizeOf = (G, n) => Math.max(G.min, Math.min(G.max, Math.floor(Number(n)) || G.max)), GAMES = { poker: import_poker.default, seven: import_seven.default, blackjack: import_blackjack.default, doubt: import_doubt.default, color: import_color.default, onecard: import_onecard.default }, isPoker = (g) => g === "poker" || g === "seven", isChips = (g) => isPoker(g) || g === "blackjack", ROUNDS = { chips: [5, 10, 20, 0], games: [1, 3, 5, 10] }, roundsOf = (g, n) => (isChips(g) ? ROUNDS.chips : ROUNDS.games).includes(n) ? n : isChips(g) ? 0 : 1, best = (a) => a.map((_, i) => i).filter((i) => a[i] === Math.max(...a));
function finished(d) {
  let s = d.state;
  if (!s) return !1;
  let n = roundsOf(d.game, d.rounds);
  return isPoker(d.game) ? !!s.over || !!n && !!s.result && s.handNo >= n : d.game === "blackjack" ? !!s.over || !!n && s.phase === "done" && s.round >= n : !!s.over && (d.played || 0) >= n;
}
function tally(d) {
  let s = d.state;
  if (!(!s || isChips(d.game) || !s.over || d.tallied)) {
    d.tallied = !0, d.played = (d.played || 0) + 1;
    for (let i of s.over.winners) d.wins[i] = (d.wins[i] || 0) + 1;
  }
}
var OFFLINE_MS = 15e3, AWAY_DELAY = 5e3, CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, OPTIONS" }, rand = (n) => Math.floor(Math.random() * n);
function createHandler({ url, key, botDelay = 480 }) {
  let catchDelay = botDelay > 0 ? 2200 : -1, headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  async function rpc(fn, args) {
    let res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args) });
    if (!res.ok) throw new Error(`${fn} ${res.status} ${await res.text()}`);
    let t = await res.text();
    return t ? JSON.parse(t) : null;
  }
  let notify = (code) => fetch(`${url}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers,
    body: JSON.stringify({ messages: [{ topic: `cardroom:${code}`, event: "u", payload: {} }] })
  }).catch(() => {
  }), online = (s, now) => !s.bot && now - s.seen < OFFLINE_MS, guestsReady = (d, now) => d.seats.every((s, i) => s.bot || i === d.host || s.ready && online(s, now));
  function labels(d, me) {
    let ai = 0;
    return d.seats.map((s, i) => s.bot ? `AI${++ai}` : i === me ? "나" : s.nick);
  }
  function roomMessage(code, d, me, now) {
    let G = GAMES[d.game], names = labels(d, me), fill = (t) => String(t || "").replace(/\{(\d+)\}/g, (_, j) => names[+j] || "?").replace(/^나 차례/, "내 차례"), view = null, series = null;
    if (d.state) {
      view = G.view(d.state, me), view.message = fill(view.message), view.log = view.log.slice(-12).map(fill);
      let total = roundsOf(d.game, d.rounds), end = finished(d), chips = isChips(d.game), score = chips ? d.state.p.map((p) => p.chips) : d.seats.map((_, i) => d.wins?.[i] || 0);
      series = { total, no: chips ? d.state.handNo || d.state.round : Math.min(total, (d.played || 0) + (d.state.over ? 0 : 1)), end, score: chips ? null : score, hist: end ? d.hist : void 0, won: end ? d.total : void 0, chips: end && chips ? d.state.p.map((p) => p.chips) : void 0 }, end && (total > 1 || chips) && (view.over = { winners: best(score), final: !0 }), end && (view.buttons = []);
    }
    return {
      t: "room",
      code,
      game: d.game,
      title: G.title,
      min: G.min,
      max: G.max,
      size: sizeOf(G, d.size),
      rounds: roundsOf(d.game, d.rounds),
      series,
      me,
      host: d.host,
      started: !!d.state,
      now,
      players: d.seats.map((s, j) => ({ name: names[j], bot: !!s.bot, online: !!s.bot || online(s, now), ready: !!s.bot || !!s.ready })),
      allReady: guestsReady(d, now),
      view
    };
  }
  function collect(d, out) {
    let s = d.state;
    if (!s) return;
    let k = isPoker(d.game) ? s.result ? `p${s.handNo}` : null : d.game === "blackjack" ? s.phase === "done" ? `b${s.round}` : null : s.over ? "end" : null;
    if (!k || d.recKey === k) return;
    d.recKey = k;
    let won = isPoker(d.game) ? s.result.winners.map((x) => x.i) : d.game === "blackjack" ? s.p.map((p, i) => i).filter((i) => /^(승리|블랙잭)/.test(s.p[i].res)) : s.over.winners;
    d.hist = [...d.hist || [], { n: s.handNo || s.round || d.played, w: won }].slice(-60), d.total = d.seats.map((_, i) => (d.total?.[i] || 0) + (won.includes(i) ? 1 : 0));
    let w = [], l = [];
    d.seats.forEach((seat, i) => {
      if (!seat.bot)
        if (isPoker(d.game))
          s.p[i].total > 0 && (s.result.winners.some((x) => x.i === i) ? w : l).push(seat.uid);
        else if (d.game === "blackjack") {
          let r = s.p[i].res;
          /^(승리|블랙잭)/.test(r) ? w.push(seat.uid) : /^(패배|버스트)/.test(r) && l.push(seat.uid);
        } else (s.over.winners.includes(i) ? w : l).push(seat.uid);
    }), w.length + l.length && out.push({ p_game: isPoker(d.game) ? "poker" : d.game, p_winners: w, p_losers: l });
  }
  function removeSeat(d, i) {
    d.seats.splice(i, 1), d.host >= i && d.host > 0 && d.host--, d.seats[d.host]?.bot && (d.host = Math.max(0, d.seats.findIndex((s) => !s.bot))), d.botAt = null;
  }
  function leave(d, i, out) {
    let s = d.state, seat = d.seats[i];
    if (!s) return removeSeat(d, i);
    (isPoker(d.game) ? !s.result && !s.over && s.p[i].total > 0 : d.game === "blackjack" ? s.phase === "play" && s.p[i].bet > 0 : !s.over) && out.push({ p_game: isPoker(d.game) ? "poker" : d.game, p_winners: [], p_losers: [seat.uid] }), d.seats[i] = { bot: !0 }, d.host === i && (d.host = Math.max(0, d.seats.findIndex((x) => !x.bot)));
  }
  let watching = (d) => isPoker(d.game) && !d.seats.some((x, i) => !x.bot && !d.state.p[i].folded && !d.state.p[i].out && d.state.p[i].chips > 0), pump = (d, now) => {
    let hit = !1;
    for (let k = 0; k < 3 && tick(d, now); k++) hit = !0;
    return hit;
  };
  function tick(d, now) {
    let G = GAMES[d.game], s = d.state;
    if (!s || finished(d)) return !1;
    let dl = G.timer ? G.timer(s) : 0;
    if (dl && dl <= now)
      return G.timeout(s), d.botAt = null, !0;
    if (s.catchable >= 0 && d.catchAt && d.catchAt <= now) {
      d.catchAt = null;
      let b = d.seats.findIndex((x, i2) => x.bot && i2 !== s.catchable);
      if (b >= 0 && !G.act(s, b, { type: "catch" })) return !0;
    }
    if (d.game === "seven" && s.turn < 0 || d.game === "blackjack" && s.phase === "bet") {
      let bots = G.actors(s).filter((i2) => d.seats[i2].bot);
      if (bots.length) {
        for (let i2 of bots) {
          let err2 = G.act(s, i2, G.bot(s, i2));
          err2 && console.error("bot", d.game, err2);
        }
        return d.botAt = null, !0;
      }
    }
    let actors = G.actors(s).filter((i2) => d.seats[i2].bot || !online(d.seats[i2], now));
    if (!actors.length)
      return d.botAt ? (d.botAt = null, !0) : !1;
    if (!d.botAt || !actors.includes(d.botFor))
      return d.botFor = actors[rand(actors.length)], d.botAt = now + Math.round(d.seats[d.botFor].bot ? botDelay * (0.7 + Math.random() * 0.6) * (watching(d) ? 0.45 : 1) : AWAY_DELAY), !0;
    if (d.botAt > now) return !1;
    let i = d.botFor;
    d.botAt = null;
    let err = G.act(s, i, G.bot(s, i));
    return err && console.error("bot", d.game, err), s.catchable >= 0 && Math.random() < 0.6 && (d.catchAt = now + catchDelay), !0;
  }
  function waitFor(d, now) {
    if (!d.state) return 3e3;
    let G = GAMES[d.game], times = [d.botAt, G.timer ? G.timer(d.state) : 0, d.state.catchable >= 0 ? d.catchAt : 0].filter(Boolean);
    return times.length ? Math.max(60, Math.min(4e3, Math.min(...times) - now + 30)) : 4e3;
  }
  async function withRoom(code, fn) {
    for (let attempt = 0; attempt < 6; attempt++) {
      let row = await rpc("cardroom_room_get", { p_code: code });
      if (!row) return { msgs: [{ t: "gone", text: "없는 방이에요. 코드를 확인해 주세요" }] };
      let d = row.data, out = [], before = JSON.stringify(d), res = fn(d, out) || {};
      if (collect(d, out), JSON.stringify(d) !== before) {
        let empty = !d.seats.some((s) => !s.bot);
        if (!await rpc("cardroom_room_save", { p_code: code, p_data: empty ? null : d, p_version: row.version })) continue;
        if (res.quiet !== !0) {
          let p = notify(code);
          globalThis.EdgeRuntime?.waitUntil ? EdgeRuntime.waitUntil(p) : await p;
        }
      }
      for (let r of out) await rpc("cardroom_record", r).catch((e) => console.error(e.message));
      return res;
    }
    return { msgs: [{ t: "error", text: "잠시 후 다시 눌러주세요" }] };
  }
  let fail = (text) => ({ msgs: [{ t: "error", text }] });
  async function run(user, m) {
    let uid = user.id, code = String(m.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (m.t === "auth") return { msgs: [{ t: "authed", nick: user.nickname, room: await rpc("cardroom_room_find", { p_user: uid }) }] };
    let leaveOld = async (keep) => {
      let old = await rpc("cardroom_room_find", { p_user: uid });
      old && old !== keep && await withRoom(old, (d, out) => {
        let i = d.seats.findIndex((s) => s.uid === uid);
        i >= 0 && leave(d, i, out);
      });
    };
    if (m.t === "create") {
      if (!Object.hasOwn(GAMES, m.game)) return fail("알 수 없는 게임");
      await leaveOld();
      for (let k = 0; k < 5; k++) {
        let c = Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[rand(32)]).join(""), now = Date.now(), d = { game: m.game, size: sizeOf(GAMES[m.game], m.size), rounds: roundsOf(m.game, m.rounds), host: 0, state: null, seats: [{ uid, nick: user.nickname, ready: !1, seen: now }] };
        if (await rpc("cardroom_room_save", { p_code: c, p_data: d, p_version: 0 })) return { msgs: [{ t: "joined", code: c }, roomMessage(c, d, 0, now)], wait: 3e3 };
      }
      return fail("방을 만들지 못했어요");
    }
    return code ? (m.t === "join" && await leaveOld(code), withRoom(code, (d, out) => {
      let G = GAMES[d.game], now = Date.now(), i = d.seats.findIndex((s) => s.uid === uid);
      if (m.t === "join" && i < 0) {
        if (d.state) return fail("이미 시작한 방이에요");
        if (d.seats.length >= sizeOf(G, d.size)) return fail("방이 꽉 찼어요");
        i = d.seats.push({ uid, nick: user.nickname, ready: !1, seen: now }) - 1;
      }
      if (i < 0) return { msgs: [{ t: "gone", text: "방에서 나갔어요" }] };
      let seat = d.seats[i], host = i === d.host;
      now - seat.seen > 5e3 && (seat.seen = now), !host && !online(d.seats[d.host], now) && (d.host = i);
      let error = null, quiet = !1;
      if (m.t === "tick") quiet = !pump(d, now);
      else if (m.t === "join") seat.seen = now;
      else if (m.t === "addBot")
        host && !d.state && d.seats.length < sizeOf(G, d.size) && d.seats.push({ bot: !0 });
      else if (m.t === "size") {
        if (host && !d.state) {
          for (d.size = sizeOf(G, m.size); d.seats.length > d.size && d.seats.at(-1).bot; ) d.seats.pop();
          d.size = Math.max(d.size, d.seats.length);
        }
      } else if (m.t === "rounds")
        host && !d.state && (d.rounds = roundsOf(d.game, m.rounds));
      else if (m.t === "ready")
        !host && (!d.state || finished(d)) && (seat.ready = !!m.on);
      else if (m.t === "nextGame")
        d.state?.over && !isChips(d.game) && !finished(d) && (d.state = G.create(d.seats.length), d.recKey = d.botAt = d.catchAt = null, d.tallied = !1, pump(d, now));
      else if (m.t === "kick")
        host && !d.state && d.seats[m.seat] && m.seat !== i && removeSeat(d, m.seat);
      else if (m.t === "start") {
        if (host && (!d.state || finished(d)))
          if (d.seats.length < (d.state ? G.min : sizeOf(G, d.size))) error = `${sizeOf(G, d.size)}명이 모여야 해요. AI를 추가하거나 인원을 줄여주세요`;
          else if (!guestsReady(d, now)) error = "모두 준비완료를 눌러야 시작할 수 있어요";
          else {
            d.state = G.create(d.seats.length), d.recKey = d.botAt = d.catchAt = null, d.played = 0, d.wins = [], d.hist = [], d.total = [], d.tallied = !1;
            for (let s of d.seats) s.bot || (s.ready = !1);
            pump(d, now);
          }
      } else if (m.t === "lobby") {
        if (host) {
          d.state = null, d.botAt = null;
          for (let s of d.seats) s.bot || (s.ready = !1);
        }
      } else if (m.t === "action")
        d.state && m.a && typeof m.a == "object" && !(m.a.type === "next" && finished(d)) && (error = G.act(d.state, i, m.a), error || (d.state.catchable >= 0 && Math.random() < 0.6 && (d.catchAt = now + catchDelay), pump(d, now)));
      else return m.t === "leave" ? (leave(d, i, out), { msgs: [{ t: "gone" }] }) : fail("알 수 없는 요청");
      tally(d), collect(d, out);
      let msgs = [];
      m.t === "join" && msgs.push({ t: "joined", code }), error && msgs.push({ t: "error", text: error });
      let j = d.seats.findIndex((s) => s.uid === uid);
      return msgs.push(roomMessage(code, d, j, now)), { msgs, wait: waitFor(d, now), quiet };
    })) : fail("방 코드를 입력해 주세요");
  }
  return async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    let reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
    try {
      let body = await req.text();
      if (body.length > 4096) return reply({ msgs: [] }, 413);
      let m = JSON.parse(body), user = await rpc("cardroom_me", { p_token: String(m.token || "") });
      if (!user) return reply({ msgs: [{ t: "authfail", text: "로그인이 만료됐어요. 다시 로그인해 주세요" }] });
      let { msgs, wait } = await run(user, m);
      return reply({ msgs, wait });
    } catch (e) {
      return console.error(e), reply({ msgs: [{ t: "error", text: "서버 처리 중 오류가 났어요" }] }, 500);
    }
  };
}

// src/main.js
Deno.serve(createHandler({ url: Deno.env.get("SUPABASE_URL"), key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") }));
