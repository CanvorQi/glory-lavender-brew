// HUD, panels and floating labels (plain DOM).
import * as G from './state.js';
import { ITEMS, KIND_NAME, RECIPES, QUESTS, TOWNSFOLK, FURNITURE, ROOMS, FLOORS, WALLS, SEASONS, DAYS_PER_SEASON, display } from './data.js';
import * as C from './cafe.js';
import { T, camera, PATHS, DOORS, SQUARE2 } from './world.js';

const $ = s => document.querySelector(s);
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const gold = n => `<span class="coin"></span>${n}`;
const S = () => G.S;

/** Small drawn icon per item, tinted with its colour. */
export function icon(id, iced) {
  const { color: c, kind } = ITEMS[id];
  const p = {
    herb: `<path d="M12 21V9" stroke="#6d8f4e" stroke-width="2"/><path d="M12 16c-5 0-7-3-7-6 4 0 7 2 7 6zM12 14c0-4 3-6 7-6 0 3-2 6-7 6z" fill="#8bb063"/><circle cx="12" cy="6" r="4.2" fill="${c}"/>`,
    grain: `<path d="M12 22V6" stroke="#b58a33" stroke-width="2"/><g fill="${c}"><ellipse cx="12" cy="5" rx="2.4" ry="3.6"/><ellipse cx="8" cy="10" rx="2.2" ry="3.4" transform="rotate(-30 8 10)"/><ellipse cx="16" cy="10" rx="2.2" ry="3.4" transform="rotate(30 16 10)"/><ellipse cx="8" cy="15.5" rx="2.2" ry="3.4" transform="rotate(-30 8 15.5)"/><ellipse cx="16" cy="15.5" rx="2.2" ry="3.4" transform="rotate(30 16 15.5)"/></g>`,
    product: `<path d="M6 8c-2 5-2 9 0 13h12c2-4 2-8 0-13l-2-2 1-3H7l1 3z" fill="${c}" stroke="#b79c78" stroke-width="1.4"/><path d="M8 6h8" stroke="#b08968" stroke-width="1.6"/>`,
    dessert: `<circle cx="12" cy="12.5" r="8.5" fill="#d59a5c"/><path d="M4 11a8.3 8.3 0 0 1 16 0c-1.500 2-3 .5-4 2s-3 1-4 0-3 1.500-4 0-2.500 0-4-2z" fill="${c}"/>`,
  }[kind];
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p}</svg>`;
}
export function cupIcon(id, iced) {
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M17 9h2a3 3 0 0 1 0 6h-2" stroke="#fffaf2" stroke-width="2"/><path d="M4 7h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" fill="#fffaf2"/><ellipse cx="10.500" cy="8" rx="5.300" ry="1.800" fill="${ITEMS[id].color}"/>${iced ? '<path d="M8 4h3v3H8zM11.500 5h3v3h-3z" fill="#bfe6fa" stroke="#7fbfe0" stroke-width=".7"/>' : '<path d="M8 5c-1-1 1-2 0-3M12 5c-1-1 1-2 0-3" stroke="#fffaf2" stroke-width="1.300"/>'}</svg>`;
}
const hearts = n => `<span class="hearts" title="${n}/10" aria-label="${n} of 10 hearts">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(10 - n)}</span>`;

// ---------- toasts ----------
export function toast(text) {
  const box = $('#toasts'), d = document.createElement('div');
  d.textContent = text;
  box.append(d);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => d.classList.add('out'), 3200);
  setTimeout(() => d.remove(), 3700);
}
G.on('toast', toast);

// ---------- HUD ----------
export function hud() {
  const s = S(), hh = Math.floor(s.hour), mm = Math.floor((s.hour % 1) * 6) * 10;
  $('#clock').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  const fest = G.festival();
  $('#date').textContent = `${fest ? fest.name : `${SEASONS[s.season]} ${s.day}`}, ${s.rain ? (G.snowing() ? 'snow' : 'rain') : hh >= 6 && hh < 20 ? 'clear' : 'clear night'}`;
  $('#gold').textContent = Math.floor(s.gold);
}
export function questHud() {
  const q = G.quest(), r = S().request;
  $('#quest').innerHTML = (q ? `<b>${q.title}</b>${q.n > 1 ? ` <em>${Math.min(S().quest.n, q.n)}/${q.n}</em>` : ''}<p>${q.desc}</p>` : '<b>All quests complete</b><p>The town is yours to enjoy.</p>')
    + (r ? `<p class="req">${icon(r.id)}<span><b>${r.npc}</b> wants ${r.n} ${ITEMS[r.id].name} <span class="${G.qty(r.id) >= r.n ? 'ok' : ''}">(${Math.min(G.qty(r.id), r.n)}/${r.n})</span>, ${gold(r.gold)}</span></p>` : '');
}
G.on('request', questHud); G.on('inv', () => { if (S().request) questHud(); });
export function trayHud() {
  $('#tray').innerHTML = S().tray.map((c, i) => `<button data-i="${i}" title="Pour out ${G.cupName(c)}">${cupIcon(c.id, c.iced)}<span>${G.cupName(c)}</span></button>`).join('');
}
$('#tray').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const [c] = S().tray.splice(+b.dataset.i, 1);
  toast(`Poured out ${G.cupName(c)}`);
  G.emit('tray');
};
G.on('quest', questHud); G.on('tray', trayHud);

let promptFn = null;
export function prompt(p) {
  const el = $('#prompt');
  promptFn = p?.fn || null;
  el.hidden = !p;
  if (!p || el.dataset.t === p.label) return;
  el.dataset.t = p.label;
  el.innerHTML = `<kbd>E</kbd><span>${esc(p.label)}</span>`;
  el.classList.toggle('info', !p.fn);
}
export const act = () => promptFn?.();
$('#prompt').onclick = act;

// ---------- floating labels ----------
const labels = new Map(), v = new T.Vector3();
let live = new Set();
export function label(key, x, y, z, html, cls = '') {
  live.add(key);
  let l = labels.get(key);
  if (!l) { l = document.createElement('div'); $('#labels').append(l); labels.set(key, l); }
  if (l._h !== html) { l._h = html; l.innerHTML = html; }
  if (l._c !== cls) { l._c = cls; l.className = 'label ' + cls; }
  v.set(x, y, z).project(camera);
  const vis = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
  l.style.display = vis ? '' : 'none';
  if (vis) l.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px)`;
}
export function endLabels() {
  for (const [k, l] of labels) if (!live.has(k)) { l.remove(); labels.delete(k); }
  live = new Set();
}

// ---------- panels ----------
let panel = null; // {render, live, onClose}
export const panelOpen = () => !!panel;
export const paused = () => talking() || !!panel?.pause;
const dlg = $('#panel');
function open(title, render, opt = {}) {
  close();
  panel = { render, ...opt };
  dlg.className = opt.cls || '';
  dlg.innerHTML = `<header><h2>${title}</h2><button class="x" data-close aria-label="Close">&times;</button></header><div class="body"></div>`;
  dlg.hidden = false; $('#shade').hidden = false;
  render(dlg.querySelector('.body'));
  dlg.focus({ preventScroll: true });
}
export function close() {
  if (!panel) return;
  const f = panel.onClose; panel = null;
  dlg.hidden = true; $('#shade').hidden = true;
  f?.();
}
export function refresh() {
  if (!panel) return;
  const b = dlg.querySelector('.body'), sc = [...b.querySelectorAll('.list')].map(l => l.scrollTop), top = b.scrollTop;
  panel.render(b);
  b.scrollTop = top; b.querySelectorAll('.list').forEach((l, i) => { l.scrollTop = sc[i] || 0; });
}
$('#shade').onclick = () => { if (!panel?.sticky) close(); };
dlg.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) return close();
  const b = e.target.closest('[data-do]');
  if (b && panel) { panel.on?.(b.dataset.do, b.dataset.v, b); }
});
for (const ev of ['inv', 'gold', 'market', 'mill', 'brew', 'cafe', 'quest']) G.on(ev, () => { if (panel?.refresh?.includes(ev)) refresh(); });
export function livePanel() { panel?.live?.(dlg); }

const row = (id, main, sub, right, extra = '') => `<div class="row ${extra}">${id ? icon(id) : ''}<div class="grow"><b>${main}</b><small>${sub}</small></div>${right}</div>`;
const btn = (d, v, text, dis, cls = '') => `<button data-do="${d}" data-v="${v}" class="${cls}" ${dis ? 'disabled' : ''}>${text}</button>`;
const spark = h => {
  if (h.length < 2) h = [h[0], h[0]];
  const lo = Math.min(...h), hi = Math.max(...h), k = hi - lo || 1;
  return `<svg class="spark" viewBox="0 0 72 24" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.600" points="${h.map((p, i) => `${(i / (h.length - 1) * 70 + 1).toFixed(1)},${(22 - (p - lo) / k * 20).toFixed(1)}`).join(' ')}"/></svg>`;
};

export function plantPanel(i) {
  open('What shall we plant?', b => {
    const ids = Object.keys(ITEMS).filter(k => ITEMS[k].grow).sort((a, c) => (G.qty(c) > 0) - (G.qty(a) > 0));
    b.innerHTML = `<div class="list">${ids.map(id => {
      const it = ITEMS[id], n = G.qty(id), p = G.price(id), boost = it.season === SEASONS[S().season];
      return row(id, `${it.name} <em>x${n}</em>`, `${Math.round(it.grow / G.growRate(id))} s to grow${boost ? ', in season' : ''}`,
        n ? btn('plant', id, 'Plant', false, 'main') : btn('buy', id, `Buy and plant ${gold(p.toFixed(1))}`, S().gold < p));
    }).join('')}</div>`;
  }, { refresh: ['market'], on(d, id) { if ((d !== 'buy' || G.buy(id)) && G.plant(i, id)) close(); } });
}

export function brewPanel(it) {
  open('Brew tea', b => {
    const own = Object.keys(S().inv).filter(k => ITEMS[k].kind === 'herb'), full = (it.q?.length || 0) + (it.cups?.length || 0) >= G.BREW_QUEUE;
    b.innerHTML = `<p class="status" data-live></p><div class="bar"><i></i></div><div class="list">${own.map(id =>
      row(id, `${display(id)} <em>x${G.qty(id)}</em>${G.isSpecial(id) ? ' <span class="tag">Seasonal special</span>' : ''}`, `${ITEMS[id].brew} s to brew, sells for ${Math.round(G.drinkPrice(id))} gold`, btn('brew', id, 'Brew', full, 'main'))).join('')
      || '<p class="empty">You have no herbs to brew. Buy some at the market or harvest your field.</p>'}</div>`;
    this_live();
  }, { refresh: ['inv', 'brew'], live: this_live, on(d, id) { G.brew(it, id); } });
  function this_live() {
    const s = dlg.querySelector('[data-live]'); if (!s) return;
    const id = it.q?.[0], cups = it.cups?.length || 0;
    s.textContent = id ? `Brewing ${display(id)}, ${Math.ceil(it.t)} s${it.q.length > 1 ? `, ${it.q.length - 1} more waiting` : ''}` : cups ? `${cups} ${cups > 1 ? 'cups are' : 'cup is'} ready to pick up` : 'Choose a drink. The brewer holds three cups.';
    dlg.querySelector('.bar i').style.width = id ? `${100 - it.t / ITEMS[id].brew * 100}%` : '0';
  }
}

export function millPanel() {
  let tab = 'Grinding';
  const lv = () => {
    const s = dlg.querySelector('[data-live]'), m = S().mill, r = RECIPES.find(x => x.id === m.q[0]);
    if (!s) return;
    s.textContent = r ? `${ITEMS[r.out].name} in progress, ${Math.ceil(m.t)} s (${m.q.length}/${G.MILL_QUEUE} in the queue)` : 'The mill is idle. Pick a recipe to start.';
    dlg.querySelector('.bar i').style.width = r ? `${100 - m.t / r.time * 100}%` : '0';
  };
  open('Mill', b => {
    b.innerHTML = `<p class="status" data-live></p><div class="bar"><i></i></div><nav class="tabs">${['Grinding', 'Desserts'].map(t => btn('tab', t, t, false, t === tab ? 'on' : '')).join('')}</nav>
      <div class="list">${RECIPES.filter(r => r.tab === tab).map(r => row(r.out, `${r.n}x ${ITEMS[r.out].name}`,
      `${Object.entries(r.in).map(([id, n]) => `<span class="${G.qty(id) >= n ? 'ok' : 'no'}">${n}x ${ITEMS[id].name} (${G.qty(id)})</span>`).join(' + ')}, ${r.time} s${ITEMS[r.out].price ? `, sells for ${ITEMS[r.out].price}` : ''}`,
      btn('make', r.id, 'Make', !G.canMake(r), 'main'))).join('')}</div>`;
    lv();
  }, { refresh: ['inv', 'mill'], live: lv, on(d, v) { if (d === 'tab') { tab = v; refresh(); } else G.make(RECIPES.find(r => r.id === v)); } });
}

export function marketPanel() {
  open('Market', b => {
    b.innerHTML = `<p class="status">Your purse&nbsp; ${gold(Math.floor(S().gold))} <span class="muted">Prices move with supply and demand.</span></p><div class="list">${Object.keys(ITEMS).map(id => {
      const m = S().market[id], h = m.hist, up = h.length > 1 ? Math.sign(h.at(-1) - h.at(-2)) : 0;
      return `<div class="row trade">${icon(id)}<div class="grow"><b>${ITEMS[id].name} <em>x${G.qty(id)}</em></b><small>${KIND_NAME[ITEMS[id].kind]}, ${m.supply} in stock</small></div>
        <span class="price ${up > 0 ? 'up' : up < 0 ? 'down' : ''}">${spark(h)}${gold(m.p.toFixed(1))}</span>
        <span class="pair">${btn('buy', id, 'Buy', S().gold < m.p || m.supply < 1, 'main')}${btn('buy5', id, '5', S().gold < m.p * 5 || m.supply < 5)}</span>
        <span class="pair">${btn('sell', id, 'Sell', !G.qty(id))}${btn('sell5', id, '5', G.qty(id) < 5)}</span></div>`;
    }).join('')}</div>`;
  }, { cls: 'wide', refresh: ['market', 'gold'], on(d, id) { ({ buy: () => G.buy(id), buy5: () => G.buy(id, 5), sell: () => G.sell(id), sell5: () => G.sell(id, 5) })[d](); } });
}

export function bankPanel() {
  let msg = 'Savings earn 1% a day. Loans cost 2% a day.', amount = 50;
  open('Bank', b => {
    const k = S().bank;
    b.innerHTML = `<div class="cards"><div><small>Purse</small><b>${gold(S().gold.toFixed(1))}</b></div><div><small>Savings</small><b>${gold(k.sav.toFixed(1))}</b></div><div><small>Loan</small><b>${gold(k.debt.toFixed(1))}</b></div></div>
      <label class="amount">Amount <input id="amt" type="number" min="1" step="1" value="${amount}" inputmode="numeric"></label>
      <div class="grid4">${btn('deposit', '', 'Deposit', false, 'main')}${btn('withdraw', '', 'Withdraw')}${btn('borrow', '', 'Borrow')}${btn('repay', '', 'Repay')}</div>
      <p class="status" role="status">${msg}</p><div class="list small">${k.log.map(l => `<div class="log"><span>${l.date}</span><span class="grow">${l.what}</span><b>${l.amt > 0 ? '+' : ''}${l.amt.toFixed(1)}</b></div>`).join('') || '<p class="empty">No transactions yet.</p>'}</div>`;
  }, { on(d) { amount = Math.max(0, +$('#amt').value || 0); const had = S().gold; msg = G.bank(d, amount); if (S().gold !== had) G.emit('trade'); refresh(); } });
}

// ---------- journal: inventory, herbarium, quests, townsfolk, settings ----------
let settings = { high: true, music: 0.6, sfx: 0.8, mute: false };
try { settings = { ...settings, ...JSON.parse(localStorage.getItem('glb-settings') || '{}') }; } catch { /* storage disabled */ }
export const getSettings = () => settings;
export function setSetting(k, v) { settings[k] = v; try { localStorage.setItem('glb-settings', JSON.stringify(settings)); } catch { /* storage disabled */ } }
export function journal(tab = 'Inventory', hooks = journal.hooks) {
  let sel = null, filter = 'all';
  const views = {
    Inventory: () => {
      const ids = Object.keys(S().inv);
      return `<div class="tiles">${ids.map(id => `<div class="tile">${icon(id)}<b>${ITEMS[id].name}</b><small>${KIND_NAME[ITEMS[id].kind]}</small><em>x${S().inv[id]}</em></div>`).join('') || '<p class="empty">Your bag is empty.</p>'}</div>`;
    },
    Herbarium: () => {
      const all = Object.keys(ITEMS).filter(id => filter === 'all' || ITEMS[id].kind === filter);
      if (!all.includes(sel)) sel = all.find(id => S().seen.includes(id)) || all[0];
      const it = ITEMS[sel], known = S().seen.includes(sel), st = S().stats[sel] || { h: 0, b: 0, m: 0 }, r = RECIPES.find(x => x.out === sel), used = RECIPES.filter(x => x.in[sel]);
      const recipe = r && Object.entries(r.in).map(([k, n]) => `${n}x ${ITEMS[k].name}`).join(' + ');
      const line = (k, val) => val ? `<dt>${k}</dt><dd>${val}</dd>` : '';
      return `<nav class="chips">${[['all', 'All'], ['herb', 'Herbs'], ['grain', 'Grains'], ['product', 'Products'], ['dessert', 'Desserts']].map(([k, n]) => btn('filter', k, n, false, k === filter ? 'on' : '')).join('')}<span class="muted">${S().seen.length}/${Object.keys(ITEMS).length} discovered</span></nav>
        <div class="split"><div class="list">${all.map(id => `<button data-do="sel" data-v="${id}" class="entry ${id === sel ? 'on' : ''}">${S().seen.includes(id) ? icon(id) + ITEMS[id].name : '<i class="unknown">?</i>Undiscovered'}</button>`).join('')}</div>
        <article>${known ? `<h3>${icon(sel)}${it.name}</h3><dl>${line('Drink', it.drink)}${line('Taste', it.taste)}${line('Benefits', it.benefits)}${line("Who it's for", it.who)}${line('Growing', it.grow && `${it.season}, ${it.grow} s on the farm`)}${line('Brewing', it.brew && `${it.brew} s, ${it.price} gold in the shop`)}${line('Shop price', it.kind === 'dessert' && `${it.price} gold, served with a drink`)}${line('Market', `${G.price(sel).toFixed(1)} gold`)}${line('Recipe', recipe)}${line('Used in', used.map(u => ITEMS[u.out].name).join(', '))}</dl><p class="muted">In bag ${G.qty(sel)}${it.grow ? `, harvested ${st.h}` : ''}${it.brew ? `, brewed ${st.b}` : ''}${r ? `, produced ${st.m}` : ''}</p>`
      : `<h3>Undiscovered</h3><p>${KIND_NAME[it.kind]}. ${r ? `Made at the mill from ${recipe}.` : 'Buy it on the market or grow it on the farm.'}</p>`}</article></div>`;
    },
    Quests: () => `<div class="season"><b>${SEASONS[S().season]}, day ${S().day} of ${DAYS_PER_SEASON}</b><p>${G.season().note}</p><p>Seasonal specials (+20%): ${G.season().special.map(display).join(', ')}.</p><p>${G.festival() ? `Today is <b>${G.festival().name}</b>. ${G.festival().desc}` : `Festival on day ${DAYS_PER_SEASON}: <b>${G.season().festival.name}</b>.`}</p></div><div class="list">${QUESTS.map((q, i) => { const c = S().quest.i; return `<div class="q ${i < c ? 'done' : i === c ? 'now' : ''}"><b>${q.title}</b>${i === c ? `<em>${Math.min(S().quest.n, q.n)}/${q.n}</em><p>${q.desc}</p>` : i < c ? '<em>Done</em>' : '<em>Later</em>'}</div>`; }).join('')}</div>`,
    Townsfolk: () => `<div class="list">${Object.entries(TOWNSFOLK).map(([n, t]) => {
      const r = S().rel[n], loves = r?.loves || [], q = S().request?.npc === n ? S().request : null;
      return `<div class="row"><div class="grow"><b>${n}</b> <em>${t.job}</em><small>${t.about}</small>${loves.length ? `<small>Loves: ${loves.map(id => ITEMS[id].name).join(', ')}</small>` : ''}${q ? `<small class="ok">Wants ${q.n} ${ITEMS[q.id].name}</small>` : ''}${r?.gifted ? '<small>Got a gift from you today</small>' : ''}</div>${hearts(G.hearts(n))}</div>`;
    }).join('')}</div>`,
    Settings: () => `<div class="settings"><label class="amount">Cafe name <input id="set-name" maxlength="24" autocomplete="off" value="${esc(S().cafeName)}"> ${btn('rename', '', 'Rename')}</label><label class="switch"><input type="checkbox" id="set-q" ${settings.high ? 'checked' : ''}> High quality (shadows, sharp rendering)</label>
        <label class="slider">Music <input type="range" min="0" max="1" step="0.05" data-vol="music" value="${settings.music}"></label>
        <label class="slider">Sounds <input type="range" min="0" max="1" step="0.05" data-vol="sfx" value="${settings.sfx}"></label>
        <label class="switch"><input type="checkbox" id="set-m" ${settings.mute ? 'checked' : ''}> Mute everything (M)</label>
        <p class="muted">Move: WASD or arrows, Shift to run. Interact: E. Look around: click the view, then move the mouse; Esc frees the cursor. On a touch screen, drag. Zoom with the wheel. Build: B. Journal: J.</p>
        <p class="muted">The game saves by itself in this browser, every 20 seconds and when you leave.</p>
        <p class="muted">Music in the cafe: “Monkeys Spinning Monkeys” by Kevin MacLeod (<a href="https://incompetech.com" target="_blank" rel="noopener">incompetech.com</a>), licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Footsteps: Sadiquecat (CC0).</p>
        <div class="btns">${btn('save', '', 'Save now', false, 'main')}${btn('title', '', 'Save and return to title')}</div></div>`,
  };
  open('Journal', b => {
    b.innerHTML = `<nav class="tabs">${Object.keys(views).map(t => btn('tab', t, t, false, t === tab ? 'on' : '')).join('')}</nav><section class="view">${views[tab]()}</section>`;
    const q = b.querySelector('#set-q');
    if (!q) return;
    q.onchange = () => { setSetting('high', q.checked); hooks.quality(settings.high); };
    b.querySelectorAll('[data-vol]').forEach(r => { r.oninput = () => { setSetting(r.dataset.vol, +r.value); hooks.volume(); }; r.onchange = () => hooks.sample(r.dataset.vol); });
    const m = b.querySelector('#set-m');
    m.onchange = () => { setSetting('mute', m.checked); hooks.volume(); };
  }, { cls: 'wide', pause: true, refresh: ['inv', 'quest'], on(d, x) {
    if (d === 'tab') tab = x; else if (d === 'filter') filter = x; else if (d === 'sel') sel = x;
    else if (d === 'save') toast(G.save() ? 'Game saved' : 'Saving is blocked in this browser');
    else if (d === 'rename') { const v = $('#set-name').value.trim(); if (v && v !== S().cafeName) { S().cafeName = v; hooks.rename(); toast(`The sign now reads ${v}`); } }
    else if (d === 'title') { G.save(); location.reload(); return; }
    refresh();
  } });
}

// ---------- end of day ----------
export function summaryPanel(r) {
  const friends = Object.entries(r.rel).filter(([, d]) => d);
  const line = (label, v) => `<div class="log"><span class="grow">${label}</span><b>${v}</b></div>`;
  const fest = G.festival(), q = S().request, nextFest = S().day === DAYS_PER_SEASON - 1 && G.season().festival;
  const ahead = [
    fest && `Today is <b>${fest.name}</b>. ${fest.desc}`,
    nextFest && `Tomorrow is <b>${nextFest.name}</b>. Stock up on ${display(nextFest.drink)} and desserts.`,
    S().day === 1 && `${SEASONS[S().season]} has begun. ${G.season().note}`,
    q && `<b>${q.npc}</b> would like ${q.n} ${ITEMS[q.id].name}.`,
  ].filter(Boolean);
  open(`${r.date} is over`, b => {
    b.innerHTML = `<div class="cards"><div><small>Earned today</small><b>${r.net >= 0 ? '+' : ''}${gold(r.net)}</b></div><div><small>Guests served</small><b>${r.served}</b></div><div><small>Tips</small><b>${gold(r.tips)}</b></div></div>
      <div class="list small">${line('Cafe sales with tips', gold(r.sales))}${line('Guests who gave up waiting', r.left)}${line('Teas brewed', r.brewed)}${line('Harvests', r.harvested)}${line('Mill batches', r.made)}
      ${r.quests.map(t => line(`Quest complete: ${esc(t)}`, '✓')).join('')}
      ${friends.map(([n, d]) => line(d > 0 ? `You and ${n} grew closer` : `${n} felt let down`, d > 0 ? '▲' : '▼')).join('')}</div>
      ${ahead.length ? `<div class="season">${ahead.map(t => `<p>${t}</p>`).join('')}</div>` : ''}
      <div class="btns">${btn('go', '', 'Continue', false, 'main')}</div>`;
    b.querySelector('.main').focus({ preventScroll: true });
  }, { pause: true, on: close });
}

/** The Town Hall board: what is going on in town. */
export function noticeBoard() {
  const s = S(), q = G.quest(), r = s.request, fest = G.season().festival, left = DAYS_PER_SEASON - s.day;
  const notes = [
    `<b>${SEASONS[s.season]}, day ${s.day}.</b> ${G.season().note}`,
    G.festival() ? `<b>Today: ${fest.name}!</b> ${fest.desc}` : `<b>${fest.name}</b> in ${left} day${left > 1 ? 's' : ''}. ${fest.desc}`,
    `<b>This season's specials:</b> ${G.season().special.map(display).join(', ')}.`,
    r ? `<b>Wanted:</b> ${r.npc} is looking for ${r.n} ${ITEMS[r.id].name}. Reward ${r.gold} gold.` : '<b>Wanted:</b> nobody needs anything today. Check again tomorrow.',
    q ? `<b>Town task:</b> ${q.title}. ${q.desc}` : '<b>Town task:</b> the council has nothing left to ask of you. Thank you!',
    `<b>Cafe of the valley:</b> ${esc(s.cafeName)}, with ${s.served} guests served so far.`,
  ];
  open('Notice board', b => { b.innerHTML = `<div class="list">${notes.map(n => `<p class="note">${n}</p>`).join('')}</div>`; }, { pause: true });
}

// ---------- dialogue ----------
export function talk(npc, data, onClose) {
  const box = $('#dialogue'), text = box.querySelector('.text'), opts = box.querySelector('.opts');
  let full = '', n = 0, timer = null, after = null;
  const finish = () => { clearInterval(timer); timer = null; text.textContent = full; const f = after; after = null; f?.(); };
  const say = (line, then) => {
    opts.innerHTML = ''; full = line; n = 0; after = then;
    box.querySelector('.who').innerHTML = `<b>${npc}</b><span>${TOWNSFOLK[npc].job}</span>`;
    clearInterval(timer);
    timer = setInterval(() => { n += 2; text.textContent = full.slice(0, n); if (n >= full.length) finish(); }, 28);
  };
  const end = () => { clearInterval(timer); box.hidden = true; box.onclick = null; talk.end = talk.skip = null; G.rel(npc).talks++; onClose(); };
  const choices = list => {
    for (const [label, fn] of list) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = e => { e.stopPropagation(); fn(); };
      opts.append(b);
    }
    opts.firstChild.focus({ preventScroll: true });
  };
  // The greeting for the current mood: requests and gifts are offered there, and "back" returns there
  const hubEntry = data.girisler.find(g => g.dugum.startsWith('selam_') && G.condition(g.kosul, npc));
  const hub = hubEntry && G.node(data, hubEntry.dugum);
  const back = () => hub ? [['Let\'s talk about something else.', () => show(hub)], ['Goodbye.', end]] : [['Goodbye.', end]];
  // Things the player can always bring up first: a request they can fill, and a gift once a day
  const extras = () => {
    const out = [], q = S().request;
    if (q?.npc === npc && G.qty(q.id) >= q.n) out.push([`Here are the ${q.n} ${ITEMS[q.id].name} you asked for.`, () => {
      G.fulfil(); G.emit('line', npc);
      say(`${q.n} ${ITEMS[q.id].name}! You really came through. Here, ${q.gold} gold, as promised. Thank you!`, () => choices(back()));
    }]);
    if (!G.rel(npc).gifted && G.giftable().length) out.push(['I brought you something.', () => {
      say('Oh? What is it?', () => choices([...G.giftable().slice(0, 8).map(id => [`${ITEMS[id].name} (x${G.qty(id)})`, () => {
        const r = G.gift(npc, id);
        G.emit('line', npc);
        say(r ? r.line : 'Maybe another time.', () => choices(back()));
      }]), ['Never mind.', () => hub ? show(hub) : end()]]));
    }]);
    return out;
  };
  const show = nd => { G.emit('line', npc); return say(G.lineOf(nd, npc, data), () => {
    const list = (nd.secenekler || []).filter(o => o.metin && G.condition(o.kosul, npc))
      .map(o => [G.fillText(o.metin, npc, data), () => { G.choose(o, npc); const next = o.hedef && G.node(data, o.hedef); if (next) show(next); else end(); }]);
    if (nd === hub) list.unshift(...extras());
    if (!list.length) list.push(['Goodbye.', end]);
    choices(list);
  }); };
  box.hidden = false;
  box.onclick = () => { if (timer) finish(); };
  talk.end = end; talk.skip = () => { if (timer) { finish(); return true; } return false; };
  G.startTalk(npc);
  const root = G.pickEntry(data, npc);
  if (root) show(root); else say('Good to see you.', () => choices([...extras(), ['Goodbye.', end]]));
}
export const talking = () => !$('#dialogue').hidden;

// ---------- build bar ----------
let thumbs = null, cat = 'Essentials';
export function buildBar() {
  const el = $('#build');
  el.hidden = !C.build.active;
  document.body.classList.toggle('building', C.build.active);
  if (!C.build.active) return;
  thumbs ||= C.thumbnails();
  const cats = [...new Set(Object.values(FURNITURE).map(f => f.cat)), 'Room'], next = ROOMS[S().cafe.lvl + 1], c = S().cafe;
  const swatch = (arr, k, cur) => arr.map((col, i) => `<button class="sw ${i === cur ? 'on' : ''}" style="--c:${col}" data-b="${k}" data-v="${i}" aria-label="${k} colour ${i + 1}"></button>`).join('');
  const body = cat === 'Room'
    ? `<div class="roomopts"><div><small>Floor</small>${swatch(FLOORS, 'floor', c.floor)}</div><div><small>Walls</small>${swatch(WALLS, 'wall', c.wall)}</div><div><small>Size ${ROOMS[c.lvl].w} x ${ROOMS[c.lvl].d}</small>${next ? `<button class="main" data-b="expand" ${S().gold < next.cost ? 'disabled' : ''}>Expand to ${next.w} x ${next.d} ${gold(next.cost)}</button>` : '<span>Largest size reached</span>'}</div></div>`
    : Object.entries(FURNITURE).filter(([, f]) => f.cat === cat).map(([id, f]) => { const p = G.costOf(id); return `<button class="card ${C.build.id === id && !C.build.moving ? 'on' : ''}" data-b="pick" data-v="${id}"><img src="${thumbs[id]}" alt="" width="72" height="72"><b>${f.name}</b><small>${p ? gold(p) : `Free (${f.free - G.count(id)} left)`}</small></button>`; }).join('');
  const sc = el.querySelector('.cards2')?.scrollLeft || 0;
  el.innerHTML = `<div class="needs">${G.needs().map(([n, a, b]) => `<span class="${a >= b ? 'ok' : ''}">${n} ${Math.min(a, b)}/${b}</span>`).join('')}<span class="cozy">Cozy +${G.cozy()}% tips</span></div>
    <nav class="chips">${cats.map(k => `<button data-b="cat" data-v="${k}" class="${k === cat ? 'on' : ''}">${k}</button>`).join('')}<span class="grow"></span>
    ${C.build.id ? `<button data-b="rot">Rotate <kbd>R</kbd></button><button data-b="ok" class="main">Place</button>${C.build.moving ? '<button data-b="sell">Remove</button>' : ''}<button data-b="cancel">Cancel</button>` : '<span class="muted">Pick a piece, or tap one in the room to move it.</span>'}
    <button data-b="done" class="done">Done</button></nav><div class="cards2">${body}</div>`;
  el.querySelector('.cards2').scrollLeft = sc;
}
$('#build').addEventListener('click', e => {
  const b = e.target.closest('[data-b]');
  if (!b) return;
  const { b: d, v: x } = b.dataset, c = S().cafe;
  if (d === 'cat') cat = x;
  else if (d === 'pick') { C.cancelMove(); C.build.r = 0; C.select(x); }
  else if (d === 'rot') C.rotateGhost();
  else if (d === 'ok') C.confirmPlace();
  else if (d === 'sell') C.sellMoving();
  else if (d === 'cancel') { C.cancelMove(); C.select(null); }
  else if (d === 'floor' || d === 'wall') { C.cancelMove(); c[d] = +x; C.rebuild(); }
  else if (d === 'expand') { C.cancelMove(); if (G.expand()) { C.stopBuild(); C.startBuild(); } }
  else if (d === 'done') buildBar.done();
  buildBar();
});
C.build.changed = () => buildBar();
G.on('gold', () => { if (C.build.active) buildBar(); });

// ---------- minimap ----------
const map = $('#map');
export function drawMap(player, yaw, folk, places, room) {
  const c = map.getContext('2d'), W = map.width, k = W / 60;
  c.setTransform(1, 0, 0, 1, 0, 0);
  if (room) { // indoors there is no map, only where you are
    c.fillStyle = '#5a4336'; c.fillRect(0, 0, W, W);
    c.fillStyle = '#fff6ea'; c.font = '600 22px Sora, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const words = room.split(' '), lines = words.length > 2 ? [words.slice(0, -1).join(' '), words.at(-1)] : words.length === 2 ? words : [room];
    lines.forEach((l, i) => c.fillText(l, W / 2, W / 2 + (i - (lines.length - 1) / 2) * 28, W - 30));
    return;
  }
  c.fillStyle = '#a9bf80'; c.fillRect(0, 0, W, W);
  c.translate(W / 2, W / 2); c.rotate(yaw); c.scale(k, k); c.translate(-player.x, -player.z);
  c.strokeStyle = '#e3d2b0'; c.lineWidth = 2.6; c.lineCap = c.lineJoin = 'round';
  for (const p of PATHS) { c.beginPath(); p.forEach(q => c.lineTo(...q)); c.stroke(); }
  c.fillStyle = '#e3d2b0'; c.beginPath(); c.arc(0, 0, 8.5, 0, 7); c.arc(...SQUARE2, 6.5, 0, 7); c.fill();
  c.fillStyle = '#b89a78'; for (const d of DOORS) c.fillRect(d.x0, d.z0, d.x1 - d.x0, d.z1 - d.z0);
  c.fillStyle = '#8a5f3f'; c.fillRect(-23, 11.5, 10, 7);
  c.fillStyle = '#7fb9d6'; c.beginPath(); c.arc(10.6, 22.6, 4, 0, 7); c.fill();
  const R = ROOMS[S().cafe.lvl];
  c.fillStyle = '#6b4c93'; c.fillRect(-R.w / 2, C.FRONT - R.d, R.w, R.d);
  c.fillStyle = '#fff'; for (const f of Object.values(folk)) { if (f.indoor) continue; c.beginPath(); c.arc(f.a.pos.x, f.a.pos.z, 0.9, 0, 7); c.fill(); }
  c.font = '600 5px Sora, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const [t, x, z] of [...Object.values(places).filter(p => p.name).map(p => [p.name[0], p.x, p.z]), ['F', -18, 15]]) {
    c.save(); c.translate(x, z); c.rotate(-yaw); c.fillStyle = '#fff6ea'; c.beginPath(); c.arc(0, 0, 3.2, 0, 7); c.fill(); c.fillStyle = '#4a3466'; c.fillText(t, 0, 0.4); c.restore();
  }
  c.setTransform(1, 0, 0, 1, W / 2, W / 2);
  c.rotate(yaw - player.heading + Math.PI);
  c.fillStyle = '#d9572f'; c.strokeStyle = '#fff'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 4); c.lineTo(-6, 7); c.closePath(); c.fill(); c.stroke();
}
