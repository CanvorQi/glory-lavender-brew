import * as W from './world.js';
import * as G from './state.js';
import * as C from './cafe.js';
import * as A from './actors.js';
import * as U from './ui.js';
import * as Snd from './audio.js';
import { resolve, rayBoxes, inRoom, setIndoor } from './nav.js';
import * as I from './interiors.js';
import { ITEMS, AVATARS, TOWNSFOLK, ROOMS, display } from './data.js';

const { T, camera, scene } = W;
const $ = s => document.querySelector(s);
const canvas = $('#view');
let player = null, playing = false, dialogues = {}, time = 0;
let yaw = 0, pitch = 0.46, dist = 10.5, target = new T.Vector3(0, 1, 6);
const cups = new T.Group();

// ---------- input ----------
const keys = new Set(), stick = { x: 0, y: 0, id: null };
const typing = () => /INPUT|TEXTAREA/.test(document.activeElement?.tagName);
addEventListener('keydown', e => {
  if (e.code === 'KeyM' && !e.repeat && !/^(text|number)$/.test(document.activeElement?.type)) toggleMute();
  if (!playing || typing() && e.code !== 'Escape') return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) || e.code === 'Space' && !U.talking() && !U.panelOpen()) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'Escape') {
    if (U.talking()) U.talk.end(); else if (U.panelOpen()) U.close();
    else if (C.build.active) { if (C.build.id) { C.cancelMove(); C.select(null); } else endBuild(); } else U.journal('Settings');
    return;
  }
  if (U.talking()) { if ((e.code === 'KeyE' || e.code === 'Space') && U.talk.skip()) e.preventDefault(); return; }
  if (C.build.active) { if (e.code === 'KeyR') C.rotateGhost(); if (e.code === 'KeyB') endBuild(); return; }
  if (U.panelOpen()) { if (e.code === 'KeyE' || e.code === 'KeyJ') U.close(); return; }
  if (e.code === 'KeyE' || e.code === 'Enter' && document.activeElement === document.body) { e.preventDefault(); U.act(); }
  if (e.code === 'Space') jump();
  if (e.code === 'KeyJ' || e.code === 'Tab') { e.preventDefault(); U.journal(); }
  if (e.code === 'KeyH') U.journal('Herbarium');
  if (e.code === 'KeyB') toggleBuild();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// Mouse look: the view holds the cursor while playing and gives it back for panels, talks and building
const locked = () => document.pointerLockElement === canvas;
const looking = () => playing && !U.panelOpen() && !U.talking() && !C.build.active;
let wantLock = false;
const grabMouse = () => { wantLock = true; try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* not available: dragging still works */ } };
document.addEventListener('pointerlockchange', () => { if (!locked() && looking()) wantLock = false; }); // released with Esc
document.addEventListener('mousemove', e => {
  if (!locked() || !looking()) return;
  yaw -= clamp(e.movementX, -150, 150) * 0.0026;
  pitch = clamp(pitch + clamp(e.movementY, -150, 150) * 0.002, 0.08, 1.35);
});
let wasLooking = false;
function holdMouse() {
  const now = looking();
  if (now === wasLooking) return;
  wasLooking = now;
  if (!now && locked()) document.exitPointerLock(); else if (now && wantLock) grabMouse();
}

const pointers = new Map();
let pinch = 0, moved = 0;
canvas.addEventListener('pointerdown', e => {
  document.activeElement?.blur?.();
  if (e.pointerType === 'mouse' && looking()) grabMouse(); else canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  moved = 0; pinch = 0;
});
canvas.addEventListener('pointermove', e => {
  if (locked()) return;
  if (C.build.active && e.pointerType === 'mouse' && !e.buttons) { const t = C.tileAt(e.clientX, e.clientY); if (t && C.build.id) centerGhost(t); }
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1];
  p[0] = e.clientX; p[1] = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) dist = clamp(dist * pinch / d, 4.5, 19);
    pinch = d;
  } else if (moved > 6) { yaw -= dx * 0.0055; pitch = clamp(pitch + dy * 0.004, 0.22, 1.35); }
});
const up = e => {
  if (!pointers.delete(e.pointerId) || !C.build.active || moved > 8 || e.type !== 'pointerup') return;
  const t = C.tileAt(e.clientX, e.clientY);
  if (!t) return;
  if (!C.build.id) { C.pickAt(...t); return; }
  const before = [C.build.x, C.build.z];
  centerGhost(t);
  if (e.pointerType === 'mouse' || before[0] === C.build.x && before[1] === C.build.z) C.confirmPlace();
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); dist = clamp(dist * (1 + Math.sign(e.deltaY) * 0.1), 4.5, 19); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function centerGhost([x, z]) {
  const [w, d] = G.dims({ id: C.build.id, r: C.build.r });
  C.moveGhost(x - Math.floor((w - 1) / 2), z - Math.floor((d - 1) / 2));
}

const pad = $('#stick'), knob = pad.firstElementChild;
const setStick = e => {
  const r = pad.getBoundingClientRect(), R = r.width / 2;
  let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  stick.x = x; stick.y = y;
  knob.style.transform = `translate(${x * R * 0.55}px,${y * R * 0.55}px)`;
};
pad.addEventListener('pointerdown', e => { stick.id = e.pointerId; pad.setPointerCapture(e.pointerId); setStick(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === stick.id) setStick(e); });
for (const ev of ['pointerup', 'pointercancel']) pad.addEventListener(ev, () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; });

// ---------- build ----------
function toggleBuild() {
  if (Math.hypot(player.pos.x, player.pos.z - C.FRONT + 4) > 13) { G.toast('Go to your cafe to build'); return; }
  C.startBuild(); U.buildBar(); U.prompt(null);
}
function endBuild() {
  C.stopBuild(); U.buildBar();
  resolve(player.pos);
  if (G.S.cafe.ready) G.toast(A.shopOpen() ? 'The cafe is open' : 'The cafe opens at 07:00');
}
U.buildBar.done = endBuild;
$('#btn-build').onclick = toggleBuild;
$('#btn-journal').onclick = () => U.journal();
U.journal.hooks = { quality: W.setQuality, volume: Snd.applyVolumes, sample: k => { if (k === 'sfx') Snd.click(); }, rename: () => C.rebuild() };
G.on('line', name => Snd.speak(name));
function toggleMute() {
  const mute = !U.getSettings().mute;
  U.setSetting('mute', mute); Snd.applyVolumes(); G.toast(mute ? 'Sound off (M)' : 'Sound on');
  const box = $('#set-m'); if (box) box.checked = mute;
}

// ---------- jumping ----------
function jump() {
  if (!player || player.air || player.busy > 0 || U.panelOpen() || U.talking() || C.build.active) return;
  player.air = true; player.vy = 4.6; player.lift = 0;
}
$('#btn-jump').onclick = jump;
function fall(dt) {
  if (!player.air) return 0;
  player.vy -= 13 * dt; player.lift += player.vy * dt;
  if (player.lift <= 0) { player.lift = 0; player.air = false; Snd.land(); }
  return player.lift;
}

// ---------- buildings ----------
let outside = null; // where the player stood before going in: {key, x, z, yaw}
function enter(key) {
  const f = $('#fade');
  f.classList.add('on'); Snd.door();
  setTimeout(() => {
    const room = I.build(key);
    outside = { key, x: player.pos.x, z: player.pos.z, yaw };
    setIndoor(room); W.setInside(room.centre);
    player.pos.x = room.door[0]; player.pos.z = room.door[1] - 1.5; player.heading = player.g.rotation.y = Math.PI;
    yaw = 0; target.set(player.pos.x, 1, player.pos.z); moveCamera.d = 5;
    f.classList.remove('on');
    G.toast(I.INTERIORS[key].name);
  }, 350);
}
function leave() {
  const f = $('#fade');
  f.classList.add('on'); Snd.door();
  setTimeout(() => {
    setIndoor(null); W.setInside(null);
    player.pos.x = outside.x; player.pos.z = outside.z; yaw = outside.yaw; resolve(player.pos);
    target.set(player.pos.x, 1, player.pos.z);
    outside = null;
    f.classList.remove('on');
  }, 350);
}
/** The building whose wall the player is standing at, if any. */
function doorAt() {
  let best = null, bd = 1.3;
  for (const d of W.DOORS) {
    const nx = Math.max(d.x0, Math.min(player.pos.x, d.x1)), nz = Math.max(d.z0, Math.min(player.pos.z, d.z1)), dist = Math.hypot(player.pos.x - nx, player.pos.z - nz);
    if (dist < bd) { bd = dist; best = d; }
  }
  return best && { ...best, d: bd };
}
const SPOT = {
  bank: () => { Snd.door(); U.bankPanel(); },
  sleep: () => rest(),
  mill: () => U.millPanel(),
  bell: () => { Snd.bell(); G.toast('DONG... DONG... The whole valley hears it.'); },
  board: () => U.noticeBoard(),
};

// ---------- interaction ----------
const near = (x, z) => Math.hypot(x - player.pos.x, z - player.pos.z);
function talkTo(name) {
  const f = A.folk[name];
  f.talking = true; f.a.stop(); f.a.play('Idle');
  A.face(f.a, player.pos); A.face(player, f.a.pos);
  U.prompt(null);
  U.talk(name, dialogues[name], () => { f.talking = false; f.wait = 5; });
}
function interactables() {
  const out = [], add = (x, z, r, label, fn, bias = 0) => { const d = near(x, z); if (d < r) out.push({ d: d + bias, x, z, label, fn }); };
  if (outside) { // inside a building
    const key = outside.key, room = I.build(key);
    add(room.door[0], room.door[1] + 0.6, 1.6, 'Go outside', leave, 0.2);
    for (const s of I.INTERIORS[key].spots) { const [x, z] = I.at(key, s.x, s.z); add(x, z, 1.7, s.label, s.do === 'info' ? () => G.toast(s.text) : SPOT[s.do]); }
    for (const f of Object.values(A.folk)) if (f.indoor === key) add(f.a.pos.x, f.a.pos.z, 2.3, `Talk to ${f.name}`, () => talkTo(f.name));
    return out.sort((a, b) => a.d - b.d)[0];
  }
  for (const c of A.customers) {
    if (c.state !== 'waiting') continue;
    const { x, z } = c.a.pos, who = c.name || 'customer', drink = G.cupName(c.order);
    if (!c.taken) add(x, z, 2.2, `Take ${c.name ? `${who}'s` : "the customer's"} order`, () => {
      A.takeOrder(c);
      const d = dialogues[c.name], nd = d && G.node(d, 'siparis');
      c.say = (nd ? G.lineOf(nd, c.name, d, { icecek: drink }) : `Hello! Could I have a ${drink}, please?`) + (c.order.dessert ? ` A ${ITEMS[c.order.dessert].name} on the side would be lovely, too.` : '');
      c.sayT = 5; Snd.speak(c.name || c.model, c.model);
      if (c.name) G.startTalk(c.name);
    }, -1);
    else if (G.S.tray.some(t => t.id === c.order.id && !!t.iced === !!c.order.iced)) add(x, z, 2.2, `Serve ${drink}`, () => A.serveTo(c), -1.2);
    else add(x, z, 1.8, `${c.name || 'This customer'} wants ${drink}`, null, 0.6);
  }
  for (const { it, at: [x, z] } of C.machines('brewer')) {
    const n = it.cups?.length || 0;
    if (n && G.S.tray.length < G.TRAY_SIZE) add(x, z, 1.9, n > 1 ? `Pick up ${n} cups` : `Pick up ${display(it.cups[0])}`, () => G.takeCups(it), -0.3);
    else add(x, z, 1.9, 'Brew tea', () => U.brewPanel(it));
  }
  for (const { it, at: [x, z] } of C.machines('fridge')) {
    const ready = it.slots?.find(s => s.t <= 0), hot = G.S.tray.find(c => !c.iced);
    if (ready && G.S.tray.length < G.TRAY_SIZE) add(x, z, 1.9, `Take Iced ${display(ready.id)}`, () => G.fridgeUse(it));
    else if (hot && (it.slots?.length || 0) < G.FRIDGE_SIZE) add(x, z, 1.9, `Chill ${display(hot.id)}`, () => G.fridgeUse(it));
    else add(x, z, 1.7, it.slots?.length ? `Chilling, ${Math.ceil(Math.min(...it.slots.map(s => s.t)))} s` : 'Iced tea fridge: bring a fresh tea', null, 0.3);
  }
  W.PLOTS.forEach(([x, z], i) => {
    const p = G.S.plots[i];
    if (p.s === 0) add(x, z, 1.7, 'Plant a seed', () => U.plantPanel(i));
    else if (p.s === 2) add(x, z, 1.8, `Harvest ${ITEMS[p.id].name}`, () => { player.play('PickUp', 1.8); player.busy = 0.45; G.harvest(i); }, -0.2);
    else add(x, z, 1.5, `${ITEMS[p.id].name}, ${Math.ceil((p.T - p.t) / G.growRate(p.id))} s left`, null, 0.3);
  });
  const P = W.PLACES;
  add(P.market.x, P.market.z, 3, 'Trade at the market', U.marketPanel, 0.5);
  const door = doorAt();
  if (door) {
    const I0 = I.INTERIORS[door.key], closed = I0.hours && !G.bankOpen();
    out.push({ d: door.d + 0.4, x: player.pos.x, z: player.pos.z, label: closed ? `${I0.name} is closed, opens at 0${G.BANK.open}:00` : `Enter ${I0.name}`, fn: closed ? null : () => enter(door.key) });
  }
  for (const f of Object.values(A.folk)) if (!f.customer && !f.indoor) add(f.a.pos.x, f.a.pos.z, 2.1, `Talk to ${f.name}`, () => talkTo(f.name));
  const fx = Math.sin(player.heading), fz = Math.cos(player.heading);
  for (const o of out) if (o.d > 0.7) o.d -= 0.5 * ((o.x - player.pos.x) * fx + (o.z - player.pos.z) * fz) / Math.max(0.3, near(o.x, o.z));
  return out.sort((a, b) => a.d - b.d)[0];
}
function rest() {
  const f = $('#fade');
  f.classList.add('on'); Snd.door();
  setTimeout(() => { G.sleep(); G.save(); f.classList.remove('on'); G.toast(`Good morning. ${G.dateText()}`); }, 700);
}

// ---------- labels ----------
function drawLabels(dt) {
  for (const c of A.customers) {
    const { x, z } = c.a.pos, k = c.t / c.max, ring = `style="--k:${Math.round(k * 50) * 2}%"`;
    if (c.state === 'drinking' && c.sayT > 0) { c.sayT -= dt; U.label(c, x, 1.75, z, U.esc(c.say), 'say'); }
    if (c.state !== 'waiting') continue;
    if (c.sayT > 0) { c.sayT -= dt; U.label(c, x, 1.75, z, U.esc(c.say), 'say'); }
    else U.label(c, x, 1.75, z, c.taken ? `<i class="ring" ${ring}>${U.cupIcon(c.order.id, c.order.iced)}</i><span>${G.cupName(c.order)}${c.order.dessert ? `<br>+ ${ITEMS[c.order.dessert].name}` : ''}</span>` : `<i class="ring" ${ring}><b>!</b></i>`, 'order' + (k < 0.3 ? ' hurry' : ''));
  }
  for (const { it, at: [x, z] } of C.machines('brewer')) if (it.q?.length) U.label(it, x, 1.75, z, `${Math.ceil(it.t)} s`, 'mini');
  if (G.S.mill.q.length && near(-28, 21) < 24) U.label('mill', W.PLACES.mill.x, 3.4, W.PLACES.mill.z + 1.5, `${Math.ceil(G.S.mill.t)} s`, 'mini');
  for (const p of Object.values(W.PLACES)) if (p.name && near(p.x, p.z) < 17) U.label(p, p.x, 3.1, p.z, p.name, 'place');
  for (const f of Object.values(A.folk)) if (!f.talking && f.customer?.state !== 'waiting' && near(f.a.pos.x, f.a.pos.z) < 6) U.label(f, f.a.pos.x, 2.05, f.a.pos.z, f.name, 'name');
}

// ---------- loop ----------
const focus = new T.Vector3(), dir = new T.Vector3();
let vel = 0, saveT = 20, mapT = 0;
function movePlayer(dt) {
  let x = stick.x, y = stick.y;
  if (!U.panelOpen() && !U.talking() && !C.build.active) {
    x += (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    y += (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  } else x = y = 0;
  let l = Math.hypot(x, y);
  if (player.busy > 0) { player.busy -= dt; l = 0; }
  const carrying = G.S.tray.length > 0;
  if (l > 0.12) {
    if (l > 1) { x /= l; y /= l; l = 1; }
    const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.id !== null && l > 0.9, top = run ? 6.6 : 3.9;
    vel += (top * l - vel) * Math.min(1, dt * 10);
    const c = Math.cos(yaw), s = Math.sin(yaw), wx = (x * c + y * s) / l, wz = (y * c - x * s) / l;
    player.pos.x += wx * vel * dt; player.pos.z += wz * vel * dt;
    resolve(player.pos);
    player.heading = Math.atan2(wx, wz);
    const r = vel > 5;
    player.play((r ? 'Run' : 'Walk') + (carrying ? '_Carry' : ''), vel / (r ? 5.4 : 2.7));
  } else {
    vel = 0;
    if (!(player.busy > 0)) player.play('Idle');
  }
  player.g.position.y = (inRoom(player.pos.x, player.pos.z) ? 0.05 : 0) + fall(dt);
}
function moveCamera(dt) {
  let d = dist, p = pitch;
  if (C.build.active) {
    const R = ROOMS[G.S.cafe.lvl];
    focus.set(0, 0, C.FRONT - R.d / 2 + 1.2);
    d = Math.max(R.d * 1.75, R.w * 1.5 / Math.min(1.5, camera.aspect)) + 3; p = Math.max(1.0, pitch);
  } else focus.set(player.pos.x, 1.15 + (player.lift || 0) * 0.5, player.pos.z);
  if (outside) { d = Math.min(d, 7); p = Math.max(p, 0.95); } // rooms have no ceiling: look in over the walls
  target.lerp(focus, Math.min(1, dt * 9));
  const aim = q => dir.set(Math.sin(yaw) * Math.cos(q), Math.sin(q), Math.cos(yaw) * Math.cos(q));
  // A wall right behind the player tilts the camera up to look over it
  let up = p;
  if (!C.build.active) while (up < 1.35 && rayBoxes(target, aim(up), d) < Math.min(d, 3.2)) up += 0.1;
  moveCamera.p += (Math.min(1.35, up) - moveCamera.p) * Math.min(1, dt * 6);
  aim(C.build.active ? p : moveCamera.p);
  // Walls stop the camera; it may come close to the player rather than pass through one
  const free = C.build.active ? d : Math.max(0.7, rayBoxes(target, dir, d) - 0.35);
  moveCamera.d += (Math.min(d, free) - moveCamera.d) * Math.min(1, dt * (free < moveCamera.d ? 14 : 4));
  camera.position.copy(target).addScaledVector(dir, moveCamera.d);
  camera.lookAt(target);
  W.clearView(dt, camera.position, target);
}
moveCamera.d = 11; moveCamera.p = pitch;
G.on('tray', () => {
  cups.clear();
  G.S.tray.forEach((c, i) => { const m = C.makeCup(c); m.position.set((i - (G.S.tray.length - 1) / 2) * 0.2, 0, 0); cups.add(m); });
});

function frame(dt, draw = true) {
  time += dt;
  if (playing) {
    const paused = U.paused();
    if (!paused) G.tick(dt);
    movePlayer(dt);
    player.update(dt);
    A.updateActors(dt, paused);
    W.updatePlots(time);
    C.updateCafe(dt, player.pos, time);
    moveCamera(dt);
    W.updateSky(dt, target, time);
    drawLabels(dt); U.endLabels();
    holdMouse();
    U.hud(); U.livePanel();
    U.prompt(U.panelOpen() || U.talking() || C.build.active ? null : interactables());
    if (summary && !U.panelOpen() && !U.talking() && !C.build.active && !$('#fade').classList.contains('on')) { U.summaryPanel(summary); summary = null; }
    if ((mapT -= dt) <= 0) { mapT = 0.12; U.drawMap({ x: player.pos.x, z: player.pos.z, heading: player.heading }, yaw, A.folk, W.PLACES, outside && I.INTERIORS[outside.key].name); }
    if ((saveT -= dt) <= 0) { saveT = 20; persist(); }
  } else {
    yaw = 0.35 + Math.sin(time * 0.05) * 0.5;
    target.set(0, 1.5, -5);
    camera.position.set(Math.sin(yaw) * 21, 9.5, -5 + Math.cos(yaw) * 21); camera.lookAt(target);
    C.updateCafe(dt, { x: 0, z: 0 }, time); W.updateSky(dt, target, time); W.updatePlots(time);
    A.updateActors(dt);
  }
  const quiet = !playing || U.paused();
  Snd.updateAudio(dt, { playing, x: player?.pos.x, z: player?.pos.z, yaw, speed: quiet ? 0 : vel, walkers: quiet ? [] : [...Object.values(A.folk).map(f => f.a), ...A.customers.filter(c => !c.folk).map(c => c.a)].filter(a => a.path) });
  if (draw) W.renderer.render(scene, camera);
}
let last = 0;
function loop(t) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
  last = t;
  frame(dt);
}
let summary = null; // the day that just ended, shown once nothing else is open
G.on('summary', r => { if (playing) summary = r; });
function persist() { if (playing) { G.S.pos = outside ? [outside.x, outside.z] : [player.pos.x, player.pos.z]; if (!C.build.moving) G.save(); } }
addEventListener('pagehide', persist);
document.addEventListener('visibilitychange', () => { if (document.hidden) persist(); });

// ---------- start ----------
function begin() {
  playing = true;
  C.rebuild();
  const [x, z] = G.S.pos;
  player = new A.Actor(G.S.avatar, x, z);
  resolve(player.pos);
  player.heading = player.g.rotation.y = Math.PI; // facing the cafe
  cups.position.set(0, 0.86, 0.5); player.g.add(cups);
  G.emit('tray'); U.questHud(); G.checkReady();
  yaw = 0; target.set(x, 1, z);
  document.body.classList.add('playing');
  $('#title').hidden = true; $('#hud').hidden = false;
  document.activeElement?.blur?.();
  if (matchMedia('(pointer: fine)').matches) { grabMouse(); G.toast('Move the mouse to look around. Esc frees the cursor.'); }
}
function setupTitle() {
  let avatar = 0;
  const c = new T.Group(), s = new T.Scene(), cam = new T.PerspectiveCamera(30, 0.75, 0.1, 20), pc = $('#avatar');
  s.add(new T.HemisphereLight(0xffffff, 0xc9a88a, 2.4), c); const l = new T.DirectionalLight(0xffffff, 2); l.position.set(2, 4, 4); s.add(l);
  cam.position.set(0, 1.15, 3.9); cam.lookAt(0, 0.95, 0);
  const show = async () => {
    const name = AVATARS[avatar], src = await W.character(name);
    if (name !== AVATARS[avatar]) return;
    c.clear();
    const b = T.cloneSkinned(src); b.scale.multiplyScalar(0.53); c.add(b); c.rotation.y = 0.35;
    const m = new T.AnimationMixer(b); m.clipAction(W.clips.find(k => k.name === 'Idle')).play(); m.update(0.6);
    // Drawn off-screen, then copied into the small card
    const size = [300, 400], rt = new T.WebGLRenderTarget(...size, { samples: 4 }), px = new Uint8Array(size[0] * size[1] * 4), old = W.renderer.getClearAlpha();
    W.renderer.setClearAlpha(0); W.renderer.setRenderTarget(rt); W.renderer.clear(); W.renderer.render(s, cam);
    W.renderer.readRenderTargetPixels(rt, 0, 0, ...size, px); W.renderer.setRenderTarget(null); W.renderer.setClearAlpha(old); rt.dispose();
    const x = pc.getContext('2d'), im = x.createImageData(...size), rowLen = size[0] * 4;
    for (let r = 0; r < size[1]; r++) for (let i = 0; i < rowLen; i++) { const v = px[(size[1] - 1 - r) * rowLen + i]; im.data[r * rowLen + i] = i % 4 === 3 ? v : Math.pow(v / 255, 1 / 2.2) * 255; }
    x.putImageData(im, 0, 0);
  };
  const turn = d => { avatar = (avatar + d + AVATARS.length) % AVATARS.length; show(); };
  $('#prev').onclick = () => turn(-1); $('#next').onclick = () => turn(1);
  let newSlot = 1;
  const play = n => { if (G.load(n)) begin(); else G.toast('The save could not be read'); };
  const slots = () => {
    const list = G.saves(), last = G.latest();
    $('#btn-continue').hidden = !last;
    $('#btn-continue').onclick = () => play(last);
    $('#slots').innerHTML = list.map((s, i) => s
      ? `<div class="slot"><div class="grow"><b>${U.esc(s.cafe)}</b><small>${U.esc(s.name)}, ${s.date}, ${s.gold} gold</small></div><button class="main" data-play="${s.slot}">Play</button><button class="plain" data-del="${s.slot}" aria-label="Delete save ${s.slot}">Delete</button></div>`
      : `<div class="slot empty"><div class="grow"><b>Empty slot</b><small>Slot ${i + 1}</small></div><button data-new="${i + 1}">New game</button></div>`).join('');
  };
  $('#slots').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.play) play(+b.dataset.play);
    else if (b.dataset.del) { if (confirm(`Delete the save in slot ${b.dataset.del}? This cannot be undone.`)) { G.deleteSave(+b.dataset.del); slots(); } }
    else if (b.dataset.new) { newSlot = +b.dataset.new; $('#menu').hidden = true; $('#create').hidden = false; show(); $('#pname').focus(); }
  };
  slots();
  $('#btn-back').onclick = () => { $('#menu').hidden = false; $('#create').hidden = true; };
  $('#create').onsubmit = e => {
    e.preventDefault();
    G.newGame($('#pname').value.trim() || 'Barista', AVATARS[avatar], $('#cname').value.trim(), newSlot);
    begin(); G.save();
    G.toast(`Welcome to town, ${G.S.name}! ${G.S.cafeName} is yours.`);
  };
}

async function boot() {
  W.initRenderer(canvas);
  W.setQuality(U.getSettings().high);
  const names = Object.keys(TOWNSFOLK);
  await Promise.all([
    W.loadAssets(p => { $('#load i').style.width = `${p * 100}%`; }),
    ...names.map(async n => { const r = await fetch(`data/${n}.json`); if (!r.ok) throw new Error(`data/${n}.json ${r.status}`); dialogues[n] = await r.json(); }),
    W.character(AVATARS[0]),
    document.fonts.load('500 20px Sora').catch(() => {}),
  ]);
  A.setDialogues(dialogues);
  G.newGame('', AVATARS[0]); // backdrop for the title screen
  W.buildVillage(); C.rebuild(); A.spawnFolk();
  setupTitle();
  $('#load').hidden = true; $('#menu').hidden = false;
  requestAnimationFrame(loop);
  if (new URLSearchParams(location.search).has('debug')) window.game = { G, C, A, U, W, T, Snd, frame, get player() { return player; }, view(o) { ({ yaw = yaw, pitch = pitch, dist = dist } = o); moveCamera.d = dist; } };
  document.title = 'Glory Lavender Brew';
  document.body.dataset.ready = '1';
}
boot().catch(e => { console.error(e); $('#load').innerHTML = '<p>The game could not be loaded. Check your connection and reload the page.</p>'; });

if ('serviceWorker' in navigator && !new URLSearchParams(location.search).has('debug')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
