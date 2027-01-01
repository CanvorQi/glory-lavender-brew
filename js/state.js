// All game rules and saved data. No rendering here, so it can be tested in Node (tools/test.mjs).
import { ITEMS, RECIPES, QUESTS, TOWNSFOLK, FURNITURE, BASE_MENU, ROOMS, SEASONS, SEASON_INFO, DAYS_PER_SEASON, DAY_SECONDS, CAFE_NAME, display, findItem } from './data.js';

const listeners = {};
export const on = (ev, fn) => (listeners[ev] ||= []).push(fn);
export const emit = (ev, ...a) => (listeners[ev] || []).forEach(f => f(...a));
export const toast = t => emit('toast', t);

const rnd = (a, b) => a + Math.random() * (b - a);
const irnd = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r1 = v => Math.floor(Math.max(0, v) * 10 + 1e-6) / 10;

export let S = null;
export const SLOTS = 3;
export let slot = 1;
const OLD_KEY = 'glory-lavender-brew', key = n => `glb-save-${n}`;
const freshDay = () => ({ gold: S.gold, served: 0, sales: 0, tips: 0, left: 0, brewed: 0, harvested: 0, made: 0, quests: [], rel: {} });

export function newGame(name, avatar, cafeName, n = slot) {
  slot = n;
  S = {
    v: 1, name, avatar, gold: 100, cafeName: cafeName || CAFE_NAME, request: null,
    inv: { lavender: 3, chamomile: 3, linden: 3, sage: 3, wheat: 4 },
    day: 1, season: 0, year: 1, hour: 9, rain: false, rainT: rnd(120, 300),
    market: {}, marketT: 20,
    bank: { sav: 0, debt: 0, interest: 0, log: [] },
    quest: { i: 0, n: 0 },
    seen: [], stats: {}, rel: {},
    plots: Array.from({ length: 12 }, () => ({ s: 0 })),
    mill: { q: [], t: 0 },
    cafe: { lvl: 0, floor: 0, wall: 0, items: [], ready: false },
    tray: [], served: 0, pos: [0, -6.5],
  };
  S.seen = Object.keys(S.inv);
  for (const [id, it] of Object.entries(ITEMS))
    S.market[id] = { p: it.base, supply: irnd(30, 70), demand: irnd(30, 70), hist: [it.base] };
  S.today = freshDay();
  return S;
}
// The single save of earlier versions becomes slot 1, once.
function migrate() {
  try {
    if (localStorage.getItem('glb-migrated')) return;
    const old = localStorage.getItem(OLD_KEY);
    if (old && !localStorage.getItem(key(1))) localStorage.setItem(key(1), old);
    localStorage.setItem('glb-migrated', '1');
  } catch { /* storage disabled */ }
}
const read = n => { try { const d = JSON.parse(localStorage.getItem(key(n))); return d?.v === 1 ? d : null; } catch { return null; } };
/** One entry per slot: null when empty. */
export function saves() {
  migrate();
  return Array.from({ length: SLOTS }, (_, i) => {
    const d = read(i + 1);
    return d && { slot: i + 1, name: d.name, cafe: d.cafeName || CAFE_NAME, date: `${SEASONS[d.season]} ${d.day}, Year ${d.year}`, gold: Math.floor(d.gold), t: d.t || 0 };
  });
}
export const hasSave = () => saves().some(Boolean);
export const latest = () => saves().filter(Boolean).sort((a, b) => b.t - a.t)[0]?.slot;
export function save() { try { S.t = Date.now(); localStorage.setItem(key(slot), JSON.stringify(S)); return true; } catch { return false; } }
export function deleteSave(n) { try { localStorage.removeItem(key(n)); } catch { /* storage disabled */ } }
const RENAMED = { Burak: 'Julian', Kemal: 'Walter', Mert: 'Conrad' }; // names in older saves
export function load(n = slot) {
  migrate();
  const d = read(n);
  if (!d) return null;
  try {
    d.cafe.items = d.cafe.items.filter(i => FURNITURE[i.id]);
    for (const [old, name] of Object.entries(RENAMED)) if (d.rel?.[old]) { d.rel[name] = d.rel[old]; delete d.rel[old]; }
    d.cafeName ||= CAFE_NAME; d.request ??= null;
    slot = n; S = d;
    S.today ||= freshDay();
    return S;
  } catch { return null; }
}

// ---------- inventory ----------
export const qty = id => S.inv[id] || 0;
export function give(id, n = 1) {
  S.inv[id] = qty(id) + n;
  discover(id);
  emit('inv');
}
export function take(id, n = 1) {
  if (qty(id) < n) return false;
  S.inv[id] -= n;
  if (!S.inv[id]) delete S.inv[id];
  emit('inv');
  return true;
}
export function earn(n) { if (n > 0) { S.gold += n; emit('gold'); questAbs('gold', Math.floor(S.gold)); } }
export function spend(n) {
  if (n < 0 || S.gold + 1e-6 < n) return false;
  S.gold = Math.max(0, S.gold - n);
  emit('gold');
  return true;
}

// ---------- herbarium ----------
const stat = id => (S.stats[id] ||= { h: 0, b: 0, m: 0 });
export function discover(id) {
  if (S.seen.includes(id)) return;
  S.seen.push(id);
  toast(`New Herbarium entry: ${ITEMS[id].name}`);
  questAbs('discover', S.seen.length);
}

// ---------- quests ----------
export const quest = () => QUESTS[S.quest.i];
export function progress(goal, n = 1) {
  const q = quest();
  if (!q || q.goal !== goal) return;
  S.quest.n += n;
  checkQuest();
}
function questAbs(goal, v) {
  const q = quest();
  if (!q || q.goal !== goal) return;
  S.quest.n = v;
  checkQuest();
}
// Goals measured from the current state rather than counted
const ABS = { gold: () => Math.floor(S.gold), discover: () => S.seen.length, cozy: () => cozy(), expand: () => S.cafe.lvl, friend: () => bestFriend() };
function checkQuest() {
  const q = quest();
  if (S.quest.n >= q.n) {
    S.quest.i++; S.quest.n = 0;
    toast(`Quest complete: ${q.title}${q.gold ? `  +${q.gold} gold` : ''}`);
    S.today?.quests.push(q.title);
    emit('questDone', q);
    if (q.gold) earn(q.gold);
    const nx = quest(); // goals that may already be satisfied
    if (nx && ABS[nx.goal]) questAbs(nx.goal, ABS[nx.goal]());
    if (nx?.goal === 'open' && S.cafe.ready) progress('open');
  }
  emit('quest');
}

// ---------- market ----------
function reprice(id) {
  const m = S.market[id], base = ITEMS[id].base, total = m.supply + m.demand;
  const target = base * (1 + (total ? (m.demand - m.supply) / total : 0) * 0.6);
  let p = m.p + (target - m.p) * 0.5;
  p += (base - p) * 0.05;
  m.p = clamp(p, 1, base * 3);
  m.hist.push(+m.p.toFixed(2));
  if (m.hist.length > 30) m.hist.shift();
}
export function tickMarket() {
  for (const id in S.market) {
    const m = S.market[id];
    m.supply = Math.max(0, m.supply + irnd(-5, 5));
    m.demand = Math.max(0, m.demand + irnd(-5, 5));
    reprice(id);
  }
  emit('market');
}
export const price = id => S.market[id].p;
export function buy(id, n = 1) {
  const m = S.market[id], cost = m.p * n;
  if (m.supply < n) { toast(`Not enough ${ITEMS[id].name} left on the market`); return false; }
  if (!spend(cost)) { toast('Not enough gold'); return false; }
  m.supply -= n; m.demand += Math.max(1, n >> 1);
  reprice(id);
  give(id, n);
  emit('market'); emit('trade');
  return true;
}
export function sell(id, n = 1) {
  if (!take(id, n)) return false;
  const m = S.market[id];
  earn(m.p * n);
  m.supply += n; m.demand = Math.max(0, m.demand - Math.max(1, n >> 1));
  reprice(id);
  emit('market'); emit('trade');
  return true;
}

// ---------- farm ----------
export const HARVEST = 2;
export const season = () => SEASON_INFO[S.season];
export const snowing = () => S.rain && S.season === 3;
export const festival = () => S.day === DAYS_PER_SEASON && season().festival;
export const isSpecial = id => season().special.includes(id);
export const growRate = id => (ITEMS[id].season === SEASONS[S.season] ? 1.25 : 1) * (S.rain && !snowing() ? 1.25 : 1) * season().grow;
export function plant(i, id) {
  const p = S.plots[i];
  if (p.s !== 0 || !['herb', 'grain'].includes(ITEMS[id].kind) || !take(id)) return false;
  Object.assign(p, { s: 1, id, t: 0, T: ITEMS[id].grow });
  emit('plot', i);
  return true;
}
export function harvest(i) {
  const p = S.plots[i];
  if (p.s !== 2) return false;
  const id = p.id, n = HARVEST + season().harvest;
  S.plots[i] = { s: 0 };
  give(id, n);
  stat(id).h++;
  S.today.harvested++;
  toast(`+${n} ${ITEMS[id].name}`);
  progress('harvest');
  emit('plot', i);
  return true;
}

// ---------- mill ----------
export const MILL_QUEUE = 3;
export const canMake = r => S.mill.q.length < MILL_QUEUE && Object.entries(r.in).every(([id, n]) => qty(id) >= n);
export function make(r) {
  if (!canMake(r)) return false;
  for (const [id, n] of Object.entries(r.in)) take(id, n);
  S.mill.q.push(r.id);
  if (S.mill.q.length === 1) S.mill.t = r.time;
  emit('mill');
  return true;
}

// ---------- brewing ----------
export const BREW_QUEUE = 3, TRAY_SIZE = 3, FRIDGE_SIZE = 4, CHILL_TIME = 12;
export function brew(machine, id) {
  machine.q ||= []; machine.cups ||= [];
  if (machine.q.length + machine.cups.length >= BREW_QUEUE || ITEMS[id].kind !== 'herb' || !take(id)) return false;
  machine.q.push(id);
  if (machine.q.length === 1) machine.t = ITEMS[id].brew;
  emit('brew');
  return true;
}
export function takeCups(machine) {
  let n = 0;
  while (machine.cups?.length && S.tray.length < TRAY_SIZE) { S.tray.push({ id: machine.cups.shift() }); n++; }
  if (n) emit('tray');
  return n;
}
export const cupName = c => (c.iced ? 'Iced ' : '') + display(c.id);
export function fridgeUse(f) {
  f.slots ||= [];
  const hot = S.tray.findIndex(c => !c.iced);
  const ready = f.slots.findIndex(s => s.t <= 0);
  if (ready >= 0 && S.tray.length < TRAY_SIZE) {
    S.tray.push({ id: f.slots.splice(ready, 1)[0].id, iced: true });
    emit('tray');
    return 'taken';
  }
  if (hot >= 0 && f.slots.length < FRIDGE_SIZE) {
    f.slots.push({ id: S.tray.splice(hot, 1)[0].id, t: CHILL_TIME });
    emit('tray');
    return 'stored';
  }
  return null;
}

// ---------- customers ----------
export const menu = () => Object.keys(ITEMS).filter(id => ITEMS[id].kind === 'herb' && (BASE_MENU.includes(id) || S.seen.includes(id)));
export function rollOrder(favorite) {
  const m = menu(), pick = a => a[Math.floor(Math.random() * a.length)];
  let id = pick(m);
  const fav = findItem(favorite), fest = festival(), specials = m.filter(isSpecial);
  if (specials.length && Math.random() < 0.3) id = pick(specials);
  if (fav && m.includes(fav) && Math.random() < 0.4) id = fav;
  if (fest && m.includes(fest.drink) && Math.random() < 0.4) id = fest.drink;
  let dessert = null;
  if (Math.random() < (fest ? 0.75 : 0.5)) {
    const own = Object.keys(S.inv).filter(i => ITEMS[i].kind === 'dessert');
    if (own.length) dessert = pick(own);
  }
  const chance = season().iced * (S.rain ? 0.5 : 1);
  return { id, iced: S.cafe.items.some(i => i.id === 'fridge') && Math.random() < chance, dessert };
}
export const cozy = () => Math.min(20, S.cafe.items.reduce((n, i) => n + (FURNITURE[i.id].cozy || 0), 0));
/** Price of the drink alone: iced costs more, seasonal specials and festival drinks too, hot drinks in winter. */
export function drinkPrice(id, iced) {
  const fest = festival();
  return ITEMS[id].price * (iced ? 1.3 : season().hot) * (isSpecial(id) ? 1.2 : 1) * (fest && fest.drink === id ? 1.5 : 1);
}
export function serve(order) {
  const k = S.tray.findIndex(c => c.id === order.id && !!c.iced === !!order.iced);
  if (k < 0) return false;
  S.tray.splice(k, 1);
  order.gotDessert = !!order.dessert && take(order.dessert);
  emit('tray');
  return true;
}
/** mood: share of their patience left when served (0..1); without it there is no tip. */
export function pay(order, npc, mood) {
  const base = drinkPrice(order.id, order.iced) + (order.gotDessert ? ITEMS[order.dessert].price : 0);
  const total = Math.round(base * (1 + cozy() / 100));
  const tip = mood === undefined ? 0 : Math.round(base * (0.3 * mood + (order.gotDessert ? 0.05 : 0)) * (festival() ? 2 : 1));
  order.tip = tip;
  S.served++;
  const t = S.today; t.served++; t.sales += total + tip; t.tips += tip;
  if (npc) addPoints(npc, mood === undefined || mood > 0.5 ? 3 : mood > 0.2 ? 2 : 1, false);
  progress('serve');
  if (tip) progress('tips', tip);
  if (order.iced) progress('iced');
  if (order.gotDessert) progress('dessert');
  if (isSpecial(order.id)) progress('special');
  if (festival()) progress('festival');
  earn(total + tip);
  emit('paid');
  return total + tip;
}
/** A guest who gave up waiting. Townsfolk take it a little personally. */
export function walkedOut(npc) {
  S.today.left++;
  if (npc) addPoints(npc, -2, false);
}

// ---------- cafe ----------
export const count = id => S.cafe.items.filter(i => i.id === id).length;
export const tables = () => count('table') + count('table4');
export const costOf = id => { const f = FURNITURE[id]; return f.free && count(id) < f.free ? 0 : f.cost; };
export const dims = it => { const f = FURNITURE[it.id]; return it.r % 2 ? [f.d, f.w] : [f.w, f.d]; };
export function canPlace(it, ignore) {
  const room = ROOMS[S.cafe.lvl], [w, d] = dims(it);
  // Tile space: x from -w/2, z from 0 (front, at the door) to d-1 (back)
  if (it.x < -room.w / 2 || it.x + w > room.w / 2 || it.z < 0 || it.z + d > room.d) return false;
  const flat = !!FURNITURE[it.id].flat;
  if (!flat && it.z < 1 && it.x < 1 && it.x + w > -1) return false; // keep the doorway clear
  return !S.cafe.items.some(o => {
    if (o === ignore || !!FURNITURE[o.id].flat !== flat) return false;
    const [ow, od] = dims(o);
    return it.x < o.x + ow && it.x + w > o.x && it.z < o.z + od && it.z + d > o.z;
  });
}
export function place(it) {
  if (!canPlace(it)) return false;
  if (!spend(costOf(it.id))) { toast('Not enough gold'); return false; }
  S.cafe.items.push(it);
  checkReady();
  questAbs('cozy', cozy());
  emit('cafe');
  return true;
}
export function removeItem(it) {
  const paid = count(it.id) > (FURNITURE[it.id].free || 0);
  S.cafe.items = S.cafe.items.filter(o => o !== it);
  // Give back what was still inside the machine
  for (const id of it.q || []) give(id);
  const refund = paid ? Math.round(FURNITURE[it.id].cost * 0.7) : 0;
  earn(refund);
  checkReady();
  emit('cafe');
  return refund;
}
export const needs = () => [['Tables', tables(), 4], ['Tea brewer', count('brewer'), 1], ['Cash register', count('register'), 1]];
export function checkReady() {
  const was = S.cafe.ready;
  S.cafe.ready = needs().every(([, a, b]) => a >= b);
  if (S.cafe.ready && !was) { emit('ready'); progress('open'); }
}
export function expand() {
  const nx = ROOMS[S.cafe.lvl + 1];
  if (!nx) return false;
  if (!spend(nx.cost)) { toast('Not enough gold'); return false; }
  S.cafe.lvl++;
  questAbs('expand', S.cafe.lvl);
  emit('cafe');
  return true;
}

// ---------- bank ----------
export const BANK = { save: 0.01, cap: 50, loan: 0.02, limit: 300, open: 8, close: 18 };
export const bankOpen = () => S.hour >= BANK.open && S.hour < BANK.close;
export const dateText = () => `${SEASONS[S.season]} ${S.day}, Year ${S.year}`;
function log(what, amt) { S.bank.log.unshift({ date: dateText(), what, amt }); S.bank.log.length = Math.min(30, S.bank.log.length); }
export function bank(op, amount) {
  const b = S.bank;
  if (op === 'deposit') {
    const n = Math.min(r1(amount), r1(S.gold));
    if (n <= 0) return 'You have no gold to deposit.';
    spend(n); b.sav += n; log('Deposit', -n);
    return `Deposited ${n} gold.`;
  }
  if (op === 'withdraw') {
    const n = Math.min(r1(amount), r1(b.sav));
    if (n <= 0) return 'Your savings account is empty.';
    b.sav -= n; earn(n); log('Withdrawal', n);
    return `Withdrew ${n} gold.`;
  }
  if (op === 'borrow') {
    const n = Math.min(r1(amount), r1(BANK.limit - b.debt));
    if (n <= 0) return `You have reached your loan limit (${BANK.limit} gold).`;
    b.debt += n; earn(n); log('Loan', n);
    return `Borrowed ${n} gold. Interest: ${BANK.loan * 100}% per day.`;
  }
  if (b.debt <= 0) return 'You have no loan to repay.';
  const n = Math.min(r1(amount), Math.ceil(b.debt * 10) / 10, r1(S.gold));
  if (n <= 0) return 'You have no gold to repay with.';
  spend(n); b.debt = Math.max(0, b.debt - n);
  if (b.debt < 0.05) b.debt = 0;
  log('Loan repayment', -n);
  return b.debt ? `Repaid ${n} gold. Remaining: ${b.debt.toFixed(1)} gold.` : 'Loan fully repaid. Well done!';
}

// ---------- relationships + dialogue ----------
export function rel(npc) {
  return (S.rel[npc] ||= { pts: (TOWNSFOLK[npc]?.hearts ?? 5) * 10, talks: 0, today: 0, talked: false, flags: [], dflags: [] });
}
export const hearts = npc => Math.floor(rel(npc).pts / 10);
export function addPoints(npc, d, limited) {
  const r = rel(npc);
  if (d > 0 && limited) { d = Math.min(d, Math.max(0, 10 - r.today)); r.today += d; }
  if (!d) return;
  const before = hearts(npc), was = r.pts;
  r.pts = clamp(r.pts + d, 0, 100);
  if (S.today) S.today.rel[npc] = (S.today.rel[npc] || 0) + r.pts - was;
  const after = hearts(npc);
  if (after !== before) emit('heart', after > before);
  if (after !== before) toast(after > before ? `You and ${npc} are getting closer` : `${npc} is a little hurt`);
  questAbs('friend', bestFriend());
}
export const bestFriend = () => Math.max(0, ...Object.keys(S.rel).map(hearts));
export function startTalk(npc) { const r = rel(npc); if (!r.talked) { r.talked = true; addPoints(npc, 2, false); } }

// Gifts: one a day per person. What they love counts most.
export const giftable = () => Object.keys(S.inv).filter(id => ITEMS[id].kind !== 'product');
export function gift(npc, id) {
  const r = rel(npc), t = TOWNSFOLK[npc];
  if (r.gifted || !take(id)) return null;
  r.gifted = true;
  const k = t.loves.includes(id) ? 0 : t.likes.includes(id) ? 1 : 2;
  if (!k && !(r.loves ||= []).includes(id)) r.loves.push(id); // shown in the journal from now on
  addPoints(npc, [8, 4, 2][k], false);
  progress('gift');
  return { line: t.gift[k], k };
}

// Requests: now and then someone asks for a few things and pays well for them.
export function newRequest() {
  const names = Object.keys(TOWNSFOLK).filter(n => S.rel[n]?.talks > 0);
  if (!names.length) return;
  const npc = names[Math.floor(Math.random() * names.length)], t = TOWNSFOLK[npc];
  const pool = [...t.loves, ...t.likes, ...t.likes].filter(id => ITEMS[id]);
  const id = pool[Math.floor(Math.random() * pool.length)], n = ITEMS[id].kind === 'dessert' ? 2 : irnd(3, 4);
  S.request = { npc, id, n, gold: Math.round(ITEMS[id].base * n * 1.6 + 10), days: 2 };
  toast(`${npc} could use ${n} ${ITEMS[id].name}. Bring them along when you talk.`);
  emit('request');
}
export function fulfil() {
  const q = S.request;
  if (!q || !take(q.id, q.n)) return false;
  S.request = null;
  earn(q.gold);
  addPoints(q.npc, 6, false);
  toast(`+${q.gold} gold from ${q.npc}`);
  progress('request');
  emit('request');
  return q;
}

const norm = s => s.trim().toLowerCase().replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
const partOfDay = h => h >= 6 && h < 11 ? 'sabah' : h >= 11 && h < 17 ? 'ogle' : h >= 17 && h < 21 ? 'aksam' : 'gece';
export function condition(k, npc) {
  if (!k) return true;
  const r = rel(npc), h = hearts(npc);
  if (h < (k.minKalp || 0) || (k.maxKalp > 0 && h > k.maxKalp)) return false;
  if (k.ilkKez && r.talks > 0) return false;
  if (k.bayrakVar && !r.flags.includes(k.bayrakVar)) return false;
  if (k.bayrakYok && r.flags.includes(k.bayrakYok)) return false;
  if (k.mevsim && norm(k.mevsim) !== ['ilkbahar', 'yaz', 'sonbahar', 'kis'][S.season]) return false;
  if (k.zaman && norm(k.zaman) !== partOfDay(S.hour)) return false;
  if (k.hava && norm(k.hava) !== (S.rain ? 'yagmur' : 'acik')) return false;
  if (k.festival !== undefined && !!festival() !== k.festival) return false;
  return true;
}
export const node = (dlg, id) => dlg.dugumler.find(d => d.id === id);
export function pickEntry(dlg, npc) {
  const r = rel(npc);
  let best = [], top = -Infinity;
  for (const g of dlg.girisler) {
    if (!node(dlg, g.dugum)) continue;
    if (g.tekSeferlik && r.flags.includes('giris:' + g.dugum)) continue;
    if (g.gunlukTek && r.dflags.includes(g.dugum)) continue;
    if (!condition(g.kosul, npc)) continue;
    const p = g.oncelik || 0;
    if (p > top) { top = p; best = []; }
    if (p === top) best.push(g);
  }
  if (!best.length) return null;
  const g = best[Math.floor(Math.random() * best.length)];
  if (g.tekSeferlik) r.flags.push('giris:' + g.dugum);
  if (g.gunlukTek) r.dflags.push(g.dugum);
  return node(dlg, g.dugum);
}
export const lineOf = (n, npc, dlg, extra) => fillText(n.metinler[Math.floor(Math.random() * n.metinler.length)], npc, dlg, extra);
export function fillText(t, npc, dlg, extra = {}) {
  const v = { ad: npc, mevsim: SEASONS[S.season].toLowerCase(), tarih: dateText(), favori: dlg.favoriIcecek || 'tea', kafe: S.cafeName, oyuncu: S.name, festival: festival()?.name || 'the festival', ...extra };
  return t.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
}
export function choose(opt, npc) {
  if (opt.iliski) addPoints(npc, opt.iliski, true);
  if (opt.bayrak && !rel(npc).flags.includes(opt.bayrak)) rel(npc).flags.push(opt.bayrak);
  if (opt.altin > 0) { earn(opt.altin); toast(`+${opt.altin} gold`); }
  const id = opt.esya && findItem(opt.esya);
  if (id) { const n = Math.max(1, opt.esyaAdet || 1); give(id, n); toast(`${npc} gave you ${n} ${ITEMS[id].name}`); }
}

// ---------- time ----------
export function newDay() {
  const report = { ...S.today, date: dateText(), net: Math.round(S.gold - S.today.gold) };
  if (++S.day > DAYS_PER_SEASON) { S.day = 1; if (++S.season > 3) { S.season = 0; S.year++; } toast(`${SEASONS[S.season]} has arrived. ${season().note}`); }
  const fest = festival();
  if (fest) toast(`Today is ${fest.name}! ${fest.desc}`);
  for (const r of Object.values(S.rel)) { r.today = 0; r.talked = false; r.dflags = []; r.gifted = false; }
  if (S.request && --S.request.days <= 0) { toast(`${S.request.npc} no longer needs the ${ITEMS[S.request.id].name}`); S.request = null; emit('request'); }
  if (!S.request && S.quest.i >= 2 && Math.random() < 0.6) newRequest();
  const b = S.bank;
  if (b.sav > 0) {
    const i = Math.min(Math.round(b.sav * BANK.save * 10) / 10, BANK.cap);
    if (i > 0) { b.sav += i; b.interest += i; log('Savings interest', i); toast(`Bank: +${i} gold interest`); }
  }
  if (b.debt > 0) {
    const i = Math.max(0.1, Math.round(b.debt * BANK.loan * 10) / 10);
    b.debt += i; log('Loan interest', -i); toast(`Bank: loan interest +${i} gold (owed ${b.debt.toFixed(1)})`);
  }
  S.today = freshDay();
  emit('day');
  emit('summary', report);
}
export function sleep() {
  const hours = S.hour < 7 ? 7 - S.hour : 31 - S.hour;
  const past = S.hour >= 7;
  S.hour = 7;
  if (past) newDay();
  advance(Math.min(hours * DAY_SECONDS / 24, 240)); // crops, mill and brewers carry on overnight
}
function advance(dt) {
  S.plots.forEach((p, i) => {
    if (p.s !== 1) return;
    p.t += dt * growRate(p.id);
    if (p.t >= p.T) { p.t = p.T; p.s = 2; emit('plot', i); }
  });
  const m = S.mill;
  if (m.q.length) {
    m.t -= dt;
    while (m.q.length && m.t <= 0) {
      const r = RECIPES.find(x => x.id === m.q.shift());
      give(r.out, r.n);
      stat(r.out).m += r.n;
      S.today.made++;
      toast(`Mill: ${r.n} ${ITEMS[r.out].name} ready!`);
      progress('mill');
      if (m.q.length) m.t += RECIPES.find(x => x.id === m.q[0]).time;
      emit('mill', true);
    }
  }
  for (const it of S.cafe.items) {
    if (it.q?.length) {
      it.t -= dt;
      while (it.q.length && it.t <= 0) {
        const id = it.q.shift();
        it.cups.push(id);
        stat(id).b++;
        S.today.brewed++;
        progress('brew');
        if (it.q.length) it.t += ITEMS[it.q[0]].brew;
        emit('brew', true);
      }
    }
    for (const s of it.slots || []) if (s.t > 0) s.t = Math.max(0, s.t - dt);
  }
}
export function tick(dt) {
  S.hour += dt * 24 / DAY_SECONDS;
  if (S.hour >= 24) { S.hour -= 24; newDay(); }
  S.rainT -= dt;
  if (S.rainT <= 0) { S.rain = !S.rain; S.rainT = S.rain ? rnd(60, 150) : rnd(120, 300) * (season().showers ? 0.5 : 1); emit('weather'); }
  S.marketT -= dt;
  if (S.marketT <= 0) { S.marketT = 20; tickMarket(); }
  advance(dt);
}
