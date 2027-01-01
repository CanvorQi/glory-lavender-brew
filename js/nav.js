// Collision and path finding on a 1 m grid.
export const HALF = 66;            // world spans -HALF..HALF
export const REACH = HALF - 4;     // how far from the square anyone can walk
const N = HALF * 2;
const blocked = new Uint8Array(N * N);   // static scenery
const cafeBlocked = new Uint8Array(N * N); // furniture
const road = new Uint8Array(N * N);      // cheaper to walk on
export const boxes = [];                 // {x0,x1,z0,z1,h} static colliders
export let cafeBoxes = [];
let walls = [];                          // cafe walls, for the camera
export let room = null;                  // {x0,x1,z0,z1} cafe interior; the door is |x| < 1 on the z1 side
// The building interior the player is in: {x0,x1,z0,z1, boxes}. Interiors lie outside the grid.
export let indoor = null;
export const setIndoor = r => { indoor = r; };

const idx = (cx, cz) => cz * N + cx;
const cell = v => Math.floor(v + HALF);
const inside = (cx, cz) => cx >= 0 && cz >= 0 && cx < N && cz < N;

function fill(arr, b, pad = 0) {
  for (let cx = cell(b.x0 - pad + 0.35); cx <= cell(b.x1 + pad - 0.35); cx++)
    for (let cz = cell(b.z0 - pad + 0.35); cz <= cell(b.z1 + pad - 0.35); cz++)
      if (inside(cx, cz)) arr[idx(cx, cz)] = 1;
}
export function addBox(cx, cz, w, d, h = 3) {
  const b = { x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, h };
  boxes.push(b);
  fill(blocked, b, 0.4);
}
export function markRoad(x, z, r) {
  for (let cx = cell(x - r); cx <= cell(x + r); cx++)
    for (let cz = cell(z - r); cz <= cell(z + r); cz++)
      if (inside(cx, cz)) road[idx(cx, cz)] = 1;
}
export const isRoad = (x, z) => inside(cell(x), cell(z)) && !!road[idx(cell(x), cell(z))];
export const isBlocked = (x, z) => {
  const cx = cell(x), cz = cell(z);
  return !inside(cx, cz) || !!blocked[idx(cx, cz)] || !!cafeBlocked[idx(cx, cz)];
};

export function setCafe(r, furniture) {
  room = r;
  cafeBlocked.fill(0);
  const t = 0.15;
  cafeBoxes = furniture.map(b => ({ ...b }));
  furniture.forEach(b => fill(cafeBlocked, b));
  cafeBoxes.push(
    { x0: r.x0 - t, x1: r.x1 + t, z0: r.z0 - t, z1: r.z0 + t },
    { x0: r.x0 - t, x1: r.x0 + t, z0: r.z0, z1: r.z1 },
    { x0: r.x1 - t, x1: r.x1 + t, z0: r.z0, z1: r.z1 },
    { x0: r.x0 - t, x1: -0.95, z0: r.z1 - t, z1: r.z1 + t },
    { x0: 0.95, x1: r.x1 + t, z0: r.z1 - t, z1: r.z1 + t });
  walls = cafeBoxes.slice(-5).map(b => ({ ...b, h: 3.3 }));
}
const within = (r, x, z) => !!r && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
export const inRoom = (x, z) => within(room, x, z) || within(indoor, x, z);

// Can someone step from one cell to a neighbour? Room walls lie between cells.
function step(ax, az, bx, bz, goal) {
  if (!inside(bx, bz)) return false;
  const bi = idx(bx, bz);
  if (bi !== goal && (blocked[bi] || cafeBlocked[bi])) return false;
  const wx = c => c - HALF + 0.5;
  const ia = inRoom(wx(ax), wx(az)), ib = inRoom(wx(bx), wx(bz));
  if (ia !== ib) return ax === bx && Math.abs(wx(ax)) < 1 && Math.max(wx(az), wx(bz)) > room.z1;
  if (ax !== bx && az !== bz) {
    for (const [cx, cz] of [[ax, bz], [bx, az]]) {
      const i = idx(cx, cz);
      if (blocked[i] || cafeBlocked[i] || inRoom(wx(cx), wx(cz)) !== ia) return false;
    }
  }
  return true;
}
function clear(ax, az, bx, bz) { // straight walk between cell centres
  const n = Math.max(Math.abs(bx - ax), Math.abs(bz - az)) * 3;
  let px = ax, pz = az;
  for (let i = 1; i <= n; i++) {
    const cx = Math.round(ax + (bx - ax) * i / n), cz = Math.round(az + (bz - az) * i / n);
    if (cx === px && cz === pz) continue;
    if (!step(px, pz, cx, cz, -1)) return false;
    px = cx; pz = cz;
  }
  return true;
}

const G = new Float32Array(N * N), from = new Int32Array(N * N), seen = new Uint32Array(N * N);
let stamp = 0;
/** Returns [[x, z], ...] ending exactly at the target, or null when there is no way. */
export function findPath(x0, z0, x1, z1) {
  const sx = cell(x0), sz = cell(z0), gx = cell(x1), gz = cell(z1);
  if (!inside(sx, sz) || !inside(gx, gz)) return null;
  const start = idx(sx, sz), goal = idx(gx, gz);
  const heap = [[0, start]];
  const push = e => { let i = heap.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
  const pop = () => {
    const top = heap[0], e = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; }
      heap[i] = e;
    }
    return top;
  };
  stamp++;
  G[start] = 0; from[start] = -1; seen[start] = stamp;
  let found = false;
  while (heap.length) {
    const [f, cur] = pop();
    if (cur === goal) { found = true; break; }
    const cx = cur % N, cz = (cur / N) | 0;
    if (f > G[cur] + Math.hypot(gx - cx, gz - cz) + 1e-3) continue;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (!step(cx, cz, nx, nz, goal)) continue;
      const ni = idx(nx, nz), g = G[cur] + (dx && dz ? 1.414 : 1) * (road[ni] || inRoom(nx - HALF + 0.5, nz - HALF + 0.5) ? 1 : 1.7);
      if (seen[ni] === stamp && g >= G[ni]) continue;
      seen[ni] = stamp; G[ni] = g; from[ni] = cur;
      push([g + Math.hypot(gx - nx, gz - nz), ni]);
    }
  }
  if (!found) return null;
  const cells = [];
  for (let c = goal; c !== -1; c = from[c]) cells.push([c % N, (c / N) | 0]);
  cells.reverse();
  // Pull the string tight, but only over a few cells so walkers stay on the paths
  const out = [];
  let i = 0;
  while (i < cells.length - 1) {
    let j = i + 1;
    for (let k = Math.min(cells.length - 1, i + 6); k > i + 1; k--) if (clear(...cells[i], ...cells[k])) { j = k; break; }
    out.push([cells[j][0] - HALF + 0.5, cells[j][1] - HALF + 0.5]);
    i = j;
  }
  if (out.length) out[out.length - 1] = [x1, z1]; else out.push([x1, z1]);
  return out;
}

/** Pushes a circle out of every box; mutates and returns p = {x, z}. */
export function resolve(p, r = 0.32) {
  const lists = indoor ? [indoor.boxes] : [boxes, cafeBoxes];
  for (let pass = 0; pass < 2; pass++)
    for (const list of lists)
      for (const b of list) {
        const nx = Math.max(b.x0, Math.min(p.x, b.x1)), nz = Math.max(b.z0, Math.min(p.z, b.z1));
        const dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
        else {
          const m = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], i = m.indexOf(Math.min(...m));
          if (i === 0) p.x = b.x0 - r; else if (i === 1) p.x = b.x1 + r; else if (i === 2) p.z = b.z0 - r; else p.z = b.z1 + r;
        }
      }
  const d = Math.hypot(p.x, p.z);
  if (!indoor && d > REACH) { p.x *= REACH / d; p.z *= REACH / d; }
  return p;
}

/** Distance along a ray (origin o, unit dir d) to the first building or wall, up to max. */
export function rayBoxes(o, d, max) {
  let best = max;
  for (const b of indoor ? indoor.boxes : [...boxes, ...walls]) {
    if (!(b.h >= 3)) continue;
    let t0 = 0, t1 = best;
    for (const [p, v, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, 0, b.h], [o.z, d.z, b.z0, b.z1]]) {
      if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) { t0 = 1; t1 = 0; break; } continue; }
      const a = (lo - p) / v, c = (hi - p) / v;
      t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
    }
    if (t0 < t1 && t0 > 0) best = Math.min(best, t0);
  }
  return best;
}
