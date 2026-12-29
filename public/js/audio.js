// All sound is synthesised here: plucked veena, tanpura drone, mridangam and effects.
let ctx, master, musicBus, fxBus, wet, timer;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
export const sound = { music: store.get('rr-music') !== 'off', fx: store.get('rr-fx') !== 'off' };
const SA = 146.83; // D3
const cache = new Map();

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
    musicBus = ctx.createGain(); fxBus = ctx.createGain(); musicBus.connect(master); fxBus.connect(master);
    const len = ctx.sampleRate * 2.2, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
    wet = ctx.createConvolver(); wet.buffer = ir; const g = ctx.createGain(); g.gain.value = 0.32; wet.connect(g); g.connect(master); levels();
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume();
  if (!timer) music();
}
document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
function levels() { if (!ctx) return; musicBus.gain.setTargetAtTime(sound.music ? 0.34 : 0, ctx.currentTime, 0.15); fxBus.gain.setTargetAtTime(sound.fx ? 0.8 : 0, ctx.currentTime, 0.02); }
export function toggle(kind) { sound[kind] = !sound[kind]; store.set('rr-' + kind, sound[kind] ? 'on' : 'off'); unlock(); levels(); return sound[kind]; }

function string(freq, dur = 2.4, bright = 0.5) { // Karplus-Strong pluck
  const key = `${freq.toFixed(2)}|${dur}|${bright}`; if (cache.has(key)) return cache.get(key);
  const sr = ctx.sampleRate, n = Math.floor(sr * dur), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), N = Math.round(sr / freq), line = new Float32Array(N); let lp = 0;
  for (let i = 0; i < N; i++) { lp += (Math.random() * 2 - 1 - lp) * (0.25 + bright * 0.7); line[i] = lp; }
  for (let i = 0, p = 0; i < n; i++) { const q = (p + 1) % N, v = line[p]; line[p] = (line[p] + line[q]) * 0.4985; d[i] = v * Math.min(1, (n - i) / (sr * 0.2)); p = q; }
  cache.set(key, b); return b;
}
function pluck(freq, at, vol = 0.5, bus = musicBus, o = {}) {
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = string(freq, o.dur, o.bright); g.gain.value = vol; s.connect(g); g.connect(bus); if (bus === musicBus ? sound.music : sound.fx) g.connect(wet);
  if (o.slide) { s.playbackRate.setValueAtTime(o.slide, at); s.playbackRate.exponentialRampToValueAtTime(1, at + 0.12); } s.start(at);
}
function tone(freq, at, dur, { type = 'sine', vol = 0.3, to, bus = fxBus, attack = 0.005 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(g); g.connect(bus); o.start(at); o.stop(at + dur + 0.02);
}
let noiseBuf;
function noise(at, dur, { from = 800, to = 3000, q = 1, vol = 0.4, bus = fxBus, type = 'bandpass' } = {}) {
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(f); f.connect(g); g.connect(bus); s.start(at); s.stop(at + dur + 0.02);
}
const tha = (at, v = 0.5, bus = musicBus) => { tone(112, at, 0.28, { vol: v, to: 74, bus }); noise(at, 0.03, { from: 900, to: 500, vol: v * 0.3, bus }); };
const dhin = (at, v = 0.3, bus = musicBus) => { tone(293.6, at, 0.2, { vol: v, type: 'triangle', bus }); noise(at, 0.02, { from: 3000, to: 2200, vol: v * 0.4, bus }); };

// Hamsadhwani: S R2 G3 P N3
const R = [1, 9 / 8, 5 / 4, 3 / 2, 15 / 8], note = (n) => SA * 2 * 2 ** Math.floor(n / 5) * R[((n % 5) + 5) % 5];
const PHRASES = [[0, , 1, 2, , 3, , 2], [3, , 4, 5, , 4, 3, ,], [2, 3, 2, 1, , 0, , ,], [5, , 6, 7, 6, 5, 4, 3], [7, , 6, 5, , 4, 3, 2], [2, , 1, , 0, -1, 0, ,], [3, 2, 3, 4, 5, , 5, ,], [0, 2, 3, , 2, 1, 0, ,]];
function music() {
  const step = 0.27; let next = ctx.currentTime + 0.15, i = 0, ph = PHRASES[0];
  timer = setInterval(() => {
    if (ctx.state !== 'running') return; if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.5) {
      const b = i % 8, bar = Math.floor(i / 8); if (b === 0) ph = bar % 8 === 0 ? PHRASES[0] : PHRASES[Math.floor(Math.random() * PHRASES.length)];
      if (sound.music) {
        if (i % 16 === 0) pluck(SA * 0.75, next, 0.3, musicBus, { dur: 4, bright: 0.25 }); if (i % 16 === 4 || i % 16 === 8) pluck(SA, next, 0.26, musicBus, { dur: 4, bright: 0.25 }); if (i % 16 === 12) pluck(SA / 2, next, 0.36, musicBus, { dur: 4, bright: 0.2 });
        if (ph[b] !== undefined && bar % 8 !== 7) pluck(note(ph[b]), next, 0.42, musicBus, { bright: 0.55, slide: Math.random() < 0.25 ? 0.89 : 0 });
        if (bar % 16 >= 4) { if (b === 0 || b === 5) tha(next, 0.34); if (b === 3 || b === 6) dhin(next, 0.12); if (b === 7 && bar % 2) { dhin(next, 0.1); dhin(next + step / 2, 0.1); } }
      }
      next += step; i++;
    }
  }, 120);
}

const FX = {
  tap: (t) => tone(620, t, 0.07, { type: 'triangle', vol: 0.18, to: 420 }),
  select: (t) => { pluck(note(5), t, 0.5, fxBus, { dur: 0.7 }); },
  join: (t) => { pluck(note(3), t, 0.5, fxBus); pluck(note(5), t + 0.1, 0.5, fxBus); },
  shuffle: (t) => { for (let i = 0; i < 16; i++) noise(t + i * 0.17, 0.09, { from: 2400 + (i % 3) * 700, to: 900, vol: 0.2, q: 0.8 }); for (let i = 0; i < 11; i++) tha(t + i * 0.26, 0.2 + i * 0.03, fxBus); },
  deal: (t) => { noise(t, 0.12, { from: 3500, to: 800, vol: 0.35 }); tone(180, t + 0.06, 0.1, { vol: 0.3, to: 90 }); },
  flip: (t) => { noise(t, 0.35, { from: 500, to: 4200, vol: 0.4, q: 0.7 }); [0, 2, 3, 5, 7].forEach((n, i) => pluck(note(n), t + 0.32 + i * 0.06, 0.45, fxBus)); },
  turn: (t) => { tone(note(5), t, 1.6, { vol: 0.16 }); tone(note(5) * 2.76, t, 1.0, { vol: 0.07 }); tone(note(8), t + 0.14, 1.4, { vol: 0.12 }); },
  wrong: (t) => { tone(196, t, 0.5, { type: 'sawtooth', vol: 0.13, to: 98 }); tha(t, 0.7, fxBus); tha(t + 0.22, 0.8, fxBus); },
  exchange: (t) => { noise(t, 1.5, { from: 300, to: 3600, vol: 0.32, q: 1.4 }); [7, 6, 5, 4, 3, 4, 5, 7].forEach((n, i) => pluck(note(n), t + i * 0.13, 0.35, fxBus)); },
  crown: (t) => { [0, 3, 5].forEach((n, i) => tone(note(n), t + i * 0.02, 1.1, { type: 'sawtooth', vol: 0.05, attack: 0.05 })); pluck(note(5), t, 0.5, fxBus); },
  correct: (t) => { [0, 1, 2, 3, 5].forEach((n, i) => { pluck(note(n), t + i * 0.09, 0.55, fxBus); tone(note(n), t + i * 0.09, 0.3, { type: 'sawtooth', vol: 0.05, attack: 0.02 }); }); [0, 3, 5, 7].forEach((n) => tone(note(n), t + 0.5, 1.3, { type: 'sawtooth', vol: 0.045, attack: 0.04 })); [0, 0.15, 0.3, 0.5].forEach((d) => tha(t + d, 0.5, fxBus)); },
  caught: (t) => { for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) tone(i % 2 ? 2350 : 2120, t + k * 0.5 + i * 0.042, 0.05, { type: 'square', vol: 0.06 }); [1.1, 1.28, 1.46, 1.55, 1.64].forEach((d) => tha(t + d, 0.75, fxBus)); FX.correct(t + 1.7); },
  score: (t) => { [0, 2, 3, 5, 3, 5, 7, 10].forEach((n, i) => pluck(note(n), t + i * 0.12, 0.5, fxBus)); },
  tick: (t) => tone(1250, t, 0.045, { type: 'square', vol: 0.06 }),
};
export function play(name) { if (ctx?.state === 'running' && sound.fx) FX[name](ctx.currentTime + 0.01); }
