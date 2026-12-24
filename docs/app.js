'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  on: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M18.5 6.500a8 8 0 010 11"/></svg>',
  off: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6"/></svg>',
};
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const CV = { skip: '⊘', rev: '⇄', d2: '+2', wild: '★', w4: '+4' };
const GAMES = [
  ['poker', '포커', '세븐 · 홀덤'], ['blackjack', '블랙잭', '21에 가깝게'], ['doubt', '다우트', '거짓말 간파'],
  ['color', '컬러 카드', '색·숫자 맞추기'], ['onecard', '원카드', '먼저 비우기'],
];
const POKER_KINDS = { seven: ['세븐 포커', '2~5명'], poker: ['텍사스 홀덤', '2~5명'] };
const sizeLabel = k => k === 1 ? '혼자' : k === 2 ? '1:1' : Array(k).fill(1).join(':');
const isChips = g => isPoker(g) || g === 'blackjack';
const roundList = g => isChips(g) ? [5, 10, 20, 0] : [1, 3, 5, 10];
const roundRow = (g, on) => `<div class="row sizes">${roundList(g).map(k => `<button class="${k === on ? 'sel' : ''}" data-rounds="${k}">${k ? `${k}판` : '무제한'}</button>`).join('')}</div>`;
const sizeRow = (sizes, on) => `<div class="row sizes">${sizes.map(k => `<button class="${k === on ? 'sel' : ''}" data-size="${k}">${sizeLabel(k)}</button>`).join('')}</div>`;
const isPoker = g => g === 'poker' || g === 'seven';
const RULES = {
  seven: '4장을 받아 1장은 버리고 1장은 공개해요. 4·5·6번째 카드는 공개, 마지막 7번째는 비공개. 7장 중 가장 좋은 5장으로 겨뤄요. 공개 카드가 가장 센 사람부터 베팅합니다. A2345(백스트레이트)는 10JQKA(마운틴) 다음으로 센 스트레이트예요. 족보와 숫자가 같으면 팟을 나눠요. 시작 칩 1000, 기본금은 8판마다 올라요.',
  blackjack: '합이 21에 가까운 쪽이 이겨요. A는 1 또는 11, J·Q·K는 10. 딜러는 17 이상이면 멈춥니다. 블랙잭은 1.5배. 더블은 베팅을 두 배로 하고 한 장만 더 받아요.',
  doubt: 'A, 2, 3 … K 순서로 선언할 숫자가 정해져요. 1~4장을 뒤집어 내며 거짓말도 가능합니다. 누군가 “다우트!”를 외쳐 거짓이면 낸 사람이, 진짜면 외친 사람이 더미를 가져가요. 8초 안에 외치지 않으면 넘어갑니다. 먼저 손을 비우면 승리.',
  color: '바닥 카드와 색이나 모양이 같으면 낼 수 있어요. +4는 지금 색 카드가 없을 때만. 두 장 이하일 때 “마지막 한 장!”을 외치세요. 안 외치고 한 장이 되면 지적당해 2장을 받아요. +2, +4는 겹쳐 쌓지 않아요.',
  onecard: '무늬나 숫자가 같으면 낼 수 있어요. 공격: 2(+2) A(+3) ♠A(+5) 흑백조커(+5) 컬러조커(+7). 같거나 더 센 공격 카드로 넘길 수 있어요. J 건너뛰기, Q 방향전환, K 한 번 더, 7 무늬 변경. 20장이 되면 파산.',
};

let room = null, selected = new Set(), raiseOpen = false, game = 'poker', pokerKind = 'seven', discard = '', seen = new Set(), lastTurn = false, resultSeen = '';
const store = (s, k, v) => { try { if (v === undefined) return window[s].getItem(k); window[s].setItem(k, v); } catch { return null; } };
let muted = store('localStorage', 'muted') === '1', count = +store('localStorage', 'cr-size') || 2;
let chipRounds = +(store('localStorage', 'cr-rounds-chip') ?? 10), gameRounds = +(store('localStorage', 'cr-rounds-game') || 1);
let token = store('localStorage', 'cr-auth') || '', nick = '', authed = false;
const SB = window.CARDROOM;
let pendingCode = (new URLSearchParams(location.search).get('room') || '').toUpperCase();

/* ---------- 소리 ---------- */
let ac;
addEventListener('pointerdown', () => { try { ac = ac || new AudioContext(); ac.resume(); } catch {} });
function beep(f, d = .07, v = .05, delay = 0) {
  if (muted || !ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + delay;
  o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
const sfx = { deal: () => beep(280, .05), chip: () => { beep(1400, .04, .03); beep(1900, .05, .02, .04); }, turn: () => { beep(660, .12); beep(880, .16, .05, .1); }, win: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, .25, .06, i * .11)) };

/* ---------- 배경음악: 세 곡을 차례로 ---------- */
const TRACKS = [['late-night', '늦은 밤'], ['velvet-room', '벨벳 룸'], ['last-card', '마지막 카드']];
const Music = {
  on: store('localStorage', 'cr-music') !== '0', vol: +(store('localStorage', 'cr-vol') ?? 40), i: (+store('localStorage', 'cr-track') || 0) % TRACKS.length, el: null, gain: null, fails: 0,
  level() { return (this.vol / 100) ** 1.6; },
  // 브라우저는 화면을 한 번 누른 뒤에만 소리를 허용함
  play() {
    if (!this.on || document.hidden || !ac) return;
    if (!this.el) {
      this.el = new Audio(); this.el.preload = 'auto';
      this.el.onended = () => this.next();
      this.el.onplaying = () => { this.fails = 0; };
      this.el.onerror = () => { if (++this.fails < TRACKS.length) this.next(); };
      try { this.gain = ac.createGain(); ac.createMediaElementSource(this.el).connect(this.gain).connect(ac.destination); } catch { this.gain = null; } // 아이폰은 el.volume이 안 먹혀 gain으로 조절
      this.load();
    }
    this.setVol(); this.el.play().catch(() => {});
  },
  load() { this.el.src = `music/${TRACKS[this.i][0]}.mp3`; },
  setVol() { if (this.gain) this.gain.gain.setTargetAtTime(this.level(), ac.currentTime, .05); else if (this.el) this.el.volume = this.level(); },
  pick(i) { this.i = (i + TRACKS.length) % TRACKS.length; store('localStorage', 'cr-track', this.i); if (this.el) this.load(); this.play(); soundSheet(true); },
  next() { this.pick(this.i + 1); },
  toggle(on) { this.on = on; store('localStorage', 'cr-music', on ? '1' : '0'); if (on) this.play(); else this.el?.pause(); },
};
addEventListener('click', () => { try { ac = ac || new AudioContext(); ac.resume(); } catch {} if (!Music.el || Music.el.paused) Music.play(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) Music.el?.pause(); else if (Music.el) { ac?.resume(); Music.play(); } });
const quiet = () => muted && !Music.on;
function soundSheet(refresh) {
  if (refresh && !$('#modal .sound')) return;
  modal(`<div class="sound"><h3>소리</h3>
    <div class="line"><span>배경음악</span><button class="sw ${Music.on ? 'on' : ''}" id="mus" role="switch" aria-checked="${Music.on}" aria-label="배경음악"></button></div>
    <div class="tracks">${TRACKS.map((t, i) => `<button class="${Music.on && i === Music.i ? 'sel' : ''}" data-track="${i}"><i>${i + 1}</i>${t[1]}</button>`).join('')}</div>
    <div class="line"><span>음악 크기</span><input type="range" id="vol" min="5" max="100" value="${Music.vol}" aria-label="음악 크기"></div>
    <div class="line"><span>효과음</span><button class="sw ${muted ? '' : 'on'}" id="fxs" role="switch" aria-checked="${!muted}" aria-label="효과음"></button></div></div>`, m => {
    const icon = () => { const b = $('#snd'); if (b) b.innerHTML = quiet() ? ICON.off : ICON.on; };
    $('#mus', m).onclick = () => { Music.toggle(!Music.on); icon(); soundSheet(true); };
    $('#fxs', m).onclick = () => { muted = !muted; store('localStorage', 'muted', muted ? '1' : '0'); icon(); soundSheet(true); };
    $('#vol', m).oninput = e => { Music.vol = +e.target.value; store('localStorage', 'cr-vol', Music.vol); Music.setVol(); };
    m.querySelectorAll('[data-track]').forEach(b => b.onclick = () => { Music.on = true; store('localStorage', 'cr-music', '1'); icon(); Music.pick(+b.dataset.track); });
  });
}

/* ---------- 계정 ---------- */
const sbHeaders = () => ({ apikey: SB.key, Authorization: `Bearer ${SB.key}`, 'Content-Type': 'application/json' });
async function rpc(fn, args) {
  const res = await fetch(`${SB.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: sbHeaders(), body: JSON.stringify(args) });
  if (!res.ok) throw new Error(res.status);
  return res.json();
}
const AUTH_ERR = {
  bad_nickname: '닉네임은 한글·영문·숫자 2~10자예요', nickname_taken: '이미 있는 닉네임이에요', bad_password: '비밀번호는 숫자 4~12자리예요',
  invalid: '닉네임이나 비밀번호가 달라요', too_many: '시도가 너무 많아요. 잠시 후 다시 해주세요', locked: '여러 번 틀려서 5분간 잠겼어요',
};
async function signIn(register) {
  const n = $('#nick').value.trim(), p = $('#pin').value;
  if (!n || !p) return toast('닉네임과 비밀번호를 입력해 주세요');
  if (!/^\d{4,12}$/.test(p)) return toast(AUTH_ERR.bad_password);
  if (signing) return;
  signing = true;
  try {
    const r = await rpc(register ? 'cardroom_register' : 'cardroom_login', { p_nickname: n, p_pin: p });
    if (!r.ok) return toast(AUTH_ERR[r.error] || '로그인하지 못했어요');
    token = r.token; store('localStorage', 'cr-auth', token); send({ t: 'auth' });
  } catch { toast('서버에 연결할 수 없어요'); } finally { signing = false; }
}
let signing = false;
function signedOut() { token = ''; nick = ''; authed = false; store('localStorage', 'cr-auth', ''); leaveChannel(); room = null; home(); }
function logout() {
  const t = token;
  (room ? send({ t: 'leave' }) : Promise.resolve()).then(() => { rpc('cardroom_logout', { p_token: t }).catch(() => {}); signedOut(); });
}
async function ranking(game = null) {
  const tabs = [[null, '전체'], ...GAMES.map(g => [g[0], g[1]])];
  const draw = body => modal(`<h2>랭킹보드</h2><div class="tabs">${tabs.map(([k, n]) => `<button class="small ${k === game ? 'sel' : ''}" data-g="${k || ''}">${n}</button>`).join('')}</div>${body}`,
    m => m.querySelectorAll('[data-g]').forEach(b => b.onclick = () => ranking(b.dataset.g || null)));
  draw('<p class="muted">불러오는 중…</p>');
  try {
    const r = await rpc('cardroom_ranking', { p_game: game, p_nickname: nick || null });
    if ($('#modal').hidden) return;
    const row = x => `<tr class="${x.nickname === nick ? 'mine' : ''}"><td>${x.rank}</td><td>${esc(x.nickname)}</td><td>${x.wins}</td><td>${x.losses}</td><td>${Math.round(x.wins / (x.wins + x.losses || 1) * 100)}%</td></tr>`;
    draw(r.top.length ? `<table class="rk"><tr><th>순위</th><th>닉네임</th><th>승</th><th>패</th><th>승률</th></tr>${r.top.map(row).join('')}${r.me && r.me.rank > 30 ? row(r.me) : ''}</table>` : '<p class="muted">아직 기록이 없어요.</p>');
  } catch { draw('<p class="muted">랭킹을 불러오지 못했어요.</p>'); }
}
async function myRecord() {
  try { const r = await rpc('cardroom_ranking', { p_game: null, p_nickname: nick }); const el = $('#rec'); if (el) el.textContent = r.me ? `${r.me.wins}승 ${r.me.losses}패 · ${r.me.rank}위` : '아직 전적 없음'; } catch {}
}

/* ---------- 통신: Edge Function 요청 + Realtime 알림 ---------- */
let curCode = '', chain = Promise.resolve(), pollT, ticking = false, lastRoom = '';
function send(o) {
  chain = chain.then(() => call(o));
  return chain;
}
async function call(o) {
  if (!token) return;
  try {
    const used = token;
    const res = await fetch(`${SB.url}/functions/v1/cardroom`, { method: 'POST', headers: sbHeaders(), body: JSON.stringify({ code: curCode, ...o, token }) });
    const data = await res.json();
    if (used !== token) return; // 그사이 다시 로그인했으면 이전 로그인의 답은 버림
    for (const m of data.msgs || []) onMessage(m);
    if (curCode) schedule(data.wait || 3000);
  } catch {
    if (o.t !== 'tick') toast('서버에 연결할 수 없어요');
    if (curCode) schedule(3000);
  }
}
function schedule(ms) { clearTimeout(pollT); pollT = setTimeout(tick, ms); }
function tick() {
  if (!curCode || ticking || document.hidden) return;
  ticking = true; send({ t: 'tick' }).finally(() => { ticking = false; });
}
function onMessage(m) {
  if (m.t === 'authed') {
    nick = m.nick; authed = true;
    const code = pendingCode || m.room;
    if (code) send({ t: 'join', code }); else if (!Tutorial.on) home();
  } else if (m.t === 'authfail') { toast(m.text); signedOut(); }
  else if (m.t === 'joined') { curCode = m.code; joinChannel(m.code); history.replaceState(null, '', '?room=' + m.code); pendingCode = ''; }
  else if (m.t === 'room') {
    const sig = JSON.stringify({ ...m, now: 0 });
    if (sig === lastRoom && room) return; // 바뀐 게 없으면 다시 그리지 않음
    lastRoom = sig;
    if (!room || room.view?.over && !m.view?.over) { seen.clear(); selected.clear(); prev = null; }
    room = m; if (!Tutorial.on) render();
  } else if (m.t === 'gone') { forget(); if (m.text) toast(m.text); home(); }
  else if (m.t === 'error') { toast(m.text); if (thrown && room?.view && !room.view.poker) generic(); if (!room) pendingCode = ''; }
}
let rt, rtBeat;
function joinChannel(code) {
  leaveChannel();
  const sock = rt = new WebSocket(`${SB.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${SB.key}&vsn=1.0.0`);
  const push = (topic, event, payload) => sock.readyState === 1 && sock.send(JSON.stringify({ topic, event, payload, ref: String(Date.now()) }));
  sock.onopen = () => { push(`realtime:cardroom:${code}`, 'phx_join', { config: { broadcast: { self: false } } }); rtBeat = setInterval(() => push('phoenix', 'heartbeat', {}), 25000); };
  sock.onmessage = e => { try { if (JSON.parse(e.data).event === 'broadcast') schedule(80); } catch {} };
  sock.onclose = () => { if (rt === sock && curCode === code) setTimeout(() => { if (rt === sock && curCode === code) joinChannel(code); }, 3000); };
}
function leaveChannel() { clearInterval(rtBeat); const s = rt; rt = null; s?.close(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
const act = a => { send({ t: 'action', a }); selected.clear(); raiseOpen = false; };
function forget() { curCode = ''; lastRoom = ''; clearTimeout(pollT); leaveChannel(); history.replaceState(null, '', location.pathname); room = null; pendingCode = ''; }

/* ---------- 화면 비율 ---------- */
const clamp = (a, x, b) => Math.max(a, Math.min(b, x));
let wide = false;
function layout() {
  if (document.activeElement?.tagName === 'INPUT') return; // 키보드가 올라온 동안은 그대로
  const W = innerWidth, H = innerHeight;
  wide = W >= 540 && W > H * 1.12;
  const s = wide ? clamp(.86, Math.min(W / 860, H / 430), 1.55) : clamp(.8, Math.min(W / 390, H / 740), 1.5);
  document.body.classList.toggle('wide', wide);
  document.documentElement.style.setProperty('--s', s.toFixed(3));
}
layout();

let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2400); }
function modal(html, bind) {
  const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}<button data-close>닫기</button></div>`; m.hidden = false;
  m.onclick = e => { if (e.target === m || e.target.closest('[data-close]')) m.hidden = true; };
  bind && bind(m);
}
/* ---------- 카드 ---------- */
function card(c, cls = '', attr = '') {
  if (c.back) return `<div class="card back ${cls}" ${attr}></div>`;
  if (c.v !== undefined) return `<div class="card col c${c.c || 'W'} ${cls}" ${attr}><i></i><em>${esc(CV[c.v] || c.v)}</em></div>`;
  if (c.r === 'JK') return `<div class="card ${c.s === 'R' ? 'red' : ''} ${cls}" ${attr}><span class="r">J</span><span class="s">O<br>K</span><span class="big">★</span></div>`;
  return `<div class="card ${c.s === 'H' || c.s === 'D' ? 'red' : ''} ${cls}" ${attr}><span class="r">${c.r}</span><span class="s">${SYM[c.s]}</span><span class="big">${SYM[c.s]}</span></div>`;
}
const fresh = key => { if (seen.has(key)) return ''; seen.add(key); return 'deal'; };

/* ---------- 홈 ---------- */
const roundsNow = () => { const g = game === 'poker' ? pokerKind : game; return isChips(g) ? chipRounds : gameRounds; };
const sizeNow = () => game === 'blackjack' ? count : Math.max(2, count);
function home() {
  room = null; fx = null; prev = null; document.querySelectorAll('.flying').forEach(e => e.remove()); document.querySelector('.banner')?.remove();
  const account = token
    ? `<div class="box me-box"><div><b>${esc(nick || '접속 중…')}</b><div class="muted" id="rec">&nbsp;</div></div><span class="row"><button class="small gold" id="rank">랭킹보드</button><button class="small ghost" id="logout">로그아웃</button></span></div>`
    : `<div class="box"><input type="text" id="nick" maxlength="10" placeholder="닉네임" autocomplete="username"><input type="password" id="pin" inputmode="numeric" maxlength="12" placeholder="숫자 비밀번호 (4~12자리)" autocomplete="current-password">
      <div class="row"><button class="primary" style="flex:1" id="login">로그인</button><button style="flex:1" id="signup">가입</button></div></div>`;
  const art = {
    blackjack: card({ r: 'A', s: 'S' }) + card({ r: 'J', s: 'H' }), doubt: card({ back: 1 }) + card({ back: 1 }) + card({ r: 'Q', s: 'D' }),
    color: card({ c: 'B', v: '7' }) + card({ c: 'R', v: 'rev' }), onecard: card({ r: '7', s: 'C' }) + card({ r: 'JK', s: 'R' }),
  };
  $('#app').innerHTML = `<div class="scroll"><div class="wrap home">
    <div class="side-a"><div class="brand"><h1>CardRoom</h1><button class="small ghost ico" id="snd" aria-label="소리">${quiet() ? ICON.off : ICON.on}</button></div>
    ${account}
    ${token ? '' : '<button class="rankbtn" id="rank">랭킹보드<span>승패 순위 보기</span></button>'}</div>
    <div class="games">
    <button class="hero ${game === 'poker' ? 'sel' : ''}" data-game="poker"><span class="fan">${card({ r: 'A', s: 'S' })}${card({ r: 'K', s: 'H' })}</span><h2>포커</h2><p>${POKER_KINDS[pokerKind][0]}</p></button>
    <div class="row">${Object.entries(POKER_KINDS).map(([k, v]) => `<button style="flex:1" class="${game === 'poker' && pokerKind === k ? 'sel' : ''}" data-kind="${k}">${v[0]}</button>`).join('')}</div>
    <div class="grid">${GAMES.slice(1).map(g => `<button class="tile ${game === g[0] ? 'sel' : ''}" data-game="${g[0]}"><span class="art">${art[g[0]]}</span><b>${g[1]}</b><span>${g[2]}</span></button>`).join('')}</div>
    <div class="pickrow"><span class="muted">인원</span>${sizeRow(game === 'blackjack' ? [1, 2, 3, 4, 5] : [2, 3, 4, 5], sizeNow())}</div>
    <div class="pickrow"><span class="muted">판 수</span>${roundRow(game === 'poker' ? pokerKind : game, roundsNow())}</div></div>
    <div class="side-b"><div class="box"><div class="row"><input type="text" id="code" maxlength="5" placeholder="초대 코드 5자리" value="${esc(pendingCode)}" autocapitalize="characters"><button id="join">참가</button></div></div>
    <div class="row"><button style="flex:1" id="tut">홀덤 튜토리얼</button><button style="flex:1" id="ranks">족보</button></div>
    <p class="muted" style="text-align:center">칩은 게임 점수일 뿐 현금 가치가 없어요.</p></div>
  </div></div>
  <div class="cta"><button class="primary" id="solo">AI와 바로 시작</button><button id="make">친구 초대방</button></div>`;
  const need = fn => () => authed ? fn() : toast(token ? '접속 중이에요. 잠시만요' : '먼저 로그인해 주세요');
  $('#app').querySelectorAll('[data-game]').forEach(b => b.onclick = () => { game = b.dataset.game; const y = $('.scroll').scrollTop; const v = [$('#nick')?.value, $('#pin')?.value]; home(); if ($('#nick')) { $('#nick').value = v[0]; $('#pin').value = v[1]; } $('.scroll').scrollTop = y; });
  const chosen = () => game === 'poker' ? pokerKind : game;
  $('#app').querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { pokerKind = b.dataset.kind; $('[data-game=poker]').click(); });
  $('#app').querySelectorAll('[data-size]').forEach(b => b.onclick = () => { count = +b.dataset.size; store('localStorage', 'cr-size', count); $(`[data-game=${game}]`).click(); });
  $('#app').querySelectorAll('[data-rounds]').forEach(b => b.onclick = () => {
    const k = +b.dataset.rounds, chip = isChips(chosen());
    if (chip) chipRounds = k; else gameRounds = k;
    store('localStorage', chip ? 'cr-rounds-chip' : 'cr-rounds-game', k); $(`[data-game=${game}]`).click();
  });
  $('#make').onclick = need(() => send({ t: 'create', game: chosen(), size: sizeNow(), rounds: roundsNow() }));
  $('#solo').onclick = need(() => { const k = sizeNow(); send({ t: 'create', game: chosen(), size: k, rounds: roundsNow() }); for (let i = 1; i < k; i++) send({ t: 'addBot' }); send({ t: 'start' }); });
  $('#join').onclick = need(() => send({ t: 'join', code: $('#code').value }));
  $('#snd').onclick = () => soundSheet();
  $('#tut').onclick = () => Tutorial.start();
  $('#ranks').onclick = () => Tutorial.ranks(pokerKind === 'seven' ? RULES.seven : '');
  $('#rank').onclick = () => ranking();
  if ($('#login')) { $('#login').onclick = () => signIn(false); $('#signup').onclick = () => signIn(true); $('#pin').onkeydown = e => { if (e.key === 'Enter') signIn(false); }; }
  if ($('#logout')) $('#logout').onclick = logout;
  if (nick) myRecord();
}

/* ---------- 대기실 ---------- */
function lobby() {
  const host = room.me === room.host;
  $('#app').innerHTML = `<header><button class="small ghost" id="leave">← 나가기</button><div class="title">${esc(room.title)} 대기실</div></header>
  <div class="scroll"><div class="wrap">
    <div class="box"><div class="muted" style="text-align:center">초대 코드</div><div class="code">${room.code}</div><button id="invite">초대 링크 보내기</button></div>
    <div class="box">${room.players.map((p, i) => `<div class="plist"><span>${esc(p.name)} ${i === room.host ? '<span class="muted">방장</span>' : ''} ${p.online ? '' : '<span class="muted">(끊김)</span>'}${i !== room.host ? `<span class="rd ${p.ready ? 'on' : ''}">${p.ready ? '준비완료' : '대기'}</span>` : ''}</span>${host && i !== room.me ? `<button class="small" data-kick="${i}">빼기</button>` : ''}</div>`).join('')}
      <div class="muted">${room.players.length} / ${room.size}명</div>
      ${host ? sizeRow([1, 2, 3, 4, 5].filter(k => k >= room.min && k >= room.players.filter(x => !x.bot).length), room.size) : ''}
      <div class="muted">${room.rounds ? `${room.rounds}판 승부` : '판 수 무제한'}</div>
      ${host ? roundRow(room.game, room.rounds) : ''}
      ${host ? `<button id="bot" ${room.players.length >= room.size ? 'disabled' : ''}>+ AI 추가</button>` : ''}</div>
    ${host ? `<button class="primary" id="start" ${room.players.length < room.size || !room.allReady ? 'disabled' : ''}>${room.players.length < room.size ? `${room.size - room.players.length}명 더 필요해요` : room.allReady ? '게임 시작' : '모두 준비하면 시작할 수 있어요'}</button>` : `<button class="${room.players[room.me].ready ? '' : 'primary'}" id="ready">${room.players[room.me].ready ? '준비 취소' : '준비완료'}</button>`}
    <p class="muted">${room.game === 'poker' ? '처음이라면 홈의 포커 튜토리얼을 해보세요. 시작 칩 1000, 블라인드는 8판마다 올라요.' : RULES[room.game]}</p>
  </div></div>`;
  $('#leave').onclick = () => send({ t: 'leave' });
  if ($('#ready')) $('#ready').onclick = () => send({ t: 'ready', on: !room.players[room.me].ready });
  $('#invite').onclick = async () => {
    const url = location.origin + location.pathname + '?room=' + room.code;
    try { if (navigator.share) return await navigator.share({ title: 'CardRoom 초대', text: `${room.title} 한 판! 코드 ${room.code}`, url }); await navigator.clipboard.writeText(url); toast('링크를 복사했어요'); }
    catch (e) { if (e.name !== 'AbortError') modal(`<h3>초대 링크</h3><p style="user-select:text;-webkit-user-select:text;word-break:break-all">${esc(url)}</p>`); }
  };
  if (host) {
    $('#app').querySelectorAll('[data-size]').forEach(b => b.onclick = () => send({ t: 'size', size: +b.dataset.size }));
    $('#app').querySelectorAll('[data-rounds]').forEach(b => b.onclick = () => send({ t: 'rounds', rounds: +b.dataset.rounds }));
    $('#bot').onclick = () => send({ t: 'addBot' });
    $('#start').onclick = () => send({ t: 'start' });
    $('#app').querySelectorAll('[data-kick]').forEach(b => b.onclick = () => send({ t: 'kick', seat: +b.dataset.kick }));
  }
}

const roundText = () => { const r = room.series; return !r ? '#1' : r.total ? `${r.no}/${r.total}판` : `#${r.no}`; };
const scoreText = () => room.series?.score && room.series.total > 1 ? `<small>${room.series.score.map((w, i) => `${esc(room.players[i].name)} ${w}승`).join(' · ')}</small>` : '';
const names = list => list.map(i => esc(room.players[i].name)).join(', ');
function header(sub) {
  return `<header><button class="small ghost ico" id="leave" aria-label="나가기">${ICON.back}</button><div class="title">${esc(room.title)}<small>${sub}</small></div>
  <button class="small ghost" id="help">${isPoker(room.game) ? '족보' : '규칙'}</button><button class="small ghost ico" id="snd" aria-label="소리">${quiet() ? ICON.off : ICON.on}</button></header>`;
}
function bindHeader() {
  $('#leave').onclick = () => {
    if (Tutorial.on) return Tutorial.stop();
    modal(`<h3>게임에서 나갈까요?</h3><p class="muted">내 자리는 AI가 이어받아요.</p><button class="danger" id="yes">나가기</button>`, m => $('#yes', m).onclick = () => { m.hidden = true; send({ t: 'leave' }); });
  };
  $('#help').onclick = () => isPoker(room.game) ? Tutorial.ranks(room.game === 'seven' ? RULES.seven : '') : modal(`<h3>${esc(room.title)} 규칙</h3><p>${RULES[room.game]}</p>`);
  $('#snd').onclick = () => soundSheet();
}
const overButtons = () => room.me === room.host
  ? `<button class="primary" id="again" ${room.allReady ? '' : 'disabled'}>${room.allReady ? '한 판 더' : '친구 준비 대기'}</button><button id="tolobby">대기실로</button>`
  : `<button class="${room.players[room.me].ready ? '' : 'primary'}" id="rdy">${room.players[room.me].ready ? '준비 취소' : '준비완료'}</button>`;
function bindOver() { if ($('#rdy')) $('#rdy').onclick = () => send({ t: 'ready', on: !room.players[room.me].ready }); if ($('#again')) $('#again').onclick = () => { seen.clear(); send({ t: 'start' }); }; if ($('#tolobby')) $('#tolobby').onclick = () => send({ t: 'lobby' }); }

/* ---------- 포커 ---------- */
// 세로 화면 좌석 위치(%) — 나(아래)부터 시계 방향
const TALL = {
  2: [[50, 86], [50, 10]], 3: [[50, 86], [14, 24], [86, 24]], 4: [[50, 86], [12, 29], [50, 10], [88, 29]],
  5: [[50, 86], [12, 69], [22, 14], [78, 14], [88, 69]], 6: [[50, 86], [12, 68], [12, 28], [50, 9], [88, 28], [88, 68]],
  7: [[50, 86], [12, 69], [12, 33], [28, 10], [72, 10], [88, 33], [88, 69]], 8: [[50, 86], [12, 70], [12, 34], [17, 14], [50, 9], [83, 14], [88, 34], [88, 70]],
};
// 강한 순서
const LADDER = { poker: ['로열 스트레이트 플러시', '스트레이트 플러시', '포카드', '풀하우스', '플러시', '스트레이트', '트리플', '투 페어', '원 페어', '하이카드'] };
LADDER.seven = ['로열 스트레이트 플러시', '백스트레이트 플러시', '스트레이트 플러시', '포카드', '풀하우스', '플러시', '마운틴', '백스트레이트', '스트레이트', '트리플', '투 페어', '원 페어', '하이카드'];
const WIDE = {
  2: [[50, 83], [50, 17]], 3: [[50, 83], [13, 34], [87, 34]], 4: [[50, 83], [10, 47], [50, 17], [90, 47]], 5: [[50, 83], [9, 60], [25, 19], [75, 19], [91, 60]],
};
function poker() {
  const v = room.view, p = v.poker, n = room.players.length, res = p.result, L = p.legal;
  const tut = Tutorial.on;
  const ladder = LADDER[p.seven ? 'seven' : 'poker'], at = ladder.indexOf(p.myHand);
  $('#app').innerHTML = `<div class="game pkwrap ${p.seven ? 'g-seven' : ''}">
    ${header(tut ? '튜토리얼' : p.seven ? `${roundText()} · 기본금 ${p.ante}` : `${roundText()} · ${p.sb}/${p.bb}`)}
    ${tut ? Tutorial.coach() : ''}
    <div class="stage pk"><div class="felt"></div></div>
    <button class="ladder" aria-label="족보 보기">${ladder.map((n, k) => `<span class="${k === at ? 'now' : k > at && at >= 0 ? 'past' : ''}">${n}</span>`).join('')}</button>
    <div class="bar"></div></div>`;
  // 하단 조작부
  const me = p.seats[room.me];
  let actions = '';
  if (v.over) actions = overButtons();
  else if (res) actions = `<button class="primary" id="next">다음 판</button>`;
  else if (p.choose) actions = `<div class="pick"><span>${discard ? '공개할 카드를 고르세요' : '버릴 카드를 고르세요'}</span><div>${p.choose.map(c => card(c, c.id === discard ? 'faded' : '', `data-pick="${c.id}"`)).join('')}</div>${discard ? '<button class="small" id="unpick">다시 고르기</button>' : ''}</div>`;
  else if (p.choosing) actions = `<span class="muted" style="align-self:center">다른 사람이 카드를 고르는 중…</span>`;
  else if (L) actions = `<button id="fold" class="danger">${p.seven ? '다이' : '폴드'}</button><button id="call">${L.toCall ? `콜 ${L.toCall}` : '체크'}</button>${L.canRaise ? `<button id="raise" class="primary">${p.cur ? '레이즈' : '벳'}</button>` : ''}`;
  else actions = `<span class="muted" style="align-self:center">${me.out ? '관전 중' : me.folded ? '이번 판은 폴드했어요' : p.turn >= 0 ? esc(room.players[p.turn].name) + ' 차례…' : '…'}</span>`;
  const key = L ? `${room.code}:${p.handNo}:${p.board.length}:${p.street ?? ''}:${p.cur}` : '';
  if (key !== stake.key || !L?.canRaise) stake = { key, add: 0, chips: [] };
  $('.bar').innerHTML = `${p.myHand ? `<button class="myhand t${Math.min(3, Math.floor((ladder.length - 1 - at) / 2))}"><span>내 패</span><b>${p.myHand}</b>${p.myDetail ? `<em>${p.myDetail}</em>` : ''}<i class="meter">${ladder.map((_, k) => `<u class="${ladder.length - 1 - k <= ladder.length - 1 - at ? 'on' : ''}"></u>`).join('')}</i></button>` : '<div class="myhand empty"></div>'}
    ${raiseOpen && L?.canRaise ? `<div class="raise"><p class="muted">칩을 테이블로 끌어다 놓으세요</p>
      <div class="tray">${chipValues(p).map((v, k) => `<button class="pchip k${k}" data-chip="${v}">${v}</button>`).join('')}<button class="pchip allin" data-chip="all">올인</button></div>
      <div class="row"><button id="clear">다시</button><button class="primary" id="confirm" style="flex:1"></button></div></div>` : ''}
    <div class="actions">${actions}</div>`;
  document.querySelectorAll('.ladder,button.myhand').forEach(b => b.onclick = () => Tutorial.ranks(p.seven ? RULES.seven : ''));
  const nowEl = $('.ladder .now'); if (nowEl) nowEl.parentElement.scrollTop = nowEl.offsetTop - nowEl.parentElement.clientHeight / 2;
  if (!p.choose) discard = '';
  document.querySelectorAll('[data-pick]').forEach(el => el.onclick = () => {
    const id = el.dataset.pick;
    if (!discard) { discard = id; return poker(); }
    if (id === discard) { discard = ''; return poker(); }
    act({ type: 'choose', discard, open: id }); discard = '';
  });
  if ($('#unpick')) $('#unpick').onclick = () => { discard = ''; poker(); };
  if ($('#fold')) $('#fold').onclick = () => L.toCall ? act({ type: 'fold' }) : modal(`<h3>체크할 수 있는데 폴드할까요?</h3><button class="danger" id="yes">폴드</button>`, m => $('#yes', m).onclick = () => { m.hidden = true; act({ type: 'fold' }); });
  if ($('#call')) $('#call').onclick = () => tut ? Tutorial.act('call') : act({ type: 'call' });
  if ($('#raise')) $('#raise').onclick = () => { if (tut) return Tutorial.act('raise'); raiseOpen = !raiseOpen; stake = { key, add: 0, chips: [] }; poker(); };
  if ($('#next')) $('#next').onclick = () => tut ? Tutorial.act('next') : act({ type: 'next' });
  if ($('#confirm')) bindChips();
  if (tut) Tutorial.highlight();
  bindHeader(); bindOver();
  drawTable();
}
const chipStack = amt => {
  const u = [500, 100, 50, 10], out = []; let x = amt;
  for (const [k, v] of u.entries()) while (x >= v && out.length < 5) { out.push(3 - k); x -= v; }
  if (!out.length) out.push(0);
  return `<span class="stack">${out.map((k, i) => `<i class="chip k${k}" style="bottom:${i * 3}px"></i>`).join('')}</span>`;
};
const TAG = { 콜: 'call', 체크: 'check', 벳: 'raise', 레이즈: 'raise', 올인: 'allin', 폴드: 'fold', 다이: 'fold' };
let fx = null;
function drawTable() {
  const stage = $('.stage.pk'); if (!stage) return;
  const p = room.view.poker, n = room.players.length, res = p.result;
  const W = stage.clientWidth, H = stage.clientHeight, S = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s'));
  const flat = W > H * 1.1, pos = (flat ? WIDE : TALL)[n];
  // 카드 크기는 테이블의 실제 크기에서 계산
  let me = p.seven ? Math.min((W - 28) / 7 - 4, H * .13, 84) : Math.min(W * .17, H * (flat ? .17 : .13), 108);
  let op = p.seven ? Math.min(W * .075, H * .085, 52) : Math.min(W * .092, H * (flat ? .115 : .095), 62);
  stage.style.setProperty('--mcw', Math.max(30, me) + 'px');
  stage.style.setProperty('--ocw', Math.max(20, op) + 'px');
  stage.style.setProperty('--cw', Math.max(28, Math.min(96, (W * (flat ? .5 : .84) - 16) / 5, H * (flat ? .16 : .105))) + 'px');
  stage.classList.toggle('seven', !!p.seven);
  stage.classList.toggle('flat', flat);
  stage.classList.toggle('short', H < 430);
  stage.style.setProperty('--cy', flat ? '45%' : n > 4 ? '43%' : '49%');
  const win = new Set(res ? res.winners.map(w => w.i) : []);
  const glow = new Set(res?.bestCards || []), mine = new Set(!res && p.myHand !== '하이카드' && p.myCards || []);
  const cardCls = c => (c.back ? '' : glow.size ? (glow.has(c.id) ? 'glow' : 'faded') : mine.has(c.id) ? 'made' : '');
  let html = '';
  const half = Math.max(42 * S, p.seven ? op * 1.75 : 0) + 3;
  // 세로 위치: 내 자리는 바닥에 붙이고, 옆자리는 내 카드와 겹치지 않게 위로
  const plateH = 41 * S, hMe = me * 1.42 + plateH - 5, hOp = op * 1.42 + plateH - 7;
  const yMe = Math.min(pos[0][1] / 100 * H, H - hMe / 2 - 15 * S), topMe = yMe - hMe / 2;
  const seatY = k => { let y = Math.max(pos[k][1] / 100 * H, hOp / 2 + 3); if (p.seven && pos[k][1] > 40) y = Math.min(y, topMe - hOp / 2 - 14 * S); return y / H * 100; };
  p.seats.forEach((s, i) => {
    const k = (i - room.me + n) % n, x = k === 0 ? pos[0][0] : clamp(half, pos[k][0] / 100 * W, W - half) / W * 100, y = k === 0 ? yMe / H * 100 : seatY(k);
    const tag = res && s.hand ? s.hand : s.out ? '탈락' : s.last;
    html += `<div class="seat ${k === 0 ? 'me' : ''} ${p.turn === i ? 'turn' : ''} ${s.folded || s.out ? 'dim' : ''} ${win.has(i) ? 'winner' : ''}" data-seat="${i}" style="left:${x}%;top:${y}%">
      <div class="cards">${s.folded && i !== room.me ? '' : s.cards.map((c, j) => card(c, cardCls(c) + (p.seven && k === 0 && c.up ? ' shown ' : ' ') + fresh(`${p.handNo}:${i}:${j}:${c.id || 'b'}`), `style="animation-delay:${j * 60}ms"`)).join('')}</div>
      <div class="plate"><b>${esc(room.players[i].name)}</b><span>${s.chips.toLocaleString()}</span>${p.dealer === i ? '<i class="dealer">D</i>' : ''}${tag ? `<em class="tag ${TAG[tag] || (res && s.hand ? 'madeof' : '')}">${esc(tag)}</em>` : ''}</div></div>`;
    if (s.bet) {
      // 내 베팅 칩은 내 카드 위쪽, 다른 사람 칩은 자리에서 가운데 쪽
      const side = Math.abs(x - 50) > 26 && pos[k][1] > 24;
      const bx = k === 0 ? 50 : flat ? x + (50 - x) * (side ? .4 : 0) : side && k ? (x < 50 ? half * 2 + 24 * S : W - half * 2 - 24 * S) / W * 100 : x;
      const by = k === 0 ? (topMe - 15 * S) / H * 100 : side && pos[k][1] > 24 ? y + 2 : y + (hOp / 2 + 25 * S) / H * 100;
      html += `<div class="bet" data-bet="${i}" style="left:${bx}%;top:${by}%">${chipStack(s.bet)}${s.bet}</div>`;
    }
  });
  const slots = p.seven ? '' : Array.from({ length: 5 }, (_, i) => { const c = p.board[i]; return c ? card(c, cardCls(c) + ' ' + (fresh(`${p.handNo}:b:${c.id}`) && 'flip'), `style="animation-delay:${i < 3 ? i * 90 : 0}ms"`) : '<div class="slot"></div>'; }).join('');
  const winText = res ? res.winners.map(w => `${esc(room.players[w.i].name)} +${w.amt.toLocaleString()}${w.name ? `<br><small>${w.name}</small>` : ''}`).join('<br>') : '';
  const logLine = room.view.log.at(-1) || '';
  html += `<div class="center"><div class="pot">${chipStack(p.pot)}<span>${p.pot.toLocaleString()}</span></div>${slots ? `<div class="board">${slots}</div>` : ''}
    ${room.view.over ? `<div class="win-note">${names(room.view.over.winners)} 최종 우승</div>` : res ? `<div class="win-note">${winText}</div>` : `<div class="note">${esc(logLine)}</div>`}</div>`;
  html += pileHtml(p);
  stage.querySelectorAll(':scope>:not(.felt)').forEach(e => e.remove());
  stage.insertAdjacentHTML('beforeend', html);
  chipMotion(stage, p);
}
// 걸 때는 자리에서 앞으로, 단계가 끝나면 팟으로, 이기면 승자에게 칩이 움직임
function chipMotion(stage, p) {
  const old = fx, spots = {}, r0 = stage.getBoundingClientRect(), mid = q => { const r = stage.querySelector(q)?.getBoundingClientRect(); return r && [r.left - r0.left + r.width / 2, r.top - r0.top + r.height / 2]; };
  p.seats.forEach((s, i) => { if (s.bet) spots[i] = mid(`[data-bet="${i}"]`); });
  fx = { hand: room.code + p.handNo, bets: p.seats.map(s => s.bet), spots, won: !!p.result };
  if (!old || old.hand !== fx.hand || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const run = (a, b, amt, delay = 0) => {
    if (!a || !b) return;
    const el = document.createElement('div'); el.className = 'moving'; el.innerHTML = chipStack(amt); stage.append(el);
    el.animate([{ transform: `translate(${a[0]}px,${a[1]}px)`, opacity: 1 }, { transform: `translate(${b[0]}px,${b[1]}px)`, opacity: 1, offset: .85 }, { transform: `translate(${b[0]}px,${b[1]}px)`, opacity: 0 }], { duration: 480, delay, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'both' }).onfinish = () => el.remove();
  };
  p.seats.forEach((s, i) => {
    if (s.bet > old.bets[i]) {
      const a = mid(`[data-seat="${i}"] .plate`), b = spots[i], el = stage.querySelector(`[data-bet="${i}"]`);
      if (a && b) el.animate([{ translate: `${a[0] - b[0]}px ${a[1] - b[1]}px`, scale: .7 }, { translate: '0 0', scale: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
    } else if (!s.bet && old.bets[i]) run(old.spots[i], mid('.pot'), old.bets[i]);
  });
  if (p.result && !old.won) p.result.winners.forEach(w => { for (let k = 0; k < 4; k++) run(mid('.pot'), mid(`[data-seat="${w.i}"] .plate`), w.amt / 4, 250 + k * 70); });
}

/* ---------- 칩 끌어다 놓기 ---------- */
let stake = { key: '', add: 0, chips: [] };
const chipValues = p => { const u = p.sb || p.ante; return [u, u * 2, u * 5, u * 10]; };
const chipClass = (p, v) => v === 'all' ? 'allin' : 'k' + Math.max(0, chipValues(p).indexOf(v));
function pileHtml(p) {
  if (!raiseOpen || !stake.chips.length) return '';
  // 네 개씩 쌓아 올림
  return `<div class="pile">${stake.chips.slice(-24).map((v, i, a) => `<i class="pchip ${chipClass(p, v)} ${i === a.length - 1 ? 'land' : ''}" style="left:${(i % 4) * 30 - 60}px;top:${-Math.floor(i / 4) * 6}px"></i>`).join('')}<b>+${stake.add}</b></div>`;
}
function stakeLabel() {
  const p = room.view.poker, L = p.legal, b = $('#confirm'); if (!b || !L) return;
  const to = p.cur + stake.add, short = to < L.min;
  b.disabled = !stake.add || short;
  b.textContent = !stake.add ? '칩을 놓아주세요' : short ? `${L.min - to} 더 놓아야 해요` : to >= L.max ? `올인 ${L.max}` : p.cur ? `${stake.add} 레이즈 (총 ${to})` : `${to} 벳`;
}
function shake(big) {
  const el = $('.stage.pk'); if (!el) return;
  el.classList.remove('shake', 'shake-big'); void el.offsetWidth; el.classList.add(big ? 'shake-big' : 'shake');
  navigator.vibrate?.(big ? [60, 40, 140] : 25);
}
function addChip(v) {
  const p = room.view.poker, L = p.legal; if (!L?.canRaise) return;
  const room_ = L.max - p.cur - stake.add;
  if (room_ <= 0) return;
  const all = v === 'all' || v >= room_;
  stake.add += all ? room_ : v;
  if (v === 'all') stake.chips.push(...Array(8).fill('all')); else stake.chips.push(v);
  sfx.chip(); if (all) { beep(110, .5, .12); beep(70, .6, .12, .08); }
  drawTable(); stakeLabel(); shake(all);
}
function bindChips() {
  $('#clear').onclick = () => { stake.add = 0; stake.chips = []; drawTable(); stakeLabel(); };
  $('#confirm').onclick = () => { const p = room.view.poker; const to = Math.min(p.legal.max, p.cur + stake.add); shake(to === p.legal.max); act({ type: 'raise', amount: to }); stake = { key: '', add: 0, chips: [] }; drawTable(); };
  document.querySelectorAll('[data-chip]').forEach(el => el.onpointerdown = e => {
    e.preventDefault();
    const v = el.dataset.chip === 'all' ? 'all' : +el.dataset.chip;
    const fly = el.cloneNode(true); fly.classList.add('fly'); document.body.append(fly);
    const x0 = e.clientX, y0 = e.clientY;
    const move = ev => { fly.style.left = ev.clientX + 'px'; fly.style.top = ev.clientY + 'px'; $('.stage.pk')?.classList.toggle('drop', over(ev)); };
    const over = ev => { const r = $('.stage.pk')?.getBoundingClientRect(); return !!r && ev.clientY < r.bottom && ev.clientY > r.top && ev.clientX > r.left && ev.clientX < r.right; };
    const end = ev => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      fly.remove(); $('.stage.pk')?.classList.remove('drop');
      // 끌어다 놓거나, 살짝 톡 눌러도 올라감
      if (ev.type === 'pointerup' && (over(ev) || Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8)) addChip(v);
    };
    move(e); addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
  stakeLabel();
}

/* ---------- 좋은 패 배너 ---------- */
const BIG_HANDS = ['스트레이트', '백스트레이트', '마운틴', '플러시', '풀하우스', '포카드', '백스트레이트 플러시', '스트레이트 플러시', '로열 스트레이트 플러시'];
function banner(name, who) {
  document.querySelector('.banner')?.remove();
  const el = document.createElement('div');
  el.className = 'banner' + (/포카드|스트레이트 플러시/.test(name) ? ' epic' : '');
  el.innerHTML = `<div>${who ? `<small>${esc(who)}</small>` : ''}<b style="font-size:min(${/포카드|스트레이트 플러시/.test(name) ? 3 : 2.7}rem,${(84 / (name.length + 1)).toFixed(1)}vw)">${esc(name)}!</b></div>`;
  document.body.append(el);
  [523, 784, 1047, 1568].forEach((f, i) => beep(f, .35, .05, i * .07));
  navigator.vibrate?.([30, 30, 90]);
  setTimeout(() => el.remove(), 2400);
}
// 내 패는 완성되는 순간, 남의 패는 승부에서 이겼을 때
function checkBanner(p) {
  const res = p.result;
  const w = res?.winners.find(x => BIG_HANDS.includes(x.name));
  const name = w ? w.name : !res && BIG_HANDS.includes(p.myHand) ? p.myHand : '';
  if (!name) return;
  const i = w ? w.i : room.me, key = `hand:${room.code}:${p.handNo}:${i}:${name}`;
  if (seen.has(key)) return;
  seen.add(key);
  banner(name, i === room.me ? '' : room.players[i].name);
}

/* ---------- 그 밖의 게임 ---------- */
function generic() {
  const v = room.view, n = room.players.length;
  selected = new Set([...selected].filter(id => v.hand.some(c => c.id === id && c.playable !== false)));
  const order = Array.from({ length: n - 1 }, (_, k) => (room.me + 1 + k) % n);
  const bj = room.game === 'blackjack', wheelGame = !bj, H = innerHeight, W = $('#app').clientWidth;
  const mini = !bj && H >= (wide ? 560 : 700);
  const seat = i => { const s = v.seats[i], cnt = parseInt(s.info) || 0; return `<div class="seat ${v.turn.includes(i) ? 'turn' : ''} ${v.over?.winners.includes(i) ? 'winner' : ''}" data-seat="${i}">
    ${s.cards ? `<div class="cards">${s.cards.map((c, j) => card(c, fresh(`o:${i}:${j}:${c.id || 'b'}`))).join('')}</div>` : mini ? `<div class="cards mini">${Array.from({ length: Math.min(7, cnt) }, (_, k, m = Math.min(7, cnt)) => `<div class="card back" style="transform:rotate(${(k - (m - 1) / 2) * 7}deg)"></div>`).join('')}</div>` : ''}<div class="plate"><b>${esc(room.players[i].name)}</b><span>${esc(s.info)}</span></div>${s.bet ? `<div class="obet">${chipStack(s.bet)}${s.bet}</div>` : ''}${s.tag ? `<em class="tag">${esc(s.tag)}</em>` : ''}</div>`; };
  const hw = wide ? clamp(38, Math.min(H * .142, W * .085), 100) : clamp(38, Math.min(H * .088, W * .165), 100);
  $('#app').style.setProperty('--hw', Math.round(bj ? hw * 1.15 : hw) + 'px');
  const mySeat = v.seats[room.me];
  $('#app').innerHTML = `<div class="game cards-game ${bj ? 'g-bj' : ''}">
    ${header(room.series ? roundText() : '')}
    <div class="opps n${order.length}">${order.map(i => seat(i)).join('')}</div>
    <div class="msg ${v.turn.includes(room.me) ? 'mine' : ''}">${esc(v.message)} <span id="count"></span></div>
    ${wheelGame ? tableHtml(v) : `<div class="cloth">${v.table.map(t => `<div><div class="cards">${t.cards.length ? t.cards.map((c, j) => card(c, fresh(`t:${t.label}:${j}:${c.id || 'b'}`))).join('') : '<div class="slot"></div><div class="slot"></div>'}</div><small>${esc(t.label)}</small></div>`).join('')}</div>`}
    <div class="log">${v.log.slice(-5).map(x => `<div>${esc(x)}</div>`).join('')}</div>
    <div class="info" data-seat="${room.me}"><b>${esc(room.players[room.me].name)}</b><span>${esc(mySeat.info)}</span>${mySeat.bet ? `<span class="obet">${chipStack(mySeat.bet)}${mySeat.bet}</span>` : ''}${bj && v.handLabel ? `<strong>${esc(v.handLabel)}</strong>` : ''}${bj && mySeat.tag && /[^0-9]/.test(mySeat.tag) ? `<strong class="res">${esc(mySeat.tag)}</strong>` : ''}</div>
    ${wheelGame ? `<div class="wheel">${v.hand.map(c => card(c, `${!c.playable && v.select ? 'no' : ''} ${selected.has(c.id) ? 'up' : ''}`, `data-id="${c.id}"`)).join('')}</div>` : `<div class="hand">${v.hand.map(c => card(c, fresh(`h:${c.id}`))).join('')}</div>`}
    <div class="actions">${v.over ? `<div class="msg" style="width:100%">${v.over.final ? (v.over.winners.length ? names(v.over.winners) + ' 최종 우승!' : '게임 종료') : v.over.winners.length ? names(v.over.winners) + ' 승리!' : '게임 종료'}${scoreText()}</div>${room.series.end ? overButtons() : '<button class="primary" id="nextg">다음 판</button>'}`
      : `${v.select && v.select.max > 1 ? `<button class="primary" id="play" ${selected.size ? '' : 'disabled'}>${esc(v.select.label)}</button>` : ''}${v.buttons.map((b, i) => `<button class="${b.style || ''}" data-btn="${i}">${esc(b.label)}</button>`).join('')}`}</div></div>`;
  fitCloth();
  if ($('#play')) $('#play').onclick = () => throwCards([...selected]);
  if (wheelGame) { bindWheel(v); tableMotion(v); }
  document.querySelectorAll('[data-btn]').forEach(b => b.onclick = () => act(v.buttons[+b.dataset.btn].action));
  if ($('#nextg')) $('#nextg').onclick = () => { seen.clear(); send({ t: 'nextGame' }); };
  bindHeader(); bindOver(); countdown();
}

/* ---------- 손패 휠 · 던지기 ---------- */
const wheel = { pos: 0, id: '', v: 0, raf: 0, last: 0, turn: false };
let thrown = false, prev = null;
const hash = t => { let h = 7; for (const ch of String(t)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const mod = (a, n) => ((a % n) + n) % n;
const tilt = (id, k = 1) => { const h = hash(id); return `--r:${(h % 37 - 18) * k}deg;--x:${(h >> 6) % 13 - 6}px;--y:${(h >> 10) % 11 - 5}px`; };
function tableHtml(v) {
  const accent = v.accent ? `a${v.accent}` : '';
  const deck = v.deckCount === undefined ? '' : `<div><button class="deck" id="deck" aria-label="뽑기">${Array.from({ length: Math.max(1, Math.min(9, Math.ceil(v.deckCount / 5))) }, (_, i) => `<div class="card back" style="transform:translate(${-i * .7}px,${-i * 2}px)"></div>`).join('')}</button><small>남은 카드 ${v.deckCount}</small></div>`;
  const cards = v.pile || Array.from({ length: Math.min(16, v.pileCount) }, (_, i) => ({ back: 1, id: `d${v.pileCount - Math.min(16, v.pileCount) + i}` }));
  const under = Math.min(6, Math.floor((v.pileCount - cards.length) / 6) + 1);
  const pile = `<div><div class="heap ${accent}" style="--h:${under}">${cards.map((c, i) => card(c, i === cards.length - 1 ? 'top' : '', `style="${tilt(c.id)}"`)).join('')}</div><small>${v.pile ? '낸 카드' : '더미'} ${v.pileCount}</small></div>`;
  const reveal = v.reveal ? `<div class="reveal ${v.reveal.lie ? 'lie' : ''}"><div class="cards">${v.reveal.cards.map((c, j) => card(c, fresh(`rv:${v.pileCount}:${j}:${c.id}:${v.turn}`))).join('')}</div><small>${v.reveal.lie ? '거짓말 적발!' : '진짜였어요'}</small></div>` : '';
  return `<div class="cloth">${deck}${pile}${reveal}</div>`;
}
function wheelGeo() {
  const w = $('.wheel'), n = w ? w.children.length : 0, cw = w?.firstElementChild?.offsetWidth || 60;
  // 바깥 카드의 아랫부분이 잘리지 않을 만큼만 둥글게
  const room_ = w?.firstElementChild ? Math.max(8, w.clientHeight - w.firstElementChild.offsetTop - w.firstElementChild.offsetHeight - cw * .12) : 40;
  const R = Math.max(cw * 7.2, w ? w.clientWidth * 1.05 : 400, w ? (w.clientWidth * .44) ** 2 / (2 * room_) : 0), px = cw * (n > 12 ? 1.08 : 1.32), step = px / R * 180 / Math.PI;
  return { w, n, step, R, wrap: n >= 7, px };
}
function layWheel() {
  const { w, n, step, R, wrap } = wheelGeo(); if (!n) return;
  wheel.pos = wrap ? mod(wheel.pos, n) : Math.max(-.4, Math.min(n - .6, wheel.pos));
  const idx = mod(Math.round(wheel.pos), n), h = w.firstElementChild.offsetHeight;
  [...w.children].forEach((el, j) => {
    let d = j - wheel.pos;
    if (wrap) d = mod(d + n / 2, n) - n / 2;
    const a = Math.abs(d), near = Math.max(0, 1 - a);
    el.style.transformOrigin = `50% ${R}px`;
    const grow = near * .38;
    // 회전축이 아래 멀리 있으므로 확대로 밀려 올라간 만큼 되돌림
    el.style.transform = `translateX(-50%) rotate(${d * step}deg) translateY(${grow * (R - h / 2) - near * 10 - (el.classList.contains('up') ? 18 : 0)}px) scale(${1 + grow})`;
    el.style.zIndex = 100 - Math.round(a * 4);
    el.style.opacity = wrap ? Math.max(0, Math.min(1, (n / 2 - a) * 1.6)) : 1;
    el.classList.toggle('focus', j === idx);
  });
  if (idx !== wheel.last) { wheel.last = idx; beep(1700, .018, .03); if (wheel.moving) navigator.vibrate?.(6); }
  wheel.id = w.children[idx].dataset.id;
}
function spinTo(target) {
  cancelAnimationFrame(wheel.raf);
  const { n, wrap } = wheelGeo(); if (!n) return;
  if (!wrap) target = Math.max(0, Math.min(n - 1, target));
  const from = wheel.pos, dist = target - from, dur = Math.min(900, 200 + Math.abs(dist) * 90), t0 = performance.now();
  wheel.moving = true;
  const f = t => {
    const k = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - (1 - k) ** 3;
    wheel.pos = from + dist * e; layWheel();
    if (k < 1) wheel.raf = requestAnimationFrame(f); else wheel.moving = false;
  };
  wheel.raf = requestAnimationFrame(f);
}
// 가까운 방향으로 돌아서 j번 카드를 가운데로
function spinToCard(j) { const { n, wrap } = wheelGeo(); let d = j - wheel.pos; if (wrap) d = mod(d + n / 2, n) - n / 2; spinTo(wheel.pos + d); }
function bindWheel(v) {
  thrown = false; document.querySelectorAll('.flying').forEach(e => e.remove());
  const w = $('.wheel'), n = v.hand.length;
  cancelAnimationFrame(wheel.raf); wheel.moving = false;
  if (n) {
    const old = prev?.hand || [], added = v.hand.filter(c => !old.includes(c.id));
    const at = v.hand.findIndex(c => c.id === wheel.id);
    if (!prev) wheel.pos = Math.floor((n - 1) / 2);
    else if (at >= 0) wheel.pos = at; else wheel.pos = Math.min(n - 1, Math.max(0, Math.round(wheel.pos)));
    wheel.last = mod(Math.round(wheel.pos), n);
    layWheel();
    const myTurn = !!v.select, focus = v.hand[wheel.last];
    if (prev && added.length && added.length < 8) { spinToCard(v.hand.indexOf(added.at(-1))); added.forEach((c, i) => fly('#deck', `.wheel [data-id="${CSS.escape(c.id)}"]`, { back: 1 }, i * 70)); }
    else if (myTurn && !wheel.turn && !focus.playable) { const j = v.hand.findIndex(c => c.playable); if (j >= 0) spinToCard(j); }
    wheel.turn = myTurn;
  }
  w.onpointerdown = e => {
    if (!n || thrown) return;
    cancelAnimationFrame(wheel.raf); wheel.moving = true;
    const { px } = wheelGeo(), x0 = e.clientX, y0 = e.clientY, p0 = wheel.pos; let lx = x0, lt = e.timeStamp, vel = 0, moved = false;
    const move = ev => {
      if (Math.abs(ev.clientX - x0) > 7) moved = true;
      const dt = Math.max(1, ev.timeStamp - lt); vel = vel * .6 + (ev.clientX - lx) / dt * .4; lx = ev.clientX; lt = ev.timeStamp;
      if (moved) { let q = p0 - (ev.clientX - x0) / px; wheel.pos = q; layWheel(); }
    };
    const end = ev => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (moved) { const kick = ev.timeStamp - lt > 80 ? 0 : -vel * 190 / px; return spinTo(Math.round(wheel.pos + kick)); }
      spinTo(Math.round(wheel.pos));
      if (ev.type !== 'pointerup') return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.wheel .card'); if (!el) return;
      if (y0 - ev.clientY > 200) return;
      el.classList.contains('focus') ? tapCard(el.dataset.id) : spinToCard([...$('.wheel').children].indexOf(el));
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  };
  const draw = v.buttons.find(b => b.action.type === 'draw');
  if ($('#deck')) { $('#deck').disabled = !draw; if (draw) $('#deck').onclick = () => act(draw.action); }
}
function tapCard(id) {
  const v = room.view, c = v.hand.find(x => x.id === id);
  if (!v.select) return toast('내 차례가 아니에요');
  if (!c?.playable) { beep(140, .12, .06); $('.wheel .focus')?.animate([{ translate: '0' }, { translate: '-7px' }, { translate: '7px' }, { translate: '0' }], 200); return toast('지금은 낼 수 없어요'); }
  if (v.select.max === 1) return throwCards([id]);
  if (selected.has(id)) selected.delete(id);
  else { if (selected.size >= v.select.max) return toast(`최대 ${v.select.max}장`); selected.add(id); }
  beep(900, .04, .04);
  document.querySelector(`.wheel [data-id="${CSS.escape(id)}"]`).classList.toggle('up', selected.has(id)); layWheel();
  $('#play').disabled = !selected.size;
}
function throwCards(ids) {
  if (thrown || !ids.length) return;
  const c = room.view.hand.find(x => x.id === ids[0]);
  const go = choice => {
    if (thrown) return;
    thrown = true;
    ids.forEach((id, i) => {
      const sel = `.wheel [data-id="${CSS.escape(id)}"]`, card_ = room.view.hand.find(x => x.id === id);
      fly(sel, '.heap', room.view.select.max > 1 ? { back: 1, id } : card_, i * 80, true);
      const el = document.querySelector(sel); if (el) el.style.visibility = 'hidden';
    });
    navigator.vibrate?.(18);
    setTimeout(() => { beep(170, .1, .12); act({ type: 'play', cards: ids, choice }); }, 330 + (ids.length - 1) * 80);
  };
  if (!c?.choose) return go();
  modal(`<h3>무엇으로 바꿀까요?</h3><div class="row">${c.choose.map(o => `<button style="flex:1;font-size:20px" class="${room.game === 'color' ? 'c' + o.value : ''}" data-v="${o.value}">${o.label}</button>`).join('')}</div>`,
    m => m.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { m.hidden = true; go(b.dataset.v); }));
}
// 카드 한 장을 from에서 to로 날림. stay면 다음 화면이 올 때까지 더미 위에 남겨둠
function fly(from, to, c, delay = 0, stay = false) {
  const a = document.querySelector(from)?.getBoundingClientRect(), b = document.querySelector(to)?.getBoundingClientRect();
  if (!a || !b || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const box = document.createElement('div'); box.innerHTML = card(c, 'flying'); const el = box.firstElementChild;
  const size = stay ? parseFloat(getComputedStyle($('.heap')).width) : 46;
  el.style.setProperty('--cw', size + 'px'); document.body.append(el);
  const at = r => [r.left + r.width / 2, r.top + r.height / 2], [ax, ay] = at(a), [bx, by] = at(b);
  const h = hash(c.id || delay), end = stay ? h % 37 - 18 : 0, tr = (x, y, r, k) => `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${r}deg) scale(${k})`;
  const an = el.animate([
    { transform: tr(ax, ay, 0, stay ? 1.05 : 1), offset: 0 },
    { transform: tr((ax + bx) / 2 + (stay ? 26 : 0), Math.min(ay, by) + Math.abs(ay - by) * .3 - 30, end * .4 - (stay ? 200 : 0), stay ? 1.35 : 1.1), offset: .5 },
    { transform: tr(bx, by, end - (stay ? 360 : 0), stay ? 1 : .8), offset: 1 },
  ], { duration: 360, delay, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'both' });
  an.onfinish = () => { if (!stay) el.remove(); };
  setTimeout(() => el.remove(), 5000);
}
// 다른 사람이 내거나 뽑은 카드가 자리에서 움직이도록
function tableMotion(v) {
  const cur = { hand: v.hand.map(c => c.id), top: v.pile?.at(-1)?.id, pile: v.pileCount, turn: v.turn[0], n: v.seats.map(s => parseInt(s.info) || 0), key: room.code };
  const old = prev; prev = cur;
  if (!old || old.key !== cur.key) return;
  const played = cur.top !== old.top || (!v.pile && cur.pile > old.pile);
  const who = cur.n.findIndex((k, i) => i !== room.me && k < old.n[i]);
  const topEl = $('.heap .top');
  if (played && who >= 0 && topEl) {
    const s = document.querySelector(`.opps [data-seat="${who}"]`)?.getBoundingClientRect(), t = $('.heap').getBoundingClientRect();
    if (s) topEl.animate([{ translate: `${s.left + s.width / 2 - t.left - t.width / 2}px ${s.top + s.height / 2 - t.top - t.height / 2}px`, scale: .5, rotate: '-240deg' }, { scale: 1.3, offset: .65 }, { translate: '0 0', scale: 1, rotate: '0deg' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.3,1)' });
    setTimeout(() => beep(170, .1, .1), 360);
  }
  if ($('#deck')) cur.n.forEach((k, i) => { if (i !== room.me) for (let j = 0; j < Math.min(5, k - old.n[i]); j++) fly('#deck', `.opps [data-seat="${i}"]`, { back: 1 }, j * 80); });
}

// 바닥 카드 크기를 남은 공간에 맞춤
function fitCloth() {
  const c = $('.cloth'); if (!c) return;
  const w = c.clientWidth, h = c.clientHeight, cols = c.children.length;
  c.style.setProperty('--cw', clamp(30, Math.min(w / (cols > 2 ? 4.6 : 3.3), (h - 46) / 1.75), 150) + 'px');
}

let skew = 0, countT;
function countdown() {
  clearInterval(countT);
  const d = room?.view?.deadline; if (!d) return;
  skew = room.now - Date.now();
  const tick = () => { const el = $('#count'); if (el) el.textContent = `${Math.max(0, Math.ceil((d - Date.now() - skew) / 1000))}초`; };
  tick(); countT = setInterval(tick, 500);
}

/* ---------- 판이 끝났을 때 잠깐 보여주는 결과 ---------- */
let resultTimers = [];
function closeResult() { resultTimers.forEach(clearTimeout); resultTimers = []; $('.result')?.remove(); }
function summaryHtml() {
  const r = room.series, chips = isChips(room.game);
  const rows = room.players.map((pl, i) => ({ i, name: pl.name, won: r.won?.[i] || 0, chips: r.chips?.[i] || 0 }))
    .sort((a, b) => chips ? b.chips - a.chips || b.won - a.won : b.won - a.won);
  const key = x => chips ? x.chips : x.won;
  const list = rows.map(x => { const rank = rows.findIndex(y => key(y) === key(x)) + 1, diff = x.chips - 1000;
    return `<tr class="${rank === 1 ? 'top' : ''}"><td>${rank}위</td><th>${esc(x.name)}</th><td>${x.won}승</td>${chips ? `<td><em>${x.chips.toLocaleString()}</em><i class="${diff < 0 ? 'minus' : ''}">${diff > 0 ? '+' : ''}${diff.toLocaleString()}</i></td>` : ''}</tr>`; }).join('');
  const hist = (r.hist || []).map(h => `<li><span>${h.n}판</span>${h.w.length ? names(h.w) : '무승부'}</li>`).join('');
  return `<table><tr><th>순위</th><th>이름</th><th>이긴 판</th>${chips ? '<th>칩</th>' : ''}</tr>${list}</table>${hist ? `<small>판별 승자</small><ol>${hist}</ol>` : ''}`;
}
function resultCard() {
  const v = room.view, p = v.poker, res = p?.result, final = !!(v.over?.final || (v.over && room.series?.end));
  const winners = final || !res ? v.over.winners : res.winners.map(w => w.i);
  const mine = winners.includes(room.me);
  const title = !winners.length ? '게임 종료' : mine ? (winners.length > 1 ? '공동 승리' : final ? '최종 우승' : '승리') : `${names(winners)} ${final ? '최종 우승' : '승리'}`;
  const el = document.createElement('div');
  el.className = `result ${mine ? 'win' : ''} ${final ? 'final' : ''}`;
  if (final) {
    el.innerHTML = `<div role="dialog" aria-label="최종 점수"><small>최종 결과 · ${room.series.hist?.length || 1}판</small><h2>${title}</h2>${summaryHtml()}<button class="primary">확인</button></div>`;
    return el;
  }
  let rows;
  if (res && !final) rows = res.winners.map(w => [w.i, `+${w.amt.toLocaleString()}`, w.name]);
  else {
    const score = p ? p.seats.map(s => s.chips) : room.series?.score;
    rows = score ? score.map((n, i) => [i, p ? n.toLocaleString() : `${n}승`, '', n]).sort((a, b) => b[3] - a[3])
      : v.seats.map((s, i) => [i, s.info, s.tag && /[^0-9]/.test(s.tag) ? s.tag : '']);
  }
  el.innerHTML = `<div role="status"><small>이번 판 결과</small><h2>${title}</h2>${rows.map(([i, a, b]) => `<p class="${winners.includes(i) ? 'top' : ''}"><b>${esc(room.players[i].name)}</b><span>${esc(b || '')}</span><em>${esc(a)}</em></p>`).join('')}</div>`;
  return el;
}
function reopenSummary() {
  closeResult();
  const el = resultCard(); document.body.append(el); el.querySelector('button').onclick = closeResult;
}
function showResult() {
  closeResult();
  const code = room.code, final = !!(room.view.over?.final || (room.view.over && room.series?.end));
  const open = () => {
    if (!room || room.code !== code || !(room.view.poker?.result || room.view.over)) return;
    if ($('.banner')) return resultTimers.push(setTimeout(open, 300)); // 족보 배너가 지나간 뒤에
    const el = resultCard(); document.body.append(el);
    if (final) return void (el.querySelector('button').onclick = closeResult); // 최종 점수는 확인을 누를 때까지
    el.firstChild.onclick = closeResult;
    resultTimers.push(setTimeout(() => el.classList.add('bye'), 2300), setTimeout(closeResult, 2600));
  };
  resultTimers.push(setTimeout(open, 800));
}

function render() {
  if (!room) { closeResult(); return home(); }
  if (!room.started) { closeResult(); seen.clear(); prev = null; return lobby(); }
  const v = room.view, p = v.poker;
  const myTurn = p ? !!p.legal : !!(v.select || (v.buttons.length && v.turn.includes(room.me)));
  const resKey = p?.result ? `${room.code}:${p.handNo}` : v.over ? `${room.code}:over` : '';
  if (resKey && resKey !== resultSeen) { if ((p?.result?.winners || []).some(w => w.i === room.me) || v.over?.winners.includes(room.me)) sfx.win(); else sfx.chip(); }
  else if (myTurn && !lastTurn) { sfx.turn(); navigator.vibrate?.(60); }
  else sfx[p ? 'chip' : 'deal']();
  const ended = resKey && resKey !== resultSeen;
  if (!resKey) closeResult();
  resultSeen = resKey; lastTurn = myTurn;
  const moves = p ? p.seats.map((x, i) => i !== room.me && /레이즈|올인|벳/.test(x.last) ? `${room.code}:${p.handNo}:${p.street ?? p.board.length}:${i}:${x.bet}:${x.last}` : '').filter(Boolean) : [];
  const hit = moves.filter(k => !seen.has(k)); hit.forEach(k => seen.add(k));
  if (p) { if (!p.legal) raiseOpen = false; poker(); if (hit.length && !resKey) shake(hit.some(k => k.endsWith('올인'))); checkBanner(p); } else generic();
  if (v.over && room.series?.end) { const bar = $('.actions'); bar?.insertAdjacentHTML('afterbegin', '<button id="sum">점수 정리</button>'); if ($('#sum')) $('#sum').onclick = reopenSummary; }
  if (ended && !Tutorial.on) showResult();
}
let resizeT;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { layout(); if (room?.started) room.view.poker ? poker() : generic(); }, 60); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
home(); if (token) send({ t: 'auth' });
