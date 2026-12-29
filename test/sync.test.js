// Five real WebSocket clients against the real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createGameServer } from '../server/index.js';

const timing = { assign: 20, reveal: 3000, exchange: 20, found: 20, caught: 20 };

function client(url) {
  const ws = new WebSocket(url); const c = { ws, state: null, log: [], waits: [] };
  c.send = (m) => ws.send(JSON.stringify(m));
  c.until = (f, ms = 4000) => new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('timed out waiting: ' + f)), ms);
    const w = () => { if (f(c)) { clearTimeout(t); c.waits = c.waits.filter((x) => x !== w); ok(c); } };
    c.waits.push(w); w();
  });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); c.log.push(m); c.last = m; if (m.t === 'state') c.state = m.state; if (m.t === 'joined') c.joined = m; [...c.waits].forEach((w) => w()); };
  c.open = new Promise((ok) => { ws.onopen = ok; });
  return c;
}

test('five clients stay in step through a round, a drop and a replay', async () => {
  const server = createGameServer({ timing }); server.listen(0); await once(server, 'listening');
  const base = `localhost:${server.address().port}`; const url = `ws://${base}`;
  try {
    const cs = Array.from({ length: 5 }, () => client(url));
    await Promise.all(cs.map((c) => c.open));
    cs[0].send({ t: 'create', name: 'P0' });
    await cs[0].until((c) => c.state);
    const code = cs[0].joined.code;
    for (let i = 1; i < 5; i++) { cs[i].send({ t: 'join', code: code.toLowerCase(), name: 'P' + i }); await cs[i].until((c) => c.state); }
    const extra = client(url); await extra.open;
    extra.send({ t: 'join', code, name: 'Sixth' });
    await extra.until((c) => c.last?.t === 'error');
    extra.send({ t: 'join', code: 'ZZZZ', name: 'X' }); extra.ws.close();

    cs[0].send({ t: 'start' });
    await Promise.all(cs.map((c) => c.until((x) => x.state.phase === 'reveal')));
    assert.equal(new Set(cs.map((c) => c.state.you.role)).size, 5);
    for (const c of cs) assert.ok(c.state.players.every((p) => p.role === null));

    // one player drops and comes back to the same hidden character
    const was = cs[3].state.you.role, { token } = cs[3].joined;
    cs[3].ws.close();
    await cs[0].until((x) => x.state.players.some((p) => !p.connected));
    cs[3] = client(url); await cs[3].open;
    cs[3].send({ t: 'resume', code, token });
    await cs[3].until((c) => c.state);
    assert.equal(cs[3].state.you.role, was);

    cs.forEach((c) => c.send({ t: 'ready' }));
    let turns = 0;
    while (true) {
      await Promise.all(cs.map((c) => c.until((x) => ['guess', 'results'].includes(x.state.phase))));
      if (cs[0].state.phase === 'results') break;
      const turn = Math.max(...cs.map((c) => c.state.turn));
      await Promise.all(cs.map((c) => c.until((x) => x.state.turn === turn)));
      const shared = cs.map((c) => JSON.stringify({ ...c.state, you: 0, remaining: 0, event: 0 }));
      assert.equal(new Set(shared).size, 1, 'all clients hold the same public state');
      const me = cs.find((c) => c.state.you.id === c.state.seekerId);
      const pick = me.state.suspects[Math.floor(Math.random() * me.state.suspects.length)];
      me.send({ t: 'guess', targetId: pick, turn }); me.send({ t: 'guess', targetId: pick, turn });
      await Promise.all(cs.map((c) => c.until((x) => x.state.turn > turn || x.state.phase === 'results')));
      assert.ok(++turns < 300);
    }
    assert.equal(cs[4].state.players.reduce((s, p) => s + p.score, 0), 2700);
    cs.forEach((c) => c.send({ t: 'ready' }));
    await Promise.all(cs.map((c) => c.until((x) => x.state.round === 2)));

    assert.equal((await fetch(`http://${base}/..%2fpackage.json`)).status, 404);
    assert.equal((await fetch(`http://${base}/%2e%2e%5cpackage.json`)).status, 404);
    cs.forEach((c) => c.ws.close());
  } finally { server.stop(); }
});
