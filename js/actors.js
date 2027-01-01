// Everyone who walks: player avatar, townsfolk, customers.
import { T, scene, character, clips, EXITS } from './world.js';
import { findPath } from './nav.js';
import { S, on, emit, rollOrder, pay, toast, serve, season, festival, walkedOut } from './state.js';
import { TOWNSFOLK, VISITORS } from './data.js';
import { freeSeat, payPoint, seatCount, makeCup, FRONT } from './cafe.js';
import { INTERIORS, at } from './interiors.js';

const SCALE = 0.53;
const pick = a => a[Math.floor(Math.random() * a.length)];
const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export class Actor {
  constructor(model, x, z) {
    this.g = new T.Group();
    this.g.position.set(x, 0, z);
    this.path = null; this.speed = 1.9; this.anim = ''; this.want = 'Idle'; this.heading = 0;
    scene.add(this.g);
    this.ready = this.setModel(model);
  }
  get pos() { return this.g.position; }
  async setModel(model) {
    const src = await character(model);
    if (this.dead) return;
    if (this.body) this.g.remove(this.body);
    this.body = T.cloneSkinned(src);
    this.body.scale.multiplyScalar(SCALE);
    this.g.add(this.body);
    this.mixer = new T.AnimationMixer(this.body);
    this.acts = {};
    this.anim = '';
    this.play(this.want);
  }
  play(name, rate = 1) {
    this.want = name;
    if (!this.mixer) return;
    if (this.anim !== name) {
      const a = this.acts[name] ||= this.mixer.clipAction(clips.find(c => c.name === name));
      if (name === 'SitDown' || name === 'PickUp') { a.setLoop(T.LoopOnce); a.clampWhenFinished = true; }
      a.reset().play();
      if (this.anim) { a.fadeIn(0.18); this.acts[this.anim].fadeOut(0.18); }
      this.anim = name;
    }
    this.acts[name].timeScale = rate;
  }
  goto(x, z, done, rot) {
    this.path = findPath(this.pos.x, this.pos.z, x, z) || [[x, z]];
    this.done = done; this.endRot = rot;
  }
  stop() { this.path = null; this.done = null; }
  update(dt) {
    if (this.path) {
      const [tx, tz] = this.path[0], dx = tx - this.pos.x, dz = tz - this.pos.z, d = Math.hypot(dx, dz), s = this.speed * dt;
      if (d <= s) {
        this.pos.x = tx; this.pos.z = tz;
        this.path.shift();
        if (!this.path.length) {
          this.path = null;
          if (this.endRot !== undefined) this.heading = this.endRot;
          this.play('Idle');
          const f = this.done; this.done = null;
          f?.();
        }
      } else {
        this.pos.x += dx / d * s; this.pos.z += dz / d * s;
        this.heading = Math.atan2(dx, dz);
        this.play('Walk', this.speed / 1.6);
      }
    }
    this.g.rotation.y += angleTo(this.g.rotation.y, this.heading) * Math.min(1, dt * 10);
    this.mixer?.update(dt);
  }
  remove() { this.dead = true; scene.remove(this.g); }
}

// ---------- townsfolk ----------
export const folk = {};
export function spawnFolk() {
  for (const [name, t] of Object.entries(TOWNSFOLK)) {
    const post = t.indoor && INTERIORS[t.indoor].npc, [x, z] = post ? at(t.indoor, post[1], post[2]) : t.home;
    const f = folk[name] = { name, a: new Actor(t.model, x, z), wait: 3 + Math.random() * 12, indoor: t.indoor };
    if (post) { f.a.heading = f.a.g.rotation.y = post[3] * Math.PI / 180; f.a.g.position.y = 0.05; f.post = f.a.heading; }
  }
}
const SPOTS = [[-3, 3.6], [4, -3.6], [1.6, 11], [13, 5.4], [-9, 5.6], [-23, 9.6], [3.6, 24], [-7, -11.4], [8, -11.4], [27, 3.6], [15.6, 11.4], [-32, 4.6], [0, 47], [-3, 55], [4, 55]];
function updateFolk(f, dt) {
  f.a.update(dt);
  if (f.indoor) { if (!f.talking) f.a.heading = f.post; return; } // at work, behind their counter
  if (f.customer || f.talking || f.a.path) return;
  f.wait -= dt;
  if (f.wait > 0) return;
  const night = S.hour >= 22 || S.hour < 6; // at night everyone stays near home
  const [x, z] = night || Math.random() < 0.4 ? TOWNSFOLK[f.name].home : pick(SPOTS);
  f.a.goto(x + Math.random() - 0.5, z + Math.random() - 0.5, () => { f.wait = night ? 40 : 8 + Math.random() * 22; f.a.heading = Math.random() * 6.3; });
}
export function face(actor, p) { actor.heading = Math.atan2(p.x - actor.pos.x, p.z - actor.pos.z); }

// ---------- customers ----------
export const customers = [];
let dialogues = {}, spawnT = 4;
export const setDialogues = d => { dialogues = d; };
const OPEN = 7, CLOSE = 22;
export const shopOpen = () => S.cafe.ready && S.hour >= OPEN && S.hour < CLOSE;

function spawnCustomer() {
  if (!shopOpen() || customers.length >= Math.min(7, 2 + Math.ceil(seatCount() / 3))) return;
  const seat = freeSeat();
  if (!seat) return;
  const idle = Object.values(folk).filter(f => !f.customer && !f.talking && !f.indoor);
  const f = Math.random() < 0.5 && idle.length ? pick(idle) : null;
  const e = pick(EXITS);
  const model = f ? TOWNSFOLK[f.name].model : pick(VISITORS), a = f ? f.a : new Actor(model, ...e);
  const c = { a, model, folk: f, name: f?.name, exit: e, seat, state: 'arriving' };
  if (f) f.customer = c;
  a.speed = 2.3;
  customers.push(c);
  a.goto(0, FRONT + 1.5, () => {
    if (!seat.valid()) return leave(c);
    a.goto(seat.x, seat.z, () => sit(c), seat.rot);
  });
}
function sit(c) {
  if (!c.seat.valid()) return leave(c);
  c.a.play('SitDown', 1.4);
  c.a.g.position.y = 0.07;
  c.state = 'waiting';
  c.order = rollOrder(dialogues[c.name]?.favoriIcecek);
  c.taken = false;
  c.max = c.t = (55 + Math.random() * 25) * season().patience;
  emit('guest', [c.seat.x, c.seat.z]);
}
export function takeOrder(c) {
  c.taken = true;
  c.t = Math.min(c.max, c.t + 15);
}
const THANKS = [
  ['That was quick! Lovely.', 'Perfect, just what I wanted!', 'Wonderful service, thank you!'],
  ['Thank you.', 'Ah, there it is. Thanks.', 'Smells good, thank you.'],
  ['Finally...', 'That took a while.', 'I almost gave up on it.'],
];
export function serveTo(c) {
  if (c.state !== 'waiting') return false;
  const mood = Math.max(0, c.t / c.max);
  if (!serve(c.order)) return false;
  c.mood = mood;
  c.say = pick(THANKS[mood > 0.5 ? 0 : mood > 0.2 ? 1 : 2]); c.sayT = 2.5;
  c.state = 'drinking'; c.t = 7 + Math.random() * 5;
  c.cup = makeCup(c.order);
  c.cup.position.set(c.seat.cup[0], 0.74, c.seat.cup[1]);
  scene.add(c.cup);
  return true;
}
function leave(c) {
  c.seat.release();
  if (c.cup) { scene.remove(c.cup); c.cup = null; }
  c.state = 'leaving';
  c.a.g.position.y = 0;
  const [x, z] = c.folk ? pick(SPOTS) : c.exit;
  c.a.goto(x, z, () => {
    customers.splice(customers.indexOf(c), 1);
    if (c.folk) { c.folk.customer = null; c.folk.wait = 10; c.a.speed = 1.9; } else c.a.remove();
  });
}
function updateCustomer(c, dt) {
  if (!c.folk) c.a.update(dt);
  if (c.state === 'waiting') {
    if (!c.seat.valid()) return leave(c);
    c.t -= dt;
    if (c.t <= 0) { toast(`${c.name || 'A customer'} got tired of waiting`); walkedOut(c.name); leave(c); }
  } else if (c.state === 'drinking' && (c.t -= dt) <= 0 && !customers.some(o => o.state === 'paying')) { // one at a time at the register
    scene.remove(c.cup); c.cup = null;
    c.a.g.position.y = 0;
    c.seat.release();
    const p = payPoint();
    c.state = 'paying';
    const done = () => {
      const total = pay(c.order, c.name, c.mood);
      toast(`+${total} gold${c.name ? ` from ${c.name}` : ''}${c.order.tip ? ` (${c.order.tip} tip)` : ''}`);
      c.paid = true; c.t = 0.9;
    };
    if (p) c.a.goto(p.x, p.z, done, p.rot); else done();
  } else if (c.state === 'paying' && c.paid && (c.t -= dt) <= 0) leave(c);
}
/** Players may rebuild the room while guests are inside: send walkers on a fresh route. */
on('cafe', () => { for (const c of customers) if (c.a.path?.length) { const [x, z] = c.a.path.at(-1), { done, endRot } = c.a; c.a.goto(x, z, done, endRot); } });

export function updateActors(dt, frozen) {
  if (frozen) { // the world waits while the player talks or reads
    for (const f of Object.values(folk)) if (f.talking) f.a.update(dt);
    return;
  }
  for (const f of Object.values(folk)) updateFolk(f, dt);
  for (const c of [...customers]) updateCustomer(c, dt);
  if ((spawnT -= dt) <= 0) { spawnT = (6 + Math.random() * 6) / (season().rate * (festival() ? 1.6 : 1)); spawnCustomer(); }
}
