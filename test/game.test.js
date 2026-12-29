import test from 'node:test';
import assert from 'node:assert/strict';
import { POINTS, ROLES, Room, cleanName } from '../server/game.js';

function fakeClock() {
  let now = 0, n = 0; const q = new Map();
  return {
    now: () => now, set: (fn, ms) => (q.set(++n, { at: now + ms, fn }), n), clear: (t) => q.delete(t),
    next() { const [id, j] = [...q].sort((a, b) => a[1].at - b[1].at)[0] ?? []; if (!j) return false; q.delete(id); now = j.at; j.fn(); return true; },
  };
}
function table(names = ['Asha', 'Bala', 'Chitra', 'Dev', 'Ezhil']) {
  const clock = fakeClock();
  const room = new Room('TEST', { clock });
  const ps = names.map((n) => room.addPlayer(n));
  return { clock, room, ps };
}
const holder = (room, role) => room.players.find((p) => p.role === role);
function toFirstTurn({ room, ps, clock }) {
  room.start(ps[0].id); clock.next(); ps.forEach((p) => room.ready(p.id));
  assert.equal(room.phase, 'guess');
}

test('needs exactly five players, host starts', () => {
  const { room, ps } = table(['A', 'B', 'C', 'D']);
  assert.throws(() => room.start(ps[0].id), /exactly five/);
  const e = room.addPlayer('E');
  assert.throws(() => room.addPlayer('F'), /five players/);
  assert.throws(() => room.start(e.id), /host/);
  room.start(ps[0].id);
  assert.equal(room.phase, 'assign');
  assert.throws(() => room.start(ps[0].id), /already/);
});

test('names are cleaned and unique', () => {
  assert.equal(cleanName('  a\n\u200b b  '), 'a b');
  const { room } = table(['A']);
  assert.throws(() => room.addPlayer('a'), /already called/);
  assert.throws(() => room.addPlayer('   '), /Enter a name/);
});

test('perfect round awards 1000, 800, 600, 300, 0', () => {
  const g = table(); toFirstTurn(g);
  for (let s = 0; s < 4; s++) {
    const by = holder(g.room, ROLES[s]), to = holder(g.room, ROLES[s + 1]);
    assert.equal(g.room.seekerId, by.id);
    g.room.guess(by.id, to.id, g.room.turn);
    assert.equal(by.score, POINTS[ROLES[s]]);
    g.clock.next();
  }
  assert.equal(g.room.phase, 'results');
  for (const p of g.room.players) assert.equal(p.roundPoints, POINTS[p.role]);
});

test('wrong guess swaps the two characters and the new holder guesses', () => {
  const g = table(); toFirstTurn(g);
  const raja = holder(g.room, 'raja'), thief = holder(g.room, 'thirudan');
  g.room.guess(raja.id, thief.id, g.room.turn);
  assert.equal(thief.role, 'raja'); assert.equal(raja.role, 'thirudan');
  assert.equal(raja.score + thief.score, 0);
  assert.equal(g.room.phase, 'exchange');
  g.clock.next();
  assert.equal(g.room.seekerId, thief.id);
  assert.equal(g.room.stage, 0);
  const rani = holder(g.room, 'rani');
  g.room.guess(thief.id, rani.id, g.room.turn);
  assert.equal(thief.score, 1000); assert.equal(raja.score, 0);
});

test('rejects wrong player, settled target, self and stale turn', () => {
  const g = table(); toFirstTurn(g);
  const raja = holder(g.room, 'raja'), rani = holder(g.room, 'rani');
  assert.throws(() => g.room.guess(rani.id, raja.id, g.room.turn), /not your turn/);
  assert.throws(() => g.room.guess(raja.id, raja.id, g.room.turn), /still hidden/);
  const old = g.room.turn;
  g.room.guess(raja.id, rani.id, old);
  assert.throws(() => g.room.guess(raja.id, rani.id, old), /over/);
  g.clock.next();
  assert.throws(() => g.room.guess(rani.id, raja.id, g.room.turn), /still hidden/);
  assert.throws(() => g.room.guess(rani.id, holder(g.room, 'manthiri').id, old), /over/);
});

test('views never carry another player\'s secret character', () => {
  for (let i = 0; i < 150; i++) {
    const clock = fakeClock();
    let room;
    const check = () => {
      if (!room || room.players.length < 5) return;
      for (const me of room.players) {
        const v = room.viewFor(me.id);
        for (const p of v.players) {
          const real = room.player(p.id);
          if (p.role) { assert.equal(p.role, real.role); assert.ok(room.isPublic(real)); }
          const idx = ROLES.indexOf(real.role);
          const open = room.phase === 'results' || (['guess', 'exchange'].includes(room.phase) && idx <= room.stage) || (room.phase === 'found' && idx <= room.stage + 1);
          if (!open) assert.equal(p.role, null);
        }
        if (v.event?.type === 'exchange') {
          const inIt = [v.event.actorId, v.event.targetId].includes(me.id);
          assert.equal('gave' in v.event, inIt);
          if (inIt) assert.equal(v.event.got, me.role);
        }
        if (['lobby', 'assign'].includes(room.phase)) assert.equal(v.you.role, null);
        assert.ok(!JSON.stringify(v).includes(me.token));
      }
    };
    room = new Room('T', { clock, notify: check });
    const a = room.addPlayer('Host'); room.addBots(a.id); room.start(a.id);
    let steps = 0;
    while (room.phase !== 'results') {
      assert.deepEqual(room.players.map((p) => p.role).sort(), [...ROLES].sort());
      assert.ok(clock.next()); assert.ok(++steps < 500);
    }
    assert.equal(room.players.reduce((s, p) => s + p.score, 0), 2700);
  }
});

test('scores add up over rounds and everyone must ask to play again', () => {
  const g = table();
  const play = () => { while (g.room.phase !== 'results') g.clock.next(); };
  g.room.start(g.ps[0].id); play();
  g.ps.slice(0, 4).forEach((p) => g.room.ready(p.id));
  assert.equal(g.room.phase, 'results');
  g.room.ready(g.ps[4].id);
  assert.equal(g.room.phase, 'assign'); assert.equal(g.room.round, 2);
  play();
  assert.equal(g.room.players.reduce((s, p) => s + p.score, 0), 5400);
  for (const p of g.room.players) {
    assert.equal(p.score, g.room.history.reduce((s, h) => s + h.rows.find((r) => r.id === p.id).points, 0));
  }
});

test('leaving mid-round: seat is played out, host passes on, seat then opens', () => {
  const g = table(); toFirstTurn(g);
  g.room.leave(g.ps[0].id);
  assert.notEqual(g.room.hostId, g.ps[0].id);
  while (g.room.phase !== 'results') assert.ok(g.clock.next());
  assert.equal(g.room.players.length, 4);
  g.room.players.forEach((p) => g.room.ready(p.id));
  assert.equal(g.room.phase, 'results');
  const n = g.room.addPlayer('New'); g.room.ready(n.id);
  assert.equal(g.room.phase, 'assign');
});

test('disconnected seeker gets a shorter turn and keeps the seat', () => {
  const g = table(); toFirstTurn(g);
  const s = g.room.player(g.room.seekerId);
  g.room.setConnected(s.id, false);
  assert.ok(g.room.viewFor(s.id).remaining <= 15000);
  g.room.setConnected(s.id, true);
  assert.equal(g.room.player(s.id).connected, true);
});

test('only a player named Varun can ask for the other characters', () => {
  const g = table(['Asha', 'vArUn', 'Chitra', 'Dev', 'Varun2']);
  const [asha, varun] = g.ps;
  assert.throws(() => g.room.othersFor(varun.id), /not been dealt/);
  toFirstTurn(g);
  assert.deepEqual(g.room.othersFor(varun.id), g.room.players.filter((p) => p !== varun).map((p) => ({ id: p.id, role: p.role })));
  for (const p of g.ps) if (p !== varun) assert.throws(() => g.room.othersFor(p.id), /cannot see/);
  assert.equal(g.room.viewFor(varun.id).you.seer, true);
  assert.equal(g.room.viewFor(asha.id).you.seer, false);
  // the ordinary view stays secret, even for Varun
  for (const p of g.room.viewFor(varun.id).players) if (!g.room.isPublic(g.room.player(p.id))) assert.equal(p.role, null);
});
