'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const GAMES = {};
for (const k of ['poker', 'blackjack', 'doubt', 'color', 'onecard']) GAMES[k] = require('./games/' + k);

const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
// 리프트 허브 Supabase (publishable key는 공개용)
const SB_URL = process.env.SUPABASE_URL || 'https://lrrpkjpnbvvsstvtclfe.supabase.co';
const SB_KEY = process.env.SUPABASE_KEY || 'sb_publishable_B-I2zH75mQl1tDX-nQwXSA_q7FgmR6Q';
const SECRET = process.env.CARDROOM_SECRET || '';
async function rpc(fn, args) {
  const res = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST', headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args), signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${fn} ${res.status}`);
  return res.json();
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/config.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ url: SB_URL, key: SB_KEY })); }
  const name = url === '/' ? 'index.html' : path.basename(url);
  fs.readFile(path.join(PUB, name), (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': (TYPES[path.extname(name)] || 'application/octet-stream') + (name.endsWith('.png') ? '' : '; charset=utf-8'), 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

const rooms = new Map();
const SPEED = Number(process.env.BOT_DELAY || 1100);
const AWAY_MS = 20000;
const send = (ws, o) => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
const clean = (v, n) => String(v || '').replace(/[{}<>\u0000-\u001f]/g, '').trim().slice(0, n);
function code() { let c; do c = Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[crypto.randomInt(32)]).join(''); while (rooms.has(c)); return c; }

// 보는 사람 기준 표시 이름: 나 / 친구 닉네임 / AI1, AI2
function labels(r, me) {
  let ai = 0;
  return r.seats.map((s, i) => s.bot ? `AI${++ai}` : i === me ? '나' : s.nick);
}

// 전적 기록. 한 판의 결과마다 한 번만 저장
const recorded = new WeakSet();
function save(game, winners, losers) {
  if (!SECRET || !(winners.length + losers.length)) return;
  rpc('cardroom_record', { p_secret: SECRET, p_game: game, p_winners: winners, p_losers: losers })
    .then(ok => { if (!ok) console.error('전적 저장 거부: CARDROOM_SECRET 확인'); })
    .catch(e => console.error('전적 저장 실패', e.message));
}
function record(r) {
  const s = r.state; if (!s) return;
  // 포커: 칩을 건 판마다, 블랙잭: 라운드마다(무승부 제외), 나머지: 게임마다
  const key = r.game === 'poker' ? s.result : r.game === 'blackjack' ? (s.phase === 'done' ? s.dealer : null) : s.over;
  if (!key || recorded.has(key)) return;
  recorded.add(key);
  const w = [], l = [];
  r.seats.forEach((seat, i) => {
    if (seat.bot || !seat.nick) return;
    if (r.game === 'poker') { if (s.p[i].total > 0) (key.winners.some(x => x.i === i) ? w : l).push(seat.nick); }
    else if (r.game === 'blackjack') { const res = s.p[i].res; if (/^(승리|블랙잭)/.test(res)) w.push(seat.nick); else if (/^(패배|버스트)/.test(res)) l.push(seat.nick); }
    else (s.over.winners.includes(i) ? w : l).push(seat.nick);
  });
  save(r.game, w, l);
}
// 진행 중에 나가면 패배로 기록
function forfeit(r, i) {
  const s = r.state, seat = r.seats[i];
  if (!s || !seat.nick) return;
  const playing = r.game === 'poker' ? !s.result && !s.over && s.p[i].total > 0 : r.game === 'blackjack' ? s.phase === 'play' && s.p[i].bet > 0 : !s.over;
  if (playing) save(r.game, [], [seat.nick]);
}
const guestsReady = r => r.seats.every((s, i) => s.bot || i === r.host || (s.ready && s.ws));

function broadcast(r) {
  const G = GAMES[r.game];
  r.seats.forEach((seat, i) => {
    if (seat.bot || !seat.ws) return;
    const names = labels(r, i);
    const fill = t => String(t || '').replace(/\{(\d+)\}/g, (_, j) => names[+j] || '?').replace(/^나 차례/, '내 차례');
    let v = null;
    if (r.state) {
      v = G.view(r.state, i);
      v.message = fill(v.message); v.log = v.log.slice(-12).map(fill);
    }
    send(seat.ws, {
      t: 'room', code: r.code, game: r.game, title: G.title, min: G.min, max: G.max, me: i, host: r.host, started: !!r.state, now: Date.now(),
      players: r.seats.map((s, j) => ({ name: names[j], bot: s.bot, online: s.bot || !!s.ws, ready: s.bot || !!s.ready })), allReady: guestsReady(r), view: v,
    });
  });
}

// AI 및 접속 끊긴 사람의 차례, 제한시간 처리
function schedule(r) {
  const G = GAMES[r.game], s = r.state;
  if (!s) return;
  const dl = G.timer ? G.timer(s) : 0;
  if (dl !== r.deadline) {
    clearTimeout(r.clock); r.deadline = dl;
    if (dl) r.clock = setTimeout(() => { r.deadline = 0; G.timeout(r.state); update(r); }, Math.max(0, dl - Date.now()));
  }
  if (r.botTimer) return;
  if (!r.seats.some(x => !x.bot && x.ws)) return; // 아무도 없으면 멈춤
  let actors = G.actors(s).filter(i => r.seats[i].bot || !r.seats[i].ws);
  if (!actors.length) return;
  const i = actors[crypto.randomInt(actors.length)];
  const delay = r.seats[i].bot ? SPEED * (0.7 + Math.random() * 0.9) : AWAY_MS;
  r.botTimer = setTimeout(() => {
    r.botTimer = null;
    if (r.state !== s || !G.actors(s).includes(i) || (!r.seats[i].bot && r.seats[i].ws)) return schedule(r);
    let err = G.act(s, i, G.bot(s, i));
    if (err) console.error('bot error', r.game, err);
    update(r);
  }, delay);
}
// 컬러 카드: AI는 차례가 아니어도 '안 외침'을 가끔 지적함
function watchCatch(r) {
  const s = r.state;
  if (!s || !(s.catchable >= 0) || r.watched === s.log.length) return;
  r.watched = s.log.length;
  const t = s.catchable, b = r.seats.findIndex((x, i) => x.bot && i !== t);
  if (b >= 0 && Math.random() < 0.6) setTimeout(() => { if (r.state === s && s.catchable === t && !GAMES[r.game].act(s, b, { type: 'catch' })) update(r); }, SPEED * 2.5);
}
function update(r) { record(r); broadcast(r); schedule(r); watchCatch(r); }
function stop(r) { clearTimeout(r.botTimer); clearTimeout(r.clock); r.botTimer = null; r.deadline = 0; }

function removeSeat(r, i) {
  r.seats.splice(i, 1);
  r.seats.forEach((s, j) => { if (s.ws) s.ws.seat = j; });
  if (r.host >= i && r.host > 0) r.host--;
  if (r.seats[r.host] && r.seats[r.host].bot) r.host = Math.max(0, r.seats.findIndex(s => !s.bot));
}

function leaveSeat(r, i) {
  const seat = r.seats[i];
  if (seat.ws) { seat.ws.room = null; seat.ws = null; }
  if (!r.state) removeSeat(r, i);
  else {
    forfeit(r, i);
    Object.assign(seat, { bot: true, uid: null, nick: null });
    if (r.host === i) r.host = Math.max(0, r.seats.findIndex(x => !x.bot));
  }
  if (!r.seats.some(s => !s.bot)) { stop(r); rooms.delete(r.code); return; }
  update(r);
}
function findSeat(uid) {
  for (const r of rooms.values()) { const i = r.seats.findIndex(s => s.uid === uid); if (i >= 0) return [r, i]; }
  return null;
}

// 허브 로그인 토큰 확인. 같은 계정의 다른 접속은 내보냄
async function auth(ws, token) {
  let me;
  try { me = await rpc('hub_me', { p_token: String(token || '').slice(0, 128) }); }
  catch (e) { console.error(e.message); return send(ws, { t: 'authfail', retry: true, text: '계정 서버에 연결할 수 없어요' }); }
  if (!me || !me.nickname) return send(ws, { t: 'authfail', text: me?.kicked ? '다른 기기에서 로그인해 로그아웃됐어요' : '다시 로그인해 주세요' });
  const uid = me.nickname.toLowerCase();
  for (const other of wss.clients) {
    if (other === ws || other.user?.uid !== uid) continue;
    const r = other.room;
    if (r && r.seats[other.seat]?.ws === other) { r.seats[other.seat].ws = null; update(r); }
    other.room = null; other.user = null;
    send(other, { t: 'kicked', text: '다른 곳에서 접속했어요' });
  }
  ws.user = { uid, nick: me.nickname };
  send(ws, { t: 'authed', nick: me.nickname, room: findSeat(uid)?.[0].code || null });
}

const wss = new WebSocketServer({ server, maxPayload: 4096 });
wss.on('connection', ws => {
  ws.alive = true; ws.on('pong', () => ws.alive = true);
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const fail = text => send(ws, { t: 'error', text });
    let r = ws.room;
    try {
      if (m.t === 'auth') {
        if (ws.authing) return;
        ws.authing = true;
        return void auth(ws, m.token).finally(() => { ws.authing = false; });
      }
      if (m.t === 'logout') { if (r) leaveSeat(r, ws.seat); ws.user = null; return; }
      if (m.t === 'create' || m.t === 'join') {
        if (r) return;
        if (!ws.user) return fail('먼저 로그인해 주세요');
        const old = findSeat(ws.user.uid);
        if (m.t === 'create') {
          if (!Object.hasOwn(GAMES, m.game)) return;
          if (old) leaveSeat(...old);
          if (rooms.size >= 500) return fail('방이 너무 많아요. 잠시 후 다시 시도해 주세요');
          r = { code: code(), game: m.game, seats: [], host: 0, state: null, touched: Date.now() };
          rooms.set(r.code, r);
        } else {
          r = rooms.get(clean(m.code, 8).toUpperCase());
          if (!r) return send(ws, { t: 'gone', text: '없는 방이에요. 코드를 확인해 주세요' });
        }
        let i = r.seats.findIndex(s => s.uid === ws.user.uid);
        if (i < 0) {
          if (r.state) return fail('이미 시작한 방이에요');
          if (r.seats.length >= GAMES[r.game].max) return fail('방이 꽉 찼어요');
          if (old && m.t === 'join') leaveSeat(...old);
          i = r.seats.push({ bot: false, uid: ws.user.uid, nick: ws.user.nick, ready: false }) - 1;
        } else if (r.seats[i].ws) r.seats[i].ws.room = null;
        r.seats[i].ws = ws; ws.room = r; ws.seat = i;
        send(ws, { t: 'joined', code: r.code });
        return update(r);
      }
      if (!r) return;
      r.touched = Date.now();
      const G = GAMES[r.game], host = ws.seat === r.host;
      if (m.t === 'addBot' && host && !r.state && r.seats.length < G.max) {
        r.seats.push({ bot: true });
      } else if (m.t === 'ready' && !host && (!r.state || r.state.over)) {
        r.seats[ws.seat].ready = !!m.on;
      } else if (m.t === 'kick' && host && !r.state && r.seats[m.seat] && m.seat !== ws.seat) {
        const t = r.seats[m.seat]; if (t.ws) { t.ws.room = null; send(t.ws, { t: 'gone', text: '방에서 나갔어요' }); }
        removeSeat(r, m.seat);
      } else if (m.t === 'start' && host && (!r.state || r.state.over)) {
        if (r.seats.length < G.min) return fail(`${G.min}명 이상 필요해요. AI를 추가해 보세요`);
        if (!guestsReady(r)) return fail('모두 준비완료를 눌러야 시작할 수 있어요');
        stop(r); r.state = G.create(r.seats.length);
        for (const s of r.seats) s.ready = false;
      } else if (m.t === 'lobby' && host) {
        stop(r); r.state = null;
        for (const s of r.seats) s.ready = false;
      } else if (m.t === 'action' && r.state && m.a && typeof m.a === 'object') {
        const err = G.act(r.state, ws.seat, m.a);
        if (err) return fail(err);
      } else if (m.t === 'leave') {
        send(ws, { t: 'gone' });
        return leaveSeat(r, ws.seat);
      } else return;
      update(r);
    } catch (e) { console.error(e); fail('처리 중 오류가 났어요'); }
  });
  ws.on('close', () => {
    const r = ws.room; if (!r || !r.seats[ws.seat] || r.seats[ws.seat].ws !== ws) return;
    r.seats[ws.seat].ws = null; r.seats[ws.seat].ready = false; r.touched = Date.now();
    update(r);
  });
});
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  for (const [c, r] of rooms) if (!r.seats.some(s => s.ws) && Date.now() - r.touched > 30 * 60000) { stop(r); rooms.delete(c); }
}, 25000).unref();

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`CardRoom 실행 중: http://localhost:${PORT}`));
