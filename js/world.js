// Scene, assets, village layout, light and weather.
import * as T from '../vendor/three.min.js';
import { addBox, markRoad, isRoad, isBlocked, inRoom, HALF } from './nav.js';
import { S } from './state.js';
import { ITEMS } from './data.js';
import * as F from './flora.js';

export const scene = new T.Scene();
export const camera = new T.PerspectiveCamera(42, 1, 0.1, 220);
export let renderer;

// People: anime cel shading (two light bands, a rim light) plus an inked outline
const ramp = new T.DataTexture(new Uint8Array([135, 135, 135, 255, 225, 225, 225, 255]), 2, 1);
ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
const skin = new T.MeshToonMaterial({ vertexColors: true, side: T.DoubleSide, gradientMap: ramp });
skin.onBeforeCompile = s => {
  s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    outgoingLight = min( outgoingLight, diffuseColor.rgb * 1.1 );
    float facing = max( dot( normal, normalize( vViewPosition ) ), 0.0 );
    outgoingLight += outgoingLight * smoothstep( 0.55, 0.75, 1.0 - facing ) * 0.25;
    #include <opaque_fragment>`);
};
const ink = new T.MeshBasicMaterial({ vertexColors: true, color: 0x4a3838, side: T.BackSide });
ink.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    #ifdef USE_SKINNING
      vec3 inkN = objectNormal;
    #else
      vec3 inkN = normal;
    #endif
    vec2 inkDir = ( projectionMatrix * vec4( normalize( normalMatrix * inkN ), 0.0 ) ).xy;
    gl_Position.xy += normalize( inkDir + 1e-6 ) * 0.005 * clamp( 8.0 / gl_Position.w, 0.3, 1.0 ) * gl_Position.w;`);
};
const flat = F.surface(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
const glass = new T.MeshLambertMaterial({ color: 0x33475a, emissive: 0xffb04a, emissiveIntensity: 0 }); // house windows
const lamp = new T.MeshLambertMaterial({ color: 0xf7ecd6, emissive: 0xffc97a, emissiveIntensity: 0 });   // cafe lamps
export const mat = (color, o = {}) => F.surface(new T.MeshLambertMaterial({ color, ...o }));

// ---------- assets ----------
const loader = new T.GLTFLoader();
const prefabs = {};
export let clips = [];
const characters = {};
export const character = name => (characters[name] ||= loader.loadAsync(`models/characters/${name}.glb`).then(g => {
  const meshes = [];
  g.scene.traverse(o => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.material = skin; o.castShadow = true; o.frustumCulled = false;
    const line = o.isSkinnedMesh ? new T.SkinnedMesh(o.geometry, ink) : new T.Mesh(o.geometry, ink);
    if (o.isSkinnedMesh) line.bind(o.skeleton, o.bindMatrix);
    line.name = o.name + '_ink'; line.frustumCulled = false;
    line.position.copy(o.position); line.quaternion.copy(o.quaternion); line.scale.copy(o.scale);
    o.parent.add(line);
  }
  return g.scene;
}));

export async function loadAssets(progress) {
  const jobs = [
    ...['village', 'nature', 'interior'].map(async p => {
      const g = await loader.loadAsync(`models/${p}.glb`);
      for (const n of [...g.scene.children]) {
        n.traverse(o => {
          if (!o.isMesh) return;
          o.material = o.material.name === 'Glow' ? (p === 'village' ? glass : lamp) : flat;
          o.castShadow = o.receiveShadow = true;
        });
        prefabs[n.name.slice(2)] = n;
      }
    }),
    loader.loadAsync('models/characters/animations.glb').then(g => { clips = g.animations; }),
  ];
  let done = 0;
  await Promise.all(jobs.map(j => j.then(() => progress(++done / jobs.length))));
  F.makePlants(prefabs); // replaces the low-poly plants of the same name
}
export function prefab(name, scale = 1) {
  const g = new T.Group(), m = prefabs[name].clone();
  m.scale.multiplyScalar(scale);
  g.add(m);
  return g;
}

/** Many copies of one prefab. list = [x, z, rotation, scale, y, tint of the leaves] */
const nearTrees = [];
function instances(name, list, shadow = true) {
  const parts = [];
  const src = prefabs[name];
  src.updateMatrixWorld(true);
  const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  src.traverse(o => {
    if (!o.isMesh) return;
    const im = new T.InstancedMesh(o.geometry, o.material, list.length);
    list.forEach(([x, z, r, s, y = 0, tint], i) => {
      m.compose(new T.Vector3(x, y, z), q.setFromAxisAngle(up, r), new T.Vector3(s, s, s)).multiply(o.matrixWorld);
      im.setMatrixAt(i, m);
      if (tint && o.material.userData.tint) im.setColorAt(i, tint);
    });
    im.castShadow = shadow && o.castShadow; im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im);
    parts.push([im, o.matrixWorld.clone()]);
  });
  return parts;
}

// ---------- ground ----------
export const PATHS = []; // for the map
function path(points, width) {
  PATHS.push(points);
  F.paint.path(points, width);
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i], [px, pz] = points[i - 1], len = Math.hypot(x - px, z - pz);
    for (let t = 0; t <= len; t += 0.5) markRoad(px + (x - px) * t / len, pz + (z - pz) * t / len, width / 2 - 0.5);
  }
}

// ---------- village ----------
export const PLACES = {
  cafe: { x: 0, z: -12 },
  market: { x: 8.2, z: 3.4, name: 'Market' },
  bank: { x: -12.2, z: -2, name: 'Bank' },
  inn: { x: 12.6, z: -6.5, name: 'Inn' },
  mill: { x: -28, z: 19.2, name: 'Mill' },
  hall: { x: -6.6, z: 51, name: 'Town Hall' },
  library: { x: 8.4, z: 50, name: 'Library' },
};
export const PLOTS = Array.from({ length: 12 }, (_, i) => [-21.5 + (i % 4) * 2.4, 12.6 + Math.floor(i / 4) * 2.4]);
export const EXITS = [[2, 64], [64, 2], [-64, 1]];
export const SQUARE2 = [0, 52]; // the north square
export let blades;
const plotMeshes = [];

// Buildings you can walk into: the footprint and which interior it leads to
export const DOORS = [];
let grassMesh;
// Inside a building the outdoors fades to a dark, warm room light
export let inside = null;
export const roomLight = new T.PointLight(0xffd9a0, 0, 22, 1.2);
export function setInside(at) {
  inside = at;
  if (at) roomLight.position.set(at[0], 2.7, at[1]);
}
function building(name, x, z, rot, scale, w, d, h = 7, inside) {
  const g = prefab(name, scale);
  g.position.set(x, 0, z);
  g.rotation.y = rot * Math.PI / 180;
  scene.add(g);
  const bw = rot % 180 ? d : w, bd = rot % 180 ? w : d;
  if (w) { addBox(x, z, bw, bd, h); F.paint.bare(x, z, bw, bd); }
  if (inside) DOORS.push({ key: inside, x0: x - bw / 2, x1: x + bw / 2, z0: z - bd / 2, z1: z + bd / 2 });
  return g;
}

export function buildVillage() {
  const ground = new T.Mesh(new T.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), F.groundMat);
  ground.receiveShadow = true;
  grassMesh = F.makeGrass();
  scene.add(ground, grassMesh);

  F.paint.round(0, 0, 8.3); markRoad(0, 0, 6);
  path([[0, 0], [0, -11.8]], 3.2);
  path([[0, 0], [-10, -2]], 2.6);
  path([[0, 0], [12, -5.5]], 2.6);
  path([[0, 0], [3, 14], [2, 41], [0.5, 46]], 2.8);
  path([[0, 0], [16, 5], [38, 2], [64, 2]], 2.8);
  path([[0, 0], [-12, 7], [-24, 8.5], [-40, 1], [-64, 1]], 2.6);
  // North square
  F.paint.round(...SQUARE2, 6.5); markRoad(...SQUARE2, 5);
  path([[0, 57], [1, 64]], 2.6);
  path([[-5, 52], [-7.2, 51]], 2); path([[5, 51], [7.8, 50]], 2);
  path([[-4, 56], [-6.4, 57.6]], 1.8); path([[4, 56], [6.2, 57.4]], 1.8);
  path([[-24, 8.5], [-28, 19.5]], 2.2);
  path([[0, -11.4], [-10, -11.4], [-15, -14]], 1.8);
  path([[0, -11.4], [11, -11.4], [15, -14]], 1.8);
  path([[16, 5], [19, 14]], 2);

  // Buildings: model, x, z, rotation, scale, collider
  building('Inn', 18.6, -6.5, -90, 2.5, 9.6, 8.6, 7, 'inn');
  building('House_3', -15.6, -2, 90, 2.5, 4.8, 4.8, 7, 'bank');
  building('House_1', 17, -20, -20, 2.5, 5.4, 6.4, 7, 'tailor');
  building('House_2', -17, -20, 25, 2.5, 5.6, 8, 7, 'sophie');
  building('Blacksmith', 22.5, 10.5, -90, 2.4, 9, 7.6, 7, 'forge');
  building('Sawmill', 23, 22, -90, 2.4, 9.6, 7.4, 7, 'workshop');
  building('Stable', -11, 28.5, 180, 2.4, 11, 7.4, 7, 'stable');
  building('Bell_Tower', -8.5, 13.2, 160, 2.3, 4, 4.6, 11, 'tower');
  building('House_4', -29, -9, 70, 2.5, 5, 5, 3.2, 'lab');
  building('House_2', 31, -13, -70, 2.5, 8, 5.6, 7, 'melina');
  building('House_1', 12, 31, 200, 2.5, 5.4, 6.4, 7, 'cabin');
  const mill = building('Mill', -28, 25, 180, 2.5, 7.6, 6.4, 9, 'mill');
  // North square
  building('Inn', -12, 51, 90, 2.2, 8.4, 7.6, 7, 'hall');
  building('House_3', 12, 50, -90, 2.9, 5.6, 5.6, 7, 'library');
  building('House_4', 9.5, 60, -130, 2.5, 5, 5, 3.2, 'apiary');
  building('House_1', -8.5, 60, 130, 2.5, 5.4, 6.4, 7, 'studio');
  building('Bonfire_Lit', ...SQUARE2, 0, 2.4, 1.6, 1.6, 1.2);
  for (const [x, z, r] of [[-3.6, 48, 60], [3.6, 48, -60], [0, 56.6, 180]]) building('Bench_2', x, z, r, 2.5, 1.7, 1, 1);
  for (const [n, x, z, s, r = 0] of [['Crate', 13.4, 57.4, 3.6, 20], ['Crate', 13.9, 58.4, 3.6, 50], ['Barrel', -13.2, 56.4, 3.6], ['Cart', 6, 44.6, 2.4, 100]]) building(n, x, z, r, s, 0.9, 0.9, 1);
  mill.traverse(o => { if (o.name === 'Mill_Blades') blades = o; });
  building('Well', 0, 0, 20, 2.3, 2.4, 2.4, 1.2);

  // Market corner
  building('MarketStand_1', 9.8, 3.4, -90, 2.5, 3, 2.4, 2.4);
  building('MarketStand_2', 7.2, 7.6, 215, 2.5, 2.8, 2, 2.4);
  building('Cart', -5.6, 5.4, 40, 2.4, 1.6, 2, 2);
  for (const [n, x, z, s, r = 0] of [['Barrel', 11.4, 1.2, 3.4], ['Barrel', 11.9, 2, 3.4], ['Crate', 9.2, 6.2, 3.6, 15], ['Crate', 9.9, 6.6, 3.6, 40], ['Bags', 11.3, 5.4, 3.4, 60],
    ['Bag_Open', 8.6, 5.6, 3.4, -90], ['Package_2', 8.8, 9, 3.4], ['Barrel', -31.8, 20.8, 3.6], ['Bags', -24.2, 20.6, 3.6], ['Crate', 17.6, 16.6, 3.6], ['Barrel', 13.4, -9.8, 3.6], ['Hay', -15, 24, 6], ['Hay', -14, 24.3, 6], ['Hay', -7.4, 24.2, 6]])
    building(n, x, z, r, s, 0.8, 0.8, 1);
  for (const [x, z, r] of [[-3.6, -5.6, 28], [3.6, -5.6, -28], [-6.4, 2.6, 110], [2.8, 6.3, 205], [5.4, 21.4, -90]]) building('Bench_1', x, z, r, 2.5, 1.7, 1, 1);
  const gaz = building('Gazebo', 11, 17.4, 90, 3);
  gaz.position.y = 0.02;

  // Farm
  PLOTS.forEach(([x, z], i) => {
    const g = new T.Group();
    g.position.set(x, 0, z);
    F.paint.bare(x, z, 2.1, 2.1);
    const bed = new T.Mesh(new T.BoxGeometry(1.9, 0.16, 1.9), F.soilMat);
    bed.position.y = 0.08; bed.receiveShadow = true;
    const rim = new T.Mesh(new T.BoxGeometry(2.05, 0.12, 2.05), mat(0x8a5a36));
    rim.position.y = 0.06; rim.receiveShadow = true;
    g.add(bed, rim);
    scene.add(g);
    plotMeshes.push({ g, crop: null, i });
  });
  const fence = [];
  for (let x = -23.6; x <= -12.5; x += 1.1) fence.push([x, 19.3, 0, 0.55, 0.5]);
  for (let z = 11.4; z <= 18.9; z += 1.1) { fence.push([-23.8, z, Math.PI / 2, 0.55, 0.5]); fence.push([-12.3, z, Math.PI / 2, 0.55, 0.5]); }
  instances('Fence_Center', fence);
  addBox(-18, 19.3, 11.6, 0.3, 1); addBox(-23.8, 15.4, 0.3, 7.6, 1); addBox(-12.3, 15.4, 0.3, 7.6, 1);

  // Pond
  F.paint.round(10.6, 22.6, 4.3, true);
  const pond = new T.Mesh(new T.CircleGeometry(3.7, 48).rotateX(-Math.PI / 2).translate(10.6, 0.035, 22.6), F.pondMat(10.6, 22.6, 3.7));
  pond.receiveShadow = true;
  scene.add(pond);
  addBox(10.6, 22.6, 5.6, 5.6, 0.2);

  scatter();
  F.paint.done();
  buildSky();
}

function scatter() {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const free = (x, z, r) => {
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (isBlocked(x + dx, z + dz) || isRoad(x + dx, z + dz)) return false;
    if (x > -10 - r && x < 10 + r && z < -9 && z > -26 - r) return false; // cafe plot
    if (x > -25 && x < -11 && z > 9 && z < 21) return false;             // farm
    if (x > -20 && x < 20 && z > 42 && z < 68) return false;             // north square
    return Math.hypot(x, z) > 9.5 + r;
  };
  const WALK = 63; // trees inside this radius can be bumped into
  const kinds = ['Oak', 'Pine', 'Blossom'], inner = kinds.map(() => []), outer = Array.from({ length: 24 }, () => []);
  for (let i = 0; i < 470; i++) {
    const a = rand() * Math.PI * 2, d = i < 60 ? 13 + rand() * 26 : i < 260 ? 40 + rand() * 24 : 64 + rand() * 22;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (EXITS.some(e => Math.abs(Math.atan2(e[1], e[0]) - Math.atan2(z, x)) < 0.07)) continue;
    if (d < WALK && !free(x, z, 2)) continue;
    if (d >= WALK && x > -20 && x < 20 && z > 42 && z < 74) continue; // keep the view from the square open
    const pick = rand(), k = d < 43 ? (pick < 0.5 ? 0 : pick < 0.72 ? 1 : 2) : pick < 0.42 ? 0 : pick < 0.9 ? 1 : 2;
    const t = [x, z, rand() * 6.3, 0.8 + rand() * 0.42, 0, F.treeTint(kinds[k], rand())];
    if (d < WALK) { inner[k].push(t); addBox(x, z, 0.8, 0.8, 1); }
    else outer[Math.floor(a / (Math.PI * 2) * 8) % 8 * 3 + k].push(t); // sectors, so unseen forest is culled
  }
  kinds.forEach((k, j) => {
    nearTrees.push({ list: inner[j].map(t => ({ t, k: 1 })), parts: instances(k, inner[j]) });
    for (let s = 0; s < 8; s++) if (outer[s * 3 + j].length) instances(k, outer[s * 3 + j], false);
  });
  const small = { Bush: [44, 0.8, 0.6], Daisy: [130, 1, 0.5], Bluebell: [90, 1, 0.5], Sunflower: [60, 1, 0.5], Rose: [90, 1, 0.5], Flowers_2: [120, 0.9, 0.5], Stone_1: [18, 0.2, 0.5], Stone_2: [18, 0.15, 0.4], Stone_3: [18, 0.15, 0.35], Mushroom: [22, 1, 0.6] };
  for (const [name, [n, s, v]] of Object.entries(small)) {
    const list = [];
    for (let i = 0; i < n * 5 && list.length < n * 1.8; i++) {
      const x = (rand() - 0.5) * 120, z = (rand() - 0.5) * 120;
      if (free(x, z, 0.6)) list.push([x, z, rand() * 6.3, s + rand() * v]);
    }
    instances(name, list, name === 'Bush' || name.startsWith('Stone'));
  }
  // Hills on the horizon
  const hill = new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + rand() * 0.2, d = 92 + rand() * 18, m = new T.Mesh(hill, F.groundMat);
    m.position.set(Math.cos(a) * d, -1, Math.sin(a) * d);
    m.scale.set(20 + rand() * 16, 9 + rand() * 12, 20 + rand() * 16);
    scene.add(m);
  }
}

/** Shrinks trees that stand between the camera and the player. */
export function clearView(dt, eye, focus) {
  const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), dx = focus.x - eye.x, dz = focus.z - eye.z, l2 = dx * dx + dz * dz || 1;
  for (const { list, parts } of nearTrees) list.forEach((o, i) => {
    const [x, z, r, s] = o.t, u = Math.max(0, Math.min(0.85, ((x - eye.x) * dx + (z - eye.z) * dz) / l2));
    const goal = Math.hypot(x - eye.x - dx * u, z - eye.z - dz * u) < 3.1 ? 0.02 : 1;
    if (Math.abs(o.k - goal) < 0.004) return;
    o.k += (goal - o.k) * Math.min(1, dt * 10);
    for (const [im, w] of parts) {
      m.compose(new T.Vector3(x, 0, z), q.setFromAxisAngle(up, r), new T.Vector3(s * o.k, s * o.k, s * o.k)).multiply(w);
      im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true;
    }
  });
}

// ---------- crops ----------
const dot = new T.SphereGeometry(0.11, 8, 6);
export function updatePlots(time) {
  plotMeshes.forEach(pm => {
    const p = S.plots[pm.i], key = p.s ? p.id : '';
    if (pm.key !== key) {
      if (pm.crop) pm.g.remove(pm.crop);
      pm.crop = null; pm.key = key;
      if (p.s) {
        const it = ITEMS[p.id];
        pm.crop = new T.Group();
        for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
          const c = prefab(it.model, { Bush: 0.6, Grass_Big: 1, Plant_2: 0.85, Plant_3: 0.8, Flowers_1: 1.5 }[it.model] || 1.1);
          c.position.set(x, 0, z); c.rotation.y = x * 5 + z * 3;
          pm.crop.add(c);
        }
        pm.ripe = new T.Group();
        const bm = mat(it.color);
        for (let i = 0; i < 12; i++) {
          const b = new T.Mesh(dot, bm);
          b.position.set((i % 2 ? 0.45 : -0.45) + Math.sin(i * 2.4) * 0.25, it.model === 'Grass_Big' ? 0.75 : 0.5, (i % 4 < 2 ? 0.45 : -0.45) + Math.cos(i * 2.4) * 0.25);
          b.castShadow = true;
          pm.ripe.add(b);
        }
        pm.crop.add(pm.ripe);
        pm.crop.position.y = 0.14;
        pm.g.add(pm.crop);
      }
    }
    if (!pm.crop) return;
    const k = p.s === 2 ? 1 : p.t / p.T;
    pm.crop.scale.setScalar(0.12 + 0.88 * k);
    pm.ripe.visible = p.s === 2;
    if (p.s === 2) pm.ripe.position.y = Math.sin(time * 2.5 + pm.i) * 0.03;
  });
}

// ---------- light, sky, weather ----------
const sun = new T.DirectionalLight(0xffffff, 2);
const hemi = new T.HemisphereLight(0xffffff, 0x8a7a5a, 1);
export const cafeLight = new T.PointLight(0xffc98a, 0, 16, 1.4);
const squareLight = new T.PointLight(0xffb566, 0, 24, 1.5);
let rain, rainPos, snow, snowPos, stars, shade = 1;
const mix = (keys, h) => { // keys: [hour, hex|number]
  let i = 1;
  while (i < keys.length - 1 && keys[i][0] < h) i++;
  const [h0, a] = keys[i - 1], [h1, b] = keys[i], t = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  return typeof a === 'number' && a <= 4 && b <= 4 ? a + (b - a) * t : new T.Color(a).lerp(new T.Color(b), t);
};
const SKY = [[0, 0x1b1d3f], [5, 0x2a2a55], [6.7, 0xf0a98a], [9, 0xa9d3ea], [16, 0xa9d3ea], [18.4, 0xf2a37c], [20, 0x3a3166], [24, 0x1b1d3f]];
const SUN = [[0, 0x7f8fd6], [5.5, 0x7f8fd6], [6.8, 0xffb27a], [9.5, 0xfff2dc], [16, 0xfff2dc], [18.4, 0xff9a5c], [19.8, 0x7f8fd6], [24, 0x7f8fd6]];
const POWER = [[0, 0.55], [5.5, 0.55], [7.5, 2.1], [12, 2.6], [16.5, 2.3], [19.6, 0.55], [24, 0.55]];
const AMB = [[0, 0.75], [5.5, 0.8], [8, 1.5], [16, 1.5], [19.8, 0.8], [24, 0.75]];

function buildSky() {
  scene.fog = new T.Fog(0xffffff, 45, 125);
  scene.background = new T.Color();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 110 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target, hemi, cafeLight, squareLight, roomLight);
  squareLight.position.set(0, 4.5, 0);

  const n = 900;
  rainPos = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    const x = Math.random() * 36 - 18, y = Math.random() * 16, z = Math.random() * 36 - 18;
    rainPos.set([x, y, z, x + 0.05, y - 0.55, z], i * 6);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(rainPos, 3));
  rain = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xcfe2f2, transparent: true, opacity: 0.5 }));
  rain.frustumCulled = false; rain.visible = false;
  snowPos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) snowPos.set([Math.random() * 36 - 18, Math.random() * 16, Math.random() * 36 - 18], i * 3);
  snow = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(snowPos, 3)), new T.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9 }));
  snow.frustumCulled = false; snow.visible = false;
  scene.add(snow);
  const sp = new Float32Array(900);
  for (let i = 0; i < 300; i++) {
    const a = Math.random() * 6.3, e = Math.random() * 1.2 + 0.12;
    sp.set([Math.cos(a) * Math.cos(e) * 190, Math.sin(e) * 190, Math.sin(a) * Math.cos(e) * 190], i * 3);
  }
  stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(sp, 3)), new T.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true }));
  scene.add(rain, stars);
}

export function updateSky(dt, focus, time) {
  const h = S.hour;
  shade += ((S.rain ? 0.55 : 1) - shade) * Math.min(1, dt * 0.8);
  const sky = mix(SKY, h).lerp(new T.Color(0x77838f), (1 - shade) * 1.1);
  scene.background.copy(sky); scene.fog.color.copy(sky);
  scene.fog.near = 45; scene.fog.far = 70 + 55 * (shade - 0.55) / 0.45;
  sun.color.copy(mix(SUN, h));
  sun.intensity = mix(POWER, h) * shade;
  hemi.intensity = mix(AMB, h) * (0.65 + 0.35 * shade);
  const day = Math.min(1, Math.max(0, (h - 5.5) / 14)), a = day * Math.PI;
  const night = h < 5.5 || h > 19.5;
  const dx = night ? 0.4 : Math.cos(a) * 0.9, dy = night ? 1 : 0.45 + Math.sin(a) * 0.75;
  const fx = Math.round(focus.x * 2) / 2, fz = Math.round(focus.z * 2) / 2;
  sun.position.set(fx + dx * 45, dy * 45, fz + 24);
  sun.target.position.set(fx, 0, fz);
  const dark = Math.min(1, Math.max(0, h < 12 ? (7 - h) / 1.2 : (h - 17.6) / 1.4));
  glass.emissiveIntensity = dark * 1.3; lamp.emissiveIntensity = 0.12 + dark * 0.9;
  cafeLight.intensity = 10 + dark * 26; squareLight.intensity = dark * 30;
  stars.material.opacity = Math.max(0, dark - 0.2) * shade; stars.visible = dark > 0.2;
  stars.position.copy(focus);
  grassMesh.visible = !inside; roomLight.intensity = inside ? 30 : 0;
  if (inside) { // a closed room: no sky, no weather
    const dim = new T.Color(0x211a16);
    scene.background.copy(dim); scene.fog.color.copy(dim); scene.fog.near = 9; scene.fog.far = 26;
    sun.intensity = 0.25; hemi.intensity = 1.1; stars.visible = false; rain.visible = snow.visible = false;
    F.updateFlora(time, focus, camera.position, sun.position.clone().sub(sun.target.position), dim);
    return;
  }

  const snowy = S.rain && S.season === 3;
  rain.visible = S.rain && !snowy; snow.visible = snowy;
  if (snowy) {
    snow.position.set(focus.x, 0, focus.z);
    for (let i = 0; i < snowPos.length; i += 3) {
      snowPos[i + 1] -= dt * 1.6;
      snowPos[i] += Math.sin(time * 0.9 + i) * dt * 0.3;
      if (snowPos[i + 1] < 0 || snowPos[i + 1] < 3 && inRoom(snowPos[i] + focus.x, snowPos[i + 2] + focus.z)) snowPos[i + 1] += 16;
    }
    snow.geometry.attributes.position.needsUpdate = true;
  } else if (S.rain) {
    rain.position.set(focus.x, 0, focus.z);
    for (let i = 1; i < rainPos.length; i += 6) {
      rainPos[i] -= dt * 17; rainPos[i + 3] -= dt * 17;
      const dry = rainPos[i + 3] < 5 && inRoom(rainPos[i - 1] + focus.x, rainPos[i + 1] + focus.z);
      if (dry || rainPos[i + 3] < 0) { rainPos[i] += 16; rainPos[i + 3] += 16; }
    }
    rain.geometry.attributes.position.needsUpdate = true;
  }
  F.updateFlora(time, focus, camera.position, sun.position.clone().sub(sun.target.position), sky);
  if (blades) blades.rotateZ(dt * (S.mill.q.length ? 1.5 : 0.35));
}

export function initRenderer(canvas) {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NoToneMapping;
  const fit = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 56 : 42;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', fit);
  setQuality(true);
  fit();
}
export function setQuality(high) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, high ? 2 : 1));
  sun.castShadow = high;
  F.grassQuality(high);
}
export { T, HALF };
