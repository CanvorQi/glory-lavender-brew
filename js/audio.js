// Music, ambience and sound effects (Web Audio). Small effects without a recording are synthesised.
import { on, S } from './state.js';
import { TOWNSFOLK } from './data.js';
import { inRoom } from './nav.js';
import { getSettings } from './ui.js';

const CLIPS = ['steps', 'talk-woman', 'talk-man', 'build', 'click', 'door', 'cash', 'coins', 'rain', 'wind'];
let ctx = null, out, music, sfx, noise, rain, wind;
const buffers = {}, last = {}, tracks = {};

const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
const filter = (type, f, to, q = 0.8) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };

/** Browsers allow sound only after a gesture, so everything starts here. */
export function unlock() {
  if (ctx) { if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const limit = ctx.createDynamicsCompressor();
  limit.connect(ctx.destination);
  out = gain(1, limit); music = gain(0, out); sfx = gain(0, out);
  applyVolumes();
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  for (const n of CLIPS) load(n).catch(() => {}); // a missing sound must never stop the game
}
async function load(name) {
  const r = await fetch(`audio/${name}.mp3`);
  if (!r.ok) return;
  buffers[name] = await ctx.decodeAudioData(await r.arrayBuffer());
  if (name === 'rain') rain = ambience(buffers.rain);
  if (name === 'wind') wind = ambience(buffers.wind);
}
export function applyVolumes() {
  if (!ctx) return;
  const s = getSettings(), t = ctx.currentTime;
  music.gain.setTargetAtTime(s.mute ? 0 : s.music ** 2, t, 0.05);
  sfx.gain.setTargetAtTime(s.mute ? 0 : s.sfx ** 2 * 1.6, t, 0.05);
}

// ---------- ambience ----------
function ambience(buf) { // the last second is folded into the first, so the loop has no seam
  const n = buf.sampleRate, len = buf.length - n, b = ctx.createBuffer(1, len, buf.sampleRate), src = buf.getChannelData(0), dst = b.getChannelData(0);
  for (let i = 0; i < len; i++) dst[i] = i < n ? src[i] * Math.sqrt(i / n) + src[len + i] * Math.sqrt(1 - i / n) : src[i];
  const g = gain(0, sfx), f = filter('lowpass', 9000, g), s = ctx.createBufferSource();
  s.buffer = b; s.loop = true; s.connect(f); s.start();
  return { g: g.gain, f: f.frequency };
}

// ---------- music ----------
// Streamed from a blob, so a long track is never held decoded in memory.
function track(name) {
  if (tracks[name]) return tracks[name];
  const el = new Audio(), t = tracks[name] = { el, g: gain(0, music), ready: false, idle: 0 };
  el.loop = true;
  ctx.createMediaElementSource(el).connect(t.g);
  fetch(`audio/music-${name}.mp3`).then(r => (r.ok ? r.blob() : Promise.reject(r.status))).then(b => { el.src = URL.createObjectURL(b); t.ready = true; }).catch(() => { setTimeout(() => { delete tracks[name]; }, 15000); });
  return t;
}
/** Which piece fits the moment. */
export function pickTrack(playing, inside, hour) {
  if (!playing) return 'evening';
  if (hour >= 21 || hour < 5.5) return 'night';
  if (inside && S.cafe.ready) return 'cafe';
  return hour >= 17 || hour < 7 ? 'evening' : 'day';
}
let current = '', wish = '', wishT = 0;
function updateMusic(dt, playing, inside) {
  const want = pickTrack(playing, inside, S.hour);
  if (want !== wish) { wish = want; wishT = 0; }
  if ((wishT += dt) > 2 || !current) current = want; // stepping in and out of the cafe does not flip the music
  track(current);
  for (const [name, t] of Object.entries(tracks)) {
    const on = name === current;
    if (t.on !== on) { t.on = on; t.g.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? 1.2 : 0.8); }
    t.idle = on ? 0 : t.idle + dt;
    if (!t.ready) continue;
    if (on && t.el.paused) t.el.play().catch(() => {}); else if (t.idle > 5 && !t.el.paused) t.el.pause();
  }
}

// ---------- effects ----------
const ear = { x: 0, z: 0, yaw: 0 };
/** at = [x, z] places a sound in the village: quieter with distance, left or right of the view. */
function outlet(vol, at, range) {
  if (!at) return gain(vol, sfx);
  const dx = at[0] - ear.x, dz = at[1] - ear.z, d = Math.hypot(dx, dz);
  if (d >= range) return null;
  let to = sfx;
  if (ctx.createStereoPanner) { to = ctx.createStereoPanner(); to.pan.value = Math.max(-0.8, Math.min(0.8, (dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / 7)); to.connect(sfx); }
  return gain(vol * (1 - d / range) ** 1.3, to);
}
const awake = (key, gap) => { if (!ctx || ctx.state !== 'running' || ctx.currentTime - (last[key] ?? -9) < gap) return false; last[key] = ctx.currentTime; return true; };
function play(name, { vol = 0.6, rate = 1, at, range = 12, gap = 0.05, from = 0, len } = {}) {
  if (!buffers[name] || !awake(name + (at ? '@' : ''), gap)) return;
  const g = outlet(vol, at, range);
  if (!g) return;
  const s = ctx.createBufferSource();
  s.buffer = buffers[name]; s.playbackRate.value = rate; s.connect(g);
  s.start(0, from, len);
}
/** Soft bell-like notes: [frequency, delay] */
function ring(notes, vol = 0.1, len = 0.5, { type = 'sine', at, range = 14 } = {}) {
  if (!awake('ring' + notes[0][0], 0.06)) return;
  const to = outlet(1, at, range);
  if (!to) return;
  for (const [f, delay = 0] of notes) {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = gain(0, to);
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); o.start(t); o.stop(t + len);
  }
}
function hiss(type, from, to, len, vol, delay = 0) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), g = gain(0, sfx), f = filter(type, from, g, 1.2);
  s.buffer = noise; s.loop = true;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f); s.start(t, Math.random() * 0.5); s.stop(t + len);
}
function chirp(f0, f1, len, vol, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = gain(0, sfx);
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g); o.start(t); o.stop(t + len);
}

export const click = () => play('click', { vol: 0.5 });
export const door = () => play('door', { vol: 0.5, gap: 0.8 });
export const land = () => step(0.5, true);
export const bell = () => { if (ctx) ring([[196], [392, 0.01], [588, 0.02], [196, 1.3], [392, 1.31], [588, 1.32]], 0.16, 2.4, { type: 'triangle' }); };
const woman = model => /Female|Witch/.test(model);
/** Mumbled speech; everyone has a pitch of their own. */
export function speak(name, model = TOWNSFOLK[name].model, at) {
  let h = 0;
  for (const c of name || model) h = (h * 31 + c.charCodeAt(0)) % 97;
  const w = woman(model);
  play(w ? 'talk-woman' : 'talk-man', { vol: 0.6, rate: (w ? 0.94 : 0.86) + h / 97 * 0.24 + Math.random() * 0.05, len: w ? 1.2 + Math.random() * 0.9 : undefined, gap: 0.3, at });
}
function step(vol, run, at) {
  const inside = at ? inRoom(...at) : inRoom(ear.x, ear.z);
  play('steps', { vol: vol * (inside ? 1.2 : 1), rate: (inside ? 1.25 : 0.95) + (run ? 0.1 : 0) + Math.random() * 0.14, from: Math.floor(Math.random() * 5) * 0.4, len: 0.38, at, range: 7, gap: at ? 0.09 : 0.12 });
}

// ---------- game events ----------
let active = false;
const when = (ev, fn) => on(ev, (...a) => { if (active && ctx) fn(...a); });
when('plot', i => {
  const s = S.plots[i].s;
  if (s === 1) { hiss('lowpass', 900, 300, 0.18, 0.4); hiss('lowpass', 700, 250, 0.16, 0.3, 0.16); }
  else if (s === 0) { hiss('bandpass', 2200, 4200, 0.22, 0.3); hiss('bandpass', 3000, 1600, 0.2, 0.2, 0.12); ring([[784, 0.1], [988, 0.18]], 0.06, 0.4); }
});
when('brew', done => { if (done) ring([[1319], [1760, 0.12]], 0.09, 0.9); else hiss('bandpass', 500, 1700, 0.9, 0.25); });
when('mill', done => { if (done) ring([[880], [1109, 0.1], [1319, 0.2]], 0.07, 0.6); else hiss('lowpass', 300, 700, 0.7, 0.5); });
let carried = 0;
when('tray', () => { const n = S.tray.length; if (n !== carried) ring([[2350], [3520, 0.01], [2790, 0.07]], 0.03, 0.22); carried = n; });
when('trade', () => play('coins', { vol: 0.55 }));
when('paid', () => play('cash', { vol: 0.6 }));
when('cafe', () => play('build', { vol: 0.6, rate: 0.95 + Math.random() * 0.1 }));
when('guest', at => ring([[1568], [2093, 0.13]], 0.09, 0.8, { at, range: 26 }));
when('questDone', () => ring([[587], [740, 0.1], [880, 0.2], [1175, 0.32]], 0.12, 1, { type: 'triangle' }));
when('heart', up => ring(up ? [[880], [1175, 0.12]] : [[440], [370, 0.14]], 0.08, 0.6));
when('day', () => ring([[523], [659, 0.18], [784, 0.36]], 0.08, 1.2));

document.addEventListener('click', e => { if (e.target.closest?.('button, input[type=checkbox]')) click(); });
for (const ev of ['pointerdown', 'pointerup', 'keydown']) addEventListener(ev, unlock, true);
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) { ctx.suspend().catch(() => {}); for (const t of Object.values(tracks)) t.el.pause(); } else ctx.resume().catch(() => {});
});

// ---------- every frame ----------
let walked = 0, birdT = 3, cricketT = 1;
/** playing: in the game rather than on the title; speed: of the player; walkers: other actors on the move. */
export function updateAudio(dt, { playing, x = 0, z = 0, yaw, speed = 0, walkers = [] }) {
  active = playing;
  if (!ctx || ctx.state !== 'running') return;
  Object.assign(ear, { x, z, yaw });
  const inside = playing && inRoom(x, z), t = ctx.currentTime, h = S.hour, night = h < 5.5 || h > 20.5;
  updateMusic(dt, playing, inside);
  rain?.g.setTargetAtTime(S.rain && S.season !== 3 && playing ? (inside ? 0.35 : 0.8) : 0, t, 0.8); rain?.f.setTargetAtTime(inside ? 900 : 9000, t, 0.3);
  wind?.g.setTargetAtTime(playing ? (inside ? 0.04 : night ? 0.12 : 0.2) : 0.08, t, 0.8); wind?.f.setTargetAtTime(inside ? 500 : 5000, t, 0.3);

  if (speed > 0.5) { const run = speed > 5; if ((walked += speed * dt) > (run ? 1.25 : 0.95)) { walked = 0; step(run ? 0.5 : 0.36, run); } } else walked = 0.6;
  for (const a of walkers) {
    if (Math.hypot(a.pos.x - x, a.pos.z - z) > 7) continue;
    if ((a.walked = (a.walked || 0) + a.speed * dt) > 0.85) { a.walked = 0; step(0.26, false, [a.pos.x, a.pos.z]); }
  }
  if (inside || S.rain) return;
  if (!night && (birdT -= dt) <= 0) { // a short bird call
    birdT = 3 + Math.random() * 8;
    const f = 2300 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 4), up = Math.random() < 0.5;
    for (let i = 0; i < n; i++) chirp(f * (up ? 1 : 1.25), f * (up ? 1.3 : 0.95), 0.09, 0.012 + Math.random() * 0.012, i * 0.14);
  }
  if (night && (cricketT -= dt) <= 0) {
    cricketT = 0.9 + Math.random() * 1.2;
    for (let i = 0; i < 4; i++) chirp(4300, 4250, 0.035, 0.012, i * 0.055);
  }
}
/** For tests: what is sounding right now. */
export const audioState = () => ({ state: ctx?.state, current, clips: Object.keys(buffers).length, playing: Object.entries(tracks).filter(([, t]) => !t.el.paused).map(([n, t]) => `${n}@${t.el.currentTime.toFixed(1)}`), music: music?.gain.value, sfx: sfx?.gain.value });
export const tap = () => { const a = ctx.createAnalyser(); a.fftSize = 32768; out.connect(a); return () => { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); }; };
