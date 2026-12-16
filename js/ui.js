// Gear, garage, collection, market, dealers and the character creator.
import * as Cd from './cards.js';
import { artPic, carPic, show, hide, focus } from './preview.js';
import { makePed, restylePed, makeVehicle, VEH, posePed } from './models.js';
import { G, OWN_HULL, recalc, keepCar, cantKeep, driveOut, dropOwn, buyAt } from './game.js';
import { W } from './world.js';
import { play } from './audio.js';
const { CARDS, KINDS, RARITY, RARITIES, STATS, SLOTS, CHASSIS, NPCS, LOOKS } = Cd, $ = id => document.getElementById(id);
const el = (t, c, x, p) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined && x !== null) e.textContent = x; p?.append(e); return e; };
const btn = (c, x, fn, p, off) => { const b = el('button', c, x, p); b.type = 'button'; b.disabled = !!off; b.onclick = fn; return b; };
const money = n => '$'+Math.round(n).toLocaleString(), root = $('cards'), bodyEl = $('cbody'), sheet = $('sheet');
const UI = { tab: 'gear', place: null, slot: null, car: 0, part: null, filter: 'all', kind: '', dex: 'cards', open: false, onClose: null };
const fmt = (s, v) => (v > 0 ? '+' : '')+(STATS[s].unit ? v.toFixed(1)+STATS[s].unit : +(v*100).toFixed(Math.abs(v) < .0995 ? 1 : 0)+'%'); // small gains need the decimal, or a level looks like it did nothing

export function openUI(tab, place, onClose) { UI.tab = tab || UI.tab; UI.place = place || null; UI.open = true; UI.onClose = onClose || null; UI.slot = UI.part = null; if (UI.tab === 'dealer' && !place) UI.tab = 'gear'; root.hidden = false; render(); root.querySelector('[data-tab].on')?.focus(); }
export function closeUI() { if (!UI.open) return; if (!sheet.hidden) return closeSheet(); UI.open = false; hide(); root.hidden = true; Cd.flush(); UI.onClose?.(); }
export const uiOpen = () => UI.open;
document.querySelectorAll('#ctabs [data-tab]').forEach(b => b.onclick = () => { UI.tab = b.dataset.tab; UI.slot = UI.part = null; closeSheet(); render(); }); $('cclose').onclick = () => { closeSheet(); closeUI(); };

/* ---------------------------------------------------------------- tiles */
function tile(id, o = {}) {
  const c = CARDS[id], st = Cd.S.cards[id], known = st || o.known, n = st ? Cd.need(id) : null, t = el('button', 'tile'+(known ? '' : ' unk')+(o.sel ? ' sel' : '')+(st && Cd.hasCopies(id) ? ' ready' : '')); t.type = 'button'; t.style.setProperty('--rc', RARITY[c.rarity].col); t.dataset.id = id;
  const a = el('span', 'art', null, t), im = el('img', '', null, a); im.alt = ''; im.src = artPic(c.art); if (st) el('span', 'lv', 'Level '+st.lv, a); if (st && !Cd.S.seen.includes(id)) el('span', 'new', 'New', a); if (o.tag) el('span', 'tag', o.tag, a);
  el('span', 'nm', known ? c.name : '???', t); if (o.no) el('span', 'no', 'No. '+String(c.no).padStart(3, '0'), t);
  if (o.deltas) { const d = el('span', 'dl', null, t); for (const [s, v] of o.deltas) el('i', v > 0 ? 'up' : 'dn', fmt(s, v)+' '+STATS[s].name, d); if (!o.deltas.length) el('i', '', 'No change', d); }
  else if (st) { const b = el('span', 'bar', null, t), f = el('i', '', null, b); f.style.width = n ? Math.min(100, st.n/n.copies*100)+'%' : '100%'; el('b', '', n ? `${st.n}/${n.copies}` : 'Top level', b); }
  t.setAttribute('aria-label', known ? `${c.name}, ${RARITY[c.rarity].name} ${KINDS[c.kind].name}${st ? ', level '+st.lv : ''}` : 'Undiscovered card number '+c.no); return t;
}
function stats(list, p) { const g = el('div', 'stats', null, p); for (const [s, v, max] of list) { if (Math.abs(v) < .004) continue; const d = el('div', v < 0 ? 'neg' : '', null, g); el('span', '', STATS[s].name, d); el('b', '', fmt(s, v), d); const b = el('i', '', null, d); el('u', '', null, b).style.width = Math.min(100, Math.abs(v)/max*100)+'%'; } if (!g.childElementCount) el('p', 'hint', 'No bonuses yet.', g); return g; }
const mark = id => { if (Cd.S.cards[id] && !Cd.S.seen.includes(id)) { Cd.S.seen.push(id); Cd.save(); } };
const deltas = (a, b) => Object.keys(STATS).map(s => [s, b[s]-a[s]]).filter(([, v]) => Math.abs(v) >= .005).sort((x, y) => Math.abs(y[1])/STATS[y[0]].max-Math.abs(x[1])/STATS[x[0]].max).slice(0, 3);

/* ---------------------------------------------------------------- sheet */
const behind = off => { bodyEl.inert = root.querySelector('header').inert = off; }; let opener = null;
function closeSheet() { if (sheet.hidden) return; sheet.hidden = true; behind(false); UI.keep = true; render(); opener && refocus(opener); opener = null; }
function openSheet(id) {
  const c = CARDS[id], st = Cd.S.cards[id], r = RARITY[c.rarity], car = KINDS[c.kind].car; mark(id); if (sheet.hidden) opener = focused(); sheet.hidden = false; behind(true); sheet.replaceChildren(); const x = el('div', 'sh', null, sheet); x.style.setProperty('--rc', r.col); sheet.onclick = e => { if (e.target === sheet) closeSheet(); };
  const im = el('img', st ? '' : 'sil', null, x); im.alt = ''; im.src = artPic(c.art); const t = el('div', 'txt', null, x); el('h3', '', st ? c.name : 'Not discovered', t); el('p', 'sub', `${r.name} ${KINDS[c.kind].name.toLowerCase()}${st ? ', level '+st.lv : ''}`, t);
  if (!st) { const who = Object.values(NPCS).filter(n => n.tilt.includes(c.kind)).map(n => n.name); el('p', '', `Where to look: jobs for ${who.join(' or ') || 'anyone in town'}.${c.gun && c.rarity === 'common' ? ' Armed people on the street drop it too.' : ''}`, t); }
  else {
    el('p', 'blurb', c.blurb, t); const n = Cd.need(id), now = Cd.cardFx(id), next = n ? Cd.cardFx(id, st.lv+1) : null, g = el('div', 'fx', null, t); for (const s in now) { const d = el('div', '', null, g); el('span', '', STATS[s].name, d); el('b', now[s] < 0 ? 'neg' : '', fmt(s, now[s]), d); if (next && next[s] !== now[s]) el('em', '', fmt(s, next[s]), d); }
    const a = el('div', 'acts', null, t);
    if (n) { const b = btn('go', `Level up  ${money(n.cash)}`, () => { if (Cd.levelUp(id)) { play('win'); openSheet(id); head(); } }, a, !Cd.canLevel(id)); b.id = 'levelup'; el('p', 'hint', st.n < n.copies ? `${st.n} of ${n.copies} copies. Find ${n.copies-st.n} more to level up.` : Cd.S.cash < n.cash ? `You have the copies. You need ${money(n.cash-Cd.S.cash)} more.` : `Uses ${n.copies} copies.`, t); } else el('p', 'hint', 'Top level. Spare copies can go on the market.', t);
    if (!car) { const on = Cd.S.fit[c.kind] === id; btn('', on ? 'Take off' : 'Wear', () => { on ? Cd.takeOff(c.kind) : Cd.wear(id); play('door'); closeSheet(); }, a); } else { const at = Cd.carOf(id); el('p', 'hint', at ? `Fitted to your ${CHASSIS[at.type].name}.` : 'Fit it to a car in the Garage tab.', t); }
  }
  btn('x', 'Close', closeSheet, t).focus({ preventScroll: true });
}

/* -------------------------------------------------------------- screens */
function head() { $('ccash').textContent = money(Cd.S.cash); const n = Cd.IDS.filter(Cd.canLevel).length; document.querySelectorAll('#ctabs [data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab === UI.tab); b.setAttribute('aria-selected', b.dataset.tab === UI.tab); }); $('cready').textContent = n || ''; const d = document.querySelector('#ctabs [data-tab=dealer]'); d.hidden = !['lot', 'showroom'].includes(UI.place); d.textContent = UI.place === 'lot' ? 'Car lot' : 'Showroom'; document.querySelector('#ctabs .on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }
// The screens are rebuilt after every choice. Keep the keyboard where it was: on the same thing, or the nearest one like it.
const items = () => [...bodyEl.querySelectorAll('button, select')], name = e => JSON.stringify([e.tagName, { ...e.dataset }, e.dataset.id || e.dataset.slot || e.dataset.part ? '' : e.textContent]);
function focused() { const e = document.activeElement; return bodyEl.contains(e) ? { n: name(e), i: items().indexOf(e) } : null; }
function refocus(f) { const l = items(), same = l.map((e, i) => [e, i]).filter(([e]) => name(e) === f.n).sort((a, b) => Math.abs(a[1]-f.i)-Math.abs(b[1]-f.i))[0]; (same?.[0] || l[Math.min(f.i, l.length-1)])?.focus({ preventScroll: true }); }
function render() { if (!UI.open) return; const had = focused(), y = UI.keep ? bodyEl.scrollTop : 0; hide(); head(); bodyEl.replaceChildren(); bodyEl.className = 't-'+UI.tab; ({ gear, garage, dex, market, dealer })[UI.tab](bodyEl); bodyEl.scrollTop = y; UI.keep = false; if (had) refocus(had); }
const again = () => { UI.keep = true; render(); };
const wearing = () => ({ head: Cd.S.fit.head && CARDS[Cd.S.fit.head].art, coat: Cd.S.fit.coat && CARDS[Cd.S.fit.coat].art });
function figure(look, cards) { const p = restylePed(makePed('player'), look, cards); posePed(p, .5, .12, 0); p.root.userData.free = () => { for (const k in p.own) p.own[k].dispose(); }; return p.root; }

function gear(b) {
  const top = el('div', 'doll', null, b), L = el('div', 'col', null, top), mid = el('div', 'hero', null, top), Rr = el('div', 'col', null, top), side = el('div', 'side', null, top);
  SLOTS.forEach((k, i) => { const id = Cd.S.fit[k], s = el('button', 'slot'+(UI.slot === k ? ' on' : '')+(id ? '' : ' empty'), null, i < 4 ? L : Rr); s.type = 'button'; s.dataset.slot = k; el('span', 'k', KINDS[k].name, s); if (id) { s.style.setProperty('--rc', RARITY[CARDS[id].rarity].col); const im = el('img', '', null, s); im.alt = ''; im.src = artPic(CARDS[id].art); el('span', 'n', CARDS[id].name, s); el('span', 'l', 'Level '+Cd.S.cards[id].lv, s); } else el('span', 'n', 'Empty', s); s.onclick = () => { UI.slot = UI.slot === k ? null : k; again(); }; });
  const look = Cd.cleanLook(Cd.S.look); el('div', 'who', look.name, mid); show(mid, figure(look, wearing()), 4.6, .95);
  if (!UI.slot) { el('h3', '', 'Your bonuses', side); const s = Cd.sum(SLOTS.map(k => Cd.S.fit[k])); stats(Object.keys(STATS).filter(k => !STATS[k].car).map(k => [k, s[k], STATS[k].max]), side); el('p', 'hint', 'Choose a slot to change what you wear. Gun bonuses count for the gun in your hand.', side); return; }
  const k = UI.slot, cur = Cd.S.fit[k], now = Cd.sum(SLOTS.map(q => Cd.S.fit[q])); const hd = el('div', 'ph', null, side); el('h3', '', KINDS[k].name, hd); if (cur) { btn('', 'Details', () => openSheet(cur), hd); btn('', 'Take off', () => { Cd.takeOff(k); again(); }, hd); }
  const g = el('div', 'grid', null, side), own = Cd.IDS.filter(id => Cd.S.cards[id] && CARDS[id].kind === k); for (const id of own) { const t = tile(id, { tag: id === cur ? 'Worn' : '', sel: id === cur, deltas: id === cur ? null : deltas(now, Cd.sum(SLOTS.map(q => q === k ? id : Cd.S.fit[q]))) }); t.onclick = () => { if (id === cur) return openSheet(id); mark(id); Cd.wear(id); play('door'); again(); }; g.append(t); } if (!own.length) el('p', 'hint', 'You have no cards for this slot yet. Jobs pay in cards.', side);
}

const CAR_STATS = [['top', 'Top speed', 55], ['acc', 'Acceleration', 30], ['grip', 'Grip', 10], ['hp', 'Bodywork', 320]];
function carStats(type, parts, p) { const v = { ...VEH[type] }; v.hp *= OWN_HULL; const t = parts ? Cd.sum(parts) : {}, mul = { top: t.top, acc: t.acc, grip: t.grip, hp: t.hull }, g = el('div', 'stats', null, p); for (const [k, nm, max] of CAR_STATS) { const add = v[k]*(mul[k] || 0), d = el('div', '', null, g); el('span', '', nm, d); el('b', '', Math.round((v[k]+add)*(k === 'top' ? 3.6 : k === 'grip' ? 10 : k === 'acc' ? 3 : 1))+(k === 'top' ? ' km/h' : ''), d); const b = el('i', '', null, d); el('u', '', null, b).style.width = Math.min(100, (v[k]+Math.min(0, add))/max*100)+'%'; if (add > 0) el('u', 'add', null, b).style.width = Math.min(100-v[k]/max*100, add/max*100)+'%'; } if (parts) { const ex = ['ice', 'ram', 'nitro', 'mend', 'luck'].filter(s => t[s] > .004).map(s => [s, t[s], STATS[s].max]); if (ex.length) stats(ex, p); } }
function garage(b) {
  const at = UI.place === 'garage', here = at && G.me.car;
  if (here && !here.own) { const why = cantKeep(), n = el('div', 'banner', null, b); if (CHASSIS[here.type]) { const im = el('img', '', null, n); im.alt = ''; im.src = carPic(here.type, here.color); } const t = el('div', '', null, n); el('b', '', here.s.name, t); el('span', '', why || 'Keep it? We will lose the paperwork for you.', t); const k = btn('go', CHASSIS[here.type] ? 'Keep it  '+money(Cd.feeFor(here.type)) : 'Keep it', () => { if (keepCar()) { play('win'); UI.car = Cd.S.cars.length-1; render(); } }, n, !!why); k.id = 'keepcar'; }
  if (!Cd.S.cars.length) { const e = el('div', 'none', null, b); el('h3', '', 'Your garage is empty', e); el('p', '', 'Buy a car from a car lot or showroom, or take one off the street and drive it into any garage (the green G on your map).', e); return; }
  UI.car = Math.min(UI.car, Cd.S.cars.length-1); const rec = Cd.S.cars[UI.car], ch = CHASSIS[rec.type], wrap = el('div', 'gar', null, b), list = el('div', 'cars', null, wrap), mid = el('div', 'mid', null, wrap), side = el('div', 'side', null, wrap);
  Cd.S.cars.forEach((c, i) => { const t = btn('cartile'+(i === UI.car ? ' on' : ''), '', () => { UI.car = i; UI.part = null; again(); }, list), im = el('img', '', null, t); im.alt = ''; im.src = carPic(c.type, c.color); el('span', '', CHASSIS[c.type].name, t); if (G.own?.own === c) el('em', '', 'Out now', t); }); el('p', 'hint', `${Cd.S.cars.length} of ${Cd.GARAGE_MAX} spaces`, list);
  const v = el('div', 'hero car', null, mid); show(v, makeVehicle(rec.type, rec.color).root, 13.5, .8); el('h3', '', ch.name, mid); el('p', 'blurb', ch.blurb, mid);
  const a = el('div', 'acts', null, mid), out = G.own?.own === rec; if (at) btn('go', out ? 'Already out' : 'Drive it', () => { if (driveOut(rec)) { closeSheet(); closeUI(); } }, a, out || G.level > 0), G.level > 0 && !out && el('p', 'hint', 'Lose the heat first.', a); else el('p', 'hint', 'Visit a garage to drive this one out.', a);
  btn('', 'Sell  '+money(Cd.resale(rec)), e => { const k = e.currentTarget; if (!k.dataset.sure) { k.dataset.sure = 1; k.textContent = 'Sure? Sell it'; setTimeout(() => { if (!k.isConnected) return; delete k.dataset.sure; k.textContent = 'Sell  '+money(Cd.resale(rec)); }, 5000); return; } dropOwn(rec); Cd.S.cash += Cd.resale(rec); Cd.loseCar(rec.id); play('cash'); render(); }, a);
  const row = el('div', 'parts', null, side); ch.slots.forEach((k, i) => { const id = rec.parts[i], s = el('button', 'slot'+(UI.part === i ? ' on' : '')+(id ? '' : ' empty'), null, row); s.type = 'button'; s.dataset.part = k; el('span', 'k', KINDS[k].name, s); if (id) { s.style.setProperty('--rc', RARITY[CARDS[id].rarity].col); const im = el('img', '', null, s); im.alt = ''; im.src = artPic(CARDS[id].art); el('span', 'n', CARDS[id].name, s); el('span', 'l', 'Level '+Cd.S.cards[id].lv, s); } else el('span', 'n', 'Empty', s); s.onclick = () => { UI.part = UI.part === i ? null : i; again(); }; });
  if (UI.part === null || UI.part >= ch.slots.length) { carStats(rec.type, rec.parts, side); el('p', 'hint', 'Cards are yours, not the car\'s. Move them between cars any time. If a car is wrecked, its cards come back to you.', side); return; }
  const i = UI.part, k = ch.slots[i], cur = rec.parts[i], now = Cd.sum(rec.parts), lock = G.level > 0 && G.state !== 'menu'; const hd = el('div', 'ph', null, side); el('h3', '', KINDS[k].name, hd); if (cur) { btn('', 'Details', () => openSheet(cur), hd); btn('', 'Remove', () => { Cd.fitPart(rec, i, null); again(); }, hd, lock); } if (lock) el('p', 'hint', 'Lose the heat before working on your car.', side);
  const g = el('div', 'grid', null, side), own = Cd.IDS.filter(id => Cd.S.cards[id] && CARDS[id].kind === k); for (const id of own) { const in_ = Cd.carOf(id), then = rec.parts.map(q => q === id ? null : q); then[i] = id; const t = tile(id, { sel: id === cur, tag: id === cur ? 'Fitted' : in_ ? 'In '+(in_ === rec ? 'this car' : CHASSIS[in_.type].name) : '', deltas: id === cur ? null : deltas(now, Cd.sum(then)) }); t.disabled = lock && id !== cur; t.onclick = () => { if (id === cur) return openSheet(id); mark(id); Cd.fitPart(rec, i, id); play('crash', .3); again(); }; g.append(t); } if (!own.length) el('p', 'hint', `No ${KINDS[k].name.toLowerCase()} cards yet. ${Object.values(NPCS).filter(n => n.tilt.includes(k)).map(n => n.name).join(' and ')} deal in these.`, side);
}

function dex(b) {
  const bar = el('div', 'dexbar', null, b), seg = el('div', 'seg', null, bar); for (const [k, n] of [['cards', 'Cards'], ['cars', 'Cars']]) btn(UI.dex === k ? 'on' : '', n, () => { UI.dex = k; render(); }, seg);
  const total = UI.dex === 'cards' ? Cd.IDS.length : Object.keys(CHASSIS).length, have = UI.dex === 'cards' ? Object.keys(Cd.S.cards).length : Cd.S.driven.length, pr = el('div', 'found', null, bar); el('b', '', `${have} of ${total} discovered`, pr); el('u', '', null, el('i', '', null, pr)).style.width = have/total*100+'%';
  if (UI.dex === 'cars') { const g = el('div', 'grid big', null, b); Object.keys(CHASSIS).forEach((id, i) => { const c = CHASSIS[id], ok = Cd.S.driven.includes(id), t = el('div', 'tile'+(ok ? '' : ' unk'), null, g); t.style.setProperty('--rc', c.where === 'lot' ? '#a9b7c0' : '#ffb02e'); const im = el('img', '', null, el('span', 'art', null, t)); im.alt = ''; im.src = carPic(id, '#c9d3d9'); el('span', 'nm', ok ? c.name : '???', t); el('span', 'no', 'No. '+String(i+1).padStart(3, '0'), t); el('span', 'bl', ok ? c.blurb : 'Drive one to discover it.', t); }); return; }
  const ready = Cd.IDS.filter(Cd.canLevel); const f = el('div', 'filt', null, b); for (const [k, n] of [['all', 'All'], ['found', 'Found'], ['missing', 'Missing'], ['ready', 'Ready']]) btn(UI.filter === k ? 'on' : '', n, () => { UI.filter = k; again(); }, f);
  const s = el('select', '', null, f); s.setAttribute('aria-label', 'Kind of card'); for (const [v, n] of [['', 'Every kind'], ...Object.entries(KINDS).map(([k, x]) => [k, x.name])]) { const o = el('option', '', n, s); o.value = v; } s.value = UI.kind; s.onchange = () => { UI.kind = s.value; again(); };
  if (ready.length) btn('go', `Level up all (${ready.length})`, () => { let n = 0; for (let q; (q = Cd.IDS.filter(Cd.canLevel).sort((a, c) => Cd.need(a).cash-Cd.need(c).cash)[0]);) { Cd.levelUp(q); n++; } if (n) play('win'); again(); }, f);
  const g = el('div', 'grid', null, b), list = Cd.IDS.filter(id => (!UI.kind || CARDS[id].kind === UI.kind) && ({ all: 1, found: Cd.S.cards[id], missing: !Cd.S.cards[id], ready: Cd.hasCopies(id) })[UI.filter]); for (const id of list) { const t = tile(id, { no: true }); t.onclick = () => openSheet(id); g.append(t); } if (!list.length) el('p', 'hint', 'Nothing matches.', b);
}

function market(b) {
  el('p', 'note', 'Preview: these traders are simulated. Trading with real players comes later. Stock changes after every job.', b);
  el('h3', '', 'For sale', b); const g = el('div', 'grid', null, b); Cd.S.market.list.forEach((l, i) => { const w = el('div', 'deal', null, g), t = tile(l.id, { known: true, tag: l.qty > 1 ? '×'+l.qty : '' }); t.onclick = () => Cd.S.cards[l.id] && openSheet(l.id); w.append(t); el('span', 'by', l.who, w); btn('go', l.qty ? money(l.price) : 'Sold out', () => { if (Cd.buyCard(i)) { play('cash'); again(); } }, w, !l.qty || Cd.S.cash < l.price); });
  el('h3', '', `Your listings (${Cd.S.sells.length} of 5)`, b); if (Cd.S.sells.length) { const r = el('div', 'grid', null, b); Cd.S.sells.forEach((l, i) => { const w = el('div', 'deal', null, r); w.append(tile(l.id)); el('span', 'by', 'Asking '+money(l.price), w); btn('', 'Take back', () => { Cd.unsell(i); again(); }, w); }); } else el('p', 'hint', 'Nothing listed. Spare copies below can be sold; they usually go within a few jobs.', b);
  const sp = Cd.spare(); el('h3', '', 'Your spare copies', b); if (!sp.length) el('p', 'hint', 'No spares yet. Only duplicates can be sold.', b); const q = el('div', 'grid', null, b); for (const id of sp) { const w = el('div', 'deal', null, q), t = tile(id); t.onclick = () => openSheet(id); w.append(t); btn('', 'List for '+money(Cd.askPrice(id)), () => { if (Cd.sellCard(id)) { play('cash'); again(); } }, w, Cd.S.sells.length >= 5); }
}

const PAINT = ['#c4553f', '#e0b14e', '#4f8f9c', '#dcd6c8', '#7a9a6a', '#8a6fb0', '#1a1c20', '#d98aa0'];
function dealer(b) {
  const full = Cd.S.cars.length >= Cd.GARAGE_MAX; el('p', 'note', UI.place === 'lot' ? 'Honest-ish Autos. Every car has had at least one previous owner, probably.' : 'Depreciation House. Please do not lean on anything.', b); UI.paint ||= PAINT[0]; const c = el('div', 'paint', null, b); el('span', '', 'Paint', c); for (const p of PAINT) { const s = btn('sw'+(UI.paint === p ? ' on' : ''), '', () => { UI.paint = p; again(); }, c); s.style.background = p; s.setAttribute('aria-label', 'Paint '+p); }
  const g = el('div', 'grid big', null, b); for (const id in CHASSIS) { const h = CHASSIS[id]; if (h.where !== UI.place) continue; const t = el('div', 'tile sale', null, g); t.style.setProperty('--rc', '#4fc3d4'); const im = el('img', '', null, el('span', 'art', null, t)); im.alt = ''; im.src = carPic(id, UI.paint); el('span', 'nm', h.name, t); el('span', 'bl', h.blurb, t); carStats(id, null, t); el('span', 'sl', 'Slots: '+Object.entries(h.slots.reduce((o, k) => (o[k] = (o[k] || 0)+1, o), {})).map(([k, n]) => (n > 1 ? n+' ' : '')+KINDS[k].name.toLowerCase()).join(', '), t);
    const k = btn('go', full ? 'Garage full' : 'Buy  '+money(h.price), () => { const r = buyAt(id, UI.paint); if (r) { play('win'); driveOut(r, UI.place === 'lot' ? [G.me.x-18, G.me.z-5] : [G.me.x, G.me.z-9]); closeUI(); } }, t, full || Cd.S.cash < h.price); k.dataset.buy = id; }
}

/* -------------------------------------------------------------- creator */
const GROUPS = [['body', 'Body'], ['skin', 'Skin'], ['hs', 'Hair style'], ['hair', 'Hair colour'], ['eyes', 'Eyes'], ['fh', 'Facial hair'], ['coat', 'Coat'], ['trim', 'Scarf and trim'], ['legs', 'Trousers']], FACE = new Set(['skin', 'hs', 'hair', 'eyes', 'fh']);
let ped = null;
export function openCreator(done) {
  const box = $('creator'), opts = $('cr-opts'), name = $('cr-name'), look = Cd.cleanLook(Cd.S.look); box.hidden = false; name.value = Cd.S.look ? look.name : ''; ped = restylePed(makePed('player'), look); posePed(ped, .5, .12, 0);
  const full = () => focus(innerHeight < 480 ? 4.4 : 4.8, .95), near = k => FACE.has(k) ? focus(1.9, 1.56, true) : full(), paint = () => { restylePed(ped, look); draw(); };
  function draw() {
    opts.replaceChildren(); for (const [k, nm] of GROUPS) { const f = el('fieldset', '', null, opts); el('legend', '', nm, f); for (const v of LOOKS[k]) { const word = Array.isArray(v), val = word ? v[0] : v, b = btn(word ? 'opt' : 'sw', word ? v[1] : '', () => { look[k] = val; if (k === 'body' && !Cd.S.look) look.fh = val === 'f' ? 'none' : Cd.DEFAULT_LOOK.fh; near(k); paint(); opts.querySelector(`[data-o="${k}:${val}"]`)?.focus({ preventScroll: true }); }, f); b.dataset.o = k+':'+val; b.setAttribute('aria-pressed', look[k] === val); if (look[k] === val) b.classList.add('on'); if (!word) { b.style.background = v; b.setAttribute('aria-label', `${nm} ${LOOKS[k].indexOf(v)+1}`); } } }
  }
  $('cr-random').onclick = () => { Object.assign(look, Cd.randomLook(), { name: look.name }); full(); paint(); }; $('cr-done').onclick = () => { look.name = name.value.trim().slice(0, 16) || Cd.DEFAULT_LOOK.name; Cd.S.look = look; Cd.saveNow(); applyLook(); hide(); box.hidden = true; done?.(); }; $('cr-back').onclick = () => { hide(); box.hidden = true; }; draw(); show($('cr-view'), ped.root, innerHeight < 480 ? 4.4 : 4.8, .95);
}
let worn = '';
export function applyLook() { const l = Cd.cleanLook(Cd.S.look), w = wearing(), k = JSON.stringify([l, w]); if (k === worn || !G.me) return; worn = k; restylePed(G.me.m, l, w); }

/* ---------------------------------------------------------- HUD: card won */
let t = 0; export function hudCards(dt) { const b = $('won'); if (t > 0) { t -= dt; if (t <= .3) b.classList.remove('on'); return; } const g = G.got.shift(); if (!g) return; applyLook(); const c = CARDS[g.id], n = Cd.need(g.id), st = Cd.S.cards[g.id]; b.style.setProperty('--rc', RARITY[c.rarity].col); b.replaceChildren(); const im = el('img', '', null, b); im.alt = ''; im.src = artPic(c.art); const d = el('div', '', null, b); el('small', '', g.fresh ? 'New card' : RARITY[c.rarity].name+' copy', d); el('b', '', c.name, d); el('span', '', !n ? 'Top level' : Cd.hasCopies(g.id) ? 'Ready to level up' : `${st.n} of ${n.copies} copies`, d); b.classList.add('on'); play('pickup'); t = G.got.length > 2 ? 1.2 : 2.8; }
