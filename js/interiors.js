// Building interiors. Each is a small room far away from the village (outside the path grid),
// entered through its building's door and left through its own.
import { T, scene, prefab, mat } from './world.js';
import { boards } from './flora.js';

const F = 0.53, WALL_H = 3;
// items: [model or #shape, x, z, rotation°, scale, collider w, collider d]; x/z from the room centre, the door is on +z
// spots: things to use; do = bank | sleep | mill | bell | board | info (text)
// npc: [name, x, z, rotation°] for someone who lives or works there
export const INTERIORS = {
  bank: { name: 'Bank', w: 10, d: 8, floor: '#c9b79c', wall: '#e6dccb', hours: true,
    items: [['#counter', 0.5, -1.8, 0, 6, 6, 0.7], ['Bookshelf', -3.2, -3.7, 0, F, 1.8, 0.5], ['Bookshelf', 3.4, -3.7, 0, F, 1.8, 0.5], ['Drawer_3', -4.6, 0.6, 90, F, 0.6, 1.2],
      ['Houseplant_7', 4.4, 3.3, 0, 0.8, 0.6, 0.6], ['Houseplant_7', -4.4, 3.3, 0, 0.8, 0.6, 0.6], ['Carpet_1', 0, 1.4, 0, 0.9], ['Light_Stand1', 4.5, -0.4, 0, F, 0.4, 0.4], ['Chair_1', 3.2, 1.6, -90, F, 0.6, 0.6]],
    spots: [{ x: 2.2, z: -1.0, label: 'Use the bank counter', do: 'bank' }], npc: ['Henry', -1.4, -2.7, 0] },
  inn: { name: 'Inn', w: 12, d: 9, floor: '#b98a5e', wall: '#efdcc0',
    items: [['#counter', -3.2, -2.6, 0, 4, 4, 0.7], ['Barrel', -5.4, -3.9, 0, 2.6, 0.8, 0.8], ['Barrel', -4.6, -4.0, 0, 2.6, 0.8, 0.8], ['Fireplace', 0.6, -4.2, 0, F, 2, 0.6],
      ['#bed', 3.6, -3.2, 0, 1, 1.3, 2.2], ['#bed', 5.2, -3.2, 0, 1, 1.3, 2.2], ['NightStand_1', 4.4, -4.1, 0, F, 0.4, 0.4],
      ['Table_RoundSmall', 1.6, 0.6, 0, F, 0.9, 0.9], ['Chair_2', 0.7, 0.6, 90, F], ['Chair_2', 2.5, 0.6, -90, F], ['Table_RoundSmall', -2.6, 1.8, 0, F, 0.9, 0.9], ['Chair_2', -3.5, 1.8, 90, F], ['Chair_2', -1.7, 1.8, -90, F],
      ['Carpet_Round', 4.2, 1.4, 0, 0.8], ['Houseplant_5', 5.4, 3.8, 0, 0.8, 0.5, 0.5], ['Light_Floor1', -5.4, 3.6, 0, F, 0.4, 0.4]],
    spots: [{ x: 4.4, z: -1.6, label: 'Sleep until morning', do: 'sleep' }], npc: ['Rosa', -3.2, -3.5, 0] },
  tailor: { name: "Amelia's Tailor Shop", w: 9, d: 7, floor: '#d8c2d8', wall: '#f4e6ee',
    items: [['#counter', 1.5, -2.4, 0, 3, 3, 0.7], ['Shelf_Large', -3, -3.2, 0, F, 1.6, 0.5], ['Drawer_1', 3.8, -3.1, 0, F, 1.2, 0.5], ['Table_RoundLarge', -1.6, 0.6, 0, F, 1.4, 1.4],
      ['Chair_4', -1.6, 1.7, 180, F], ['Couch_Small1', 3.6, 1.4, -90, 0.46, 0.9, 0.9], ['Carpet_2', 0.8, 1, 0, 0.8], ['Houseplant_2', -3.9, 2.8, 0, 0.8, 0.5, 0.5], ['Light_Stand1', 3.9, -1.2, 0, F, 0.4, 0.4]],
    spots: [{ x: -1.6, z: -0.4, label: 'Look at the fabrics', do: 'info', text: 'Bolts of fabric in every shade of lavender. A half-finished apron lies on top, with a tiny cup embroidered on the pocket.' }] },
  sophie: { name: "Sophie's House", w: 9, d: 7, floor: '#c9a882', wall: '#e9eedc',
    items: [['Bookshelf', -2.6, -3.2, 0, F, 1.8, 0.5], ['Bookshelf', -0.6, -3.2, 0, F, 1.8, 0.5], ['#board', 2.6, -3.35, 0, 1], ['Table_RoundSmall2', 2.4, -0.8, 0, F, 0.9, 0.9], ['Chair_1', 2.4, 0.1, 180, F],
      ['Couch_Medium1', -2.8, 1.2, 90, 0.5, 1, 2], ['Carpet_Round', -1, 1, 0, 0.75], ['Houseplant_1', 3.9, 2.8, 0, 0.8, 0.5, 0.5], ['Light_Desk', 2.8, -0.7, 0, F]],
    spots: [{ x: 2.6, z: -2.4, label: 'Read the blackboard', do: 'info', text: "The blackboard says: 'Tomorrow: field trip! Bring a hat, a notebook and good manners. No cookies before lunch.'" }] },
  forge: { name: 'Forge', w: 10, d: 8, floor: '#8a8178', wall: '#b8aa98',
    items: [['#forge', -2.6, -3, 0, 1, 2, 1.4], ['#anvil', 0, -1.2, 0, 1, 1.2, 0.6], ['Barrel', 3.8, -3.2, 0, 2.6, 0.8, 0.8], ['Barrel', 4.4, -2.4, 0, 2.6, 0.8, 0.8], ['Crate', 3.9, 2.6, 20, 2.6, 0.9, 0.9],
      ['Shelf_Small1', 1.6, -3.5, 0, F, 1, 0.4], ['Stool', -0.2, 1.2, 0, F, 0.4, 0.4], ['Bags', -4.2, 2.8, 30, 2.6, 0.9, 0.9]],
    spots: [{ x: -2.6, z: -1.8, label: 'Warm your hands at the forge', do: 'info', text: 'The coals glow orange. A row of new horseshoes cools beside the anvil, and a small iron teapot hangs on a hook.' }], npc: ['Bruno', 0.9, -2.2, 180] },
  workshop: { name: "Walter's Workshop", w: 10, d: 8, floor: '#b08a5c', wall: '#d8c4a4',
    items: [['#desk', -2, -3, 0, 3.2, 3.2, 1], ['#desk', 3, -1, 90, 2.4, 1, 2.4], ['Chair_2', -0.6, 0.8, 30, F, 0.6, 0.6], ['Chair_3', 0.5, 1.4, -20, F, 0.6, 0.6], ['Stool', -2, -1.8, 0, F],
      ['Crate', 4.2, 3, 10, 2.6, 0.9, 0.9], ['Bags', -4.2, 3, 0, 2.6, 0.9, 0.9], ['Shelf_Large', 2.6, -3.6, 0, F, 1.6, 0.5]],
    spots: [{ x: -2, z: -2.1, label: 'Look at the workbench', do: 'info', text: 'Chisels lined up by size, a half-carved chair leg, and a wooden sign blank with the first letter of your cafe pencilled in.' }] },
  stable: { name: 'Stable', w: 12, d: 8, floor: '#a78b5c', wall: '#c9b08a',
    items: [['Hay', -4, -3, 0, 4.6, 1.6, 1.2], ['Hay', -2.4, -3.2, 20, 4.6, 1.6, 1.2], ['Hay', 4.4, 2.6, 0, 4.6, 1.6, 1.2], ['#stall', 1.5, -2.6, 0, 1, 3, 0.2], ['#stall', 4.5, -2.6, 0, 1, 3, 0.2],
      ['Barrel', -4.9, 2.9, 0, 2.6, 0.8, 0.8], ['Bags', -3.8, 3.1, 0, 2.6, 0.9, 0.9], ['Cart', 3.4, 0.2, 90, 1.8, 1.4, 2]],
    spots: [{ x: 3, z: -2, label: 'Read the stall sign', do: 'info', text: "A carved sign hangs over the clean stall: 'DOLLY. Smarter than you.' A bucket of fresh water waits for her return." }] },
  tower: { name: 'Bell Tower', w: 6, d: 6, floor: '#9c948a', wall: '#c2b8aa',
    items: [['#bell', 0, -0.6, 0, 1, 1, 1], ['Barrel', -2.2, -2.2, 0, 2.4, 0.8, 0.8], ['Crate', 2.2, -2.2, 15, 2.4, 0.9, 0.9]],
    spots: [{ x: 0, z: 0.6, label: 'Ring the bell', do: 'bell' }] },
  lab: { name: "Gracie's Cottage", w: 9, d: 7, floor: '#c7b48f', wall: '#e6efe2',
    items: [['#desk', -2, -3, 0, 3, 3, 0.9], ['Houseplant_1', -3.2, -3.1, 0, 0.55], ['Houseplant_6', -2.2, -3.1, 0, 0.55], ['Houseplant_3', -1.2, -3.1, 0, 0.7], ['Light_Desk', -0.8, -3.1, 0, F],
      ['Bookshelf', 2.6, -3.2, 0, F, 1.8, 0.5], ['Table_RoundSmall', 2.2, 0.6, 0, F, 0.9, 0.9], ['Chair_1', 2.2, 1.5, 180, F], ['Houseplant_8', 3.9, 2.8, 0, 0.9, 0.5, 0.5], ['Houseplant_4', -3.9, 2.8, 0, 1, 0.5, 0.5], ['Carpet_1', -0.6, 1, 90, 0.7]],
    spots: [{ x: -2, z: -2.1, label: 'Look at the specimens', do: 'info', text: 'Pressed leaves in neat frames, each labelled in tiny handwriting. One label reads: "Lemon balm, picked with help from the barista."' }] },
  melina: { name: "Melina's House", w: 9, d: 7, floor: '#d9b68c', wall: '#f3e3c8',
    items: [['Kitchen_2Drawers', -3.4, -3.1, 0, F, 0.9, 0.6], ['Kitchen_Sink', -2.5, -3.1, 0, F, 0.9, 0.6], ['Kitchen_Oven', -1.6, -3.1, 0, F, 0.9, 0.6], ['Kitchen_Fridge', -0.6, -3.1, 0, F, 0.9, 0.6],
      ['Table_RoundLarge', 1.8, 0.2, 0, F, 1.4, 1.4], ['Chair_3', 1.3, -0.75, 0, F], ['Chair_3', 2.3, 1.15, 180, F], ['Crate', 3.8, -2.8, 0, 2.4, 0.9, 0.9], ['Crate', 3.8, -1.9, 30, 2.4, 0.9, 0.9], ['Houseplant_5', -3.9, 2.8, 0, 0.8, 0.5, 0.5]],
    spots: [{ x: 3.2, z: -1.6, label: 'Peek into the crates', do: 'info', text: "Crates of apples, onions and one suspiciously large pumpkin with a note: 'Not for sale. Yet.'" }] },
  cabin: { name: "Conrad's Cabin", w: 8, d: 7, floor: '#8f7656', wall: '#b59c7c',
    items: [['Fireplace', -1.5, -3.1, 0, F, 2, 0.6], ['Couch_Small2', -1.5, -1.4, 180, 0.46, 0.9, 0.9], ['Barrel', 3.1, -2.8, 0, 2.4, 0.8, 0.8], ['#net', 2.2, -3.3, 0, 1], ['Table_RoundSmall2', 2, 1, 0, F, 0.9, 0.9], ['Chair_4', 2.9, 1, -90, F], ['Carpet_Round', -1.2, 0.8, 0, 0.6]],
    spots: [{ x: 2.2, z: -2.4, label: 'Look at the nets', do: 'info', text: 'Old fishing nets, mended a hundred times. Tucked in a knot is a faded drawing of a boat with no name.' }] },
  mill: { name: 'Mill', w: 9, d: 8, floor: '#b3a082', wall: '#d6c7ab',
    items: [['#millstone', 0, -1.4, 0, 1, 2, 2], ['Bags', -3.4, -3, 0, 2.6, 0.9, 0.9], ['Bags', -2.6, -3.3, 40, 2.6, 0.9, 0.9], ['Bag_Open', 3.2, -3, 0, 2.6, 0.8, 0.8], ['Crate', 3.6, 2.6, 0, 2.6, 0.9, 0.9], ['Barrel', -3.7, 2.8, 0, 2.6, 0.8, 0.8]],
    spots: [{ x: 0, z: 0.3, label: 'Use the mill', do: 'mill' }] },
  hall: { name: 'Town Hall', w: 12, d: 9, floor: '#b7a088', wall: '#e8e0d2',
    items: [['#desk', 0, -3.2, 0, 3, 3, 1], ['Chair_1', 0, -3.9, 0, F], ['#board', -3.6, -4.35, 0, 1], ['Bookshelf', 3.6, -4.1, 0, F, 1.8, 0.5], ['Carpet_1', 0, 0.6, 0, 1.2],
      ['Chair_3', -2, 0.2, 180, F], ['Chair_3', -1, 0.2, 180, F], ['Chair_3', 1, 0.2, 180, F], ['Chair_3', 2, 0.2, 180, F], ['Chair_3', -2, 1.6, 180, F], ['Chair_3', -1, 1.6, 180, F], ['Chair_3', 1, 1.6, 180, F], ['Chair_3', 2, 1.6, 180, F],
      ['Houseplant_7', -5.3, 3.8, 0, 0.9, 0.5, 0.5], ['Houseplant_7', 5.3, 3.8, 0, 0.9, 0.5, 0.5], ['Light_Floor3', 5.3, -3.6, 0, F, 0.4, 0.4]],
    spots: [{ x: -3.6, z: -3.4, label: 'Read the notice board', do: 'board' }] },
  library: { name: 'Library', w: 12, d: 9, floor: '#a8835e', wall: '#eadfca',
    items: [['Bookshelf', -4.6, -4.1, 0, F, 1.8, 0.5], ['Bookshelf', -2.6, -4.1, 0, F, 1.8, 0.5], ['Bookshelf', 2.6, -4.1, 0, F, 1.8, 0.5], ['Bookshelf', 4.6, -4.1, 0, F, 1.8, 0.5],
      ['Bookshelf', -5.7, -1, 90, F, 0.5, 1.8], ['Bookshelf', -5.7, 1.2, 90, F, 0.5, 1.8], ['Bookshelf', 5.7, -1, -90, F, 0.5, 1.8], ['#counter', 0, -2.6, 0, 2.4, 2.4, 0.7],
      ['Table_RoundLarge', -2, 1.2, 0, F, 1.4, 1.4], ['Chair_1', -2, 2.2, 180, F], ['Table_RoundLarge', 2.4, 1.2, 0, F, 1.4, 1.4], ['Chair_1', 2.4, 2.2, 180, F], ['Light_Desk', -2, 1.2, 0, F], ['Carpet_2', 0, 0, 0, 1], ['Light_Floor1', 5.4, 3.6, 0, F, 0.4, 0.4]],
    spots: [{ x: -3.6, z: -3.2, label: 'Browse the shelves', do: 'info', text: 'You find "A Hundred Herbs of the Valley", "Teas for Every Temper" and a very thin book titled "Things Conrad Has Said".' }], npc: ['Hana', 0, -3.4, 0] },
  apiary: { name: "Theo's Honey House", w: 8, d: 7, floor: '#d8b870', wall: '#f5e8c4',
    items: [['#hive', -2.6, -2.8, 0, 1, 0.8, 0.8], ['#hive', -1.4, -2.9, 0, 1, 0.8, 0.8], ['Shelf_Large', 2, -3.2, 0, F, 1.6, 0.5], ['Table_RoundSmall2', 1.6, 0.6, 0, F, 0.9, 0.9], ['Chair_4', 2.5, 0.6, -90, F],
      ['Houseplant_2', -3.4, 2.8, 0, 0.8, 0.5, 0.5], ['Carpet_Round', -0.6, 1, 0, 0.6]],
    spots: [{ x: -2, z: -1.8, label: 'Listen to the hives', do: 'info', text: 'A warm, sleepy hum. The hives smell of wax and lavender. A jar on the shelf is labelled: "For the cafe. Ask first."' }] },
  studio: { name: "Julian's Studio", w: 9, d: 7, floor: '#c9c0b0', wall: '#f2efe8',
    items: [['#easel', -1.6, -1.6, 20, 1, 0.8, 0.8], ['#easel', 1.8, -2.2, -15, 1, 0.8, 0.8], ['#paintings', 0, -3.4, 0, 1], ['Couch_Medium1', -3.2, 1.2, 90, 0.5, 1, 2], ['Stool', -0.8, -0.8, 0, F],
      ['Table_RoundSmall', 3.2, 1.4, 0, F, 0.9, 0.9], ['Houseplant_6', 3.9, -3, 0, 0.8, 0.5, 0.5], ['Carpet_1', 0.6, 1.2, 90, 0.7]],
    spots: [{ x: -1, z: -0.6, label: 'Look at the canvas', do: 'info', text: 'The painting shows your cafe at dusk, the windows glowing gold. Someone small and blurry stands in the doorway. It might be you.' }] },
};
export const KEYS = Object.keys(INTERIORS);
/** Centre of an interior in world space. */
export const origin = key => [400 + KEYS.indexOf(key) % 4 * 40, 400 + Math.floor(KEYS.indexOf(key) / 4) * 40];

// ---------- shapes drawn in code ----------
const box = (g, w, h, d, m, x, y, z, ry = 0) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.y = ry; b.castShadow = b.receiveShadow = true; g.add(b); return b; };
const cyl = (g, r0, r1, h, m, x, y, z) => { const c = new T.Mesh(new T.CylinderGeometry(r0, r1, h, 20), m); c.position.set(x, y, z); c.castShadow = c.receiveShadow = true; g.add(c); return c; };
const wood = mat(0x7a5232), dark = mat(0x4a3326), stone = mat(0x8d8a86), iron = mat(0x3c3c42);
function shape(kind, s) {
  const g = new T.Group();
  if (kind === '#counter') { box(g, s, 0.95, 0.6, wood, 0, 0.475, 0); box(g, s + 0.1, 0.06, 0.7, dark, 0, 0.98, 0); }
  else if (kind === '#desk') { box(g, s, 0.08, 0.9, wood, 0, 0.8, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.08, 0.8, 0.08, dark, x * (s / 2 - 0.1), 0.4, z * 0.35); }
  else if (kind === '#bed') { box(g, 1.2, 0.35, 2.1, wood, 0, 0.18, 0); box(g, 1.1, 0.18, 2, mat(0xf6f1e8), 0, 0.44, 0); box(g, 1.12, 0.1, 1.2, mat(0x8e6fc1), 0, 0.55, 0.35); box(g, 0.7, 0.14, 0.35, mat(0xffffff), 0, 0.6, -0.75); box(g, 1.2, 0.9, 0.1, wood, 0, 0.45, -1.05); }
  else if (kind === '#forge') { box(g, 1.8, 1, 1.2, stone, 0, 0.5, 0); box(g, 1.4, 0.08, 0.9, mat(0xff8a2a, { emissive: 0xff5a10, emissiveIntensity: 1.2 }), 0, 1.02, 0); box(g, 0.8, 1.8, 0.8, stone, 0, 1.9, -0.2); }
  else if (kind === '#anvil') { box(g, 0.5, 0.5, 0.4, iron, 0, 0.25, 0); box(g, 1, 0.22, 0.4, iron, 0, 0.6, 0); }
  else if (kind === '#millstone') { cyl(g, 0.95, 0.95, 0.35, stone, 0, 0.18, 0); cyl(g, 0.9, 0.9, 0.3, mat(0xa5a29c), 0, 0.5, 0); cyl(g, 0.08, 0.08, 1.6, wood, 0, 1.2, 0); box(g, 2.2, 0.12, 0.12, wood, 0, 1.6, 0); }
  else if (kind === '#bell') { box(g, 2.4, 0.2, 0.2, wood, 0, 2.6, 0); cyl(g, 0.25, 0.6, 0.9, mat(0xc89b3c), 0, 2.05, 0); for (const x of [-1.1, 1.1]) box(g, 0.2, 2.7, 0.2, wood, x, 1.35, 0); }
  else if (kind === '#board') { box(g, 1.8, 1.1, 0.06, mat(0x2f4a3a), 0, 1.6, 0); box(g, 1.9, 1.2, 0.04, wood, 0, 1.6, -0.03); }
  else if (kind === '#stall') { box(g, s * 3, 1.2, 0.12, wood, 0, 0.6, 0); }
  else if (kind === '#net') { box(g, 1.6, 1.3, 0.04, mat(0x9a8a6a), 0, 1.5, 0); }
  else if (kind === '#hive') { for (let i = 0; i < 3; i++) box(g, 0.7, 0.32, 0.7, mat(i % 2 ? 0xe0b24a : 0xf2d27a), 0, 0.17 + i * 0.33, 0); box(g, 0.8, 0.06, 0.8, wood, 0, 1.03, 0); }
  else if (kind === '#easel') { box(g, 0.06, 1.7, 0.06, wood, -0.3, 0.85, 0, 0); box(g, 0.06, 1.7, 0.06, wood, 0.3, 0.85, 0); box(g, 0.06, 1.7, 0.06, wood, 0, 0.85, -0.35); box(g, 0.9, 0.7, 0.04, mat([0xf2c6a0, 0xb9a2d8, 0x9cc7b5][Math.floor(Math.random() * 3)]), 0, 1.35, 0.05); }
  else if (kind === '#paintings') { [[-2.4, 0xd99a9a], [-0.8, 0x8fb7a8], [0.9, 0xb48be0], [2.5, 0xe6bf52]].forEach(([x, c]) => box(g, 1.1, 0.8, 0.05, mat(c), x, 1.7, 0)); }
  return g;
}

// ---------- building a room ----------
const built = {};
export function build(key) {
  if (built[key]) return built[key];
  const I = INTERIORS[key], [ox, oz] = origin(key), { w, d } = I, g = new T.Group(), boxes = [];
  g.position.set(ox, 0, oz);
  const floor = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), boards(I.floor));
  floor.position.y = 0.05; floor.receiveShadow = true; g.add(floor);
  const wm = mat(I.wall), trim = mat(0x6e4427), t = 0.2;
  const wall = (x, z, len, rot) => { box(g, len, WALL_H, t, wm, x, WALL_H / 2, z, rot); box(g, len + 0.1, 0.14, t + 0.08, trim, x, WALL_H, z, rot); box(g, len, 0.25, t + 0.04, trim, x, 0.17, z, rot); };
  wall(0, -d / 2, w, 0); wall(-w / 2, 0, d, Math.PI / 2); wall(w / 2, 0, d, Math.PI / 2);
  wall(-(w / 4 + 0.5), d / 2, w / 2 - 1, 0); wall(w / 4 + 0.5, d / 2, w / 2 - 1, 0); box(g, 2, WALL_H - 2.3, t, wm, 0, 2.3 + (WALL_H - 2.3) / 2, d / 2);
  box(g, 1.9, 2.25, 0.08, mat(0x5a3a24), 0, 1.15, d / 2 - 0.02); // the closed door behind you
  const W = (x0, x1, z0, z1, h = WALL_H + 0.5) => boxes.push({ x0: ox + x0, x1: ox + x1, z0: oz + z0, z1: oz + z1, h });
  W(-w / 2 - 0.3, w / 2 + 0.3, -d / 2 - 0.3, -d / 2 + t / 2); W(-w / 2 - 0.3, -w / 2 + t / 2, -d / 2, d / 2); W(w / 2 - t / 2, w / 2 + 0.3, -d / 2, d / 2); W(-w / 2, w / 2, d / 2 - t / 2, d / 2 + 0.3);
  for (const [m, x, z, r = 0, s = 1, cw = 0, cd = 0] of I.items) {
    const o = m[0] === '#' ? shape(m, s) : prefab(m, s);
    o.position.set(x, m.startsWith('Carpet') ? 0.06 : 0.05, z); o.rotation.y = r * Math.PI / 180;
    g.add(o);
    if (cw) W(x - cw / 2, x + cw / 2, z - cd / 2, z + cd / 2, 1);
  }
  scene.add(g);
  return (built[key] = { g, boxes, x0: ox - w / 2, x1: ox + w / 2, z0: oz - d / 2, z1: oz + d / 2, door: [ox, oz + d / 2 - 0.9], centre: [ox, oz] });
}
/** World position of a spot or person given in room coordinates. */
export const at = (key, x, z) => { const [ox, oz] = origin(key); return [ox + x, oz + z]; };
