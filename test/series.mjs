// 판 수 설정: 정한 판까지 치면 끝나고 최종 우승자가 나오는지
import assert from 'assert';
import { build } from 'esbuild';
await build({ entryPoints: ['src/edge.js'], bundle: true, format: 'esm', outfile: '/tmp/edge-test.mjs', logLevel: 'error' });
const { createHandler } = await import('/tmp/edge-test.mjs');
const rooms = {};
globalThis.fetch = async (u, o) => {
  const fn = u.split('/').pop(), a = JSON.parse(o.body);
  let v = null;
  if (fn === 'cardroom_me') v = { id: 'u1', nickname: '지수' };
  else if (fn === 'cardroom_room_get') v = rooms[a.p_code] ? structuredClone(rooms[a.p_code]) : null;
  else if (fn === 'cardroom_room_save') { rooms[a.p_code] = a.p_data && { data: structuredClone(a.p_data), version: a.p_version + 1 }; v = true; }
  return new Response(JSON.stringify(v));
};
const h = createHandler({ url: 'http://x', key: 'k', botDelay: -1 });
const post = async m => (await (await h(new Request('http://x', { method: 'POST', body: JSON.stringify({ token: 't', ...m }) }))).json()).msgs;
const last = msgs => msgs.filter(m => m.t === 'room').at(-1);
const G = {};
for (const k of ['poker', 'seven', 'blackjack', 'doubt', 'color', 'onecard']) G[k] = (await import(`../games/${k}.js`)).default;
for (const [game, rounds] of [['poker', 5], ['seven', 5], ['blackjack', 5], ['onecard', 3], ['color', 3], ['doubt', 3], ['onecard', 1]]) {
  const code = (await post({ t: 'create', game, size: 2, rounds }))[0].code;
  await post({ t: 'addBot', code });
  let room = last(await post({ t: 'start', code })), nexts = 0;
  for (let k = 0; k < 20000 && !(room.series.end); k++) {
    const d = rooms[code].data, s = d.state;
    if (s.deadline && s.phase === 'challenge') s.deadline = Date.now() - 1;
    let a = null;
    if (s.over) { a = 'nextGame'; }
    else if (G[game].actors(s).includes(0)) a = G[game].bot(s, 0);
    else if (s.result || s.phase === 'done') a = { type: 'next' };
    if (a === 'nextGame') nexts++;
    const msgs = await post(a === 'nextGame' ? { t: 'nextGame', code } : a ? { t: 'action', code, a } : { t: 'tick', code });
    room = last(msgs) || room;
  }
  assert(room.series.end, `${game} 끝나지 않음`);
  const s = rooms[code].data.state;
  if (game === 'poker' || game === 'seven') assert(s.over || s.handNo === rounds, `${game} hands ${s.handNo}`);
  else if (game === 'blackjack') assert(s.over || s.round === rounds);
  else { assert.strictEqual(rooms[code].data.played, rounds); assert.strictEqual(nexts, rounds - 1); }
  assert(room.view.over, `${game} 최종 결과 없음`);
  const after = JSON.stringify(rooms[code].data.state);
  await post({ t: 'action', code, a: { type: 'next' } });
  await post({ t: 'nextGame', code });
  assert.strictEqual(JSON.stringify(rooms[code].data.state), after, `${game} 끝난 뒤에도 진행됨`);
  console.log(game, rounds, 'ok', room.series.score || room.view.over.winners);
  await post({ t: 'leave', code });
}
console.log('series ok');
