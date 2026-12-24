// @ts-nocheck
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// games/common.js
var require_common = __commonJS({
  "games/common.js"(exports, module) {
    "use strict";
    var SUITS = ["S", "H", "D", "C"];
    var RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
    var rnd = (n) => {
      const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
      do
        crypto.getRandomValues(a);
      while (a[0] >= lim);
      return a[0] % n;
    };
    function shuffle(a) {
      for (let i = a.length - 1; i > 0; i--) {
        const j = rnd(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }
    function deck52() {
      const d = [];
      for (const s of SUITS) for (const r of RANKS) d.push({ id: r + s, r, s });
      return d;
    }
    var pick = (a) => a[rnd(a.length)];
    var chance = (p) => rnd(1e4) < p * 1e4;
    var SYM = { S: "\u2660", H: "\u2665", D: "\u2666", C: "\u2663" };
    var nm = (c) => c.r === "JK" ? c.s === "R" ? "\uCEEC\uB7EC \uC870\uCEE4" : "\uD751\uBC31 \uC870\uCEE4" : SYM[c.s] + c.r;
    function log(s, m) {
      s.log.push(m);
      if (s.log.length > 30) s.log.shift();
    }
    module.exports = { SUITS, RANKS, SYM, rnd, shuffle, deck52, pick, chance, nm, log };
  }
});

// games/poker.js
var require_poker = __commonJS({
  "games/poker.js"(exports, module) {
    "use strict";
    var { shuffle, chance, rnd, log, SUITS } = require_common();
    var RV = { 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, J: 11, Q: 12, K: 13, A: 14 };
    var NAMES = ["\uD558\uC774\uCE74\uB4DC", "\uC6D0 \uD398\uC5B4", "\uD22C \uD398\uC5B4", "\uD2B8\uB9AC\uD50C", "\uC2A4\uD2B8\uB808\uC774\uD2B8", "\uD50C\uB7EC\uC2DC", "\uD480\uD558\uC6B0\uC2A4", "\uD3EC\uCE74\uB4DC", "\uC2A4\uD2B8\uB808\uC774\uD2B8 \uD50C\uB7EC\uC2DC"];
    var START = 1e3;
    var HANDS_PER_LEVEL = 8;
    var BLINDS = [10, 15, 25, 40, 60, 100, 150, 250, 400];
    function score5(cs, kr) {
      const v = cs.map((c) => RV[c.r]).sort((a, b) => b - a);
      const flush = cs.every((c) => c.s === cs[0].s);
      const cnt = {};
      for (const x of v) cnt[x] = (cnt[x] || 0) + 1;
      const g = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a);
      let st = 0;
      if (g.length === 5) {
        if (v[0] - v[4] === 4) st = v[0];
        else if (v[0] === 14 && v[1] === 5) st = kr ? 13.5 : 5;
      }
      let cat, k = g;
      if (st && flush) {
        cat = 8;
        k = [st];
      } else if (cnt[g[0]] === 4) cat = 7;
      else if (cnt[g[0]] === 3 && cnt[g[1]] === 2) cat = 6;
      else if (flush) cat = 5;
      else if (st) {
        cat = 4;
        k = [st];
      } else if (cnt[g[0]] === 3) cat = 3;
      else if (cnt[g[0]] === 2 && cnt[g[1]] === 2) cat = 2;
      else if (cnt[g[0]] === 2) cat = 1;
      else cat = 0;
      let n = cat;
      for (let i = 0; i < 5; i++) n = n * 15 + (k[i] || 0);
      return n;
    }
    function best2(cards, kr) {
      let top = -1, five = null;
      const n = cards.length;
      if (n < 5) return null;
      const go = (start, acc) => {
        if (acc.length === 5) {
          const x = score5(acc, kr);
          if (x > top) {
            top = x;
            five = acc.slice();
          }
          return;
        }
        for (let i = start; i <= n - (5 - acc.length); i++) {
          acc.push(cards[i]);
          go(i + 1, acc);
          acc.pop();
        }
      };
      go(0, []);
      const cat = Math.floor(top / 15 ** 5);
      const hi = (top - cat * 15 ** 5) / 15 ** 4;
      let name = NAMES[cat];
      if (cat === 8) name = hi >= 14 ? "\uB85C\uC5F4 \uC2A4\uD2B8\uB808\uC774\uD2B8 \uD50C\uB7EC\uC2DC" : kr && hi >= 13.5 && hi < 14 ? "\uBC31\uC2A4\uD2B8\uB808\uC774\uD2B8 \uD50C\uB7EC\uC2DC" : name;
      if (cat === 4 && kr) name = hi >= 14 ? "\uB9C8\uC6B4\uD2F4" : hi >= 13.5 ? "\uBC31\uC2A4\uD2B8\uB808\uC774\uD2B8" : name;
      return { score: top, cat, five, name };
    }
    function made(cards, kr) {
      if (!cards.length) return { name: "", detail: "", ids: [] };
      const b = best2(cards, kr), pool = b ? b.five : cards, by = {};
      for (const c of pool) (by[c.r] = by[c.r] || []).push(c);
      const g = Object.values(by).sort((x, y) => y.length - x.length || RV[y[0].r] - RV[x[0].r]);
      const name = b ? b.name : g[0].length === 4 ? "\uD3EC\uCE74\uB4DC" : g[0].length === 3 ? "\uD2B8\uB9AC\uD50C" : g[0].length === 2 ? g[1] && g[1].length === 2 ? "\uD22C \uD398\uC5B4" : "\uC6D0 \uD398\uC5B4" : "\uD558\uC774\uCE74\uB4DC";
      const multi = g.filter((x) => x.length > 1);
      if (multi.length) return { name, detail: multi.map((x) => x[0].r).join("\xB7"), ids: multi.flat().map((c) => c.id) };
      if (name === "\uD558\uC774\uCE74\uB4DC") return { name, detail: g[0][0].r, ids: [g[0][0].id] };
      const low = g[0][0].r === "A" && g[1][0].r === "5";
      return { name, detail: low ? "A~5" : g[0][0].r, ids: pool.map((c) => c.id) };
    }
    function deck() {
      const d = [];
      for (const s of SUITS) for (const r of Object.keys(RV)) d.push({ id: r + s, r, s });
      return shuffle(d);
    }
    var alive = (p) => !p.folded && !p.out;
    var canAct = (p) => alive(p) && p.chips > 0;
    function nextSeat(s, i, f) {
      const n = s.p.length;
      for (let k = 1; k <= n; k++) {
        const j = (i + k) % n;
        if (f(s.p[j])) return j;
      }
      return -1;
    }
    function put(s, i, amt) {
      const p = s.p[i];
      amt = Math.min(amt, p.chips);
      p.chips -= amt;
      p.bet += amt;
      p.total += amt;
      return amt;
    }
    function deal(s) {
      for (const p of s.p) Object.assign(p, { out: p.chips <= 0, folded: false, bet: 0, total: 0, cards: [], acted: false, last: "" });
      const inGame = s.p.filter((p) => !p.out);
      if (inGame.length < 2) {
        s.over = true;
        return;
      }
      s.handNo++;
      const lv = Math.min(BLINDS.length - 1, Math.floor((s.handNo - 1) / HANDS_PER_LEVEL));
      s.sb = BLINDS[lv];
      s.bb = s.sb * 2;
      s.dealer = nextSeat(s, s.dealer, (p) => !p.out);
      s.deck = deck();
      s.board = [];
      s.result = null;
      s.street = 0;
      for (const p of inGame) p.cards = [s.deck.pop(), s.deck.pop()];
      const sbSeat = inGame.length === 2 ? s.dealer : nextSeat(s, s.dealer, (p) => !p.out);
      const bbSeat = nextSeat(s, sbSeat, (p) => !p.out);
      put(s, sbSeat, s.sb);
      s.p[sbSeat].last = "SB";
      put(s, bbSeat, s.bb);
      s.p[bbSeat].last = "BB";
      s.cur = s.bb;
      s.minRaise = s.bb;
      log(s, `${s.handNo}\uBC88\uC9F8 \uD310 \xB7 \uBE14\uB77C\uC778\uB4DC ${s.sb}/${s.bb}`);
      s.turn = bbSeat;
      advance(s);
    }
    function advance(s) {
      const live = s.p.filter(alive);
      if (live.length === 1) return finish(s, false);
      const need = (p) => canAct(p) && (!p.acted || p.bet < s.cur);
      const able = s.p.filter(canAct);
      const lonely = able.length === 1 && able[0].bet >= s.cur;
      const j = lonely ? -1 : nextSeat(s, s.turn, need);
      if (j >= 0) {
        s.turn = j;
        return;
      }
      for (const p of s.p) {
        p.bet = 0;
        p.acted = false;
        if (alive(p) && p.chips > 0) p.last = "";
      }
      s.cur = 0;
      s.minRaise = s.bb;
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
      const ranks = s.p.map((p) => showdown && alive(p) ? best2(p.cards.concat(s.board), s.kr) : null);
      const levels = [...new Set(s.p.filter((p) => p.total > 0).map((p) => p.total))].sort((a, b) => a - b);
      let prev = 0, carry = 0;
      for (const lv of levels) {
        let pot = carry;
        carry = 0;
        for (const p of s.p) pot += Math.max(0, Math.min(p.total, lv) - prev);
        prev = lv;
        let elig = s.p.map((p, i) => i).filter((i) => alive(s.p[i]) && s.p[i].total >= lv);
        if (!elig.length) {
          carry = pot;
          continue;
        }
        if (showdown && elig.length > 1) {
          const m = Math.max(...elig.map((i) => ranks[i].score));
          elig = elig.filter((i) => ranks[i].score === m);
        }
        const share = Math.floor(pot / elig.length);
        let rem = pot - share * elig.length;
        const n = s.p.length;
        elig.sort((a, b) => (a - s.dealer - 1 + n) % n - (b - s.dealer - 1 + n) % n);
        for (const i of elig) {
          win[i] += share + (rem > 0 ? 1 : 0);
          rem--;
        }
      }
      if (carry) win[s.p.findIndex(alive)] += carry;
      const sorted = s.p.map((p) => p.total).sort((a, b) => b - a);
      const top = s.p.findIndex((p) => p.total === sorted[0]);
      const refund = sorted[0] - (sorted[1] || 0);
      s.p.forEach((p, i) => p.chips += win[i]);
      const winners = win.map((w, i) => ({ i, amt: w, name: ranks[i] ? ranks[i].name : "" })).filter((w) => w.amt > (w.i === top ? refund : 0));
      const bestCards = showdown && winners.length ? ranks[winners[0].i].five.map((c) => c.id) : [];
      s.result = { showdown, winners, bestCards, pot: s.p.reduce((a, p) => a + p.total, 0) };
      for (const w of winners) log(s, `{${w.i}} +${w.amt}${w.name ? " \xB7 " + w.name : ""}`);
      for (const p of s.p) p.bet = 0;
      if (s.p.filter((p) => p.chips > 0).length < 2) s.over = true;
    }
    function legal(s, i) {
      const p = s.p[i];
      const toCall = Math.min(p.chips, s.cur - p.bet);
      const max = p.bet + p.chips;
      const min = Math.min(max, s.cur + s.minRaise);
      const others = s.p.some((q, j) => j !== i && canAct(q));
      return { toCall, min, max, canRaise: !p.acted && p.chips > toCall && others };
    }
    function equity(hole, board, opp, iters) {
      const known = new Set(hole.concat(board).map((c) => c.id));
      const rest = deck().filter((c) => !known.has(c.id));
      let w = 0;
      for (let t = 0; t < iters; t++) {
        let k = rest.length;
        const draw = () => {
          const j = rnd(k);
          k--;
          const c = rest[j];
          rest[j] = rest[k];
          rest[k] = c;
          return c;
        };
        const b = board.slice();
        while (b.length < 5) b.push(draw());
        const mine = best2(hole.concat(b)).score;
        let lose = false, tie = 0;
        for (let o = 0; o < opp; o++) {
          const x = best2([draw(), draw()].concat(b)).score;
          if (x > mine) {
            lose = true;
            break;
          }
          if (x === mine) tie++;
        }
        if (!lose) w += 1 / (tie + 1);
      }
      return w / iters;
    }
    module.exports = {
      key: "poker",
      title: "\uD14D\uC0AC\uC2A4 \uD640\uB364",
      min: 2,
      max: 5,
      best: best2,
      score5,
      made,
      kit: { RV, START, HANDS_PER_LEVEL, BLINDS, NAMES, alive, canAct, nextSeat, put, finish, legal, deck },
      create(n) {
        const s = { p: Array.from({ length: n }, () => ({ chips: START })), dealer: -1, handNo: 0, log: [] };
        deal(s);
        return s;
      },
      actors(s) {
        return s.turn >= 0 && !s.result ? [s.turn] : [];
      },
      act(s, i, a) {
        if (a.type === "next") {
          if (!s.result || s.over) return "\uC9C0\uAE08\uC740 \uC548 \uB3FC\uC694";
          deal(s);
          return null;
        }
        if (s.result || s.turn !== i) return "\uB0B4 \uCC28\uB840\uAC00 \uC544\uB2C8\uC5D0\uC694";
        const p = s.p[i], L = legal(s, i);
        if (a.type === "fold") {
          p.folded = true;
          p.last = "\uD3F4\uB4DC";
        } else if (a.type === "call") {
          put(s, i, L.toCall);
          p.last = L.toCall ? p.chips ? "\uCF5C" : "\uC62C\uC778" : "\uCCB4\uD06C";
        } else if (a.type === "raise") {
          if (!L.canRaise) return "\uB808\uC774\uC988\uD560 \uC218 \uC5C6\uC5B4\uC694";
          const to = Math.floor(Number(a.amount));
          if (!(to >= L.min && to <= L.max && to > s.cur)) return "\uAE08\uC561\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694";
          const size = to - s.cur, opened = s.cur > 0;
          put(s, i, to - p.bet);
          if (size >= s.minRaise) {
            s.minRaise = size;
            for (const q of s.p) q.acted = false;
          }
          s.cur = to;
          p.last = p.chips === 0 ? "\uC62C\uC778" : opened ? "\uB808\uC774\uC988" : "\uBCB3";
        } else return "\uC54C \uC218 \uC5C6\uB294 \uD589\uB3D9";
        p.acted = true;
        log(s, `{${i}} ${p.last}${a.type === "fold" || p.last === "\uCCB4\uD06C" ? "" : " " + p.bet}`);
        advance(s);
        return null;
      },
      bot(s, i) {
        const p = s.p[i], L = legal(s, i);
        const opp = s.p.filter((q, j) => j !== i && alive(q)).length;
        const eq = equity(p.cards, s.board, opp, s.board.length ? 250 : 180);
        const pot = s.p.reduce((a, q) => a + q.total, 0);
        const odds = L.toCall / (pot + L.toCall || 1);
        const strength = eq * (opp + 1);
        const raise = (f) => ({ type: "raise", amount: Math.max(L.min, Math.min(L.max, s.cur + Math.round(Math.max(s.bb * 2, pot * f) / 5) * 5)) });
        const big = L.toCall > p.chips * 0.4;
        if (L.canRaise && (strength > 1.55 && eq > 0.4 && chance(0.7) || eq > 0.85)) {
          if (!big || eq > 0.65) return raise(eq > 0.75 ? 1 : 0.6);
        }
        if (L.canRaise && !L.toCall && chance(0.1)) return raise(0.5);
        if (!L.toCall) return { type: "call" };
        if (big && eq < 0.5) return { type: "fold" };
        if (eq >= odds + 0.04 || L.toCall <= s.bb && strength > 0.7) return { type: "call" };
        return chance(0.06) ? { type: "call" } : { type: "fold" };
      },
      view(s, i) {
        const res = s.result;
        const me = s.p[i], mine = made(me.folded || !me.cards.length ? [] : me.cards.concat(s.board));
        const reveal = (j) => j === i || res && res.showdown && alive(s.p[j]) || !res && s.p.filter(canAct).length < 2 && alive(s.p[j]) && s.p.every((q) => !canAct(q) || q.bet >= s.cur);
        const L = !res && s.turn === i ? legal(s, i) : null;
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
      for (const c of cs) {
        if (c.r === "A") {
          a++;
          t += 11;
        } else t += ["J", "Q", "K"].includes(c.r) ? 10 : +c.r;
      }
      while (t > 21 && a) {
        t -= 10;
        a--;
      }
      return { t, soft: a > 0 };
    }
    var natural = (c) => c.length === 2 && total(c).t === 21;
    var draw = (s) => {
      if (s.deck.length < 20) s.deck = shuffle([...deck52(), ...deck52(), ...deck52(), ...deck52()].map((c, i) => ({ ...c, id: c.id + "_" + i })));
      return s.deck.pop();
    };
    function startBet(s) {
      s.phase = "bet";
      s.round = (s.round || 0) + 1;
      s.dealer = [];
      s.turn = -1;
      for (const p of s.p) Object.assign(p, { cards: [], bet: 0, done: false, res: "" });
      if (s.p.every((p) => p.chips <= 0)) s.over = true;
    }
    function deal(s) {
      for (let k = 0; k < 2; k++) {
        for (const p of s.p) if (p.bet) p.cards.push(draw(s));
        s.dealer.push(draw(s));
      }
      s.phase = "play";
      s.turn = -1;
      if (natural(s.dealer)) return settle(s);
      nextTurn(s);
    }
    function nextTurn(s) {
      for (let j = s.turn + 1; j < s.p.length; j++) {
        const p = s.p[j];
        if (p.bet && !p.done && !natural(p.cards)) {
          s.turn = j;
          return;
        }
      }
      dealerPlay(s);
    }
    function dealerPlay(s) {
      if (s.p.some((p) => p.bet && total(p.cards).t <= 21 && !natural(p.cards))) while (total(s.dealer).t < 17) s.dealer.push(draw(s));
      settle(s);
    }
    function settle(s) {
      s.phase = "done";
      s.turn = -1;
      const d = total(s.dealer).t, dn = natural(s.dealer);
      s.p.forEach((p, i) => {
        if (!p.bet) return;
        const t = total(p.cards).t, pn = natural(p.cards);
        let back = 0, r;
        if (t > 21) r = "\uBC84\uC2A4\uD2B8";
        else if (pn && !dn) {
          back = p.bet + Math.floor(p.bet * 1.5);
          r = "\uBE14\uB799\uC7AD!";
        } else if (dn && !pn) r = "\uD328\uBC30";
        else if (d > 21 || t > d) {
          back = p.bet * 2;
          r = "\uC2B9\uB9AC";
        } else if (t === d) {
          back = p.bet;
          r = "\uBB34\uC2B9\uBD80";
        } else r = "\uD328\uBC30";
        p.chips += back;
        p.res = `${r} ${back - p.bet >= 0 ? "+" : ""}${back - p.bet}`;
        log(s, `{${i}} ${p.res}`);
      });
      if (s.p.every((p) => p.chips <= 0)) s.over = true;
    }
    module.exports = {
      key: "blackjack",
      title: "\uBE14\uB799\uC7AD",
      min: 1,
      max: 5,
      total,
      create(n) {
        const s = { p: Array.from({ length: n }, () => ({ chips: 1e3 })), deck: [], log: [] };
        startBet(s);
        return s;
      },
      actors(s) {
        if (s.over) return [];
        if (s.phase === "bet") return s.p.map((p, i) => i).filter((i) => !s.p[i].bet && s.p[i].chips > 0);
        return s.phase === "play" ? [s.turn] : [];
      },
      act(s, i, a) {
        const p = s.p[i];
        if (a.type === "next") {
          if (s.phase !== "done") return "\uC9C0\uAE08\uC740 \uC548 \uB3FC\uC694";
          startBet(s);
          return null;
        }
        if (a.type === "bet") {
          const v = Math.floor(+a.amount);
          if (s.phase !== "bet" || p.bet || !(v >= 1 && v <= p.chips)) return "\uBCA0\uD305 \uAE08\uC561\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694";
          p.bet = v;
          p.chips -= v;
          if (s.p.every((q) => q.bet || q.chips <= 0)) deal(s);
          return null;
        }
        if (s.phase !== "play" || s.turn !== i) return "\uB0B4 \uCC28\uB840\uAC00 \uC544\uB2C8\uC5D0\uC694";
        if (a.type === "double") {
          if (p.cards.length !== 2 || p.chips < p.bet) return "\uB354\uBE14\uD560 \uC218 \uC5C6\uC5B4\uC694";
          p.chips -= p.bet;
          p.bet *= 2;
          p.cards.push(draw(s));
          p.done = true;
        } else if (a.type === "hit") {
          p.cards.push(draw(s));
          if (total(p.cards).t >= 21) p.done = true;
        } else if (a.type === "stand") p.done = true;
        else return "\uC54C \uC218 \uC5C6\uB294 \uD589\uB3D9";
        if (p.done) nextTurn(s);
        return null;
      },
      bot(s, i) {
        const p = s.p[i];
        if (s.phase === "bet") return { type: "bet", amount: Math.min(p.chips, 50) };
        const { t, soft } = total(p.cards), up = total([s.dealer[0]]).t;
        if (p.cards.length === 2 && p.chips >= p.bet && !soft && (t === 11 || t === 10 && up < 10)) return { type: "double" };
        const hit = soft ? t < 18 || t === 18 && up >= 9 : t < 12 || t < 17 && up >= 7 || t === 12 && up < 4;
        return { type: hit ? "hit" : "stand" };
      },
      view(s, i) {
        const p = s.p[i], mine = s.phase === "play" && s.turn === i;
        const dealer = s.phase === "play" ? [s.dealer[0], { back: 1 }] : s.dealer;
        const buttons = [];
        if (s.phase === "bet" && !p.bet && p.chips > 0) for (const v of [10, 50, 100, 500, p.chips]) {
          if (v <= p.chips && !buttons.some((b) => b.action.amount === v)) buttons.push({ label: v === p.chips ? "\uC62C\uC778" : `${v} \uBCA0\uD305`, action: { type: "bet", amount: v } });
        }
        if (mine) {
          buttons.push({ label: "\uD788\uD2B8", action: { type: "hit" }, style: "primary" }, { label: "\uC2A4\uD0E0\uB4DC", action: { type: "stand" } });
          if (p.cards.length === 2 && p.chips >= p.bet) buttons.push({ label: "\uB354\uBE14", action: { type: "double" } });
        }
        if (s.phase === "done" && !s.over) buttons.push({ label: "\uB2E4\uC74C \uD310", action: { type: "next" }, style: "primary" });
        return {
          over: s.over ? { winners: [] } : null,
          message: s.phase === "bet" ? "\uBCA0\uD305\uD558\uC138\uC694" : s.phase === "play" ? `{${s.turn}} \uCC28\uB840` : "\uACB0\uACFC \uD655\uC778",
          table: [{ label: "\uB51C\uB7EC" + (s.dealer.length && s.phase !== "play" ? ` \xB7 ${total(s.dealer).t}` : ""), cards: dealer }],
          seats: s.p.map((q, j) => ({ info: `\uCE69 ${q.chips}`, bet: q.bet || 0, cards: q.cards, tag: q.res || (q.cards.length ? String(total(q.cards).t) : "") })),
          turn: s.phase === "play" ? [s.turn] : [],
          hand: p.cards,
          handLabel: p.cards.length ? `\uB0B4 \uD569\uACC4 ${total(p.cards).t}` : "",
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
    var { RANKS, shuffle, deck52, pick, chance, log, nm } = require_common();
    var WINDOW = 8e3;
    var need = (s) => RANKS[s.rankIdx % 13];
    var others = (s) => s.p.map((_, i) => i).filter((i) => i !== s.last.by && !s.passed.includes(i));
    function sortHand(h) {
      h.sort((a, b) => RANKS.indexOf(a.r) - RANKS.indexOf(b.r));
    }
    function endWindow(s) {
      if (!s.p[s.last.by].length) {
        s.over = { winners: [s.last.by] };
        log(s, `{${s.last.by}} \uC2B9\uB9AC!`);
        return;
      }
      s.turn = (s.last.by + 1) % s.p.length;
      s.rankIdx++;
      s.phase = "play";
      s.deadline = 0;
    }
    module.exports = {
      key: "doubt",
      title: "\uB2E4\uC6B0\uD2B8",
      min: 2,
      max: 5,
      create(n) {
        const d = shuffle(deck52()), p = Array.from({ length: n }, () => []);
        d.forEach((c, i) => p[i % n].push(c));
        p.forEach(sortHand);
        return { p, pile: [], turn: 0, rankIdx: 0, phase: "play", passed: [], last: null, reveal: null, log: [], deadline: 0 };
      },
      actors(s) {
        return s.over ? [] : s.phase === "play" ? [s.turn] : others(s);
      },
      timer(s) {
        return !s.over && s.phase === "challenge" ? s.deadline : 0;
      },
      timeout(s) {
        if (s.phase === "challenge") endWindow(s);
      },
      act(s, i, a) {
        if (s.over) return "\uB05D\uB09C \uAC8C\uC784\uC774\uC5D0\uC694";
        if (a.type === "play") {
          if (s.phase !== "play" || s.turn !== i) return "\uB0B4 \uCC28\uB840\uAC00 \uC544\uB2C8\uC5D0\uC694";
          const ids = [...new Set(a.cards || [])];
          const cs = ids.map((id) => s.p[i].find((c) => c.id === id));
          if (!cs.length || cs.length > 4 || cs.some((c) => !c)) return "1~4\uC7A5\uC744 \uACE8\uB77C\uC8FC\uC138\uC694";
          s.p[i] = s.p[i].filter((c) => !ids.includes(c.id));
          s.pile.push(...cs);
          s.last = { by: i, cards: cs, rank: need(s) };
          s.reveal = null;
          s.phase = "challenge";
          s.passed = [];
          s.deadline = Date.now() + WINDOW;
          log(s, `{${i}} "${need(s)} ${cs.length}\uC7A5"`);
          return null;
        }
        if (s.phase !== "challenge" || i === s.last.by || s.passed.includes(i)) return "\uC9C0\uAE08\uC740 \uC548 \uB3FC\uC694";
        if (a.type === "pass") {
          s.passed.push(i);
          if (!others(s).length) endWindow(s);
          return null;
        }
        if (a.type !== "doubt") return "\uC54C \uC218 \uC5C6\uB294 \uD589\uB3D9";
        const lie = s.last.cards.some((c) => c.r !== s.last.rank);
        const loser = lie ? s.last.by : i;
        s.reveal = { cards: s.last.cards, lie, by: i };
        log(s, `{${i}} \uB2E4\uC6B0\uD2B8! ${s.last.cards.map(nm).join(" ")} \u2192 ${lie ? "\uAC70\uC9D3\uB9D0" : "\uC9C4\uC9DC"} \xB7 {${loser}} \uB354\uBBF8 ${s.pile.length}\uC7A5`);
        s.p[loser].push(...s.pile);
        sortHand(s.p[loser]);
        s.pile = [];
        endWindow(s);
        return null;
      },
      bot(s, i) {
        const h = s.p[i];
        if (s.phase === "challenge") {
          const mine = h.filter((c) => c.r === s.last.rank).length;
          const n = s.last.cards.length;
          const sure = mine + n > 4;
          const p = sure ? 1 : (n >= 3 ? 0.3 : 0.08) + mine * 0.07 + (s.p[s.last.by].length === 0 ? 0.6 : 0);
          return { type: chance(p) ? "doubt" : "pass" };
        }
        const real = h.filter((c) => c.r === need(s));
        const junk = h.filter((c) => c.r !== need(s));
        let cs = real.slice();
        if (!cs.length) cs = [pick(junk)];
        if (junk.length && cs.length < 4 && chance(real.length ? 0.15 : 0.25)) {
          const rest = junk.filter((c) => !cs.includes(c));
          if (rest.length) cs.push(pick(rest));
        }
        return { type: "play", cards: cs.map((c) => c.id) };
      },
      view(s, i) {
        const mine = !s.over && s.phase === "play" && s.turn === i;
        const chal = !s.over && s.phase === "challenge" && s.last.by !== i && !s.passed.includes(i);
        const table = [{ label: `\uB354\uBBF8 ${s.pile.length}\uC7A5`, cards: s.pile.length ? [{ back: 1 }] : [] }];
        if (s.reveal) table.push({ label: s.reveal.lie ? "\uAC70\uC9D3\uB9D0 \uC801\uBC1C!" : "\uC9C4\uC9DC\uC600\uC5B4\uC694", cards: s.reveal.cards });
        return {
          over: s.over || null,
          message: s.phase === "play" ? `{${s.turn}} \uCC28\uB840 \xB7 \uC120\uC5B8\uD560 \uC22B\uC790 ${need(s)}` : `{${s.last.by}}: "${s.last.rank} ${s.last.cards.length}\uC7A5" \uB0C8\uC5B4\uC694`,
          pileCount: s.pile.length,
          reveal: s.reveal ? { lie: s.reveal.lie, cards: s.reveal.cards } : null,
          table,
          turn: s.over ? [] : s.phase === "play" ? [s.turn] : [s.last.by],
          seats: s.p.map((h) => ({ info: `${h.length}\uC7A5` })),
          hand: s.p[i].map((c) => ({ ...c, playable: mine })),
          select: mine ? { max: 4, label: `"${need(s)}"(\uC73C)\uB85C \uB0B4\uAE30` } : null,
          buttons: chal ? [{ label: "\uB2E4\uC6B0\uD2B8!", action: { type: "doubt" }, style: "danger" }, { label: "\uBBFF\uAE30", action: { type: "pass" } }] : [],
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
    var { shuffle, pick, chance, log } = require_common();
    var COLORS = ["R", "Y", "G", "B"];
    var KN = { R: "\uBE68\uAC15", Y: "\uB178\uB791", G: "\uCD08\uB85D", B: "\uD30C\uB791" };
    var VN = { skip: "\uAC74\uB108\uB6F0\uAE30", rev: "\uBC29\uD5A5\uC804\uD658", d2: "+2", wild: "\uC0C9 \uBC14\uAFB8\uAE30", w4: "+4" };
    var label = (c) => `${c.c ? KN[c.c] + " " : ""}${VN[c.v] || c.v}`;
    function deck() {
      const d = [];
      let n = 0;
      const add = (c, v) => d.push({ id: "k" + n++, c, v });
      for (const c of COLORS) {
        add(c, "0");
        for (let k = 0; k < 2; k++) for (const v of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "rev", "d2"]) add(c, v);
      }
      for (let k = 0; k < 4; k++) {
        add("", "wild");
        add("", "w4");
      }
      return shuffle(d);
    }
    var top = (s) => s.pile[s.pile.length - 1];
    var ok = (s, h, c) => c.v === "w4" ? !h.some((x) => x.c === s.color) : c.v === "wild" || c.c === s.color || c.v === top(s).v;
    function take(s, i, n) {
      for (let k = 0; k < n; k++) {
        if (!s.deck.length) {
          const t = s.pile.pop();
          s.deck = shuffle(s.pile);
          s.pile = [t];
        }
        if (s.deck.length) s.p[i].push(s.deck.pop());
      }
    }
    var step = (s, k = 1) => ((s.turn + s.dir * k) % s.p.length + s.p.length) % s.p.length;
    function pass(s, k = 1) {
      s.turn = step(s, k);
      s.drawn = null;
    }
    module.exports = {
      key: "color",
      title: "\uCEEC\uB7EC \uCE74\uB4DC",
      min: 2,
      max: 5,
      create(n) {
        const d = deck(), p = Array.from({ length: n }, () => d.splice(0, 7));
        const k = d.findIndex((c) => c.c && /^\d$/.test(c.v));
        const first = d.splice(k, 1)[0];
        return { p, deck: d, pile: [first], color: first.c, turn: 0, dir: 1, drawn: null, catchable: -1, said: [], log: [], stall: 0 };
      },
      actors(s) {
        return s.over ? [] : [s.turn];
      },
      act(s, i, a) {
        if (s.over) return "\uB05D\uB09C \uAC8C\uC784\uC774\uC5D0\uC694";
        if (a.type === "call") {
          if (s.p[i].length > 2) return "\uC544\uC9C1\uC774\uC5D0\uC694";
          if (!s.said.includes(i)) {
            s.said.push(i);
            log(s, `{${i}} "\uB9C8\uC9C0\uB9C9 \uD55C \uC7A5!"`);
          }
          if (s.catchable === i) s.catchable = -1;
          return null;
        }
        if (a.type === "catch") {
          const t = s.catchable;
          if (t < 0 || t === i) return "\uC7A1\uC744 \uC0AC\uB78C\uC774 \uC5C6\uC5B4\uC694";
          take(s, t, 2);
          s.catchable = -1;
          log(s, `{${i}} \uC9C0\uC801! {${t}} 2\uC7A5`);
          return null;
        }
        if (s.turn !== i) return "\uB0B4 \uCC28\uB840\uAC00 \uC544\uB2C8\uC5D0\uC694";
        const h = s.p[i];
        s.catchable = -1;
        if (a.type === "draw") {
          if (s.drawn) return "\uC774\uBBF8 \uBF51\uC558\uC5B4\uC694";
          const before = h.length;
          take(s, i, 1);
          s.said = s.said.filter((x) => x !== i);
          log(s, `{${i}} 1\uC7A5 \uBF51\uC74C`);
          const c2 = h[h.length - 1];
          if (h.length > before && ok(s, h, c2)) s.drawn = c2.id;
          else pass(s);
          return null;
        }
        if (a.type === "pass") {
          if (!s.drawn) return "\uBA3C\uC800 \uBF51\uC544\uC8FC\uC138\uC694";
          pass(s);
          return null;
        }
        if (a.type !== "play") return "\uC54C \uC218 \uC5C6\uB294 \uD589\uB3D9";
        const c = h.find((x) => x.id === (a.cards || [])[0]);
        if (!c || s.drawn && c.id !== s.drawn || !ok(s, h, c)) return "\uB0BC \uC218 \uC5C6\uB294 \uCE74\uB4DC\uC608\uC694";
        if (!c.c && !COLORS.includes(a.choice)) return "\uC0C9\uC744 \uACE8\uB77C\uC8FC\uC138\uC694";
        h.splice(h.indexOf(c), 1);
        s.pile.push(c);
        s.color = c.c || a.choice;
        log(s, `{${i}} ${label(c)}${c.c ? "" : " \u2192 " + KN[s.color]}`);
        if (!h.length) {
          s.over = { winners: [i] };
          log(s, `{${i}} \uC2B9\uB9AC!`);
          return null;
        }
        if (h.length === 1 && !s.said.includes(i)) s.catchable = i;
        if (h.length > 1) s.said = s.said.filter((x) => x !== i);
        let k = 1;
        if (c.v === "skip") k = 2;
        if (c.v === "rev") {
          s.dir *= -1;
          if (s.p.length === 2) k = 2;
        }
        if (c.v === "d2" || c.v === "w4") {
          take(s, step(s), c.v === "d2" ? 2 : 4);
          s.said = s.said.filter((x) => x !== step(s));
          k = 2;
        }
        pass(s, k);
        return null;
      },
      bot(s, i) {
        const h = s.p[i];
        if (h.length === 2 && !s.said.includes(i) && chance(0.85) && h.some((c2) => ok(s, h, c2))) return { type: "call" };
        const can = h.filter((c2) => ok(s, h, c2) && (!s.drawn || c2.id === s.drawn));
        if (!can.length) return { type: s.drawn ? "pass" : "draw" };
        const colored = can.filter((c2) => c2.c);
        const c = pick(colored.length ? colored : can);
        const count = (k) => h.filter((x) => x.c === k && x !== c).length;
        return { type: "play", cards: [c.id], choice: COLORS.slice().sort((a, b) => count(b) - count(a))[0] };
      },
      view(s, i) {
        const h = s.p[i], mine = !s.over && s.turn === i;
        const buttons = [];
        if (mine) buttons.push(s.drawn ? { label: "\uB118\uAE30\uAE30", action: { type: "pass" } } : { label: "1\uC7A5 \uBF51\uAE30", action: { type: "draw" } });
        if (!s.over && h.length <= 2 && !s.said.includes(i)) buttons.push({ label: "\uB9C8\uC9C0\uB9C9 \uD55C \uC7A5!", action: { type: "call" }, style: "primary" });
        if (!s.over && s.catchable >= 0 && s.catchable !== i) buttons.push({ label: "\uC548 \uC678\uCCE4\uB2E4!", action: { type: "catch" }, style: "danger" });
        const choose = COLORS.map((c) => ({ label: KN[c], value: c }));
        return {
          over: s.over || null,
          message: `{${s.turn}} \uCC28\uB840 \xB7 \uC9C0\uAE08 \uC0C9 ${KN[s.color]} \xB7 ${s.dir > 0 ? "\u21BB" : "\u21BA"}`,
          pile: s.pile.slice(-7),
          pileCount: s.pile.length,
          deckCount: s.deck.length,
          table: [{ label: "\uB0B8 \uCE74\uB4DC", cards: [top(s)] }, { label: `\uB0A8\uC740 \uB354\uBBF8 ${s.deck.length}`, cards: [{ back: 1 }] }],
          accent: s.color,
          turn: s.over ? [] : [s.turn],
          seats: s.p.map((x, j) => ({ info: `${x.length}\uC7A5`, tag: s.said.includes(j) ? "\uD55C \uC7A5!" : "" })),
          hand: h.slice().sort((a, b) => (a.c || "Z").localeCompare(b.c || "Z") || a.v.localeCompare(b.v)).map((c) => ({ ...c, playable: mine && ok(s, h, c) && (!s.drawn || c.id === s.drawn), choose: c.c ? null : choose })),
          select: mine ? { max: 1, label: "\uB0B4\uAE30" } : null,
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
    var { SUITS, SYM, shuffle, deck52, pick, log, nm } = require_common();
    var LIMIT = 20;
    var top = (s) => s.pile[s.pile.length - 1];
    function power(c) {
      if (c.r === "JK") return c.s === "R" ? 7 : 5;
      if (c.r === "A") return c.s === "S" ? 5 : 3;
      return c.r === "2" ? 2 : 0;
    }
    function ok(s, c) {
      const t = top(s);
      const match = c.r === "JK" || c.s === s.suit || c.r === t.r;
      if (s.attack) return power(c) >= power(t) && power(c) > 0 && match;
      return match || t.r === "JK";
    }
    var alive = (s, i) => !s.out[i];
    function next(s, from, k = 1) {
      let j = from;
      while (k > 0) {
        j = (j + s.dir + s.p.length) % s.p.length;
        if (alive(s, j)) k--;
      }
      return j;
    }
    function take(s, i, n) {
      for (let k = 0; k < n; k++) {
        if (!s.deck.length) {
          const t = s.pile.pop();
          s.deck = shuffle(s.pile);
          s.pile = [t];
        }
        if (s.deck.length) s.p[i].push(s.deck.pop());
      }
    }
    function checkOut(s, i) {
      if (s.p[i].length < LIMIT) return;
      s.out[i] = true;
      s.deck.unshift(...s.p[i]);
      s.p[i] = [];
      log(s, `{${i}} \uD30C\uC0B0`);
      const left = s.p.map((_, j) => j).filter((j) => alive(s, j));
      if (left.length === 1) {
        s.over = { winners: left };
        log(s, `{${left[0]}} \uC2B9\uB9AC!`);
      }
    }
    module.exports = {
      key: "onecard",
      title: "\uC6D0\uCE74\uB4DC",
      min: 2,
      max: 5,
      LIMIT,
      create(n) {
        const d = shuffle([...deck52(), { id: "JKB", r: "JK", s: "B" }, { id: "JKR", r: "JK", s: "R" }]);
        const p = Array.from({ length: n }, () => d.splice(0, 7));
        const k = d.findIndex((c) => c.r !== "JK" && !["A", "2", "7", "J", "Q", "K"].includes(c.r));
        const first = d.splice(k, 1)[0];
        return { p, out: p.map(() => false), deck: d, pile: [first], suit: first.s, attack: 0, turn: 0, dir: 1, log: [] };
      },
      actors(s) {
        return s.over ? [] : [s.turn];
      },
      act(s, i, a) {
        if (s.over) return "\uB05D\uB09C \uAC8C\uC784\uC774\uC5D0\uC694";
        if (s.turn !== i) return "\uB0B4 \uCC28\uB840\uAC00 \uC544\uB2C8\uC5D0\uC694";
        const h = s.p[i];
        if (a.type === "draw") {
          const n = s.attack || 1;
          take(s, i, n);
          s.attack = 0;
          log(s, `{${i}} ${n}\uC7A5 \uBA39\uC74C`);
          s.turn = next(s, i);
          checkOut(s, i);
          return null;
        }
        if (a.type !== "play") return "\uC54C \uC218 \uC5C6\uB294 \uD589\uB3D9";
        const c = h.find((x) => x.id === (a.cards || [])[0]);
        if (!c || !ok(s, c)) return "\uB0BC \uC218 \uC5C6\uB294 \uCE74\uB4DC\uC608\uC694";
        if (c.r === "7" && !SUITS.includes(a.choice)) return "\uBB34\uB2AC\uB97C \uACE8\uB77C\uC8FC\uC138\uC694";
        h.splice(h.indexOf(c), 1);
        s.pile.push(c);
        s.suit = c.r === "7" ? a.choice : c.r === "JK" ? s.suit : c.s;
        s.attack += power(c);
        log(s, `{${i}} ${nm(c)}${c.r === "7" ? " \u2192 " + SYM[s.suit] : ""}${power(c) ? ` (\uACF5\uACA9 ${s.attack}\uC7A5)` : ""}`);
        if (!h.length) {
          s.over = { winners: [i] };
          log(s, `{${i}} \uC2B9\uB9AC!`);
          return null;
        }
        if (h.length === 1) log(s, `{${i}} \uC6D0\uCE74\uB4DC!`);
        if (c.r === "Q") s.dir *= -1;
        const living = s.out.filter((x) => !x).length;
        if (c.r === "K" || c.r === "Q" && living === 2) return null;
        s.turn = next(s, i, c.r === "J" ? 2 : 1);
        return null;
      },
      bot(s, i) {
        const h = s.p[i], can = h.filter((c2) => ok(s, c2));
        if (!can.length) return { type: "draw" };
        const plain = can.filter((c2) => !power(c2));
        const danger = s.p.some((x, j) => j !== i && alive(s, j) && x.length <= 2);
        const atk = can.filter((c2) => power(c2));
        const c = s.attack || danger && atk.length ? pick(atk) : pick(plain.length ? plain : can);
        const count = (k) => h.filter((x) => x.s === k && x !== c).length;
        return { type: "play", cards: [c.id], choice: SUITS.slice().sort((a, b) => count(b) - count(a))[0] };
      },
      view(s, i) {
        const mine = !s.over && s.turn === i;
        const choose = SUITS.map((x) => ({ label: SYM[x], value: x }));
        return {
          over: s.over || null,
          message: `{${s.turn}} \uCC28\uB840 \xB7 \uBB34\uB2AC ${SYM[s.suit]}${s.attack ? ` \xB7 ${s.attack}\uC7A5 \uACF5\uACA9 \uC911` : ""}`,
          pile: s.pile.slice(-7),
          pileCount: s.pile.length,
          deckCount: s.deck.length,
          table: [{ label: "\uB0B8 \uCE74\uB4DC", cards: [top(s)] }, { label: `\uB0A8\uC740 \uB354\uBBF8 ${s.deck.length}`, cards: [{ back: 1 }] }],
          turn: s.over ? [] : [s.turn],
          seats: s.p.map((x, j) => ({ info: s.out[j] ? "\uD30C\uC0B0" : `${x.length}\uC7A5`, tag: x.length === 1 ? "\uC6D0\uCE74\uB4DC!" : "" })),
          hand: s.p[i].slice().sort((a, b) => a.s.localeCompare(b.s) || a.r.localeCompare(b.r)).map((c) => ({ ...c, playable: mine && ok(s, c), choose: c.r === "7" ? choose : null })),
          select: mine ? { max: 1, label: "\uB0B4\uAE30" } : null,
          buttons: mine ? [{ label: s.attack ? `${s.attack}\uC7A5 \uBA39\uAE30` : "1\uC7A5 \uBF51\uAE30", action: { type: "draw" } }] : [],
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
    var { chance, rnd, log } = require_common();
    var poker2 = require_poker();
    var { best: best2 } = poker2;
    var { RV, START, HANDS_PER_LEVEL, BLINDS, alive, canAct, nextSeat, put, finish, legal, deck } = poker2.kit;
    function openScore(cs) {
      const cnt = {};
      for (const c of cs) cnt[RV[c.r]] = (cnt[RV[c.r]] || 0) + 1;
      const g = Object.keys(cnt).map(Number).sort((a, b) => cnt[b] - cnt[a] || b - a);
      let n = 0;
      for (let i = 0; i < 4; i++) n = n * 75 + (g[i] ? cnt[g[i]] * 15 + g[i] : 0);
      return n;
    }
    function deal(s) {
      for (const p of s.p) Object.assign(p, { out: p.chips <= 0, folded: false, bet: 0, total: 0, cards: [], acted: false, last: "", ready: false });
      const inGame = s.p.filter((p) => !p.out);
      if (inGame.length < 2) {
        s.over = true;
        return;
      }
      s.handNo++;
      const lv = Math.min(BLINDS.length - 1, Math.floor((s.handNo - 1) / HANDS_PER_LEVEL));
      s.ante = BLINDS[lv];
      s.bb = s.ante * 2;
      s.dealer = nextSeat(s, s.dealer, (p) => !p.out);
      s.deck = deck();
      s.result = null;
      s.street = 0;
      s.cur = 0;
      s.minRaise = s.bb;
      s.turn = -1;
      for (const p of inGame) {
        p.cards = [0, 1, 2, 3].map(() => ({ ...s.deck.pop(), up: false }));
        put(s, s.p.indexOf(p), s.ante);
        p.bet = 0;
      }
      log(s, `${s.handNo}\uBC88\uC9F8 \uD310 \xB7 \uAE30\uBCF8\uAE08 ${s.ante}`);
    }
    function firstSeat(s) {
      let top = -1, who = -1;
      s.p.forEach((p, i) => {
        if (!canAct(p)) return;
        const x = openScore(p.cards.filter((c) => c.up));
        if (x > top) {
          top = x;
          who = i;
        }
      });
      return who;
    }
    function openBetting(s) {
      for (const p of s.p) {
        p.bet = 0;
        p.acted = false;
        if (canAct(p)) p.last = "";
      }
      s.cur = 0;
      s.minRaise = s.bb;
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
      const need = (p) => canAct(p) && (!p.acted || p.bet < s.cur);
      const able = s.p.filter(canAct);
      const lonely = able.length === 1 && able[0].bet >= s.cur;
      const j = lonely ? -1 : nextSeat(s, s.turn, need);
      if (j >= 0) {
        s.turn = j;
        return;
      }
      nextStreet(s);
    }
    function equity(s, i, iters) {
      const me = s.p[i];
      const opps = s.p.filter((p, j) => j !== i && alive(p));
      const seen = new Set(me.cards.map((c) => c.id));
      for (const p of s.p) for (const c of p.cards) if (c.up) seen.add(c.id);
      const rest = deck().filter((c) => !seen.has(c.id));
      let w = 0;
      for (let t = 0; t < iters; t++) {
        let k = rest.length;
        const draw = () => {
          const j = rnd(k);
          k--;
          const c = rest[j];
          rest[j] = rest[k];
          rest[k] = c;
          return c;
        };
        const fill = (cs) => {
          const a = cs.slice();
          while (a.length < 7) a.push(draw());
          return best2(a, true).score;
        };
        const mine = fill(me.cards);
        let lose = false, tie = 0;
        for (const o of opps) {
          const x = fill(o.cards.filter((c) => c.up));
          if (x > mine) {
            lose = true;
            break;
          }
          if (x === mine) tie++;
        }
        if (!lose) w += 1 / (tie + 1);
      }
      return w / iters;
    }
    function keep(cs) {
      const v = cs.map((c) => RV[c.r]).sort((a, b) => a - b);
      const pairs = 3 - new Set(v).size;
      const suited = cs.every((c) => c.s === cs[0].s) ? 40 : new Set(cs.map((c) => c.s)).size === 2 ? 8 : 0;
      const run = pairs === 0 && v[2] - v[0] <= 4 ? 24 - (v[2] - v[0]) * 3 : 0;
      return pairs * 80 + suited + run + v.reduce((a, b) => a + b, 0) / 3;
    }
    module.exports = {
      key: "seven",
      title: "\uC138\uBE10 \uD3EC\uCEE4",
      min: 2,
      max: 5,
      openScore,
      create(n) {
        const s = { kr: true, board: [], p: Array.from({ length: n }, () => ({ chips: START })), dealer: -1, handNo: 0, log: [] };
        deal(s);
        return s;
      },
      actors(s) {
        if (s.result || s.over) return [];
        if (s.turn < 0) return s.p.map((p, i) => i).filter((i) => alive(s.p[i]) && !s.p[i].ready);
        return [s.turn];
      },
      act(s, i, a) {
        if (a.type === "next") {
          if (!s.result || s.over) return "\uC9C0\uAE08\uC740 \uC548 \uB3FC\uC694";
          deal(s);
          return null;
        }
        const p = s.p[i];
        if (a.type === "choose") {
          if (s.result || s.turn >= 0 || !alive(p) || p.ready) return "\uC9C0\uAE08\uC740 \uC548 \uB3FC\uC694";
          const d = p.cards.find((c) => c.id === a.discard), o = p.cards.find((c) => c.id === a.open);
          if (!d || !o || d === o) return "\uBC84\uB9B4 \uCE74\uB4DC\uC640 \uACF5\uAC1C\uD560 \uCE74\uB4DC\uB97C \uACE8\uB77C\uC8FC\uC138\uC694";
          p.cards = p.cards.filter((c) => c !== d && c !== o).concat({ ...o, up: true });
          p.ready = true;
          if (s.p.every((q) => !alive(q) || q.ready)) openBetting(s);
          return null;
        }
        if (s.result || s.turn !== i) return "\uB0B4 \uCC28\uB840\uAC00 \uC544\uB2C8\uC5D0\uC694";
        const L = legal(s, i);
        if (a.type === "fold") {
          p.folded = true;
          p.last = "\uB2E4\uC774";
        } else if (a.type === "call") {
          put(s, i, L.toCall);
          p.last = L.toCall ? p.chips ? "\uCF5C" : "\uC62C\uC778" : "\uCCB4\uD06C";
        } else if (a.type === "raise") {
          if (!L.canRaise) return "\uB808\uC774\uC988\uD560 \uC218 \uC5C6\uC5B4\uC694";
          const to = Math.floor(Number(a.amount));
          if (!(to >= L.min && to <= L.max && to > s.cur)) return "\uAE08\uC561\uC744 \uD655\uC778\uD574 \uC8FC\uC138\uC694";
          const size = to - s.cur, opened = s.cur > 0;
          put(s, i, to - p.bet);
          if (size >= s.minRaise) {
            s.minRaise = size;
            for (const q of s.p) q.acted = false;
          }
          s.cur = to;
          p.last = p.chips === 0 ? "\uC62C\uC778" : opened ? "\uB808\uC774\uC988" : "\uBCB3";
        } else return "\uC54C \uC218 \uC5C6\uB294 \uD589\uB3D9";
        p.acted = true;
        log(s, `{${i}} ${p.last}${a.type === "fold" || p.last === "\uCCB4\uD06C" ? "" : " " + p.bet}`);
        advance(s);
        return null;
      },
      bot(s, i) {
        const p = s.p[i];
        if (s.turn < 0) {
          let top = null;
          for (const d of p.cards) {
            const rest = p.cards.filter((c) => c !== d), x = keep(rest);
            if (!top || x > top.x) top = { x, d, rest };
          }
          const rank = (c) => (top.rest.filter((y) => y.r === c.r).length > 1 ? 100 : 0) + RV[c.r];
          const o = top.rest.slice().sort((a, b) => rank(a) - rank(b))[0];
          return { type: "choose", discard: top.d.id, open: o.id };
        }
        const L = legal(s, i);
        const opp = s.p.filter((q, j) => j !== i && alive(q)).length;
        const eq = equity(s, i, 80);
        const pot = s.p.reduce((a, q) => a + q.total, 0);
        const odds = L.toCall / (pot + L.toCall || 1);
        const strength = eq * (opp + 1);
        const raise = (f) => ({ type: "raise", amount: Math.max(L.min, Math.min(L.max, s.cur + Math.round(Math.max(s.bb, pot * f) / 5) * 5)) });
        const big = L.toCall > p.chips * 0.4;
        if (L.canRaise && (strength > 1.6 && eq > 0.4 && chance(0.6) || eq > 0.85) && (!big || eq > 0.65)) return raise(eq > 0.75 ? 0.5 : 0.25);
        if (L.canRaise && !L.toCall && chance(0.08)) return raise(0.25);
        if (!L.toCall) return { type: "call" };
        if (big && eq < 0.5) return { type: "fold" };
        if (eq >= odds + 0.03 || s.street === 0 && L.toCall <= s.bb) return { type: "call" };
        return chance(0.05) ? { type: "call" } : { type: "fold" };
      },
      view(s, i) {
        const res = s.result, me = s.p[i], mine = poker2.made(me.folded ? [] : me.cards, true);
        const L = !res && s.turn === i ? legal(s, i) : null;
        const show = (p, j) => j === i || res && res.showdown && alive(p);
        return {
          over: s.over ? { winners: s.p.map((p, j) => j).filter((j) => s.p[j].chips > 0) } : null,
          poker: {
            seven: true,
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
              cards: p.cards.map((c) => show(p, j) ? c : c.up && !(!res && s.turn < 0) ? c : { back: 1 }),
              hand: res && res.showdown && alive(p) ? best2(p.cards, true).name : ""
            }))
          },
          log: s.log
        };
      }
    };
  }
});

// src/edge.js
var import_poker = __toESM(require_poker());
var import_blackjack = __toESM(require_blackjack());
var import_doubt = __toESM(require_doubt());
var import_color = __toESM(require_color());
var import_onecard = __toESM(require_onecard());
var import_seven = __toESM(require_seven());
var sizeOf = (G, n) => Math.max(G.min, Math.min(G.max, Math.floor(Number(n)) || G.max));
var GAMES = { poker: import_poker.default, seven: import_seven.default, blackjack: import_blackjack.default, doubt: import_doubt.default, color: import_color.default, onecard: import_onecard.default };
var isPoker = (g) => g === "poker" || g === "seven";
var isChips = (g) => isPoker(g) || g === "blackjack";
var ROUNDS = { chips: [5, 10, 20, 0], games: [1, 3, 5, 10] };
var roundsOf = (g, n) => {
  const l = isChips(g) ? ROUNDS.chips : ROUNDS.games;
  return l.includes(n) ? n : isChips(g) ? 0 : 1;
};
var best = (a) => a.map((_, i) => i).filter((i) => a[i] === Math.max(...a));
function finished(d) {
  const s = d.state;
  if (!s) return false;
  const n = roundsOf(d.game, d.rounds);
  if (isPoker(d.game)) return !!s.over || !!n && !!s.result && s.handNo >= n;
  if (d.game === "blackjack") return !!s.over || !!n && s.phase === "done" && s.round >= n;
  return !!s.over && (d.played || 0) >= n;
}
function tally(d) {
  const s = d.state;
  if (!s || isChips(d.game) || !s.over || d.tallied) return;
  d.tallied = true;
  d.played = (d.played || 0) + 1;
  for (const i of s.over.winners) d.wins[i] = (d.wins[i] || 0) + 1;
}
var OFFLINE_MS = 15e3;
var AWAY_DELAY = 5e3;
var CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, OPTIONS" };
var rand = (n) => Math.floor(Math.random() * n);
function createHandler({ url, key, botDelay = 480 }) {
  const catchDelay = botDelay > 0 ? 2200 : -1;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  async function rpc(fn, args) {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args) });
    if (!res.ok) throw new Error(`${fn} ${res.status} ${await res.text()}`);
    const t = await res.text();
    return t ? JSON.parse(t) : null;
  }
  const notify = (code) => fetch(`${url}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers,
    body: JSON.stringify({ messages: [{ topic: `cardroom:${code}`, event: "u", payload: {} }] })
  }).catch(() => {
  });
  const online = (s, now) => !s.bot && now - s.seen < OFFLINE_MS;
  const guestsReady = (d, now) => d.seats.every((s, i) => s.bot || i === d.host || s.ready && online(s, now));
  function labels(d, me) {
    let ai = 0;
    return d.seats.map((s, i) => s.bot ? `AI${++ai}` : i === me ? "\uB098" : s.nick);
  }
  function roomMessage(code, d, me, now) {
    const G = GAMES[d.game], names = labels(d, me);
    const fill = (t) => String(t || "").replace(/\{(\d+)\}/g, (_, j) => names[+j] || "?").replace(/^나 차례/, "\uB0B4 \uCC28\uB840");
    let view = null;
    let series = null;
    if (d.state) {
      view = G.view(d.state, me);
      view.message = fill(view.message);
      view.log = view.log.slice(-12).map(fill);
      const total = roundsOf(d.game, d.rounds), end = finished(d), chips = isChips(d.game);
      const score = chips ? d.state.p.map((p) => p.chips) : d.seats.map((_, i) => d.wins?.[i] || 0);
      series = { total, no: chips ? d.state.handNo || d.state.round : Math.min(total, (d.played || 0) + (d.state.over ? 0 : 1)), end, score: chips ? null : score };
      if (end && (total > 1 || chips)) view.over = { winners: best(score), final: true };
      if (end) view.buttons = [];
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
    const s = d.state;
    if (!s) return;
    const k = isPoker(d.game) ? s.result ? `p${s.handNo}` : null : d.game === "blackjack" ? s.phase === "done" ? `b${s.round}` : null : s.over ? "end" : null;
    if (!k || d.recKey === k) return;
    d.recKey = k;
    const w = [], l = [];
    d.seats.forEach((seat, i) => {
      if (seat.bot) return;
      if (isPoker(d.game)) {
        if (s.p[i].total > 0) (s.result.winners.some((x) => x.i === i) ? w : l).push(seat.uid);
      } else if (d.game === "blackjack") {
        const r = s.p[i].res;
        if (/^(승리|블랙잭)/.test(r)) w.push(seat.uid);
        else if (/^(패배|버스트)/.test(r)) l.push(seat.uid);
      } else (s.over.winners.includes(i) ? w : l).push(seat.uid);
    });
    if (w.length + l.length) out.push({ p_game: isPoker(d.game) ? "poker" : d.game, p_winners: w, p_losers: l });
  }
  function removeSeat(d, i) {
    d.seats.splice(i, 1);
    if (d.host >= i && d.host > 0) d.host--;
    if (d.seats[d.host]?.bot) d.host = Math.max(0, d.seats.findIndex((s) => !s.bot));
    d.botAt = null;
  }
  function leave(d, i, out) {
    const s = d.state, seat = d.seats[i];
    if (!s) return removeSeat(d, i);
    const playing = isPoker(d.game) ? !s.result && !s.over && s.p[i].total > 0 : d.game === "blackjack" ? s.phase === "play" && s.p[i].bet > 0 : !s.over;
    if (playing) out.push({ p_game: isPoker(d.game) ? "poker" : d.game, p_winners: [], p_losers: [seat.uid] });
    d.seats[i] = { bot: true };
    if (d.host === i) d.host = Math.max(0, d.seats.findIndex((x) => !x.bot));
  }
  const watching = (d) => isPoker(d.game) && !d.seats.some((x, i) => !x.bot && !d.state.p[i].folded && !d.state.p[i].out && d.state.p[i].chips > 0);
  const pump = (d, now) => {
    let hit = false;
    for (let k = 0; k < 3 && tick(d, now); k++) hit = true;
    return hit;
  };
  function tick(d, now) {
    const G = GAMES[d.game], s = d.state;
    if (!s || finished(d)) return false;
    const dl = G.timer ? G.timer(s) : 0;
    if (dl && dl <= now) {
      G.timeout(s);
      d.botAt = null;
      return true;
    }
    if (s.catchable >= 0 && d.catchAt && d.catchAt <= now) {
      d.catchAt = null;
      const b = d.seats.findIndex((x, i2) => x.bot && i2 !== s.catchable);
      if (b >= 0 && !G.act(s, b, { type: "catch" })) return true;
    }
    if (d.game === "seven" && s.turn < 0 || d.game === "blackjack" && s.phase === "bet") {
      const bots = G.actors(s).filter((i2) => d.seats[i2].bot);
      if (bots.length) {
        for (const i2 of bots) {
          const err2 = G.act(s, i2, G.bot(s, i2));
          if (err2) console.error("bot", d.game, err2);
        }
        d.botAt = null;
        return true;
      }
    }
    const actors = G.actors(s).filter((i2) => d.seats[i2].bot || !online(d.seats[i2], now));
    if (!actors.length) {
      if (d.botAt) {
        d.botAt = null;
        return true;
      }
      return false;
    }
    if (!d.botAt || !actors.includes(d.botFor)) {
      d.botFor = actors[rand(actors.length)];
      d.botAt = now + Math.round(d.seats[d.botFor].bot ? botDelay * (0.7 + Math.random() * 0.6) * (watching(d) ? 0.45 : 1) : AWAY_DELAY);
      return true;
    }
    if (d.botAt > now) return false;
    const i = d.botFor;
    d.botAt = null;
    const err = G.act(s, i, G.bot(s, i));
    if (err) console.error("bot", d.game, err);
    if (s.catchable >= 0 && Math.random() < 0.6) d.catchAt = now + catchDelay;
    return true;
  }
  function waitFor(d, now) {
    if (!d.state) return 3e3;
    const G = GAMES[d.game];
    const times = [d.botAt, G.timer ? G.timer(d.state) : 0, d.state.catchable >= 0 ? d.catchAt : 0].filter(Boolean);
    return times.length ? Math.max(60, Math.min(4e3, Math.min(...times) - now + 30)) : 4e3;
  }
  async function withRoom(code, fn) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const row = await rpc("cardroom_room_get", { p_code: code });
      if (!row) return { msgs: [{ t: "gone", text: "\uC5C6\uB294 \uBC29\uC774\uC5D0\uC694. \uCF54\uB4DC\uB97C \uD655\uC778\uD574 \uC8FC\uC138\uC694" }] };
      const d = row.data, out = [], before = JSON.stringify(d);
      const res = fn(d, out) || {};
      collect(d, out);
      const changed = JSON.stringify(d) !== before;
      if (changed) {
        const empty = !d.seats.some((s) => !s.bot);
        if (!await rpc("cardroom_room_save", { p_code: code, p_data: empty ? null : d, p_version: row.version })) continue;
        if (res.quiet !== true) {
          const p = notify(code);
          if (globalThis.EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(p);
          else await p;
        }
      }
      for (const r of out) await rpc("cardroom_record", r).catch((e) => console.error(e.message));
      return res;
    }
    return { msgs: [{ t: "error", text: "\uC7A0\uC2DC \uD6C4 \uB2E4\uC2DC \uB20C\uB7EC\uC8FC\uC138\uC694" }] };
  }
  const fail = (text) => ({ msgs: [{ t: "error", text }] });
  async function run(user, m) {
    const uid = user.id;
    const code = String(m.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
    if (m.t === "auth") return { msgs: [{ t: "authed", nick: user.nickname, room: await rpc("cardroom_room_find", { p_user: uid }) }] };
    const leaveOld = async (keep) => {
      const old = await rpc("cardroom_room_find", { p_user: uid });
      if (old && old !== keep) await withRoom(old, (d, out) => {
        const i = d.seats.findIndex((s) => s.uid === uid);
        if (i >= 0) leave(d, i, out);
      });
    };
    if (m.t === "create") {
      if (!Object.hasOwn(GAMES, m.game)) return fail("\uC54C \uC218 \uC5C6\uB294 \uAC8C\uC784");
      await leaveOld();
      for (let k = 0; k < 5; k++) {
        const c = Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[rand(32)]).join("");
        const now = Date.now();
        const d = { game: m.game, size: sizeOf(GAMES[m.game], m.size), rounds: roundsOf(m.game, m.rounds), host: 0, state: null, seats: [{ uid, nick: user.nickname, ready: false, seen: now }] };
        if (await rpc("cardroom_room_save", { p_code: c, p_data: d, p_version: 0 })) return { msgs: [{ t: "joined", code: c }, roomMessage(c, d, 0, now)], wait: 3e3 };
      }
      return fail("\uBC29\uC744 \uB9CC\uB4E4\uC9C0 \uBABB\uD588\uC5B4\uC694");
    }
    if (!code) return fail("\uBC29 \uCF54\uB4DC\uB97C \uC785\uB825\uD574 \uC8FC\uC138\uC694");
    if (m.t === "join") await leaveOld(code);
    return withRoom(code, (d, out) => {
      const G = GAMES[d.game], now = Date.now();
      let i = d.seats.findIndex((s) => s.uid === uid);
      if (m.t === "join" && i < 0) {
        if (d.state) return fail("\uC774\uBBF8 \uC2DC\uC791\uD55C \uBC29\uC774\uC5D0\uC694");
        if (d.seats.length >= sizeOf(G, d.size)) return fail("\uBC29\uC774 \uAF49 \uCC3C\uC5B4\uC694");
        i = d.seats.push({ uid, nick: user.nickname, ready: false, seen: now }) - 1;
      }
      if (i < 0) return { msgs: [{ t: "gone", text: "\uBC29\uC5D0\uC11C \uB098\uAC14\uC5B4\uC694" }] };
      const seat = d.seats[i], host = i === d.host;
      if (now - seat.seen > 5e3) seat.seen = now;
      if (!host && !online(d.seats[d.host], now)) d.host = i;
      let error = null, quiet = false;
      if (m.t === "tick") quiet = !pump(d, now);
      else if (m.t === "join") seat.seen = now;
      else if (m.t === "addBot") {
        if (host && !d.state && d.seats.length < sizeOf(G, d.size)) d.seats.push({ bot: true });
      } else if (m.t === "size") {
        if (host && !d.state) {
          d.size = sizeOf(G, m.size);
          while (d.seats.length > d.size && d.seats.at(-1).bot) d.seats.pop();
          d.size = Math.max(d.size, d.seats.length);
        }
      } else if (m.t === "rounds") {
        if (host && !d.state) d.rounds = roundsOf(d.game, m.rounds);
      } else if (m.t === "ready") {
        if (!host && (!d.state || finished(d))) seat.ready = !!m.on;
      } else if (m.t === "nextGame") {
        if (d.state?.over && !isChips(d.game) && !finished(d)) {
          d.state = G.create(d.seats.length);
          d.recKey = d.botAt = d.catchAt = null;
          d.tallied = false;
          pump(d, now);
        }
      } else if (m.t === "kick") {
        if (host && !d.state && d.seats[m.seat] && m.seat !== i) removeSeat(d, m.seat);
      } else if (m.t === "start") {
        if (host && (!d.state || finished(d))) {
          if (d.seats.length < (d.state ? G.min : sizeOf(G, d.size))) error = `${sizeOf(G, d.size)}\uBA85\uC774 \uBAA8\uC5EC\uC57C \uD574\uC694. AI\uB97C \uCD94\uAC00\uD558\uAC70\uB098 \uC778\uC6D0\uC744 \uC904\uC5EC\uC8FC\uC138\uC694`;
          else if (!guestsReady(d, now)) error = "\uBAA8\uB450 \uC900\uBE44\uC644\uB8CC\uB97C \uB20C\uB7EC\uC57C \uC2DC\uC791\uD560 \uC218 \uC788\uC5B4\uC694";
          else {
            d.state = G.create(d.seats.length);
            d.recKey = d.botAt = d.catchAt = null;
            d.played = 0;
            d.wins = [];
            d.tallied = false;
            for (const s of d.seats) if (!s.bot) s.ready = false;
            pump(d, now);
          }
        }
      } else if (m.t === "lobby") {
        if (host) {
          d.state = null;
          d.botAt = null;
          for (const s of d.seats) if (!s.bot) s.ready = false;
        }
      } else if (m.t === "action") {
        if (d.state && m.a && typeof m.a === "object" && !(m.a.type === "next" && finished(d))) {
          error = G.act(d.state, i, m.a);
          if (!error) {
            if (d.state.catchable >= 0 && Math.random() < 0.6) d.catchAt = now + catchDelay;
            pump(d, now);
          }
        }
      } else if (m.t === "leave") {
        leave(d, i, out);
        return { msgs: [{ t: "gone" }] };
      } else return fail("\uC54C \uC218 \uC5C6\uB294 \uC694\uCCAD");
      tally(d);
      const msgs = [];
      if (m.t === "join") msgs.push({ t: "joined", code });
      if (error) msgs.push({ t: "error", text: error });
      const j = d.seats.findIndex((s) => s.uid === uid);
      msgs.push(roomMessage(code, d, j, now));
      return { msgs, wait: waitFor(d, now), quiet };
    });
  }
  return async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
    try {
      const body = await req.text();
      if (body.length > 4096) return reply({ msgs: [] }, 413);
      const m = JSON.parse(body);
      const user = await rpc("cardroom_me", { p_token: String(m.token || "") });
      if (!user) return reply({ msgs: [{ t: "authfail", text: "\uB2E4\uB978 \uAE30\uAE30\uC5D0\uC11C \uB85C\uADF8\uC778\uD588\uAC70\uB098 \uB85C\uADF8\uC778\uC774 \uB9CC\uB8CC\uB410\uC5B4\uC694" }] });
      const { msgs, wait } = await run(user, m);
      return reply({ msgs, wait });
    } catch (e) {
      console.error(e);
      return reply({ msgs: [{ t: "error", text: "\uC11C\uBC84 \uCC98\uB9AC \uC911 \uC624\uB958\uAC00 \uB0AC\uC5B4\uC694" }] }, 500);
    }
  };
}

// src/main.js
Deno.serve(createHandler({ url: Deno.env.get("SUPABASE_URL"), key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") }));
