// Rule tests. Run: node web/tools/test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as G from '../js/state.js';
import * as N from '../js/nav.js';
import { ITEMS, RECIPES, TOWNSFOLK, FURNITURE, QUESTS, DAY_SECONDS, findItem } from '../js/data.js';

const store = {};
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } };
let n = 0;
const test = (name, fn) => { G.newGame('Test', 'Witch'); G.S.rain = false; G.S.rainT = 1e9; fn(); n++; console.log('ok', name); };
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);
const place = (id, x, z, r = 0) => assert.ok(G.place({ id, x, z, r }), `place ${id} ${x},${z}`);
const furnish = () => { place('table', -4, 2); place('table', 1, 2); place('table', -4, 4); place('table', 1, 4); place('brewer', -4, 6); place('register', 3, 6); };

test('opening the shop is free and completes the first quest', () => {
  furnish();
  assert.ok(G.S.cafe.ready); near(G.S.gold, 100 + QUESTS[0].gold); assert.equal(G.S.quest.i, 1);
  assert.ok(!G.canPlace({ id: 'cactus', x: 0, z: 0, r: 0 }), 'doorway'); assert.ok(!G.canPlace({ id: 'cactus', x: -4, z: 2, r: 0 }), 'overlap'); assert.ok(!G.canPlace({ id: 'table', x: 2, z: 1, r: 0 }), 'outside');
  assert.ok(G.canPlace({ id: 'rug', x: -4, z: 2, r: 0 }), 'rugs go under furniture');
});
test('renamed townsfolk keep their hearts in older saves', () => {
  G.save(); const key = Object.keys(store).find(k => JSON.parse(store[k]).v === 1), d = JSON.parse(store[key]);
  d.rel = { Mert: { pts: 70, flags: ['x'], dflags: [] } }; store[key] = JSON.stringify(d);
  assert.ok(G.load()); assert.equal(G.hearts('Conrad'), 7); assert.ok(!G.S.rel.Mert);
});
test('selling gives money back only for paid pieces', () => {
  furnish(); const g = G.S.gold;
  assert.equal(G.removeItem(G.S.cafe.items[0]), 0); near(G.S.gold, g); assert.ok(!G.S.cafe.ready);
  place('cactus', -2, 1); assert.equal(G.removeItem(G.S.cafe.items.at(-1)), Math.round(FURNITURE.cactus.cost * 0.7));
});
test('farm: plant, grow, season and rain bonus, harvest', () => {
  assert.ok(G.plant(0, 'lavender')); assert.equal(G.qty('lavender'), 2); assert.ok(!G.plant(0, 'sage'));
  G.tick(24); assert.equal(G.S.plots[0].s, 1); G.tick(1.1); assert.equal(G.S.plots[0].s, 2);
  assert.ok(G.harvest(0)); assert.equal(G.qty('lavender'), 4);
  G.S.season = 1; near(G.growRate('lavender'), 1.25); G.S.rain = true; near(G.growRate('lavender'), 1.5625);
});
test('brew, carry, chill, serve and pay', () => {
  furnish(); place('fridge', 0, 6); // needs 90 gold
  const m = G.S.cafe.items.find(i => i.id === 'brewer'), f = G.S.cafe.items.find(i => i.id === 'fridge');
  for (const id of ['lavender', 'sage', 'linden']) assert.ok(G.brew(m, id));
  assert.ok(!G.brew(m, 'sage'), 'queue is full'); assert.ok(!G.brew({}, 'wheat'), 'grain cannot be brewed');
  G.tick(7.1); assert.deepEqual(m.cups, ['lavender']); G.tick(11); assert.equal(m.cups.length, 3);
  assert.equal(G.takeCups(m), 3); assert.equal(G.fridgeUse(f), 'stored'); G.tick(12.1); assert.equal(G.fridgeUse(f), 'taken');
  const g = G.S.gold, o = { id: 'lavender', iced: true };
  assert.ok(!G.serve({ id: 'lavender', iced: false })); assert.ok(G.serve(o)); assert.equal(G.pay(o), 29); near(G.S.gold, g + 29);
});
test('desserts are paid with the tea', () => {
  G.give('cookie'); G.S.tray.push({ id: 'sage' });
  const o = { id: 'sage', dessert: 'cookie' }; assert.ok(G.serve(o)); assert.equal(G.pay(o, 'Amelia'), 36); assert.equal(G.qty('cookie'), 0); assert.equal(G.rel('Amelia').pts, 53);
});
test('mill queue', () => {
  G.give('wheat', 4); const r = RECIPES[0];
  for (let i = 0; i < 3; i++) assert.ok(G.make(r)); assert.ok(!G.make(r)); G.tick(16.1); assert.equal(G.qty('flour'), 2); G.tick(8); assert.equal(G.qty('flour'), 3);
});
test('market: no profit from buying and selling back at once', () => {
  G.S.gold = 1000; for (const id in ITEMS) { const g = G.S.gold; for (let i = 0; i < 5; i++) G.buy(id); for (let i = 0; i < 5; i++) G.sell(id); assert.ok(G.S.gold <= g + ITEMS[id].base * 0.5, id); }
  G.S.gold = 0; assert.ok(!G.buy('mint')); assert.equal(G.qty('mint'), 0);
  for (let i = 0; i < 500; i++) G.tickMarket(); for (const id in ITEMS) { const p = G.price(id); assert.ok(p >= 1 && p <= ITEMS[id].base * 3); }
});
test('bank', () => {
  G.bank('deposit', 60); near(G.S.gold, 40); near(G.S.bank.sav, 60); G.bank('borrow', 999); near(G.S.bank.debt, 300); near(G.S.gold, 340);
  G.newDay(); near(G.S.bank.sav, 60.6); near(G.S.bank.debt, 306); G.S.gold = 400; G.bank('repay', 999); near(G.S.bank.debt, 0); near(G.S.gold, 94);
});
test('sleep and calendar', () => {
  G.S.hour = 22; G.sleep(); assert.equal(G.S.day, 2); assert.equal(G.S.hour, 7); G.S.hour = 3; G.sleep(); assert.equal(G.S.day, 2);
  for (let i = 0; i < 6; i++) G.newDay(); assert.equal(G.S.season, 1); assert.equal(G.S.day, 1); G.S.hour = 0; G.tick(DAY_SECONDS / 2); near(G.S.hour, 12);
});
test('quest chain skips goals already met', () => {
  G.S.quest = { i: 5, n: 9 }; G.S.gold = 190; G.progress('brew'); assert.equal(G.S.quest.i, 7);
});
test('every dialogue is valid and can be walked through', () => {
  for (const npc in TOWNSFOLK) {
    const d = JSON.parse(fs.readFileSync(new URL(`../data/${npc}.json`, import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
    assert.ok(findItem(d.favoriIcecek), `${npc} favourite: ${d.favoriIcecek}`); assert.ok(G.node(d, 'siparis'), npc);
    for (const g of d.girisler) assert.ok(G.node(d, g.dugum), `${npc} entry ${g.dugum}`);
    for (const k of d.dugumler) for (const o of k.secenekler || []) { if (o.hedef) assert.ok(G.node(d, o.hedef), `${npc} ${k.id} -> ${o.hedef}`); if (o.esya) assert.ok(findItem(o.esya), `${npc} item ${o.esya}`); }
    for (let i = 0; i < 60; i++) {
      G.startTalk(npc); let node = G.pickEntry(d, npc), steps = 0; assert.ok(node, `${npc} has nothing to say`);
      while (node && steps++ < 30) { assert.ok(!/\{(?!icecek|tatli)/.test(G.lineOf(node, npc, d))); const os = (node.secenekler || []).filter(o => G.condition(o.kosul, npc)); const o = os[i % (os.length || 1)]; if (!o) break; G.choose(o, npc); node = o.hedef && G.node(d, o.hedef); }
      G.rel(npc).talks++; G.S.hour = (i * 5) % 24; G.S.season = i % 4; G.S.rain = i % 3 === 0; if (i % 4 === 0) G.newDay();
    }
  }
});
test('save round trip', () => { furnish(); G.plant(1, 'sage'); assert.ok(G.save()); const a = JSON.stringify(G.S); G.newGame('x', 'y'); assert.ok(G.load()); assert.equal(JSON.stringify(G.S), a); });
test('paths enter the cafe only through the door and avoid furniture', () => {
  N.setCafe({ x0: -4, x1: 4, z0: -19, z1: -12 }, [{ x0: -3.92, x1: -1.08, z0: -14.92, z1: -14.08 }]);
  const p = N.findPath(-3.5, -9.5, -3.5, -17.5); assert.ok(p);
  let [x, z] = [-3.5, -9.5], through = false;
  for (const [a, b] of p) { for (let i = 1; i <= 40; i++) { const qx = x + (a - x) * i / 40, qz = z + (b - z) * i / 40, pz = z + (b - z) * (i - 1) / 40; if ((pz > -12) !== (qz > -12)) { assert.ok(Math.abs(qx) < 1, `wall at ${qx}`); through = true; } assert.ok(!(qx > -3.9 && qx < -1.1 && qz > -14.9 && qz < -14.1), 'walked through a table'); } [x, z] = [a, b]; }
  assert.ok(through);
  const q = N.resolve({ x: -4, z: -15 }); assert.ok(q.x < -4.4 || q.x > -3.6);
});
test('save slots: separate games, old save moves to slot 1, delete', () => {
  for (const k of Object.keys(store)) delete store[k];
  store['glory-lavender-brew'] = JSON.stringify({ ...G.S, name: 'Old' });
  assert.equal(G.saves()[0].name, 'Old'); assert.equal(G.saves()[0].cafe, 'Glory Lavender Brew');
  G.newGame('Two', 'Witch', 'Moon Tea', 2); G.save(); assert.equal(G.saves()[1].cafe, 'Moon Tea'); assert.equal(G.latest(), 2);
  assert.equal(G.load(1).name, 'Old'); assert.equal(G.slot, 1); G.deleteSave(1); assert.equal(G.saves()[0], null);
  assert.equal(G.saves()[0], null, 'the old save does not come back'); G.load(2); assert.equal(G.S.name, 'Two');
});
test('tips follow patience, festivals double them', () => {
  G.S.tray.push({ id: 'sage' }, { id: 'sage' }, { id: 'sage' });
  const a = { id: 'sage' }, b = { id: 'sage' }; G.serve(a); G.serve(b);
  assert.equal(G.pay(a, null, 1), 18 + 5); assert.equal(G.pay(b, null, 0), 18); near(G.S.today.tips, 5); assert.equal(G.S.today.served, 2);
  G.S.day = 7; G.S.season = 3; const c = { id: 'linden' }; G.S.tray.push({ id: 'linden' }); G.serve(c); // Lantern Night: linden is special, festival drink, hot in winter
  const base = 15 * 1.2 * 1.2 * 1.5; assert.equal(G.pay(c, null, 1), Math.round(base) + Math.round(base * 0.3 * 2));
});
test('seasons: winter slows crops, autumn gives more, snow is not rain for crops', () => {
  G.S.season = 3; near(G.growRate('sage'), 0.6); G.S.rain = true; assert.ok(G.snowing()); near(G.growRate('sage'), 0.6);
  G.S.season = 2; G.S.rain = false; assert.ok(G.plant(0, 'sage')); G.S.plots[0].s = 2; G.harvest(0); assert.equal(G.qty('sage'), 5);
});
test('gifts once a day, loves count most; requests pay', () => {
  const p = G.rel('Stefan').pts; G.give('wheat'); assert.ok(G.gift('Stefan', 'wheat')); assert.equal(G.rel('Stefan').pts, p + 8); assert.deepEqual(G.rel('Stefan').loves, ['wheat']);
  assert.equal(G.gift('Stefan', 'sage'), null); G.newDay(); assert.ok(G.gift('Stefan', 'sage'));
  G.rel('Amelia').talks = 1; G.S.request = null; G.newRequest(); const q = G.S.request; assert.ok(q && q.npc && q.n > 0);
  G.S.inv = {}; assert.equal(G.fulfil(), false); G.give(q.id, q.n); const g = G.S.gold; assert.ok(G.fulfil()); near(G.S.gold, g + q.gold); assert.equal(G.S.request, null);
});
test('end of day report', () => {
  let r = null; G.on('summary', x => { r = x; });
  G.S.today.served = 3; G.earn(40); G.addPoints('Sophie', 5, false); G.newDay();
  assert.equal(r.served, 3); assert.equal(r.net, 40); assert.equal(r.rel.Sophie, 5); assert.equal(r.date, 'Spring 1, Year 1'); assert.equal(G.S.today.served, 0);
});
test('new quest goals count', () => {
  const at = goal => { G.S.quest = { i: QUESTS.findIndex(q => q.goal === goal), n: 0 }; };
  at('friend'); G.addPoints('Amelia', 1, false); assert.equal(G.S.quest.i, QUESTS.findIndex(q => q.goal === 'friend') + 1, 'Amelia starts at 5 hearts');
  at('expand'); G.S.gold = 1000; assert.ok(G.expand()); assert.equal(G.S.quest.i, QUESTS.findIndex(q => q.goal === 'expand') + 1);
});
test('camera stops at cafe walls; interiors have their own walls', () => {
  N.setCafe({ x0: -4, x1: 4, z0: -19, z1: -12 }, []);
  near(N.rayBoxes({ x: 0, y: 1.2, z: -15 }, { x: 1, y: 0, z: 0 }, 10), 4 - 0.15); // side wall from inside
  near(N.rayBoxes({ x: 0, y: 1.2, z: -15 }, { x: 0, y: 0, z: 1 }, 10), 10); // out through the door
  N.setIndoor({ x0: 395, x1: 405, z0: 396, z1: 404, boxes: [{ x0: 404.9, x1: 405.3, z0: 396, z1: 404, h: 3.5 }, { x0: 399, x1: 401, z0: 399, z1: 401, h: 1 }] });
  assert.ok(N.inRoom(400, 398)); const p = N.resolve({ x: 405, z: 398 }); assert.ok(p.x < 404.9 && p.x > 400, 'pushed off the wall, not back to the village');
  near(N.rayBoxes({ x: 400, y: 1.2, z: 398 }, { x: 1, y: 0, z: 0 }, 10), 4.9); // furniture does not stop the camera
  N.setIndoor(null); assert.ok(!N.inRoom(400, 398));
});
console.log(`${n} tests passed`);
