'use strict';
// 서버 없이 동작하는 포커 연습 한 판
const Tutorial = (() => {
  const C = s => s.split(' ').map(x => ({ id: x, r: x.slice(0, -1), s: x.slice(-1) }));
  const HERO = C('AS KS'), OPP = C('QH JH'), B = C('QS JD 4S 2H 10S'), back = () => [{ back: 1 }, { back: 1 }];
  const seat = (chips, cards, o = {}) => ({ chips, bet: 0, folded: false, out: false, last: '', cards, hand: '', ...o });
  const S = [
    { t: '<b>텍사스 홀덤</b>에 온 걸 환영해요. 내 카드 2장과 가운데 공용 카드 5장 중 <b>가장 좋은 5장</b>으로 겨룹니다. 상대를 모두 폴드시켜도 이겨요.', next: '시작', board: 0, pot: 0, me: seat(1000, []), a: seat(1000, []), b: seat(1000, []) },
    { t: '<b>블라인드</b>: D(딜러 버튼) 왼쪽 두 사람은 카드를 보기 전에 10, 20칩을 먼저 냅니다. 그래서 매 판 걸린 칩이 생겨요. 버튼은 판마다 한 칸씩 돌아요.', next: '카드 받기', board: 0, pot: 30, me: seat(1000, []), a: seat(990, [], { bet: 10, last: 'SB' }), b: seat(980, [], { bet: 20, last: 'BB' }) },
    { t: '<b>프리플랍</b>. A♠ K♠는 아주 강한 시작 패예요. 20을 맞춰 내는 <b>콜</b>을 눌러보세요. (버리려면 폴드, 더 올리려면 레이즈)', need: 'call', call: 20, board: 0, pot: 30, me: seat(1000, HERO), a: seat(990, back(), { bet: 10 }), b: seat(980, back(), { bet: 20 }) },
    { t: '<b>플랍</b>: 공용 카드 3장이 열렸어요. ♠가 4장이라 한 장만 더 오면 <b>플러시</b>! 상대가 베팅하지 않았으니 돈 없이 넘기는 <b>체크</b>를 누르세요.', need: 'call', call: 0, board: 3, pot: 50, me: seat(980, HERO), a: seat(990, [], { folded: true, last: '폴드' }), b: seat(980, back(), { last: '체크' }) },
    { t: '<b>턴</b>: 상대가 30을 걸었어요. ♠(9장)나 10(남은 3장)이 오면 크게 강해져요. 총 80칩이 걸린 판에 30이면 해볼 만해요. <b>콜!</b>', need: 'call', call: 30, board: 4, pot: 80, me: seat(980, HERO), a: seat(990, [], { folded: true }), b: seat(950, back(), { bet: 30, last: '벳' }) },
    { t: '<b>리버</b>: 마지막 카드 10♠! <b>플러시</b> 완성이에요. 강한 패일 땐 걸어서 더 받아야죠. <b>벳</b>을 눌러 80을 걸어보세요.', need: 'raise', call: 0, board: 5, pot: 110, me: seat(950, HERO), a: seat(990, [], { folded: true }), b: seat(950, back(), { last: '체크' }) },
    { t: '상대가 콜해서 <b>쇼다운</b>! 플러시가 투 페어를 이겨 팟 270을 가져왔어요. 빛나는 5장이 내 최종 패예요.', next: '핵심 팁 보기', board: 5, pot: 270, show: true, me: seat(1140, HERO), a: seat(990, [], { folded: true }), b: seat(870, OPP, { hand: '투 페어' }) },
    { t: '<b>초보 팁</b><br>① 약한 패는 과감히 폴드 ② 버튼(D)처럼 늦게 행동할수록 유리 ③ 콜 금액이 팟에 비해 작을 때만 기다리기 ④ 가끔은 블러프<br>헷갈리면 오른쪽 위 <b>족보</b>를 누르세요.', next: '튜토리얼 끝내기', board: 5, pot: 0, me: seat(1140, HERO), a: seat(990, []), b: seat(870, []) },
  ];
  let i = 0, saved = null;
  const api = {
    on: false,
    start() { saved = room; api.on = true; i = 0; seen.clear(); show(); },
    stop() { api.on = false; room = saved; seen.clear(); render(); },
    coach() {
      const s = S[i];
      return `<div class="coach"><span class="muted">${i + 1} / ${S.length}</span> ${s.t}${s.next && !s.show ? ` <button class="small primary hl" id="tnext">${s.next}</button>` : ''}</div>`;
    },
    highlight() {
      const s = S[i];
      document.querySelectorAll('.actions button').forEach(b => { const hit = s.need === b.id || Boolean(s.show && b.id === 'next'); b.disabled = !hit; b.classList.toggle('hl', hit); if (s.show && hit) b.textContent = s.next; });
      if ($('#tnext')) $('#tnext').onclick = () => api.act('next');
    },
    act(kind) {
      const s = S[i];
      if (s.need ? kind !== s.need : kind !== 'next') return;
      if (i === S.length - 1) return api.stop();
      i++; sfx.chip(); show();
    },
    ranks(note = '') {
      const L = [['로열 스트레이트 플러시', 'AS KS QS JS 10S', '같은 무늬 10·J·Q·K·A'], ['스트레이트 플러시', '9H 8H 7H 6H 5H', '같은 무늬 연속 5장'], ['포카드', 'QS QH QD QC 3S', '같은 숫자 4장'], ['풀하우스', 'KS KH KD 4C 4S', '트리플 + 페어'], ['플러시', 'AD JD 8D 5D 2D', '같은 무늬 5장'], ['스트레이트', '10S 9H 8D 7C 6S', '연속 숫자 5장'], ['트리플', '7S 7H 7D KC 2S', '같은 숫자 3장'], ['투 페어', 'JS JH 5D 5C AS', '페어 2개'], ['원 페어', '9S 9H AD 6C 3S', '페어 1개'], ['하이카드', 'AS JH 8D 5C 2S', '가장 높은 카드']];
      if (note) { // 세븐 포커(국내) 순서
        L.splice(1, 0, ['백스트레이트 플러시', 'AH 2H 3H 4H 5H', '같은 무늬 A~5']);
        L.splice(L.findIndex(x => x[0] === '스트레이트'), 0, ['마운틴', '10S JH QD KC AS', '10~A 연속'], ['백스트레이트', 'AS 2H 3D 4C 5S', 'A~5 연속']);
      }
      const p = room?.view?.poker, now = p?.myHand;
      const KEY = { 포카드: 4, 트리플: 3, '투 페어': 4, '원 페어': 2, 하이카드: 1 }; // 족보를 이루는 앞쪽 카드 수
      modal(`<h2>${note ? '세븐 포커' : '홀덤'} 족보</h2><p class="muted">위로 갈수록 강해요. 같은 족보면 숫자가 높은 쪽이 이겨요.</p>
        ${now ? `<div class="nowline">지금 내 패 <b>${now}</b>${p.myDetail ? ` <span>${p.myDetail}</span>` : ''}</div>` : ''}
        <div class="ranks">${L.map(([n, c, d], k) => `<div class="rank ${n === now ? 'now' : ''}"><i>${k + 1}</i><div class="cards">${C(c).map((x, q) => card(x, q >= (KEY[n] || 5) ? 'faded' : '')).join('')}</div><div><b>${n}</b><span>${d}</span></div></div>`).join('')}</div>${note ? `<p class="muted">${note}</p>` : ''}`);
      $('#modal .sheet').classList.add('ranksheet');
      $('#modal .now')?.scrollIntoView({ block: 'nearest' });
    },
  };
  function show() {
    const s = S[i];
    room = {
      title: '포커', game: 'poker', me: 0, host: 0, started: true, players: [{ name: '나' }, { name: 'AI1' }, { name: 'AI2' }],
      view: {
        over: null, log: [],
        poker: {
          handNo: 1, sb: 10, bb: 20, dealer: 0, turn: s.need ? 0 : -1, board: B.slice(0, s.board), pot: s.pot, cur: s.call ? Math.max(s.a.bet, s.b.bet) : 0,
          seats: [s.me, s.a, s.b],
          myHand: s.me.cards.length ? ['하이카드', '', '', '하이카드', '하이카드', '플러시'][s.board] || '하이카드' : '',
          result: s.show ? { winners: [{ i: 0, amt: 270, name: '플러시' }], bestCards: ['AS', 'KS', 'QS', '4S', '10S'] } : null,
          legal: s.need ? { toCall: s.call, min: 80, max: s.me.chips, canRaise: true } : null,
        },
      },
    };
    raiseOpen = false; poker();
  }
  return api;
})();
