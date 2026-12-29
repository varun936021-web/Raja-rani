import { play, sound, toggle, unlock } from './audio.js';

const ROLES = ['raja', 'rani', 'manthiri', 'police', 'thirudan'];
const R = {
  raja: { en: 'Raja', ta: 'ராஜா', pts: 1000, c: '#8c1030', job: 'Find the Rani.' },
  rani: { en: 'Rani', ta: 'ராணி', pts: 800, c: '#0a6a56', job: 'Stay hidden from the Raja, then find the Manthiri.' },
  manthiri: { en: 'Manthiri', ta: 'மந்திரி', pts: 600, c: '#1d3f94', job: 'Stay hidden until the Rani finds you, then find the Police.' },
  police: { en: 'Police', ta: 'போலீஸ்', pts: 300, c: '#8a5a26', job: 'Wait for the Manthiri, then catch the Thirudan.' },
  thirudan: { en: 'Thirudan', ta: 'திருடன்', pts: 0, c: '#43244f', job: 'You score nothing if you are caught. Get someone to swap with you.' },
};
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Number(n).toLocaleString('en-IN');
const mem = {
  get(k) { try { return sessionStorage.getItem(k) ?? localStorage.getItem(k); } catch { return null; } },
  has(k) { try { return sessionStorage.getItem(k) !== null; } catch { return false; } },
  set(k, v) { try { sessionStorage.setItem(k, v); localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  del(k) { try { const v = sessionStorage.getItem(k); if (localStorage.getItem(k) === v) localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* storage blocked */ } },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let S = null;            // latest state from the server
let screen = 'home';     // home | create | join while outside a room; results | leaderboard | again after a round
let stage = null, pics = {}, lan = [], pick = null, peek = false, flipped = false, formError = '', swapShown = null, deadline = null, total = 1, online = false;
let others = null;       // the other players' characters, while Varun has them open
let draftName = mem.get('rr-name') ?? '', draftCode = (new URLSearchParams(location.search).get('room') ?? '').toUpperCase().slice(0, 4);
if (draftCode) screen = 'join';

// ---------- connection ----------
let ws, retry = 0, quiet = false;
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => {
    online = true; retry = 0; const seat = JSON.parse(mem.get('rr-seat') ?? 'null');
    // An invitation link for another room wins over a remembered seat.
    if (seat && (S || !draftCode || draftCode === seat.code)) send({ t: 'resume', ...seat, soft: !mem.has('rr-seat') }); else render();
  };
  ws.onmessage = (e) => receive(JSON.parse(e.data));
  ws.onclose = () => { online = false; if (quiet) return; if (S) toast('Connection lost. Reconnecting…', 60000); setTimeout(connect, Math.min(8000, 500 * 2 ** retry++)); };
}
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); else toast('Not connected yet. Trying again…'); };

function receive(m) {
  if (m.t === 'joined') { mem.set('rr-seat', JSON.stringify({ code: m.code, token: m.token })); lan = m.lan; formError = ''; toast(''); history.replaceState(null, '', '/'); draftCode = ''; }
  else if (m.t === 'state') { const prev = S; S = m.state; onState(prev); }
  else if (m.t === 'others') { if (S && m.turn === S.turn && m.phase === S.phase) { others = m.list; render(); } }
  else if (m.t === 'error') { if (S) toast(m.message); else { formError = m.message; render(); } }
  else if (m.t === 'noresume') { mem.del('rr-seat'); if (S) toast('That room has closed.'); goHome(); if (draftCode) go('join'); }
  else if (m.t === 'left') goHome();
  else if (m.t === 'removed') { mem.del('rr-seat'); goHome(); toast('The host freed your seat.'); }
  else if (m.t === 'elsewhere') { quiet = true; ws.close(); S = null; screen = 'home'; homeCast(); render(); toast('You are playing in another tab. Reload here to take the seat back.', 60000); }
}
function goHome() { mem.del('rr-seat'); S = null; screen = 'home'; pick = null; peek = false; others = null; swapShown = null; stage?.clearJail(); homeCast(); render(); }

// ---------- state to stage ----------
const P = (id) => S.players.find((p) => p.id === id);
const seatOf = (id) => P(id)?.seat ?? 0;
function homeCast() {
  if (!stage) return; const cast = stage.tall ? ['manthiri', 'police', 'thirudan', 'raja', 'rani'] : ['manthiri', 'rani', 'raja', 'police', 'thirudan'];
  cast.forEach((r, i) => stage.show(i, r)); stage.focus(null); stage.setSelectable([]); stage.select(null);
}
function onState(prev) {
  const first = !prev, moved = first || prev.phase !== S.phase || prev.turn !== S.turn || prev.round !== S.round;
  if (moved) {
    pick = null; swapShown = null; others = null; if (S.phase !== 'guess') peek = false; if (S.phase === 'reveal') flipped = false; if (S.phase === 'results') screen = 'results';
    total = Math.max(1000, S.remaining ?? 1); if (S.phase === 'guess' && first) total = 60000;
    if (S.phase === 'guess' && S.suspects.length === 1 && S.seekerId === S.you.id) pick = S.suspects[0];
  }
  deadline = S.remaining === null ? null : performance.now() + S.remaining;
  if (!first && S.players.length > prev.players.length) play('join');
  if (moved) enter(first); else if (['lobby', 'results'].includes(S.phase)) seats();
  render();
}
const seats = (o) => [0, 1, 2, 3, 4].forEach((i) => { const p = S.players.find((x) => x.seat === i); stage?.show(i, p ? p.role ?? 'wood' : null, o); });

function enter(first) {
  stage?.chits(!['lobby', 'results', 'assign'].includes(S.phase));
  const ev = S.event, st = stage; st?.setSelectable([]); st?.select(null);
  const at = (ms, fn) => { const s = S.turn + S.phase + S.round; setTimeout(() => { if (S && s === S.turn + S.phase + S.round) fn(); }, ms); };
  switch (S.phase) {
    case 'assign': st?.clearJail(); st?.focus(null); seats(); if (!first) { at(500, () => { play('shuffle'); st?.deal(() => play('deal')); }); } else st?.chits(true); break;
    case 'guess':
      seats(); st?.clearJail(); st?.focus(seatOf(S.seekerId)); play('turn'); if (S.seekerId === S.you.id) buzz();
      if (S.seekerId === S.you.id) st?.setSelectable(S.suspects.map(seatOf)); if (pick) st?.select(seatOf(pick)); say(headline()); break;
    case 'exchange': {
      play('wrong'); say(`${P(ev.actorId).name} guessed ${P(ev.targetId).name}. Not the ${R[ev.goal].en}. They exchange characters.`);
      if (first) { swapShown = ev.got ? 'up' : 'swap'; seats(); break; }
      at(1500, () => play('exchange')); at(3800, () => play('crown')); at(3500, () => { swapShown = 'swap'; render(); if (ev.got) at(500, () => { swapShown = 'up'; play('flip'); render(); }); });
      if (st) { st.select(seatOf(ev.targetId)); at(1200, () => st.select(null)); st.exchange(seatOf(ev.actorId), seatOf(ev.targetId), ev.role); } break;
    }
    case 'found': {
      const a = seatOf(ev.actorId), b = seatOf(ev.targetId), jail = ev.type === 'caught'; play(jail ? 'caught' : 'correct');
      S.players.forEach((p) => { if (p.id !== ev.targetId) st?.show(p.seat, p.role ?? 'wood'); }); st?.show(b, ev.goal, { delay: jail ? 500 : 250, burst: true }); st?.focus(b); if (jail) at(1400, () => st?.jail(b));
      at(900, () => { st?.hop(a); float(a, `+${num(ev.points)}`); }); say(`${P(ev.actorId).name} found the ${R[ev.goal].en}: ${P(ev.targetId).name}. ${num(ev.points)} points.`); break;
    }
    case 'results': seats(); st?.focus(null); play('score'); break;
    default: seats(); st?.focus(null);
  }
}

// ---------- copy ----------
function headline() {
  const s = P(S.seekerId), from = R[ROLES[S.stage]].en, to = R[ROLES[S.stage + 1]].en;
  if (s.id === S.you.id) return S.stage === 3 ? 'You are the Police. Catch the Thirudan!' : `You are the ${from}. Who is the ${to}?`;
  return `${s.name} is the ${from}, looking for the ${to}`;
}
const shareUrl = () => { const local = /^(localhost|127\.|\[::1\])/.test(location.hostname); return `${local && lan[0] ? lan[0] : location.origin}/?room=${S.code}`; };

// ---------- templates ----------
const I = {
  music: '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path class="off" d="M3 3l18 18"/></svg>',
  fx: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="on" d="M16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12"/><path class="off" d="M17 9.5l5 5m0-5l-5 5"/></svg>',
  help: '<svg viewBox="0 0 24 24"><path d="M9 9a3 3 0 116 .3c0 2-3 2.200-3 4.700"/><path d="M12 18v.01"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/></svg>',
  crown: '<svg viewBox="0 0 64 50"><path d="M8 42h48v6H8zM8 38L4 12l14 11L32 3l14 20 14-11-4 26z"/></svg>',
};
const img = (role) => (pics[role] ? `<img src="${pics[role]}" alt="" draggable="false">` : '');
const btn = (act, text, o = '') => `<button class="btn ${o.includes('line') ? 'line' : ''}" data-act="${act}" ${o.includes('off') ? 'disabled' : ''}>${text}</button>`;
function card(role, up, act = '') {
  const r = R[role]; const tagName = act ? 'button' : 'div';
  return `<${tagName} class="card ${up ? 'up' : ''}" ${act ? `data-act="${act}" aria-label="${up ? `Your character is ${r.en}` : 'Turn over your chit'}"` : ''} style="--c:${r.c}"><div class="in"><div class="back"><span>?</span></div><div class="front"><div class="win"></div>${img(role)}<div class="cap"><b>${r.en} <span lang="ta">${r.ta}</span></b><small>${num(r.pts)} points</small></div></div></div></${tagName}>`;
}
const clock = '<div class="clock" data-clock role="timer" aria-label="Seconds left"></div>';

const views = {
  home: () => `<div class="title" data-top><h1>Raja Rani</h1><p><span lang="ta">ராஜா ராணி</span>, the game of five hidden characters</p></div>
    <div class="dock" data-bottom><div class="row">${btn('create', 'Create a room')}${btn('join', 'Join a room', 'line')}</div><button class="link" data-act="help">How to play</button></div>`,
  create: () => `<form class="chit" data-form="create"><h2>Create a room</h2><label for="name">Your name<input id="name" maxlength="14" autocomplete="nickname" required value="${esc(draftName)}"></label><p class="err" role="alert">${esc(formError)}</p><button class="btn" ${online ? '' : 'disabled'}>${online ? 'Open the palace' : 'Connecting…'}</button><button type="button" class="link" data-act="home">Back</button></form>`,
  join: () => `<form class="chit" data-form="join"><h2>Join a room</h2><label for="code">Room code<input id="code" class="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" required value="${esc(draftCode)}"></label><label for="name">Your name<input id="name" maxlength="14" autocomplete="nickname" required value="${esc(draftName)}"></label><p class="err" role="alert">${esc(formError)}</p><button class="btn" ${online ? '' : 'disabled'}>${online ? 'Take a seat' : 'Connecting…'}</button><button type="button" class="link" data-act="home">Back</button></form>`,
  lobby: () => {
    const n = S.players.length, away = S.players.some((p) => !p.connected), host = P(S.players.find((p) => p.host)?.id);
    return `<div class="dock" data-bottom><div class="code-row"><div><p class="sub">Room code</p><p class="bigcode">${S.code}</p></div>${btn('share', 'Copy invite link', 'line')}</div><p class="url">${esc(shareUrl())}</p>
      ${S.you.host ? `<div class="row">${n < 5 ? btn('bots', `Fill ${5 - n} ${n === 4 ? 'seat' : 'seats'} with bots`, 'line') : ''}${btn('start', n < 5 ? `Waiting for ${5 - n} more` : 'Start the game', n < 5 || away ? 'off' : '')}</div>`
        : `<p class="say">${n < 5 ? `Waiting for ${5 - n} more ${n === 4 ? 'player' : 'players'}` : `Waiting for ${esc(host?.name ?? 'the host')} to start`}</p>`}</div>`;
  },
  assign: () => `<div class="dock" data-bottom><h2 class="say">Shuffling the chits</h2><p class="sub">Round ${S.round}. Each player gets one secret character.</p></div>`,
  reveal: () => '<div class="dock" data-bottom></div>',
  guess: () => {
    const mine = S.seekerId === S.you.id, me = P(S.you.id), hidden = S.suspects.includes(S.you.id), one = S.suspects.length === 1;
    const sub = mine ? (one ? 'Only one suspect is left. Make the arrest.' : pick ? '' : 'Tap the player you suspect.') : hidden ? 'Keep a straight face. You could be chosen.' : me.roundPoints !== null ? `You have your ${num(me.roundPoints)} points. Watch the rest.` : '';
    return `<div class="play" data-bottom><button class="mini" data-act="peek"><i></i>Your chit</button><div class="mid"><h2 class="say">${esc(headline())}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${mine && pick ? btn('guess', `${S.stage === 3 ? 'Arrest' : 'Choose'} ${esc(P(pick).name)}`) : ''}</div>${clock}</div>`;
  },
  exchange: () => { const e = S.event, a = esc(P(e.actorId).name), b = esc(P(e.targetId).name);
    return `<div class="dock" data-bottom>${swapShown ? `<h2 class="say">${b} is the new ${R[e.role].en}</h2><p class="sub">${a} now holds what ${b} was hiding.</p>` : `<h2 class="say">Not the ${R[e.goal].en}!</h2><p class="sub">${a} chose ${b}. They must exchange characters.</p>`}</div>`; },
  found: () => { const e = S.event, a = esc(P(e.actorId).name), b = esc(P(e.targetId).name);
    return `<div class="dock" data-bottom><h2 class="say">${e.type === 'caught' ? `Thirudan caught! It was ${b}` : `Correct! ${b} is the ${R[e.goal].en}`}</h2><p class="sub">${a} earns ${num(e.points)} points${e.type === 'caught' ? `. ${b} gets nothing.` : ` as the ${R[e.role].en}.`}</p></div>`; },
  results: () => {
    const rows = [...S.history.at(-1).rows].sort((a, b) => b.points - a.points);
    return `<section class="sheet"><h2>Round ${S.round} results</h2><ol class="board">${rows.map((r, i) => `<li style="--c:${R[r.role].c};--i:${i}" class="${i ? '' : 'top'}"><div class="pic">${img(r.role)}</div><div><b>${esc(r.name)}${r.id === S.you.id ? ' (you)' : ''}</b><small>${R[r.role].en}</small></div><span class="n" data-count="${r.points}">${num(r.points)}</span></li>`).join('')}</ol><div class="row">${btn('leaderboard', 'See the leaderboard')}</div></section>`;
  },
  leaderboard: () => {
    const rows = [...S.players].sort((a, b) => b.score - a.score || a.seat - b.seat), max = Math.max(1, rows[0].score), hist = S.history.slice(-8);
    return `<section class="sheet"><h2>Leaderboard</h2><ol class="board">${rows.map((p, i) => { const rank = 1 + rows.filter((q) => q.score > p.score).length; return `<li style="--c:${rank === 1 ? '#8c1030' : '#0c5355'};--i:${i};--v:${(p.score / max) * 100}%" class="${rank === 1 ? 'top' : ''}"><span class="rank">${rank === 1 ? I.crown + '<span class="sr">1</span>' : rank}</span><div><b>${esc(p.name)}${p.id === S.you.id ? ' (you)' : ''}</b></div><span class="n" data-count="${p.score}">${num(p.score)}</span><div class="bar"><i></i></div></li>`; }).join('')}</ol>
      <div class="row">${btn('results', 'Round results', 'line')}${btn('again', 'Play again')}</div>
      <div class="scroll" tabindex="0" role="region" aria-label="Points by round"><table><thead><tr><th>Player</th>${hist.map((h) => `<th>Round ${h.round}</th>`).join('')}</tr></thead><tbody>${rows.map((p) => `<tr><td>${esc(p.name)}</td>${hist.map((h) => { const x = h.rows.find((r) => r.id === p.id); return `<td>${x ? `${R[x.role].en} ${num(x.points)}` : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  },
  again: () => {
    const wait = S.players.filter((p) => !p.ready), n = S.players.length, open = 5 - n;
    return `<div class="dock" data-bottom><h2 class="say">${open ? `${open} empty ${open === 1 ? 'seat' : 'seats'} to fill` : `Waiting for ${wait.length === 1 ? esc(wait[0].name) : `${wait.length} players`}`}</h2><p class="sub">${open ? `Share room code <b>${S.code}</b> to bring someone in.` : 'The next round starts as soon as everyone is in.'}</p><div class="row">${btn('leaderboard', 'Leaderboard', 'line')}${open ? btn('share', 'Copy invite link', 'line') : ''}${open && S.you.host ? btn('bots', 'Fill with bots', 'line') : ''}</div></div>`;
  },
};

function overlay() {
  if (!S) return '';
  if (others) return `<h2>What the others have</h2><ul class="spy">${others.map((o) => `<li style="--c:${R[o.role].c}">${img(o.role)}<b>${esc(P(o.id)?.name ?? '')}</b><small>${R[o.role].en}</small></li>`).join('')}</ul><div class="row">${btn('hideothers', 'Hide')}</div>`;
  if (S.phase === 'reveal') {
    const r = S.you.role, left = S.players.filter((p) => !p.ready).length;
    return `${flipped ? '<div class="rays"></div>' : ''}<h2>${flipped ? `You are the ${R[r].en}` : 'Your secret chit'}</h2>${card(r, flipped, flipped ? '' : 'flip')}<p class="sub">${flipped ? R[r].job : 'Make sure nobody can see your screen, then tap to turn it over.'}</p><div class="row">${S.you.ready ? `<p>Waiting for ${left} ${left === 1 ? 'player' : 'players'}</p>` : btn(flipped ? 'ready' : 'flip', flipped ? 'I will remember' : 'Turn it over')}</div>`;
  }
  if (S.phase === 'exchange' && swapShown && S.event.got) return `<h2>You gave away the ${R[S.event.gave].en}</h2>${card(S.event.got, swapShown === 'up')}<p class="sub">${swapShown === 'up' ? `You are now the ${R[S.event.got].en}.` : 'Your new character…'}</p>`;
  if (peek && S.you.role) return `<h2>Only you can see this</h2>${card(S.you.role, true)}<div class="row">${btn('peek', 'Hide my chit')}</div>`;
  return '';
}

function hud() {
  const playing = S && ['guess', 'exchange', 'found'].includes(S.phase); let track = '';
  if (playing) {
    const doneTo = S.stage + (S.phase === 'found' ? 1 : 0);
    track = `<ol class="track" aria-label="Progress">${ROLES.map((r, i) => { const h = S.phase === 'exchange' ? null : S.players.find((p) => p.role === r); return `<li class="${i < doneTo || (S.phase === 'found' && S.event.type === 'caught') ? 'done' : i === doneTo ? 'now' : ''}" style="--c:${R[r].c}"><i>${img(r)}</i><span>${h ? esc(h.name) : R[r].en}</span></li>`; }).join('')}</ol>`;
  }
  return `${S && S.phase !== 'lobby' ? `<p class="room">Round ${S.round}<b>${S.code}</b></p>` : ''}${track}<div class="tools"><button class="ic" data-act="music" aria-label="Music" aria-pressed="${sound.music}">${I.music}</button><button class="ic" data-act="fx" aria-label="Sound effects" aria-pressed="${sound.fx}">${I.fx}</button>${S ? `<button class="ic" data-act="help" aria-label="How to play">${I.help}</button><button class="ic" data-act="leave" aria-label="Leave room">${I.out}</button>` : ''}</div>`;
}

// ---------- render ----------
const put = (el, html) => { if (el.__h === html) return false; el.__h = html; el.innerHTML = html; return true; };
const tagEls = [0, 1, 2, 3, 4].map((i) => { const d = document.createElement('div'); d.className = 'tag'; d.hidden = true; d.innerHTML = '<div></div>'; d.dataset.seat = i; $('#tags').append(d); return d; });
function render() {
  const name = !S ? screen : S.phase === 'results' ? screen : S.phase; const sheet = ['results', 'leaderboard'].includes(name);
  document.body.classList.toggle('dimmed', sheet || ['create', 'join'].includes(name));
  put($('#hud'), hud()); const keep = document.activeElement?.id, fresh = put($('#ui'), views[name]());
  if (fresh && $('#ui').dataset.name !== name) { $('#ui').dataset.name = name; if (sheet) countUp(); if (name === 'create' || name === 'join') (name === 'join' && !draftCode ? $('#code') : $('#name'))?.focus(); } else if (fresh && keep) document.getElementById(keep)?.focus();
  // Flip in place so the turn animates instead of redrawing the card.
  const o = $('#over'), live = o.querySelector('.card'), html = overlay();
  if (o.__h !== html) { const was = live && !live.classList.contains('up'); put(o, html); const c = o.querySelector('.card.up'); if (was && c) { c.classList.remove('up'); c.offsetWidth; requestAnimationFrame(() => c.classList.add('up')); } }
  tagEls.forEach((el, i) => {
    const p = S?.players.find((x) => x.seat === i), show = S && !sheet && S.phase !== 'reveal'; el.hidden = !show; if (!show) return;
    const lobbyish = S.phase === 'lobby' || S.phase === 'results', can = S.phase === 'guess' && S.seekerId === S.you.id && S.suspects.includes(p?.id);
    el.className = `tag ${p ? '' : 'empty'} ${can ? 'can' : ''} ${p && pick === p.id ? 'sel' : ''} ${p && S.phase === 'guess' && p.id === S.seekerId ? 'now' : ''} ${p && !p.connected ? 'off' : ''}`;
    let sub = ''; if (p) sub = !p.connected ? 'Disconnected' : S.phase === 'exchange' ? (p.role && p.id !== S.event.targetId ? R[p.role].en : '') : p.role && S.phase !== 'results' ? R[p.role].en : S.phase === 'results' ? (p.ready ? 'Ready' : 'Deciding') : lobbyish ? (p.host ? 'Host' : p.bot ? 'Bot' : 'Ready') : 'Hidden';
    if (p && S.phase === 'exchange' && !sub) sub = p.id === S.event.targetId && swapShown ? R[S.event.role].en : 'Hidden';
    const me = p?.id === S.you.id;
    put(el.firstChild, p ? `<button class="who" data-act="pick" data-id="${p.id}" ${can ? `aria-pressed="${pick === p.id}"` : 'tabindex="-1"'}><b>${esc(p.name)}${me ? ' (you)' : ''}</b><small>${sub}</small></button>${lobbyish && S.you.host && !me ? `<button class="x" data-act="remove" data-id="${p.id}" aria-label="Free ${esc(p.name)}'s seat"><i>×</i></button>` : ''}` : '<button class="who" tabindex="-1"><b>Empty seat</b></button>');
  });
  document.title = S?.phase === 'guess' && S.seekerId === S.you.id ? 'Your turn · Raja Rani' : 'Raja Rani';
  layout(); ticker();
}
function layout() {
  if (!stage) return; const h = innerHeight, top = $('#ui [data-top]')?.getBoundingClientRect().bottom ?? $('#hud').getBoundingClientRect().bottom, b = $('#ui [data-bottom]')?.offsetHeight ?? 40;
  stage.setInsets((top + 10) / h, (b + (S ? 58 : 8)) / h);
}
function ticker() {
  const el = $('[data-clock]'); if (!el || deadline === null) return; const ms = Math.max(0, deadline - performance.now()), s = Math.ceil(ms / 1000), bot = P(S.seekerId)?.bot;
  el.style.visibility = bot ? 'hidden' : ''; if (el.textContent !== String(s)) { el.textContent = s; if (s <= 5 && s > 0 && S.seekerId === S.you.id) play('tick'); } el.style.setProperty('--p', `${(ms / total) * 100}%`); el.classList.toggle('low', s <= 10);
}
setInterval(() => { if (S?.phase === 'guess') ticker(); }, 200);
function countUp() { if (reduced) return; document.querySelectorAll('[data-count]').forEach((el, i) => { const to = +el.dataset.count, t0 = performance.now() + 250 + i * 130; const f = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / 900)); el.textContent = num(Math.round((to * (1 - (1 - k) ** 3)) / 10) * 10); if (k < 1 && el.isConnected) requestAnimationFrame(f); else el.textContent = num(to); }; requestAnimationFrame(f); }); }
function float(seat, text) { const e = document.createElement('div'); e.className = 'pts'; e.textContent = text; tagEls[seat].append(e); setTimeout(() => e.remove(), 2700); }
let toastT; function toast(text, ms = 4200) { const t = $('#toast'); clearTimeout(toastT); if (text) t.textContent = text; t.classList.toggle('on', !!text); if (text) toastT = setTimeout(() => t.classList.remove('on'), ms); }
const buzz = () => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(120); };
const say = (t) => { $('#live').textContent = t; };

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* plain http on a LAN has no clipboard API */ }
  const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok;
}

// ---------- input ----------
function choose(id) { if (S?.phase !== 'guess' || S.seekerId !== S.you.id || !S.suspects.includes(id)) return; pick = id; play('select'); stage?.select(seatOf(id)); render(); }
const go = (s) => { screen = s; formError = ''; render(); };
const acts = {
  create: () => go('create'), join: () => go('join'), home: () => go('home'), results: () => go('results'), leaderboard: () => go('leaderboard'),
  again: () => { send({ t: 'ready' }); go('again'); }, start: () => send({ t: 'start' }), bots: () => send({ t: 'bots' }), ready: () => send({ t: 'ready' }),
  remove: (el) => send({ t: 'remove', id: el.dataset.id }), pick: (el) => choose(el.dataset.id),
  guess: () => { if (pick) send({ t: 'guess', targetId: pick, turn: S.turn }); },
  flip: () => { if (flipped) return; flipped = true; play('flip'); render(); }, peek: () => { peek = !peek; render(); },
  hideothers: () => { others = null; render(); },
  help: () => $('#help').showModal(), music: () => { toggle('music'); render(); }, fx: () => { toggle('fx'); render(); },
  leave: () => (S.phase === 'lobby' ? send({ t: 'leave' }) : $('#bye').showModal()),
  share: async () => toast((await copy(shareUrl())) ? 'Invite link copied' : `Share this link: ${shareUrl()}`),
};
document.addEventListener('pointerdown', unlock, { capture: true }); document.addEventListener('keydown', unlock, { capture: true });
document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (el.classList.contains('btn')) play('tap'); acts[el.dataset.act]?.(el); });
document.addEventListener('input', (e) => { if (e.target.id === 'name') draftName = e.target.value; if (e.target.id === 'code') draftCode = e.target.value.toUpperCase(); });
document.addEventListener('submit', (e) => { const f = e.target.dataset?.form; if (!f) return; e.preventDefault(); play('tap'); mem.set('rr-name', draftName.trim()); send(f === 'create' ? { t: 'create', name: draftName } : { t: 'join', code: draftCode, name: draftName }); });
$('#bye').addEventListener('close', (e) => { if (e.target.returnValue === 'leave') send({ t: 'leave' }); e.target.returnValue = ''; });
addEventListener('keydown', (e) => {
  if (e.key === 'Insert' && S?.you.seer && !e.repeat) { // no on-screen button: the key opens and closes it
    if (others) acts.hideothers(); else if (['reveal', 'guess'].includes(S.phase)) send({ t: 'others' });
    e.preventDefault(); return;
  }
  if (e.key !== 'Escape') return; if (others) acts.hideothers(); else if (peek) acts.peek(); });
addEventListener('resize', () => { layout(); if (!S) homeCast(); });

// ---------- start ----------
async function boot() {
  await new Promise((r) => setTimeout(r, 30)); // let the first words paint
  try {
    const [{ Stage }, { makePortraits }] = await Promise.all([import('./stage.js'), import('./dolls.js')]);
    pics = makePortraits(); stage = new Stage($('#hall'), { reduced, onPick: (i) => { const p = S?.players.find((x) => x.seat === i); if (p) choose(p.id); } }); stage.tags = tagEls; homeCast();
  } catch (e) { console.error('3D is unavailable', e); stage = null; document.body.classList.add('flat'); }
  $('#chain').innerHTML = ROLES.map((r) => `<li>${img(r)}<b>${R[r].en}</b><small>${num(R[r].pts)}</small></li>`).join('');
  render(); connect(); document.fonts?.ready.then(layout);
}
boot();
