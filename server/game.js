// Authoritative rules for one Raja Rani room. No networking in here:
// the server hands in `notify` (state changed) and a scheduler, so tests can drive the clock.
import { randomBytes, randomInt } from 'node:crypto';

export const SEATS = 5;
export const ROLES = ['raja', 'rani', 'manthiri', 'police', 'thirudan'];
export const POINTS = { raja: 1000, rani: 800, manthiri: 600, police: 300, thirudan: 0 };

export const TIMING = {
  assign: 5200,       // shuffle and deal animation
  reveal: 30000,      // look at your chit; ends early when everyone is ready
  turn: 60000,        // a player's time to choose
  awayTurn: 15000,    // same, when that player is disconnected
  leftTurn: 2500,     // same, when that player has left for good
  botMin: 2600, botMax: 4600,
  exchange: 7400,     // wrong guess animation
  found: 4200,        // correct guess animation
  caught: 5600,       // the arrest that ends the round
};

// A player with this name (any letter case) may ask to see everyone's character.
export const SEER_NAME = 'varun';

const BOT_NAMES = ['Kannan', 'Meena', 'Velu', 'Selvi', 'Bharathi', 'Muthu', 'Kayal', 'Anbu'];

export class GameError extends Error {}

export function shuffle(list, rand = randomInt) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function cleanName(raw) {
  return [...String(raw ?? '').normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim()]
    .slice(0, 14).join('').trim();
}

const realClock = {
  now: () => Date.now(),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (t) => clearTimeout(t),
};

export class Room {
  constructor(code, { notify = () => {}, clock = realClock, rand = randomInt, timing = {} } = {}) {
    this.code = code;
    this.notify = notify;
    this.clock = clock;
    this.rand = rand;
    this.t = { ...TIMING, ...timing };
    this.players = [];
    this.hostId = null;
    this.phase = 'lobby';     // lobby | assign | reveal | guess | exchange | found | results
    this.round = 0;
    this.stage = 0;           // index in ROLES of the character who is searching
    this.seekerId = null;
    this.turn = 0;            // increases with every turn, so a late click cannot hit the next one
    this.event = null;
    this.eventSeq = 0;
    this.history = [];
    this.timer = null;
    this.deadline = null;
  }

  // ---------- seats ----------
  player(id) { return this.players.find((p) => p.id === id); }
  get playing() { return this.phase !== 'lobby' && this.phase !== 'results'; }

  addPlayer(rawName, { bot = false } = {}) {
    const name = cleanName(rawName);
    if (!name) throw new GameError('Enter a name to play.');
    if (this.playing) throw new GameError('A round is being played in that room. Try again when it ends.');
    if (this.players.length >= SEATS) throw new GameError('That room already has five players.');
    if (this.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      throw new GameError(`Someone in that room is already called ${name}. Pick another name.`);
    }
    const seat = [0, 1, 2, 3, 4].find((s) => !this.players.some((p) => p.seat === s));
    const p = {
      id: randomBytes(6).toString('hex'), token: randomBytes(18).toString('hex'),
      name, seat, bot, connected: true, left: false, ready: bot,
      score: 0, roundPoints: null, role: null, knows: new Map(),
    };
    this.players.push(p);
    this.players.sort((a, b) => a.seat - b.seat);
    if (!this.hostId && !bot) this.hostId = p.id;
    this.notify();
    return p;
  }

  addBots(byId) {
    this.#hostOnly(byId);
    if (this.playing) throw new GameError('Wait for the round to end.');
    const names = shuffle(BOT_NAMES, this.rand).filter((n) => !this.players.some((p) => p.name.toLowerCase() === n.toLowerCase()));
    while (this.players.length < SEATS) this.addPlayer(names.pop(), { bot: true });
    this.#maybeReplay();
  }

  remove(byId, targetId) {
    this.#hostOnly(byId);
    if (this.playing) throw new GameError('Players can only be removed between rounds.');
    if (targetId === byId) throw new GameError('Use Leave to give up your own seat.');
    this.#drop(targetId);
    this.notify();
  }

  leave(id) {
    const p = this.player(id);
    if (!p) return;
    p.connected = false;
    if (this.playing) {
      p.left = true;          // the seat is played automatically until the round ends
      p.token = null;
      this.#passHost();
      this.#hurry(p, this.t.leftTurn);
      this.#maybeBegin();
    } else {
      this.#drop(id);
    }
    this.notify();
  }

  setConnected(id, connected) {
    const p = this.player(id);
    if (!p || p.left || p.connected === connected) return;
    p.connected = connected;
    if (!connected) {
      this.#passHost();
      this.#hurry(p, this.t.awayTurn);
      this.#maybeBegin();
    } else if (!this.player(this.hostId)?.connected) {
      this.hostId = id;
    }
    this.notify();
  }

  get humansOnline() { return this.players.some((p) => !p.bot && p.connected); }

  #drop(id) {
    this.players = this.players.filter((p) => p.id !== id);
    this.#passHost();
  }
  #passHost() {
    if (this.player(this.hostId)?.connected) return;
    const next = this.players.find((p) => !p.bot && p.connected);
    if (next) this.hostId = next.id;
    else if (!this.player(this.hostId)) this.hostId = null;
  }
  #hostOnly(id) {
    if (id !== this.hostId) throw new GameError('Only the host can do that.');
  }

  // ---------- round flow ----------
  start(byId) {
    this.#hostOnly(byId);
    if (this.phase !== 'lobby') throw new GameError('The game has already started.');
    this.#beginRound();
  }

  #beginRound() {
    if (this.players.length !== SEATS) throw new GameError('Raja Rani needs exactly five players.');
    const away = this.players.find((p) => !p.connected);
    if (away) throw new GameError(`${away.name} is disconnected. Wait for them or free the seat.`);
    this.round += 1;
    this.stage = 0;
    this.seekerId = null;
    this.event = null;
    const deal = shuffle(ROLES, this.rand);
    this.players.forEach((p, i) => {
      p.role = deal[i];
      p.roundPoints = null;
      p.ready = p.bot;
      p.knows = new Map();
    });
    this.#go('assign', this.t.assign, () => this.#go('reveal', this.t.reveal, () => this.#nextTurn()));
  }

  ready(id) {
    const p = this.player(id);
    if (!p) return;
    if (this.phase === 'reveal') {
      p.ready = true;
      if (!this.#maybeBegin()) this.notify();
    } else if (this.phase === 'results') {
      p.ready = true;
      if (!this.#maybeReplay()) this.notify();
    }
  }
  #maybeBegin() {
    if (this.phase !== 'reveal' || !this.players.every((p) => p.ready || !p.connected)) return false;
    this.#nextTurn();
    return true;
  }
  #maybeReplay() {
    if (this.phase !== 'results' || this.players.length !== SEATS) return false;
    if (!this.players.every((p) => p.ready && p.connected)) return false;
    this.#beginRound();
    return true;
  }

  #nextTurn() {
    const seeker = this.players.find((p) => p.role === ROLES[this.stage]);
    this.seekerId = seeker.id;
    this.turn += 1;
    let ms = this.t.turn;
    if (seeker.left) ms = this.t.leftTurn;
    else if (!seeker.connected) ms = this.t.awayTurn;
    else if (seeker.bot) ms = this.t.botMin + this.rand(this.t.botMax - this.t.botMin + 1);
    this.#go('guess', ms, () => this.guess(seeker.id, this.#autoPick(seeker), this.turn));
  }

  /** Players whose character is still secret: the only ones who can be chosen. */
  suspects() {
    return this.players.filter((p) => ROLES.indexOf(p.role) > this.stage);
  }

  /** Choice for bots and for turns that run out. Uses only what that player has seen for themselves. */
  #autoPick(seeker) {
    const goal = ROLES[this.stage + 1];
    const open = this.suspects();
    const sure = open.find((p) => seeker.knows.get(p.id) === goal);
    const pool = sure ? [sure] : open.filter((p) => !seeker.knows.has(p.id));
    const from = pool.length ? pool : open;
    return from[this.rand(from.length)].id;
  }

  guess(byId, targetId, turn) {
    if (this.phase !== 'guess' || turn !== this.turn) throw new GameError('That turn is already over.');
    if (byId !== this.seekerId) throw new GameError('It is not your turn.');
    const seeker = this.player(byId);
    const target = this.suspects().find((p) => p.id === targetId);
    if (!target) throw new GameError('Choose a player whose character is still hidden.');

    const from = ROLES[this.stage];
    const goal = ROLES[this.stage + 1];
    const base = { id: ++this.eventSeq, actorId: seeker.id, targetId: target.id, role: from, goal };

    if (target.role !== goal) {
      this.#exchange(seeker, target);
      this.event = { ...base, type: 'exchange' };
      this.#go('exchange', this.t.exchange, () => this.#nextTurn());
      return;
    }

    this.#award(seeker);
    const last = goal === 'thirudan';
    if (last) this.#award(target);
    this.event = { ...base, type: last ? 'caught' : 'found', points: POINTS[from] };
    this.#go('found', last ? this.t.caught : this.t.found, () => {
      if (last) return this.#finish();
      this.stage += 1;
      this.#nextTurn();
    });
  }

  #exchange(a, b) {
    // Everyone's private knowledge follows the chits, since the swap itself is public.
    for (const p of this.players) {
      const ka = p.knows.get(a.id), kb = p.knows.get(b.id);
      p.knows.delete(a.id); p.knows.delete(b.id);
      if (kb && p !== a) p.knows.set(a.id, kb);
      if (ka && p !== b) p.knows.set(b.id, ka);
    }
    [a.role, b.role] = [b.role, a.role];
    a.knows.set(b.id, b.role); a.knows.delete(a.id);
    b.knows.set(a.id, a.role); b.knows.delete(b.id);
  }

  #award(p) {
    p.roundPoints = POINTS[p.role];
    p.score += p.roundPoints;
  }

  #finish() {
    this.history.push({
      round: this.round,
      rows: this.players.map((p) => ({ id: p.id, name: p.name, role: p.role, points: p.roundPoints })),
    });
    if (this.history.length > 50) this.history.shift();
    this.players.forEach((p) => { p.ready = p.bot; });
    this.seekerId = null;
    this.phase = 'results';
    this.#clearTimer();
    this.players.filter((p) => p.left).forEach((p) => this.#drop(p.id));
    this.notify();
  }

  // ---------- timers ----------
  #clearTimer() {
    if (this.timer !== null) this.clock.clear(this.timer);
    this.timer = null; this.deadline = null; this.onTime = null;
  }
  #arm(ms, fn) {
    this.#clearTimer();
    this.deadline = this.clock.now() + ms;
    this.onTime = fn;
    this.timer = this.clock.set(() => { this.timer = null; fn(); }, ms);
  }
  #go(phase, ms, then) {
    this.phase = phase;
    this.#arm(ms, then);
    this.notify();
  }
  /** Shorten the current turn when the player holding it goes away. */
  #hurry(p, ms) {
    if (this.phase === 'guess' && p.id === this.seekerId && this.deadline - this.clock.now() > ms) this.#arm(ms, this.onTime);
  }
  destroy() { this.#clearTimer(); }

  // ---------- what one player is allowed to see ----------
  isPublic(p) {
    if (!p.role) return false;
    if (this.phase === 'results') return true;
    if (!['guess', 'exchange', 'found'].includes(this.phase)) return false;
    return ROLES.indexOf(p.role) <= this.stage + (this.phase === 'found' ? 1 : 0);
  }

  canSeeOthers(p) { return !p.bot && p.name.toLowerCase() === SEER_NAME; }

  /** The other players' characters, only for the seer and only while a round is being played. */
  othersFor(id) {
    const me = this.player(id);
    if (!me || !this.canSeeOthers(me)) throw new GameError('You cannot see the other players\' characters.');
    if (!this.playing || this.phase === 'assign') throw new GameError('The characters have not been dealt yet.');
    return this.players.filter((p) => p.id !== id).map((p) => ({ id: p.id, role: p.role }));
  }

  viewFor(id) {
    const me = this.player(id);
    if (!me) return null;
    const mine = this.phase === 'lobby' || this.phase === 'assign' ? null : me.role;
    let event = this.event && ['exchange', 'found'].includes(this.phase) ? { ...this.event } : null;
    if (event?.type === 'exchange' && (id === event.actorId || id === event.targetId)) {
      const other = this.player(id === event.actorId ? event.targetId : event.actorId);
      event.gave = other.role;
      event.got = me.role;
    }
    return {
      code: this.code, phase: this.phase, round: this.round, stage: this.stage,
      seekerId: this.seekerId, turn: this.turn,
      remaining: this.deadline === null ? null : Math.max(0, this.deadline - this.clock.now()),
      you: { id, role: mine, host: id === this.hostId, ready: me.ready, seer: this.canSeeOthers(me) },
      suspects: this.phase === 'guess' ? this.suspects().map((p) => p.id) : [],
      players: this.players.map((p) => ({
        id: p.id, name: p.name, seat: p.seat, bot: p.bot, host: p.id === this.hostId,
        connected: p.connected, ready: p.ready, score: p.score, roundPoints: p.roundPoints,
        role: this.isPublic(p) ? p.role : null,
      })),
      event, history: this.history,
    };
  }
}
