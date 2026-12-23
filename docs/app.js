'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const CV = { skip: '⊘', rev: '⇄', d2: '+2', wild: '★', w4: '+4' };
const GAMES = [
  ['poker', '포커', '텍사스 홀덤 · 2~8명'], ['blackjack', '블랙잭', '21에 가깝게 · 1~7명'], ['doubt', '다우트', '거짓말 간파 · 2~6명'],
  ['color', '컬러 카드', '색·숫자 맞추기 · 2~8명'], ['onecard', '원카드', '먼저 비우기 · 2~6명'],
];
const RULES = {
  blackjack: '합이 21에 가까운 쪽이 이겨요. A는 1 또는 11, J·Q·K는 10. 딜러는 17 이상이면 멈춥니다. 블랙잭은 1.5배. 더블은 베팅을 두 배로 하고 한 장만 더 받아요.',
  doubt: 'A, 2, 3 … K 순서로 선언할 숫자가 정해져요. 1~4장을 뒤집어 내며 거짓말도 가능합니다. 누군가 “다우트!”를 외쳐 거짓이면 낸 사람이, 진짜면 외친 사람이 더미를 가져가요. 8초 안에 외치지 않으면 넘어갑니다. 먼저 손을 비우면 승리.',
  color: '바닥 카드와 색이나 모양이 같으면 낼 수 있어요. +4는 지금 색 카드가 없을 때만. 두 장 이하일 때 “마지막 한 장!”을 외치세요. 안 외치고 한 장이 되면 지적당해 2장을 받아요. +2, +4는 겹쳐 쌓지 않아요.',
  onecard: '무늬나 숫자가 같으면 낼 수 있어요. 공격: 2(+2) A(+3) ♠A(+5) 흑백조커(+5) 컬러조커(+7). 같거나 더 센 공격 카드로 넘길 수 있어요. J 건너뛰기, Q 방향전환, K 한 번 더, 7 무늬 변경. 20장이 되면 파산.',
};

let room = null, selected = new Set(), raiseOpen = false, game = 'poker', seen = new Set(), lastTurn = false, resultSeen = '';
const store = (s, k, v) => { try { if (v === undefined) return window[s].getItem(k); window[s].setItem(k, v); } catch { return null; } };
let muted = store('localStorage', 'muted') === '1';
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
  try {
    const r = await rpc(register ? 'cardroom_register' : 'cardroom_login', { p_nickname: n, p_pin: p });
    if (!r.ok) return toast(AUTH_ERR[r.error] || '로그인하지 못했어요');
    token = r.token; store('localStorage', 'cr-auth', token); send({ t: 'auth' });
  } catch { toast('서버에 연결할 수 없어요'); }
}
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
    const res = await fetch(`${SB.url}/functions/v1/cardroom`, { method: 'POST', headers: sbHeaders(), body: JSON.stringify({ code: curCode, ...o, token }) });
    const data = await res.json();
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
    if (!room || room.view?.over && !m.view?.over) { seen.clear(); selected.clear(); }
    room = m; if (!Tutorial.on) render();
  } else if (m.t === 'gone') { forget(); if (m.text) toast(m.text); home(); }
  else if (m.t === 'error') { toast(m.text); if (!room) pendingCode = ''; }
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
function home() {
  room = null;
  const account = token
    ? `<div class="box me-box"><div><b>${esc(nick || '접속 중…')}</b><div class="muted" id="rec">&nbsp;</div></div><button class="small" id="logout">로그아웃</button></div>`
    : `<div class="box"><input type="text" id="nick" maxlength="10" placeholder="닉네임" autocomplete="username"><input type="password" id="pin" inputmode="numeric" maxlength="12" placeholder="숫자 비밀번호 (4~12자리)" autocomplete="current-password">
      <div class="row"><button class="primary" style="flex:1" id="login">로그인</button><button style="flex:1" id="signup">가입</button></div></div>`;
  $('#app').innerHTML = `<div class="scroll"><div class="wrap">
    <div class="brand"><h1>CardRoom</h1></div>
    ${account}
    <button class="rankbtn" id="rank">랭킹보드<span>승패 순위 보기</span></button>
    <button class="hero ${game === 'poker' ? 'sel' : ''}" data-game="poker"><span class="fan">${card({ r: 'A', s: 'S' })}${card({ r: 'K', s: 'H' })}</span><h2>포커</h2><p>텍사스 홀덤 · 2~8명</p></button>
    <div class="grid">${GAMES.slice(1).map(g => `<button class="tile ${game === g[0] ? 'sel' : ''}" data-game="${g[0]}"><b>${g[1]}</b><span>${g[2]}</span></button>`).join('')}</div>
    <div class="row"><button class="primary" style="flex:1" id="solo">AI와 바로 시작</button><button style="flex:1" id="make">친구 초대방</button></div>
    <div class="box"><div class="row"><input type="text" id="code" maxlength="5" placeholder="초대 코드 5자리" value="${esc(pendingCode)}" autocapitalize="characters"><button id="join">참가</button></div></div>
    <div class="row"><button style="flex:1" id="tut">포커 튜토리얼</button><button style="flex:1" id="ranks">족보</button></div>
    <p class="muted" style="text-align:center">칩은 게임 점수일 뿐 현금 가치가 없어요.</p>
  </div></div>`;
  const need = fn => () => authed ? fn() : toast(token ? '접속 중이에요. 잠시만요' : '먼저 로그인해 주세요');
  $('#app').querySelectorAll('[data-game]').forEach(b => b.onclick = () => { game = b.dataset.game; const y = $('.scroll').scrollTop; const v = [$('#nick')?.value, $('#pin')?.value]; home(); if ($('#nick')) { $('#nick').value = v[0]; $('#pin').value = v[1]; } $('.scroll').scrollTop = y; });
  $('#make').onclick = need(() => send({ t: 'create', game }));
  $('#solo').onclick = need(() => { send({ t: 'create', game }); for (let i = 0; i < (game === 'poker' ? 3 : game === 'blackjack' ? 0 : 2); i++) send({ t: 'addBot' }); send({ t: 'start' }); });
  $('#join').onclick = need(() => send({ t: 'join', code: $('#code').value }));
  $('#tut').onclick = () => Tutorial.start();
  $('#ranks').onclick = () => Tutorial.ranks();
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
      <div class="muted">${room.players.length} / ${room.max}명</div>
      ${host ? `<button id="bot" ${room.players.length >= room.max ? 'disabled' : ''}>+ AI 추가</button>` : ''}</div>
    ${host ? `<button class="primary" id="start" ${room.players.length < room.min || !room.allReady ? 'disabled' : ''}>${room.allReady ? '게임 시작' : '모두 준비하면 시작할 수 있어요'}</button>` : `<button class="${room.players[room.me].ready ? '' : 'primary'}" id="ready">${room.players[room.me].ready ? '준비 취소' : '준비완료'}</button>`}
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
    $('#bot').onclick = () => send({ t: 'addBot' });
    $('#start').onclick = () => send({ t: 'start' });
    $('#app').querySelectorAll('[data-kick]').forEach(b => b.onclick = () => send({ t: 'kick', seat: +b.dataset.kick }));
  }
}

function header(sub) {
  return `<header><button class="small ghost" id="leave">←</button><div class="title">${esc(room.title)}<small>${sub}</small></div>
  <button class="small ghost" id="help">${room.game === 'poker' ? '족보' : '규칙'}</button><button class="small ghost" id="snd" aria-label="소리">${muted ? '소리 끔' : '소리'}</button></header>`;
}
function bindHeader() {
  $('#leave').onclick = () => {
    if (Tutorial.on) return Tutorial.stop();
    modal(`<h3>게임에서 나갈까요?</h3><p class="muted">내 자리는 AI가 이어받아요.</p><button class="danger" id="yes">나가기</button>`, m => $('#yes', m).onclick = () => { m.hidden = true; send({ t: 'leave' }); });
  };
  $('#help').onclick = () => room.game === 'poker' ? Tutorial.ranks() : modal(`<h3>${esc(room.title)} 규칙</h3><p>${RULES[room.game]}</p>`);
  $('#snd').onclick = () => { muted = !muted; store('localStorage', 'muted', muted ? '1' : '0'); render(); };
}
const overButtons = () => room.me === room.host
  ? `<button class="primary" id="again" ${room.allReady ? '' : 'disabled'}>${room.allReady ? '한 판 더' : '친구 준비 대기'}</button><button id="tolobby">대기실로</button>`
  : `<button class="${room.players[room.me].ready ? '' : 'primary'}" id="rdy">${room.players[room.me].ready ? '준비 취소' : '준비완료'}</button>`;
function bindOver() { if ($('#rdy')) $('#rdy').onclick = () => send({ t: 'ready', on: !room.players[room.me].ready }); if ($('#again')) $('#again').onclick = () => { seen.clear(); send({ t: 'start' }); }; if ($('#tolobby')) $('#tolobby').onclick = () => send({ t: 'lobby' }); }

/* ---------- 포커 ---------- */
// 세로 화면 좌석 위치(%) — 나(아래)부터 시계 방향
const TALL = {
  2: [[50, 86], [50, 10]], 3: [[50, 86], [14, 24], [86, 24]], 4: [[50, 86], [12, 38], [50, 10], [88, 38]],
  5: [[50, 86], [12, 65], [22, 14], [78, 14], [88, 65]], 6: [[50, 86], [12, 68], [12, 28], [50, 9], [88, 28], [88, 68]],
  7: [[50, 86], [12, 69], [12, 33], [28, 10], [72, 10], [88, 33], [88, 69]], 8: [[50, 86], [12, 70], [12, 34], [17, 14], [50, 9], [83, 14], [88, 34], [88, 70]],
};
function poker() {
  const v = room.view, p = v.poker, n = room.players.length, res = p.result, L = p.legal;
  const tut = Tutorial.on;
  $('#app').innerHTML = `<div class="pkwrap" style="display:flex;flex-direction:column;height:100%;min-height:0">
    ${header(tut ? '튜토리얼' : `#${p.handNo} · ${p.sb}/${p.bb}`)}
    ${tut ? Tutorial.coach() : ''}
    <div class="stage pk"><div class="felt"></div></div><div class="bar"></div></div>`;
  // 하단 조작부
  const me = p.seats[room.me];
  let actions = '';
  if (v.over) actions = overButtons();
  else if (res) actions = `<button class="primary" id="next">다음 판</button>`;
  else if (L) actions = `<button id="fold" class="danger">폴드</button><button id="call">${L.toCall ? `콜 ${L.toCall}` : '체크'}</button>${L.canRaise ? `<button id="raise" class="primary">${p.cur ? '레이즈' : '벳'}</button>` : ''}`;
  else actions = `<span class="muted" style="align-self:center">${me.out ? '관전 중' : me.folded ? '이번 판은 폴드했어요' : p.turn >= 0 ? esc(room.players[p.turn].name) + ' 차례…' : '…'}</span>`;
  const amount = L ? Math.max(L.min, Math.min(L.max, room.raiseAmt || L.min)) : 0;
  $('.bar').innerHTML = `<div class="info"><span>${p.myHand ? `내 패 <b>${p.myHand}</b>` : ''}</span></div>
    ${raiseOpen && L?.canRaise ? `<div class="raise"><div class="row"><button data-to="${L.min}">최소</button><button data-to="${p.cur + Math.round((p.pot + L.toCall) / 2)}">½ 팟</button><button data-to="${p.cur + p.pot + L.toCall}">팟</button><button data-to="${L.max}">올인</button></div>
      <input type="range" id="range" min="${L.min}" max="${L.max}" value="${amount}" aria-label="금액"><button class="primary" id="confirm"></button></div>` : ''}
    <div class="actions">${actions}</div>`;
  if ($('#fold')) $('#fold').onclick = () => L.toCall ? act({ type: 'fold' }) : modal(`<h3>체크할 수 있는데 폴드할까요?</h3><button class="danger" id="yes">폴드</button>`, m => $('#yes', m).onclick = () => { m.hidden = true; act({ type: 'fold' }); });
  if ($('#call')) $('#call').onclick = () => tut ? Tutorial.act('call') : act({ type: 'call' });
  if ($('#raise')) $('#raise').onclick = () => { if (tut) return Tutorial.act('raise'); raiseOpen = !raiseOpen; room.raiseAmt = 0; poker(); };
  if ($('#next')) $('#next').onclick = () => tut ? Tutorial.act('next') : act({ type: 'next' });
  if ($('#range')) {
    let val = amount;
    const set = x => { val = Math.max(L.min, Math.min(L.max, Math.round(x))); room.raiseAmt = val; $('#range').value = val; $('#confirm').textContent = val === L.max ? `올인 ${val}` : `${val}(으)로 ${p.cur ? '레이즈' : '벳'}`; };
    $('#range').oninput = e => set(+e.target.value);
    document.querySelectorAll('[data-to]').forEach(b => b.onclick = () => set(+b.dataset.to));
    $('#confirm').onclick = () => act({ type: 'raise', amount: val });
    set(amount);
  }
  if (tut) Tutorial.highlight();
  bindHeader(); bindOver();
  drawTable();
}
function drawTable() {
  const stage = $('.stage.pk'); if (!stage) return;
  const p = room.view.poker, n = room.players.length, res = p.result;
  const W = stage.clientWidth, H = stage.clientHeight;
  stage.style.setProperty('--cw', Math.max(30, Math.min(58, (W * .9 - 16) / 5, H * .1)) + 'px');
  stage.style.setProperty('--mcw', Math.max(40, Math.min(76, W * .16, H * .115)) + 'px');
  stage.style.setProperty('--ocw', Math.max(24, Math.min(46, W * .088, H * .1)) + 'px');
  const pos = TALL[n];
  const win = new Set(res ? res.winners.map(w => w.i) : []);
  const glow = new Set(res?.bestCards || []);
  const cardCls = c => c.back || !glow.size ? '' : glow.has(c.id) ? 'glow' : 'faded';
  let html = '';
  p.seats.forEach((s, i) => {
    const k = (i - room.me + n) % n, [x, y] = pos[k];
    const tag = res && s.hand ? s.hand : s.out ? '탈락' : s.last;
    html += `<div class="seat ${k === 0 ? 'me' : ''} ${p.turn === i ? 'turn' : ''} ${s.folded || s.out ? 'dim' : ''} ${win.has(i) ? 'winner' : ''}" data-seat="${i}" style="left:${x}%;top:${y}%">
      <div class="cards">${s.folded && i !== room.me ? '' : s.cards.map((c, j) => card(c, cardCls(c) + ' ' + fresh(`${p.handNo}:${i}:${j}:${c.id || 'b'}`))).join('')}</div>
      <div class="plate"><b>${esc(room.players[i].name)}</b><span>${s.chips.toLocaleString()}</span>${p.dealer === i ? '<i class="dealer">D</i>' : ''}${tag ? `<em class="tag" style="font-style:normal">${esc(tag)}</em>` : ''}</div></div>`;
    if (s.bet) {
      // 내 베팅 칩은 내 카드 위쪽에
      const side = Math.abs(x - 50) > 30;
      const bx = k === 0 ? 50 : side ? (x < 50 ? 31 : 69) : x;
      const by = k === 0 ? 66 : y + (side ? 2 : 13);
      html += `<div class="bet" style="left:${bx}%;top:${by}%"><i class="chip"></i>${s.bet}</div>`;
    }
  });
  const slots = Array.from({ length: 5 }, (_, i) => { const c = p.board[i]; return c ? card(c, cardCls(c) + ' ' + fresh(`${p.handNo}:b:${c.id}`)) : '<div class="slot"></div>'; }).join('');
  const winText = res ? res.winners.map(w => `${esc(room.players[w.i].name)} +${w.amt}${w.name ? `<br><small>${w.name}</small>` : ''}`).join('<br>') : '';
  const logLine = room.view.log.at(-1) || '';
  html += `<div class="center"><div class="pot">팟 ${p.pot.toLocaleString()}</div><div class="board">${slots}</div>
    ${room.view.over ? `<div class="win-note">${esc(room.players[room.view.over.winners[0]].name)} 최종 우승</div>` : res ? `<div class="win-note">${winText}</div>` : `<div class="note">${esc(logLine)}</div>`}</div>`;
  stage.querySelectorAll(':scope>:not(.felt)').forEach(e => e.remove());
  stage.insertAdjacentHTML('beforeend', html);
}

/* ---------- 그 밖의 게임 ---------- */
function generic() {
  const v = room.view, n = room.players.length;
  const oldScroll = $('.hand')?.scrollLeft || 0;
  selected = new Set([...selected].filter(id => v.hand.some(c => c.id === id && c.playable !== false)));
  const order = Array.from({ length: n - 1 }, (_, k) => (room.me + 1 + k) % n);
  const seat = (i, mine) => { const s = v.seats[i]; return `<div class="seat ${v.turn.includes(i) ? 'turn' : ''} ${v.over?.winners.includes(i) ? 'winner' : ''}" data-seat="${i}">
    ${s.cards && !mine ? `<div class="cards">${s.cards.map(c => card(c)).join('')}</div>` : ''}<div class="plate"><b>${esc(room.players[i].name)}</b><span>${esc(s.info)}</span></div>${s.tag ? `<em class="tag" style="font-style:normal">${esc(s.tag)}</em>` : ''}</div>`; };
  const bj = room.game === 'blackjack';
  const cw = Math.round(Math.max(40, Math.min(66, innerHeight * .085, $('#app').clientWidth * .14)));
  $('#app').style.setProperty('--cw', cw + 'px');
  $('#app').innerHTML = `${header('')}
    <div class="table"><div class="opps">${order.map(i => seat(i)).join('')}</div>
      <div class="msg">${esc(v.message)} <span id="count" class="muted"></span></div>
      <div class="piles">${v.table.map(t => `<div><div class="cards">${t.cards.map((c, j) => card(c, fresh(`t:${t.label}:${j}:${c.id || 'b'}`))).join('')}</div>${esc(t.label)}</div>`).join('')}</div>
      <div class="log">${v.log.slice(-4).map(esc).join('<br>')}</div></div>
    <div class="bar"><div class="info"><span><b data-seat="${room.me}" style="position:relative">${esc(room.players[room.me].name)}</b> · ${esc(v.seats[room.me].info)} ${esc(bj ? v.handLabel : '')} ${esc(v.seats[room.me].tag && bj ? '· ' + v.seats[room.me].tag : '')}</span></div>
      <div class="hand ${v.hand.length > 7 ? 'tight' : ''}">${v.hand.map(c => card(c, `${c.playable === false && v.select ? 'no' : ''} ${selected.has(c.id) ? 'up' : ''}`, `data-id="${c.id}"`)).join('')}</div>
      <div class="actions">${v.over ? `<div class="msg" style="width:100%">${v.over.winners.length ? v.over.winners.map(i => esc(room.players[i].name)).join(', ') + ' 승리!' : '게임 종료'}</div>${overButtons()}`
        : `${v.select ? `<button class="primary" id="play" ${selected.size ? '' : 'disabled'}>${esc(v.select.label)}</button>` : ''}${v.buttons.map((b, i) => `<button class="${b.style || ''}" data-btn="${i}">${esc(b.label)}</button>`).join('')}`}</div></div>`;
  $('.hand').scrollLeft = oldScroll;
  document.querySelectorAll('.hand .card').forEach(el => el.onclick = () => {
    const c = v.hand.find(x => x.id === el.dataset.id);
    if (!v.select) return;
    if (!c.playable) return toast('지금은 낼 수 없어요');
    if (selected.has(c.id)) selected.delete(c.id);
    else { if (v.select.max === 1) selected.clear(); if (selected.size >= v.select.max) return toast(`최대 ${v.select.max}장`); selected.add(c.id); }
    generic();
  });
  if ($('#play')) $('#play').onclick = () => {
    const ids = [...selected], c = v.hand.find(x => x.id === ids[0]);
    if (!c?.choose) return act({ type: 'play', cards: ids });
    modal(`<h3>무엇으로 바꿀까요?</h3><div class="row">${c.choose.map(o => `<button style="flex:1;font-size:20px" class="${{ R: 'cR', Y: 'cY', G: 'cG', B: 'cB' }[o.value] && room.game === 'color' ? 'c' + o.value : ''}" data-v="${o.value}">${o.label}</button>`).join('')}</div>`,
      m => m.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { m.hidden = true; act({ type: 'play', cards: ids, choice: b.dataset.v }); }));
  };
  document.querySelectorAll('[data-btn]').forEach(b => b.onclick = () => act(v.buttons[+b.dataset.btn].action));
  bindHeader(); bindOver(); countdown();
}
let skew = 0, countT;
function countdown() {
  clearInterval(countT);
  const d = room?.view?.deadline; if (!d) return;
  skew = room.now - Date.now();
  const tick = () => { const el = $('#count'); if (el) el.textContent = `${Math.max(0, Math.ceil((d - Date.now() - skew) / 1000))}초`; };
  tick(); countT = setInterval(tick, 500);
}

function render() {
  if (!room) return home();
  if (!room.started) { seen.clear(); return lobby(); }
  const v = room.view, p = v.poker;
  const myTurn = p ? !!p.legal : !!(v.select || (v.buttons.length && v.turn.includes(room.me)));
  const resKey = p?.result ? `${room.code}:${p.handNo}` : v.over ? `${room.code}:over` : '';
  if (resKey && resKey !== resultSeen) { if ((p?.result?.winners || []).some(w => w.i === room.me) || v.over?.winners.includes(room.me)) sfx.win(); else sfx.chip(); }
  else if (myTurn && !lastTurn) { sfx.turn(); navigator.vibrate?.(60); }
  else sfx[p ? 'chip' : 'deal']();
  resultSeen = resKey; lastTurn = myTurn;
  if (p) { if (!p.legal) raiseOpen = false; poker(); } else generic();
}
addEventListener('resize', () => { if (room?.started) room.view.poker ? drawTable() : generic(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
home(); if (token) send({ t: 'auth' });
