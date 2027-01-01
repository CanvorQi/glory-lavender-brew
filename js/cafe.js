// The player's cafe: room shell, furniture meshes, seats and build mode.
import { T, scene, camera, renderer, prefab, mat, cafeLight } from './world.js';
import { boards, roofTiles } from './flora.js';
import { S, dims, canPlace, place, removeItem, costOf, on, toast } from './state.js';
import { FURNITURE, ROOMS, FLOORS, WALLS, ITEMS, display } from './data.js';
import { setCafe, inRoom, isBlocked } from './nav.js';

export const FRONT = -12;     // world z of the front wall; the room extends towards -z
const WALL_H = 2.7;
const root = new T.Group();
let shell = null, sides = [], roof = null;
const meshes = new Map();     // item -> group

// Tile space (x, z from the front) -> world
export const center = it => { const [w, d] = dims(it); return [it.x + w / 2, FRONT - it.z - d / 2]; };
const rotate = (x, z, r) => { const a = r * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };

function makeRegister() {
  const g = new T.Group(), body = mat(0x7b5bb5), dark = mat(0x3b2a4f), gold = mat(0xe6b04a);
  const add = (w, h, d, y, z, m, rx = 0) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(0, y, z); b.rotation.x = rx; b.castShadow = true; g.add(b); };
  add(0.44, 0.14, 0.4, 0.07, 0, dark); add(0.4, 0.18, 0.26, 0.21, -0.06, body, 0); add(0.34, 0.02, 0.2, 0.2, 0.1, gold, 0.5); add(0.3, 0.14, 0.06, 0.38, -0.12, gold);
  return g;
}
export function makeItem(id) {
  const g = new T.Group();
  for (const [model, x, z, y, r, s] of FURNITURE[id].parts) {
    const m = model === '#register' ? makeRegister() : prefab(model, s);
    m.position.set(x, y, z);
    m.rotation.y = r * Math.PI / 180;
    g.add(m);
  }
  return g;
}

const cupGeo = new T.CylinderGeometry(0.085, 0.06, 0.13, 12), teaGeo = new T.CylinderGeometry(0.076, 0.076, 0.01, 12), handleGeo = new T.TorusGeometry(0.04, 0.012, 6, 10), iceGeo = new T.BoxGeometry(0.045, 0.045, 0.045);
const china = mat(0xfdf8ef), iceMat = mat(0xe4f6ff);
export function makeCup(cup) {
  const g = new T.Group(), body = new T.Mesh(cupGeo, china), tea = new T.Mesh(teaGeo, mat(ITEMS[cup.id].color)), h = new T.Mesh(handleGeo, china);
  tea.position.y = 0.062; h.position.x = 0.095;
  g.add(body, tea, h);
  if (cup.iced) for (let i = 0; i < 3; i++) { const c = new T.Mesh(iceGeo, iceMat); c.position.set((i - 1) * 0.045, 0.075, i % 2 ? 0.03 : -0.02); c.rotation.set(i, i * 2, 0); g.add(c); }
  g.traverse(o => { o.castShadow = true; });
  return g;
}

function signTexture(name) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#4a3466'; x.fillRect(0, 0, 1024, 160);
  x.strokeStyle = '#e9c987'; x.lineWidth = 8; x.strokeRect(12, 12, 1000, 136);
  x.fillStyle = '#f4e6ff'; x.font = '500 84px Sora, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(name, 512, 86, 940);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.name = name;
  return t;
}
let signTex;

let shellKey = '';
function buildShell() {
  const key = [S.cafe.lvl, S.cafe.floor, S.cafe.wall, S.cafeName].join();
  if (key === shellKey) return; // moving furniture leaves the walls alone
  shellKey = key;
  const fades = sides.map(s => s.k);
  if (shell) root.remove(shell);
  shell = new T.Group(); sides = [];
  const R = ROOMS[S.cafe.lvl], w = R.w, d = R.d, zc = FRONT - d / 2;
  const floor = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), boards(FLOORS[S.cafe.floor]));
  floor.position.set(0, 0.05, zc); floor.receiveShadow = true;
  const base = new T.Mesh(new T.BoxGeometry(w + 0.5, 0.1, d + 0.5), mat(0x8c8a92));
  base.position.set(0, -0.005, zc); base.receiveShadow = true;
  shell.add(floor, base);

  const wood = mat(0x6e4427);
  // Each side has materials of its own, so it can turn see-through when it hides the player
  const side = (len, x, z, rot, door) => {
    const g = new T.Group(), wm = mat(WALLS[S.cafe.wall]), wood = mat(0x6e4427), own = new Map([[wm, wm], [wood, wood]]);
    g.position.set(x, 0.05, z); g.rotation.y = rot;
    const box = (cx, bw, y0, y1, m, th = 0.2) => { const b = new T.Mesh(new T.BoxGeometry(bw, y1 - y0, th), m); b.position.set(cx, (y0 + y1) / 2, 0); b.castShadow = b.receiveShadow = true; g.add(b); };
    const windows = [];
    if (door) { // solid pieces around the door and two windows
      const half = len / 2, wx = (half + 1) / 2;
      windows.push(-wx, wx);
      box(0, 2, 2.25, WALL_H, wm);
      box(-1.04, 0.14, 0, 2.3, wood, 0.28); box(1.04, 0.14, 0, 2.3, wood, 0.28); box(0, 2.2, 2.25, 2.4, wood, 0.28);
    } else { const n = Math.floor((len - 1) / 3); for (let k = 0; k < n; k++) windows.push((k - (n - 1) / 2) * 3); }
    const W = 1.5;
    let cur = -len / 2;
    const cuts = windows.map(c => [c - W / 2, c + W / 2, 'w']);
    if (door) cuts.push([-1, 1, 'd']);
    cuts.sort((a, b) => a[0] - b[0]);
    for (const [a, b, k] of [...cuts, [len / 2, len / 2, '']]) {
      if (a - cur > 0.01) box((a + cur) / 2, a - cur, 0, WALL_H, wm);
      if (k === 'w') {
        box((a + b) / 2, W, 0, 0.75, wm); box((a + b) / 2, W, 2.1, WALL_H, wm);
        const win = prefab('Window_Large1', 0.8);
        win.position.set((a + b) / 2, 0.73, 0);
        win.traverse(o => {
          if (!o.isMesh) return;
          const m = o.material;
          if (!own.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; own.set(m, c); }
          o.material = own.get(m);
        });
        g.add(win);
      }
      cur = b;
    }
    box(0, len + 0.2, WALL_H, WALL_H + 0.12, wood, 0.3);
    box(-len / 2, 0.24, 0, WALL_H, wood, 0.26); box(len / 2, 0.24, 0, WALL_H, wood, 0.26);
    shell.add(g);
    return own;
  };
  const f = side(w, 0, FRONT, 0, true), b = side(w, 0, FRONT - d, Math.PI), l = side(d, -w / 2, zc, -Math.PI / 2), r = side(d, w / 2, zc, Math.PI / 2);
  sides.push({ own: f, hid: c => c.z > FRONT }, { own: b, hid: c => c.z < FRONT - d }, { own: l, hid: c => c.x < -w / 2 }, { own: r, hid: c => c.x > w / 2 });
  sides.forEach((s, i) => { s.k = fades[i] ?? 1; });

  // Gable roof, shown only from outside
  roof = new T.Group();
  const rise = 2.2, half = d / 2 + 0.6, slope = Math.hypot(half, rise), rm = mat(0x6b4c93);
  for (const s of [-1, 1]) {
    const p = new T.Mesh(new T.BoxGeometry(w + 1, 0.16, slope + 0.1), rm);
    p.position.set(0, WALL_H + 0.1 + rise / 2, zc + s * half / 2);
    p.rotation.x = s * Math.atan2(rise, half);
    p.castShadow = p.receiveShadow = true;
    roof.add(p);
  }
  const tiles = roofTiles(w / 2 + 0.55, half, rise, 0x7f5bb0);
  tiles.position.set(0, WALL_H + 0.1, zc);
  roof.add(tiles);
  const tri = new T.Shape([new T.Vector2(-d / 2, 0), new T.Vector2(d / 2, 0), new T.Vector2(0, rise * 0.92)]);
  for (const s of [-1, 1]) {
    const m = new T.Mesh(new T.ShapeGeometry(tri), mat(WALLS[S.cafe.wall], { side: T.DoubleSide }));
    m.rotation.y = Math.PI / 2; m.position.set(s * w / 2, WALL_H + 0.1, zc);
    roof.add(m);
  }
  if (signTex?.name !== S.cafeName) { signTex?.dispose(); signTex = signTexture(S.cafeName); }
  const sign = new T.Mesh(new T.BoxGeometry(5.2, 0.82, 0.1), [wood, wood, wood, wood, new T.MeshBasicMaterial({ map: signTex }), wood]);
  sign.position.set(0, WALL_H + 0.62, FRONT + 0.82); sign.castShadow = true;
  roof.add(sign);
  shell.add(roof);
  root.add(shell);
  cafeLight.position.set(0, 2.9, zc);
}

export function rebuild() {
  if (!root.parent) scene.add(root);
  buildShell();
  for (const m of meshes.values()) root.remove(m);
  meshes.clear();
  const boxes = [];
  for (const it of S.cafe.items) {
    const [x, z] = center(it), [w, d] = dims(it), m = makeItem(it.id);
    m.position.set(x, 0.05, z); m.rotation.y = it.r * Math.PI / 2;
    m.userData.item = it;
    root.add(m); meshes.set(it, m);
    if (!FURNITURE[it.id].flat) boxes.push({ x0: x - w / 2 + 0.08, x1: x + w / 2 - 0.08, z0: z - d / 2 + 0.08, z1: z + d / 2 - 0.08 });
  }
  const R = ROOMS[S.cafe.lvl];
  setCafe({ x0: -R.w / 2, x1: R.w / 2, z0: FRONT - R.d, z1: FRONT }, boxes);
  refreshCups();
}
on('cafe', rebuild);

// ---------- cups standing on the brewer ----------
export function refreshCups() {
  for (const [it, m] of meshes) {
    if (it.id !== 'brewer') continue;
    if (m.userData.cups) m.remove(m.userData.cups);
    const g = m.userData.cups = new T.Group();
    (it.cups || []).forEach((id, i) => { const c = makeCup({ id }); c.position.set(-0.22 + i * 0.22, 0.93, 0.24); g.add(c); });
    m.add(g);
  }
}
on('brew', refreshCups); on('tray', refreshCups);

// ---------- queries used by customers and interaction ----------
const taken = new Set();
export function freeSeat() {
  const all = [];
  for (const it of S.cafe.items) (FURNITURE[it.id].seats || []).forEach((s, i) => { if (!taken.has(it) || !it._t?.has(i)) all.push([it, s, i]); });
  if (!all.length) return null;
  const [it, s, i] = all[Math.floor(Math.random() * all.length)];
  taken.add(it);
  Object.defineProperty(it, '_t', { value: it._t || new Set(), enumerable: false, configurable: true, writable: true });
  it._t.add(i);
  const [cx, cz] = center(it), [dx, dz] = rotate(s[0], s[1], it.r), [tx, tz] = rotate(s[0] * 0.45, s[1] * 0.45, it.r);
  return { it, x: cx + dx, z: cz + dz, rot: (s[2] + it.r * 90) * Math.PI / 180, cup: [cx + tx, cz + tz], release: () => it._t.delete(i), valid: () => S.cafe.items.includes(it) };
}
export const seatCount = () => S.cafe.items.reduce((n, it) => n + (FURNITURE[it.id].seats?.length || 0), 0);
export function payPoint() {
  const it = S.cafe.items.find(i => i.id === 'register');
  if (!it) return null;
  const [cx, cz] = center(it);
  for (let k = 0; k < 4; k++) {
    const [dx, dz] = rotate(0, 1, it.r + k);
    if (inRoom(cx + dx, cz + dz) && !isBlocked(cx + dx, cz + dz)) return { x: cx + dx, z: cz + dz, rot: Math.atan2(-dx, -dz) };
  }
  return null;
}
export const machines = id => S.cafe.items.filter(i => i.id === id).map(it => ({ it, at: center(it) }));

// ---------- per frame ----------
export function updateCafe(dt, player, time) {
  const R = ROOMS[S.cafe.lvl];
  const near = build.active || (Math.abs(player.x) < R.w / 2 + 0.3 && player.z < FRONT + 0.4 && player.z > FRONT - R.d - 0.3);
  roof.visible = !near;
  for (const s of sides) {
    const goal = near && s.hid(camera.position) ? 0.14 : 1;
    s.k += (goal - s.k) * Math.min(1, dt * 9);
    if (goal === 1 && s.k > 0.995) s.k = 1;
    for (const [src, m] of s.own) {
      const clear = s.k < 1;
      if (m.transparent !== clear) { m.transparent = clear; m.depthWrite = !clear; m.needsUpdate = true; }
      m.opacity = s.k; m.emissiveIntensity = src.emissiveIntensity; // lamps are dimmed on the shared material
    }
  }
  for (const [it, m] of meshes) if (it.id === 'brewer') m.children[1].rotation.z = it.q?.length ? Math.sin(time * 14) * 0.05 : 0;
}

// ---------- build mode ----------
export const build = { active: false, id: null, r: 0, x: 0, z: 1, moving: null, ghost: null, changed: () => {} };
const okMat = new T.MeshBasicMaterial({ color: 0x7bd88f, transparent: true, opacity: 0.45, depthWrite: false }), badMat = new T.MeshBasicMaterial({ color: 0xe5645a, transparent: true, opacity: 0.45, depthWrite: false });
const pad = new T.Mesh(new T.BoxGeometry(1, 0.04, 1), okMat);
let grid = null;

export function startBuild() {
  build.active = true;
  const R = ROOMS[S.cafe.lvl], pts = [];
  for (let x = -R.w / 2; x <= R.w / 2; x++) pts.push(x, 0.07, FRONT, x, 0.07, FRONT - R.d);
  for (let z = 0; z <= R.d; z++) pts.push(-R.w / 2, 0.07, FRONT - z, R.w / 2, 0.07, FRONT - z);
  if (grid) scene.remove(grid);
  grid = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3)), new T.LineBasicMaterial({ color: 0x4a3466, transparent: true, opacity: 0.35 }));
  scene.add(grid);
}
export function stopBuild() { cancelMove(); select(null); build.active = false; if (grid) scene.remove(grid); grid = null; }
export function select(id) {
  if (build.ghost) scene.remove(build.ghost);
  build.ghost = null; build.id = id;
  scene.remove(pad);
  if (id) { build.ghost = makeItem(id); scene.add(build.ghost, pad); moveGhost(build.x, build.z); }
  build.changed();
}
const draft = () => ({ id: build.id, x: build.x, z: build.z, r: build.r });
export function moveGhost(tx, tz) {
  const R = ROOMS[S.cafe.lvl];
  if (build.id) {
    const [w, d] = dims(draft());
    tx = Math.max(-R.w / 2, Math.min(R.w / 2 - w, tx)); tz = Math.max(0, Math.min(R.d - d, tz));
  }
  build.x = tx; build.z = tz;
  if (!build.ghost) return;
  const it = draft(), [x, z] = center(it), [w, d] = dims(it);
  build.ghost.position.set(x, 0.09, z); build.ghost.rotation.y = it.r * Math.PI / 2;
  pad.position.set(x, 0.1, z); pad.scale.set(w - 0.06, 1, d - 0.06);
  pad.material = canPlace(it) ? okMat : badMat;
}
export function rotateGhost() { build.r = (build.r + 1) % 4; moveGhost(build.x, build.z); }
export function confirmPlace() {
  if (!build.id) return;
  const it = draft();
  if (!canPlace(it)) { toast('That spot is taken'); return; }
  if (build.moving) {
    const m = build.moving; build.moving = null;
    Object.assign(m, { x: it.x, z: it.z, r: it.r });
    S.cafe.items.push(m);
    select(null); rebuild(); build.changed();
    return;
  }
  if (place(it)) { moveGhost(build.x, build.z); build.changed(); }
}
export function pickAt(tx, tz) { // take hold of an existing piece
  const hit = [...S.cafe.items].sort((a, b) => !!FURNITURE[a.id].flat - !!FURNITURE[b.id].flat).find(o => { const [w, d] = dims(o); return tx >= o.x && tx < o.x + w && tz >= o.z && tz < o.z + d; });
  if (!hit) return false;
  if (hit._t?.size) { toast('Someone is sitting there'); return false; }
  build.origin = { x: hit.x, z: hit.z, r: hit.r };
  S.cafe.items = S.cafe.items.filter(o => o !== hit);
  build.r = hit.r; build.x = hit.x; build.z = hit.z;
  rebuild();
  build.moving = hit;
  select(hit.id);
  return true;
}
export function cancelMove() {
  if (!build.moving) return;
  S.cafe.items.push(Object.assign(build.moving, build.origin));
  build.moving = null;
  select(null); rebuild();
}
export function sellMoving() {
  const m = build.moving;
  if (!m) return;
  S.cafe.items.push(m); build.moving = null; select(null);
  const g = removeItem(m);
  toast(g ? `Sold for ${g} gold` : `${FURNITURE[m.id].name} put back in storage`);
  build.changed();
}
const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hitP = new T.Vector3();
export function tileAt(px, py) {
  ray.setFromCamera(new T.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), camera);
  return ray.ray.intersectPlane(plane, hitP) ? [Math.floor(hitP.x), Math.floor(FRONT - hitP.z)] : null;
}

/** Small catalogue pictures, drawn once with the game renderer. */
export function thumbnails() {
  const out = {}, s = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 0.1, 50), size = 144;
  s.add(new T.HemisphereLight(0xffffff, 0xb59a80, 2)); const l = new T.DirectionalLight(0xffffff, 2); l.position.set(3, 6, 4); s.add(l);
  const target = new T.WebGLRenderTarget(size, size, { samples: 4, colorSpace: T.SRGBColorSpace }), px = new Uint8Array(size * size * 4);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), old = renderer.getClearAlpha();
  renderer.setClearAlpha(0);
  for (const id in FURNITURE) {
    const g = makeItem(id); s.add(g); g.updateMatrixWorld(true);
    const b = new T.Box3().setFromObject(g), m = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).length();
    cam.position.set(m.x + r * 0.85, m.y + r * 1, m.z + r * 1.7); cam.lookAt(m);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(s, cam);
    renderer.readRenderTargetPixels(target, 0, 0, size, size, px);
    const im = x.createImageData(size, size);
    for (let row = 0; row < size; row++) for (let i = 0; i < size * 4; i++) {
      const v = px[(size - 1 - row) * size * 4 + i];
      im.data[row * size * 4 + i] = i % 4 === 3 ? v : Math.pow(v / 255, 1 / 2.2) * 255; // render targets are linear
    }
    x.putImageData(im, 0, 0);
    out[id] = c.toDataURL();
    s.remove(g);
  }
  renderer.setRenderTarget(null); renderer.setClearAlpha(old); target.dispose();
  return out;
}
export { costOf, display };
