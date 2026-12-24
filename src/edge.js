// CardRoom 게임 서버 (Supabase Edge Function). `npm run build` 로 한 파일로 묶습니다.
// 상태는 cardroom_rooms 에 저장하고, AI 차례·제한시간은 접속 중인 화면이 보내는 요청 때 처리합니다.
import poker from '../games/poker.js';
import blackjack from '../games/blackjack.js';
import doubt from '../games/doubt.js';
import color from '../games/color.js';
import onecard from '../games/onecard.js';
import seven from '../games/seven.js';
const sizeOf = (G, n) => Math.max(G.min, Math.min(G.max, Math.floor(Number(n)) || G.max));
const GAMES = { poker, seven, blackjack, doubt, color, onecard };
const isPoker = g => g === 'poker' || g === 'seven'; // 전적은 '포커'로 합산

// 판 수: 칩 게임(포커·블랙잭)은 정한 판까지 치고 칩이 가장 많은 사람, 나머지는 이긴 판이 가장 많은 사람이 우승. 0 = 무제한
const isChips = g => isPoker(g) || g === 'blackjack';
const ROUNDS = { chips: [5, 10, 20, 0], games: [1, 3, 5, 10] };
const roundsOf = (g, n) => { const l = isChips(g) ? ROUNDS.chips : ROUNDS.games; return l.includes(n) ? n : isChips(g) ? 0 : 1; };
const best = a => a.map((_, i) => i).filter(i => a[i] === Math.max(...a));
function finished(d) {
  const s = d.state; if (!s) return false;
  const n = roundsOf(d.game, d.rounds);
  if (isPoker(d.game)) return !!s.over || (!!n && !!s.result && s.handNo >= n);
  if (d.game === 'blackjack') return !!s.over || (!!n && s.phase === 'done' && s.round >= n);
  return !!s.over && (d.played || 0) >= n;
}
// 끝난 게임을 승수에 한 번만 반영
function tally(d) {
  const s = d.state;
  if (!s || isChips(d.game) || !s.over || d.tallied) return;
  d.tallied = true; d.played = (d.played || 0) + 1;
  for (const i of s.over.winners) d.wins[i] = (d.wins[i] || 0) + 1;
}

const OFFLINE_MS = 15000, AWAY_DELAY = 5000;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const rand = n => Math.floor(Math.random() * n);

export function createHandler({ url, key, botDelay = 480 }) {
  const catchDelay = botDelay > 0 ? 2200 : -1; // 사람이 외칠 시간은 남겨둠
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  async function rpc(fn, args) {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) });
    if (!res.ok) throw new Error(`${fn} ${res.status} ${await res.text()}`);
    const t = await res.text();
    return t ? JSON.parse(t) : null;
  }
  // 같은 방 사람들에게 "바뀌었다"는 신호만 보냄 (카드 정보는 담지 않음)
  const notify = code => fetch(`${url}/realtime/v1/api/broadcast`, {
    method: 'POST', headers, body: JSON.stringify({ messages: [{ topic: `cardroom:${code}`, event: 'u', payload: {} }] }),
  }).catch(() => {});

  const online = (s, now) => !s.bot && now - s.seen < OFFLINE_MS;
  const guestsReady = (d, now) => d.seats.every((s, i) => s.bot || i === d.host || (s.ready && online(s, now)));
  function labels(d, me) { let ai = 0; return d.seats.map((s, i) => s.bot ? `AI${++ai}` : i === me ? '나' : s.nick); }
  function roomMessage(code, d, me, now) {
    const G = GAMES[d.game], names = labels(d, me);
    const fill = t => String(t || '').replace(/\{(\d+)\}/g, (_, j) => names[+j] || '?').replace(/^나 차례/, '내 차례');
    let view = null;
    let series = null;
    if (d.state) {
      view = G.view(d.state, me); view.message = fill(view.message); view.log = view.log.slice(-12).map(fill);
      const total = roundsOf(d.game, d.rounds), end = finished(d), chips = isChips(d.game);
      const score = chips ? d.state.p.map(p => p.chips) : d.seats.map((_, i) => d.wins?.[i] || 0);
      series = { total, no: chips ? (d.state.handNo || d.state.round) : Math.min(total, (d.played || 0) + (d.state.over ? 0 : 1)), end, score: chips ? null : score, hist: end ? d.hist : undefined, won: end ? d.total : undefined, chips: end && chips ? d.state.p.map(p => p.chips) : undefined };
      // 마지막 판까지 끝나면 최종 결과, 아니면 다음 판으로
      if (end && (total > 1 || chips)) view.over = { winners: best(score), final: true };
      if (end) view.buttons = [];
    }
    return {
      t: 'room', code, game: d.game, title: G.title, min: G.min, max: G.max, size: sizeOf(G, d.size), rounds: roundsOf(d.game, d.rounds), series, me, host: d.host, started: !!d.state, now,
      players: d.seats.map((s, j) => ({ name: names[j], bot: !!s.bot, online: !!s.bot || online(s, now), ready: !!s.bot || !!s.ready })),
      allReady: guestsReady(d, now), view,
    };
  }

  // 전적: 포커는 칩을 건 판마다, 블랙잭은 라운드마다(무승부 제외), 나머지는 게임마다
  function collect(d, out) {
    const s = d.state; if (!s) return;
    const k = isPoker(d.game) ? (s.result ? `p${s.handNo}` : null) : d.game === 'blackjack' ? (s.phase === 'done' ? `b${s.round}` : null) : (s.over ? 'end' : null);
    if (!k || d.recKey === k) return;
    d.recKey = k;
    // 최종 점수 정리에 쓰는 판별 기록
    const won = isPoker(d.game) ? s.result.winners.map(x => x.i) : d.game === 'blackjack' ? s.p.map((p, i) => i).filter(i => /^(승리|블랙잭)/.test(s.p[i].res)) : s.over.winners;
    d.hist = [...(d.hist || []), { n: s.handNo || s.round || d.played, w: won }].slice(-60);
    d.total = d.seats.map((_, i) => (d.total?.[i] || 0) + (won.includes(i) ? 1 : 0));
    const w = [], l = [];
    d.seats.forEach((seat, i) => {
      if (seat.bot) return;
      if (isPoker(d.game)) { if (s.p[i].total > 0) (s.result.winners.some(x => x.i === i) ? w : l).push(seat.uid); }
      else if (d.game === 'blackjack') { const r = s.p[i].res; if (/^(승리|블랙잭)/.test(r)) w.push(seat.uid); else if (/^(패배|버스트)/.test(r)) l.push(seat.uid); }
      else (s.over.winners.includes(i) ? w : l).push(seat.uid);
    });
    if (w.length + l.length) out.push({ p_game: isPoker(d.game) ? 'poker' : d.game, p_winners: w, p_losers: l });
  }
  function removeSeat(d, i) {
    d.seats.splice(i, 1);
    if (d.host >= i && d.host > 0) d.host--;
    if (d.seats[d.host]?.bot) d.host = Math.max(0, d.seats.findIndex(s => !s.bot));
    d.botAt = null;
  }
  function leave(d, i, out) {
    const s = d.state, seat = d.seats[i];
    if (!s) return removeSeat(d, i);
    const playing = isPoker(d.game) ? !s.result && !s.over && s.p[i].total > 0 : d.game === 'blackjack' ? s.phase === 'play' && s.p[i].bet > 0 : !s.over;
    if (playing) out.push({ p_game: isPoker(d.game) ? 'poker' : d.game, p_winners: [], p_losers: [seat.uid] });
    d.seats[i] = { bot: true };
    if (d.host === i) d.host = Math.max(0, d.seats.findIndex(x => !x.bot));
  }

  // 사람이 모두 죽은 포커 판은 더 빨리 넘김
  const watching = d => isPoker(d.game) && !d.seats.some((x, i) => !x.bot && !d.state.p[i].folded && !d.state.p[i].out && d.state.p[i].chips > 0);
  // 일을 처리한 뒤 다음 AI 차례까지 바로 예약 (예약이 빠지면 다음 요청까지 멈춰 보임)
  const pump = (d, now) => { let hit = false; for (let k = 0; k < 3 && tick(d, now); k++) hit = true; return hit; };

  // 시간이 된 일 하나를 처리. 바뀌었으면 true
  function tick(d, now) {
    const G = GAMES[d.game], s = d.state;
    if (!s || finished(d)) return false;
    const dl = G.timer ? G.timer(s) : 0;
    if (dl && dl <= now) { G.timeout(s); d.botAt = null; return true; }
    if (s.catchable >= 0 && d.catchAt && d.catchAt <= now) {
      d.catchAt = null;
      const b = d.seats.findIndex((x, i) => x.bot && i !== s.catchable);
      if (b >= 0 && !G.act(s, b, { type: 'catch' })) return true;
    }
    // 동시에 고르는 단계(세븐 카드 고르기, 블랙잭 베팅)는 AI가 한꺼번에 처리
    if ((d.game === 'seven' && s.turn < 0) || (d.game === 'blackjack' && s.phase === 'bet')) {
      const bots = G.actors(s).filter(i => d.seats[i].bot);
      if (bots.length) { for (const i of bots) { const err = G.act(s, i, G.bot(s, i)); if (err) console.error('bot', d.game, err); } d.botAt = null; return true; }
    }
    const actors = G.actors(s).filter(i => d.seats[i].bot || !online(d.seats[i], now));
    if (!actors.length) { if (d.botAt) { d.botAt = null; return true; } return false; }
    if (!d.botAt || !actors.includes(d.botFor)) {
      d.botFor = actors[rand(actors.length)];
      d.botAt = now + Math.round(d.seats[d.botFor].bot ? botDelay * (0.7 + Math.random() * 0.6) * (watching(d) ? 0.45 : 1) : AWAY_DELAY);
      return true;
    }
    if (d.botAt > now) return false;
    const i = d.botFor;
    d.botAt = null;
    const err = G.act(s, i, G.bot(s, i));
    if (err) console.error('bot', d.game, err);
    if (s.catchable >= 0 && Math.random() < 0.6) d.catchAt = now + catchDelay;
    return true;
  }
  function waitFor(d, now) {
    if (!d.state) return 3000;
    const G = GAMES[d.game];
    const times = [d.botAt, G.timer ? G.timer(d.state) : 0, d.state.catchable >= 0 ? d.catchAt : 0].filter(Boolean);
    return times.length ? Math.max(60, Math.min(4000, Math.min(...times) - now + 30)) : 4000;
  }

  // 방 하나를 읽고-바꾸고-저장. 동시에 온 요청과 겹치면 다시 시도
  async function withRoom(code, fn) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const row = await rpc('cardroom_room_get', { p_code: code });
      if (!row) return { msgs: [{ t: 'gone', text: '없는 방이에요. 코드를 확인해 주세요' }] };
      const d = row.data, out = [], before = JSON.stringify(d);
      const res = fn(d, out) || {};
      collect(d, out);
      const changed = JSON.stringify(d) !== before;
      if (changed) {
        const empty = !d.seats.some(s => !s.bot);
        if (!await rpc('cardroom_room_save', { p_code: code, p_data: empty ? null : d, p_version: row.version })) continue;
        if (res.quiet !== true) { const p = notify(code); if (globalThis.EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(p); else await p; }
      }
      for (const r of out) await rpc('cardroom_record', r).catch(e => console.error(e.message));
      return res;
    }
    return { msgs: [{ t: 'error', text: '잠시 후 다시 눌러주세요' }] };
  }

  const fail = text => ({ msgs: [{ t: 'error', text }] });
  async function run(user, m) {
    const uid = user.id;
    const code = String(m.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    if (m.t === 'auth') return { msgs: [{ t: 'authed', nick: user.nickname, room: await rpc('cardroom_room_find', { p_user: uid }) }] };

    const leaveOld = async keep => {
      const old = await rpc('cardroom_room_find', { p_user: uid });
      if (old && old !== keep) await withRoom(old, (d, out) => { const i = d.seats.findIndex(s => s.uid === uid); if (i >= 0) leave(d, i, out); });
    };
    if (m.t === 'create') {
      if (!Object.hasOwn(GAMES, m.game)) return fail('알 수 없는 게임');
      await leaveOld();
      for (let k = 0; k < 5; k++) {
        const c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[rand(32)]).join('');
        const now = Date.now();
        const d = { game: m.game, size: sizeOf(GAMES[m.game], m.size), rounds: roundsOf(m.game, m.rounds), host: 0, state: null, seats: [{ uid, nick: user.nickname, ready: false, seen: now }] };
        if (await rpc('cardroom_room_save', { p_code: c, p_data: d, p_version: 0 })) return { msgs: [{ t: 'joined', code: c }, roomMessage(c, d, 0, now)], wait: 3000 };
      }
      return fail('방을 만들지 못했어요');
    }
    if (!code) return fail('방 코드를 입력해 주세요');
    if (m.t === 'join') await leaveOld(code);

    return withRoom(code, (d, out) => {
      const G = GAMES[d.game], now = Date.now();
      let i = d.seats.findIndex(s => s.uid === uid);
      if (m.t === 'join' && i < 0) {
        if (d.state) return fail('이미 시작한 방이에요');
        if (d.seats.length >= sizeOf(G, d.size)) return fail('방이 꽉 찼어요');
        i = d.seats.push({ uid, nick: user.nickname, ready: false, seen: now }) - 1;
      }
      if (i < 0) return { msgs: [{ t: 'gone', text: '방에서 나갔어요' }] };
      const seat = d.seats[i], host = i === d.host;
      if (now - seat.seen > 5000) seat.seen = now;
      // 방장이 오래 끊기면 다음 사람에게 넘김
      if (!host && !online(d.seats[d.host], now)) d.host = i;
      let error = null, quiet = false;
      if (m.t === 'tick') quiet = !pump(d, now);
      else if (m.t === 'join') seat.seen = now;
      else if (m.t === 'addBot') { if (host && !d.state && d.seats.length < sizeOf(G, d.size)) d.seats.push({ bot: true }); }
      else if (m.t === 'size') {
        if (host && !d.state) {
          d.size = sizeOf(G, m.size);
          while (d.seats.length > d.size && d.seats.at(-1).bot) d.seats.pop(); // 줄일 때는 뒤의 AI부터 뺌
          d.size = Math.max(d.size, d.seats.length);
        }
      }
      else if (m.t === 'rounds') { if (host && !d.state) d.rounds = roundsOf(d.game, m.rounds); }
      else if (m.t === 'ready') { if (!host && (!d.state || finished(d))) seat.ready = !!m.on; }
      else if (m.t === 'nextGame') {
        // 여러 판 승부 중간: 준비 절차 없이 누구나 다음 판으로
        if (d.state?.over && !isChips(d.game) && !finished(d)) { d.state = G.create(d.seats.length); d.recKey = d.botAt = d.catchAt = null; d.tallied = false; pump(d, now); }
      }
      else if (m.t === 'kick') { if (host && !d.state && d.seats[m.seat] && m.seat !== i) removeSeat(d, m.seat); }
      else if (m.t === 'start') {
        if (host && (!d.state || finished(d))) {
          if (d.seats.length < (d.state ? G.min : sizeOf(G, d.size))) error = `${sizeOf(G, d.size)}명이 모여야 해요. AI를 추가하거나 인원을 줄여주세요`;
          else if (!guestsReady(d, now)) error = '모두 준비완료를 눌러야 시작할 수 있어요';
          else { d.state = G.create(d.seats.length); d.recKey = d.botAt = d.catchAt = null; d.played = 0; d.wins = []; d.hist = []; d.total = []; d.tallied = false; for (const s of d.seats) if (!s.bot) s.ready = false; pump(d, now); }
        }
      } else if (m.t === 'lobby') { if (host) { d.state = null; d.botAt = null; for (const s of d.seats) if (!s.bot) s.ready = false; } }
      else if (m.t === 'action') {
        if (d.state && m.a && typeof m.a === 'object' && !(m.a.type === 'next' && finished(d))) {
          error = G.act(d.state, i, m.a);
          if (!error) { if (d.state.catchable >= 0 && Math.random() < 0.6) d.catchAt = now + catchDelay; pump(d, now); }
        }
      } else if (m.t === 'leave') { leave(d, i, out); return { msgs: [{ t: 'gone' }] }; }
      else return fail('알 수 없는 요청');
      tally(d); collect(d, out); // 점수 기록까지 반영한 뒤에 화면에 보냄
      const msgs = [];
      if (m.t === 'join') msgs.push({ t: 'joined', code });
      if (error) msgs.push({ t: 'error', text: error });
      const j = d.seats.findIndex(s => s.uid === uid);
      msgs.push(roomMessage(code, d, j, now));
      return { msgs, wait: waitFor(d, now), quiet };
    });
  }

  return async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
    const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
    try {
      const body = await req.text();
      if (body.length > 4096) return reply({ msgs: [] }, 413);
      const m = JSON.parse(body);
      const user = await rpc('cardroom_me', { p_token: String(m.token || '') });
      if (!user) return reply({ msgs: [{ t: 'authfail', text: '로그인이 만료됐어요. 다시 로그인해 주세요' }] });
      const { msgs, wait } = await run(user, m);
      return reply({ msgs, wait });
    } catch (e) {
      console.error(e);
      return reply({ msgs: [{ t: 'error', text: '서버 처리 중 오류가 났어요' }] }, 500);
    }
  };
}
