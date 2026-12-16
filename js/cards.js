// The collection: every card, what you own, what you wear, your garage and the save. No three.js, no DOM.
// Same rules as Valhalla and DAOL: copies of a card stack, and a stack plus cash buys levels 1 to 10.
export const RARITY = {
  common: { w: 70, col: '#a9b7c0', k: 1, name: 'Common', price: 60 }, rare: { w: 21, col: '#4fa3ff', k: 1.1, name: 'Rare', price: 220 },
  epic: { w: 7.5, col: '#b06aff', k: 1.2, name: 'Epic', price: 750 }, legendary: { w: 1.5, col: '#ffb02e', k: 1.35, name: 'Legendary', price: 2600 },
};
export const RARITIES = Object.keys(RARITY);
export const KINDS = {
  sidearm: { name: 'Sidearm' }, long: { name: 'Long gun' }, heavy: { name: 'Heavy' }, head: { name: 'Head' }, coat: { name: 'Coat' }, hands: { name: 'Hands' }, feet: { name: 'Feet' }, charm: { name: 'Charm' },
  engine: { name: 'Engine', car: 1 }, tires: { name: 'Tyres', car: 1 }, body: { name: 'Body', car: 1 }, gadget: { name: 'Gadget', car: 1 },
};
export const SLOTS = ['head', 'coat', 'hands', 'feet', 'sidearm', 'long', 'heavy', 'charm'];
// What cards can change, and the most that all worn cards together can reach
export const STATS = {
  dmg: { name: 'Gun damage', max: 1.2 }, rate: { name: 'Fire rate', max: .6 }, steady: { name: 'Steady aim', max: .7 }, ammo: { name: 'Extra ammo', max: 1 }, melee: { name: 'Punch', max: 2 },
  armor: { name: 'Toughness', max: .55 }, hp: { name: 'Health', max: 1 }, speed: { name: 'Run speed', max: .35 }, chill: { name: 'Low profile', max: .5 }, cash: { name: 'Cash found', max: 1 }, luck: { name: 'Card luck', max: .8 },
  acc: { name: 'Acceleration', max: .7, car: 1 }, top: { name: 'Top speed', max: .4, car: 1 }, grip: { name: 'Grip', max: .6, car: 1 }, ice: { name: 'Ice grip', max: .9, car: 1 }, hull: { name: 'Bodywork', max: 1.5, car: 1 }, ram: { name: 'Ramming', max: 1.5, car: 1 }, nitro: { name: 'Nitro', max: 1, car: 1 }, mend: { name: 'Self repair', max: 6, car: 1, unit: '/s' },
};
const C = (name, kind, rarity, art, fx, blurb, gun) => ({ name, kind, rarity, art, fx, blurb, gun });
export const CARDS = {
  snubnose: C('Snubnose', 'sidearm', 'common', 'snub', { dmg: .04 }, 'Came free with the coat. Nobody asked whose coat.', 'pistol'),
  second_opinion: C('Second Opinion', 'sidearm', 'rare', 'second', { dmg: .16, steady: .12 }, 'For when the first one did not settle it.', 'pistol'),
  paperweight: C('The Paperweight', 'sidearm', 'epic', 'cannon1', { dmg: .34, rate: -.12 }, 'Technically office supplies.', 'pistol'),
  chatterbox: C('Chatterbox', 'long', 'common', 'chatter', { rate: .04 }, 'Talks a lot. Says very little.', 'smg'),
  gossip_column: C('Gossip Column', 'long', 'rare', 'gossip', { rate: .12, steady: .08 }, 'Spreads quickly, rarely accurate.', 'smg'),
  peace_offering: C('Peace Offering', 'long', 'legendary', 'peace', { rate: .16, dmg: .2, steady: .16 }, 'One careful owner. Several careless ones.', 'smg'),
  doorknocker: C('Doorknocker', 'long', 'common', 'knocker', { dmg: .05 }, 'Opens doors. Also walls.', 'shotgun'),
  cold_caller: C('Cold Caller', 'long', 'epic', 'caller', { dmg: .2, rate: .12 }, 'Good evening. Do you have a moment?', 'shotgun'),
  party_popper: C('Party Popper', 'heavy', 'common', 'popper', { ammo: .1 }, 'Not for indoor use. Not for outdoor use.', 'grenade'),
  snowglobe: C('Snowglobe', 'heavy', 'rare', 'globe', { dmg: .14, ammo: .12 }, 'A tiny village. A large regret.', 'grenade'),
  last_word: C('Last Word', 'heavy', 'epic', 'lastword', { dmg: .16 }, 'Ends arguments, and the building they were in.', 'rocket'),
  wool_beanie: C('Wool Beanie', 'head', 'common', 'beanie', { armor: .04, speed: .02 }, 'Grandma knitted it. Grandma has a record.'),
  fur_hat: C('Big Fur Hat', 'head', 'common', 'fur', { hp: .08 }, 'Was a hat when you bought it, honest.'),
  hard_hat: C('Borrowed Hard Hat', 'head', 'rare', 'helm', { armor: .12 }, 'Wear one and nobody asks questions.'),
  thinking_cap: C('Thinking Cap', 'head', 'epic', 'cap', { steady: .2, luck: .12 }, 'It is mostly lead.'),
  bargain_parka: C('Bargain Parka', 'coat', 'common', 'parka', { hp: .08 }, 'Three sizes too big, two zips too few.'),
  stab_vest: C('Optimist Vest', 'coat', 'rare', 'vest', { armor: .15, speed: -.02 }, 'Stops most things. Read the label.'),
  alibi_coat: C('The Alibi', 'coat', 'epic', 'parka', { chill: .2, armor: .1 }, 'It was nowhere near there, officer.'),
  yeti_coat: C('Ethical Yeti', 'coat', 'legendary', 'parka', { hp: .3, armor: .16 }, 'The yeti was fine about it.'),
  mittens: C('Lost Mittens', 'hands', 'common', 'gloves', { melee: .15 }, 'Both left hands.'),
  driving_gloves: C('Fingerless Gloves', 'hands', 'rare', 'gloves', { rate: .1, steady: .06 }, 'Fingers sold separately.'),
  handshake: C('Firm Handshake', 'hands', 'epic', 'gloves', { melee: .6, armor: .05 }, 'A pleasure doing business.'),
  old_boots: C('Old Boots', 'feet', 'common', 'boots', { speed: .04 }, 'They know the way home.'),
  getaway_sneakers: C('Getaway Trainers', 'feet', 'rare', 'boots', { speed: .09 }, 'Never been to a gym.'),
  quiet_shoes: C('Very Quiet Shoes', 'feet', 'epic', 'boots', { speed: .08, chill: .14 }, 'Pardon?'),
  loaded_dice: C('Loaded Dice', 'charm', 'common', 'dice', { luck: .1 }, 'Always seven. Suspiciously seven.'),
  receipt_book: C('Receipt Book', 'charm', 'rare', 'book', { cash: .25 }, 'Everything is a business lunch.'),
  second_phone: C('Second Phone', 'charm', 'epic', 'phone', { chill: .16, luck: .12 }, 'The first phone knows nothing about it.'),
  lucky_icicle: C('Lucky Icicle', 'charm', 'legendary', 'gem', { luck: .25, dmg: .14, chill: .1 }, 'Has never once melted. Nobody brings it up.'),

  tired_four: C('Tired Four', 'engine', 'common', 'engine', { acc: .08 }, 'Four cylinders, and on a good day all of them.'),
  angry_six: C('Angry Six', 'engine', 'rare', 'engine', { acc: .14, top: .06 }, 'Idles like it is grinding its teeth.'),
  overcompensator: C('The Overcompensator', 'engine', 'epic', 'engine', { acc: .22, top: .1, grip: -.04 }, 'Louder than you need. That is the point.'),
  forbidden_turbo: C('Forbidden Turbo', 'engine', 'legendary', 'turbo', { acc: .26, top: .18 }, 'Banned in four countries and one lake.'),
  bald_tyres: C('Bald But Proud', 'tires', 'common', 'tire', { top: .04 }, 'Tread is a state of mind.'),
  winter_set: C('Sensible Winters', 'tires', 'common', 'tire', { grip: .08, ice: .15 }, 'Your mother was right.'),
  spiked_set: C('Dentist Specials', 'tires', 'rare', 'spiked', { ice: .4, grip: .1 }, 'All spikes. No appointment needed.'),
  gecko_set: C('Gecko Compound', 'tires', 'epic', 'tire', { grip: .26, ice: .2 }, 'Sticks to roads, ceilings and opinions.'),
  duct_tape: C('Duct Tape Panels', 'body', 'common', 'tape', { hull: .12 }, 'Load bearing.'),
  skip_steel: C('Skip Steel', 'body', 'rare', 'plate', { hull: .25, ram: .12 }, 'Reclaimed. As in, we claimed it again.'),
  bank_door: C('Bank Vault Door', 'body', 'epic', 'plate', { hull: .5, ram: .2, acc: -.05 }, 'The bank has not noticed yet.'),
  iceberg_shell: C('Iceberg Shell', 'body', 'legendary', 'gem', { hull: .7, mend: 1.2 }, 'Nine tenths of it is under the car.'),
  cow_bar: C('Passive Aggressor', 'gadget', 'common', 'bumper', { ram: .2 }, 'After you. No, I insist.'),
  fizzy_nitro: C('Fizzy Nitro', 'gadget', 'rare', 'nitro', { nitro: .3 }, 'Shake well. Regret later. Hold sprint to use.'),
  angry_nitro: C('Regret In A Can', 'gadget', 'epic', 'nitro', { nitro: .5, top: .05 }, 'Same as fizzy, minus the safety leaflet.'),
  onboard_mechanic: C('Uncle In The Boot', 'gadget', 'epic', 'spanner', { mend: 2 }, 'He fixes as you go. Feed him at lights.'),
  nodding_dog: C('Nodding Dog', 'gadget', 'common', 'dog', { grip: .04, luck: .05 }, 'Agrees with every turn you make.'),
};
export const IDS = Object.keys(CARDS), MAX = 10, STARTER = ['snubnose', 'wool_beanie', 'old_boots'];
IDS.forEach((id, i) => { CARDS[id].no = i+1; });
// Copies and cash to reach level n. Jobs pay one or two cards, so a favourite tops out over a long career, not never.
const COPIES = { common: [0, 0, 2, 2, 3, 4, 6, 8, 10, 13, 16], other: [0, 0, 1, 1, 2, 2, 3, 4, 5, 6, 8] }, COST = [0, 0, 100, 200, 400, 700, 1100, 1700, 2500, 3600, 5000];

// Chassis you can own. A chassis is not a card: it is a set of slots, and cards move freely from one to the next.
const V = (name, where, price, slots, blurb) => ({ name, where, price, slots, blurb });
export const CHASSIS = {
  firstcar: V('First Car', 'lot', 500, ['engine', 'tires'], 'Smells of chips and freedom.'),
  smug: V('The Smugness', 'lot', 1400, ['engine', 'tires', 'gadget'], 'Whisper quiet, so you can hear the owner talk about it.'),
  mule: V('Regional Manager', 'lot', 1200, ['engine', 'tires', 'body'], 'Beige inside. Beige outside. Beige in spirit.'),
  breadbox: V('Gig Economy', 'lot', 1800, ['engine', 'body', 'gadget'], 'Five jobs, one van, no dental.'),
  hauler: V('Tax Write-Off', 'lot', 3000, ['engine', 'tires', 'body', 'gadget'], 'Has never carried anything. Strictly business.'),
  schoolrun: V('School Run', 'lot', 3800, ['engine', 'tires', 'body', 'gadget'], 'Crosses mountains. Has only crossed a kerb.'),
  hearse: V('Early Retirement', 'lot', 5200, ['engine', 'body', 'body', 'gadget'], 'Plenty of room in the back. Nobody complains.'),
  shiv: V('Midlife GT', 'showroom', 9000, ['engine', 'tires', 'body', 'gadget'], 'He is fine. He has never been better, actually.'),
  plow: V('Double Overtime', 'showroom', 12000, ['engine', 'tires', 'body', 'body', 'gadget'], 'Paid by the hour. Drives like it.'),
  divorce: V('Third Divorce', 'showroom', 15000, ['engine', 'tires', 'tires', 'gadget', 'gadget'], 'Two seats, and one of them is for the lawyer.'),
  influencer: V('Brand Ambassador', 'showroom', 19000, ['engine', 'tires', 'body', 'gadget', 'gadget'], 'Leased by the minute, for the photos.'),
  trustfund: V('Trust Fund', 'showroom', 34000, ['engine', 'engine', 'tires', 'body', 'gadget', 'gadget'], 'Daddy says it builds character.'),
};
export const GARAGE_MAX = 8, feeFor = id => Math.round(CHASSIS[id].price*.4/10)*10, resale = c => Math.round(CHASSIS[c.type].price*.35/10)*10; // always less than the paperwork, or stealing to sell becomes the whole game

// People who give work, what they deal in, and what they say
export const NPCS = {
  frost: { name: 'Auntie Frost', tilt: ['charm', 'hands'], skin: '#e2b088', coat: '#7b4b94', trim: '#ffd24a', hair: '#e9eef0', hs: 'bun', body: 'f', offer: 'You look hungry, dear. Steal something.', done: 'Lovely. Take a little something for yourself.' },
  coats: { name: 'Two Coats Yuri', tilt: ['coat', 'head'], skin: '#c98d62', coat: '#394150', trim: '#c9c4b8', hair: '#2a1c14', hs: 'short', fh: 'beard', body: 'm', offer: 'One coat is cold. Two coats is planning.', done: 'Good work. Here, it has only one hole.' },
  sprocket: { name: 'Sprocket', tilt: ['engine', 'tires', 'body', 'gadget'], skin: '#8a5a3c', coat: '#e0843a', trim: '#27303d', hair: '#14161a', hs: 'curly', body: 'f', offer: 'It ran when I stole it. Bring me better.', done: 'Beautiful. This part fell off something expensive.' },
  percussion: { name: 'Doc Percussion', tilt: ['heavy', 'long', 'sidearm'], skin: '#f0c8a0', coat: '#e6eef2', trim: '#d9542b', hair: '#c9a05a', hs: 'mohawk', fh: 'moustache', body: 'm', offer: 'Pardon? Speak up. I work with loud things.', done: 'WHAT? Oh. Yes. Catch!' },
  clamp: { name: 'Nadia Clamp', tilt: ['feet', 'tires', 'gadget'], skin: '#5c3a28', coat: '#2fa7b8', trim: '#f2d04a', hair: '#14161a', hs: 'long', body: 'f', offer: 'You have until I finish this coffee.', done: 'Coffee is still warm. Not bad.' },
  ledger: { name: 'Mr. Ledger', tilt: ['charm', 'sidearm', 'body'], skin: '#e2b088', coat: '#27303d', trim: '#8fdc9c', hair: '#6b3320', hs: 'bald', fh: 'goatee', body: 'm', offer: 'This conversation is tax deductible.', done: 'I have filed that under miscellaneous.' },
};

export const LOOKS = {
  body: [['m', 'Male'], ['f', 'Female']], skin: ['#f6d7bd', '#f0c8a0', '#e2b088', '#c98d62', '#8a5a3c', '#5c3a28', '#3d261b'], hs: [['short', 'Short'], ['long', 'Long'], ['bun', 'Bun'], ['curly', 'Curly'], ['mohawk', 'Mohawk'], ['bald', 'Bald']],
  hair: ['#14161a', '#4a2c1c', '#8a4a24', '#c9a05a', '#e9dfc4', '#b8c2c8', '#c4402f', '#3fb6c9', '#d06aa8'], fh: [['none', 'None'], ['stubble', 'Stubble'], ['moustache', 'Moustache'], ['goatee', 'Goatee'], ['beard', 'Beard']],
  eyes: ['#3a2418', '#6b4a24', '#4f7d4a', '#3f7fb8', '#7d8a94', '#8a5ab8'], coat: ['#e8e2d2', '#394150', '#b5442f', '#2f6f8f', '#d9a441', '#5d7a4a', '#7b4b94', '#14161a'], trim: ['#d9542b', '#f2d04a', '#3fb6c9', '#8fdc9c', '#d06aa8', '#f4f4f0'], legs: ['#27303d', '#4b3f36', '#5a6270', '#14161a', '#6b5a3c'],
};
export const DEFAULT_LOOK = { name: 'Cole Stone', body: 'm', skin: '#c98d62', hs: 'short', hair: '#14161a', fh: 'stubble', eyes: '#3a2418', coat: '#e8e2d2', trim: '#d9542b', legs: '#27303d' };
const optVal = o => Array.isArray(o) ? o[0] : o;
export function cleanLook(d) { const o = { ...DEFAULT_LOOK }; if (d && typeof d === 'object') { for (const k in LOOKS) if (LOOKS[k].some(v => optVal(v) === d[k])) o[k] = d[k]; if (typeof d.name === 'string' && d.name.trim()) o.name = d.name.trim().slice(0, 16); } return o; }
export function randomLook() { const o = { name: '' }; for (const k in LOOKS) o[k] = optVal(LOOKS[k][Math.floor(Math.random()*LOOKS[k].length)]); return o; }

/* ---------------------------------------------------------------- state */
const KEY = 'scc.save', int = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? Math.floor(+v) : a));
const blank = () => ({ v: 1, look: null, cards: {}, seen: [], fit: {}, cars: [], nextCar: 1, driven: [], cash: 200, ammo: { pistol: 40 }, npc: {}, jobs: 0, market: null, sells: [], dry: 0 });
export let S = blank();
let wiped = false, timer = 0; export const hooks = { change: null }; export let note = ''; // something to tell the player about their save
export function saveNow() { clearTimeout(timer); timer = 0; if (wiped) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode or full */ } }
export function saveSoon() { if (!timer) timer = setTimeout(saveNow, 400); }
export function save() { saveSoon(); hooks.change?.(); }
// Write only what this tab has changed: an idle second tab must not put its old copy back over a newer one
export function flush() { if (timer) saveNow(); }
// Another tab has saved. From here on this one is out of date, and must load again before it plays on.
export let stale = false; export function outdated() { stale = wiped = true; clearTimeout(timer); timer = 0; }
export function wipe() { wiped = true; try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } }
export function load() {
  S = blank(); let d = null, raw = null; try { raw = localStorage.getItem(KEY); } catch { note = 'This browser is blocking storage, so your progress will not be saved.'; } try { d = JSON.parse(raw); } catch { d = 'broken'; }
  if (d && d.v !== 1) { note = 'Your saved game could not be read, so this is a new one. The old save has been kept as a backup.'; try { localStorage.setItem(KEY+'.bak', raw); } catch { /* ignore */ } }
  if (d && typeof d === 'object' && d.v === 1) {
    const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, arr = a => Array.isArray(a) ? a : [];
    if (d.look) S.look = cleanLook(d.look); for (const id in obj(d.cards)) if (CARDS[id]) S.cards[id] = { n: int(d.cards[id]?.n, 0, 9999), lv: int(d.cards[id]?.lv, 1, MAX) };
    S.seen = arr(d.seen).filter(id => S.cards[id]); for (const k of SLOTS) { const id = obj(d.fit)[k]; if (S.cards[id] && CARDS[id].kind === k) S.fit[k] = id; }
    const used = new Set(); S.cars = arr(d.cars).filter(c => c && CHASSIS[c.type]).slice(0, GARAGE_MAX).map((c, i) => ({ id: i+1, type: c.type, color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#dcd6c8', parts: CHASSIS[c.type].slots.map((k, j) => { const id = arr(c.parts)[j]; if (S.cards[id] && CARDS[id].kind === k && !used.has(id)) { used.add(id); return id; } return null; }) })); S.nextCar = S.cars.length+1;
    S.driven = [...new Set(arr(d.driven))].filter(id => CHASSIS[id]); S.cash = int(d.cash, 0, 1e9); for (const k of ['pistol', 'smg', 'shotgun', 'grenade', 'rocket']) S.ammo[k] = int(obj(d.ammo)[k], 0, 9999); for (const k in NPCS) S.npc[k] = int(obj(d.npc)[k], 0, 9999); S.jobs = int(d.jobs, 0, 1e6); S.dry = int(d.dry, 0, 20);
    const line = l => l && CARDS[l.id] && Number.isFinite(l.price); if (d.market && Array.isArray(d.market.list)) S.market = { t: int(d.market.t, 0, 1e15), list: d.market.list.filter(line).slice(0, 12).map(l => ({ id: l.id, price: int(l.price, 1, 1e6), who: String(l.who).slice(0, 20), qty: int(l.qty, 0, 9) })) }; S.sells = arr(d.sells).filter(line).slice(0, 5).map(l => ({ id: l.id, price: int(l.price, 1, 1e6), left: int(l.left, 0, 9) }));
  }
  if (!Object.keys(S.cards).length) for (const id of STARTER) { addCard(id); S.fit[CARDS[id].kind] = id; } if (!S.market) newMarket(); return S;
}
// The first copy discovers a card; every copy after that is a spare. True when it is new.
export function addCard(id, n = 1) { const st = S.cards[id]; if (st) { st.n += n; save(); return false; } S.cards[id] = { n: n-1, lv: 1 }; save(); return true; }
export const levelK = (id, lv = S.cards[id]?.lv || 1) => (1+.15*(lv-1))*RARITY[CARDS[id].rarity].k;
export function need(id) { const st = S.cards[id]; if (!st || st.lv >= MAX) return null; return { copies: COPIES[CARDS[id].rarity === 'common' ? 'common' : 'other'][st.lv+1], cash: COST[st.lv+1] }; }
export const hasCopies = id => { const n = need(id); return !!n && S.cards[id].n >= n.copies; }, canLevel = id => hasCopies(id) && S.cash >= need(id).cash;
export function levelUp(id) { if (!canLevel(id)) return false; const n = need(id); S.cards[id].n -= n.copies; S.cash -= n.cash; S.cards[id].lv++; save(); return true; }
export const cardFx = (id, lv) => { const o = {}, k = levelK(id, lv); for (const s in CARDS[id].fx) { const v = CARDS[id].fx[s]; o[s] = v > 0 ? v*k : v; } return o; };
// Gains ease toward each stat's cap; a level raises what a card gives and never what it costs.
export function sum(ids) { const pos = {}, neg = {}, g = {}; for (const id of ids) if (id && S.cards[id]) { const fx = cardFx(id); for (const s in fx) if (fx[s] > 0) pos[s] = (pos[s] || 0)+fx[s]; else neg[s] = (neg[s] || 0)+fx[s]; } for (const s in STATS) { const m = STATS[s].max; g[s] = m*(1-Math.exp(-(pos[s] || 0)/m))+(neg[s] || 0); } return g; }
const GUNS = ['sidearm', 'long', 'heavy'];
export const worn = fit => SLOTS.filter(k => !GUNS.includes(k)).map(k => (fit || S.fit)[k]);
export function wear(id) { if (!S.cards[id] || KINDS[CARDS[id].kind].car) return false; S.fit[CARDS[id].kind] = id; save(); return true; }
export function takeOff(k) { delete S.fit[k]; save(); }
export const carOf = id => S.cars.find(c => c.parts.includes(id));
// A card is one thing: fitting it here takes it out of wherever it was.
export function fitPart(car, slot, id) { if (id && (!S.cards[id] || CARDS[id].kind !== CHASSIS[car.type].slots[slot])) return false; if (id) for (const c of S.cars) c.parts = c.parts.map(p => p === id ? null : p); car.parts[slot] = id || null; save(); return true; }
export function addCar(type, color) { if (!CHASSIS[type] || S.cars.length >= GARAGE_MAX) return null; const c = { id: S.nextCar++, type, color, parts: CHASSIS[type].slots.map(() => null) }; S.cars.push(c); if (!S.driven.includes(type)) S.driven.push(type); save(); return c; }
export function loseCar(id) { S.cars = S.cars.filter(c => c.id !== id); save(); }
export function sawCar(type) { if (CHASSIS[type] && !S.driven.includes(type)) { S.driven.push(type); save(); return true; } return false; }

/* --------------------------------------------------------------- earning */
export function draw(risk = 1, kinds = null) {
  let tot = 0; const w = RARITIES.map(r => { const x = RARITY[r].w*(r === 'common' ? 1 : risk); tot += x; return x; }); let roll = Math.random()*tot, i = 0; while (i < 3 && (roll -= w[i]) >= 0) i++;
  for (; i >= 0; i--) { const all = IDS.filter(id => CARDS[id].rarity === RARITIES[i]), own = kinds && Math.random() < .65 ? all.filter(id => kinds.includes(CARDS[id].kind)) : [], pool = own.length ? own : all; if (pool.length) return pool[Math.floor(Math.random()*pool.length)]; }
}
export function streetGun(gun) { const p = IDS.filter(id => CARDS[id].gun === gun).sort((a, b) => RARITY[CARDS[b].rarity].w-RARITY[CARDS[a].rarity].w); return Math.random() < .06 && p[1] ? p[1] : p[0]; }
export function jobCards(npc, luck = 0) { const rep = S.npc[npc] || 0, risk = 1+Math.min(2, rep*.12)+luck, out = [draw(risk, NPCS[npc]?.tilt)]; if (Math.random() < .35+luck*.5) out.push(draw(risk, NPCS[npc]?.tilt)); if (npc) S.npc[npc] = rep+1; S.jobs++; tickMarket(); return out; }

/* ---------------------------------------------------- market (a mock-up) */
const WHO = ['frostbyte_88', 'MamaMittens', 'gravel_gary', 'sled_zeppo', 'IcePickNick', 'notacop', 'DebtCollector', 'thawed_out', 'penguin.exe', 'BigSnowEnergy', 'coldcuts', 'Igloo_Iglesias'];
const R = a => a[Math.floor(Math.random()*a.length)];
export function newMarket() { const ids = new Set(); while (ids.size < 8) ids.add(draw(1.8)); S.market = { t: Date.now(), list: [...ids].map(id => ({ id, who: R(WHO), qty: 1, price: Math.max(5, Math.round(RARITY[CARDS[id].rarity].price*(.75+Math.random()*.6)/5)*5) })) }; save(); }
export function buyCard(i) { const l = S.market.list[i]; if (!l || l.qty < 1 || S.cash < l.price) return false; S.cash -= l.price; l.qty--; addCard(l.id); return true; }
export const spare = () => IDS.filter(id => S.cards[id]?.n > 0), askPrice = id => Math.round(RARITY[CARDS[id].rarity].price*.8/5)*5;
export function sellCard(id) { if (!(S.cards[id]?.n > 0) || S.sells.length >= 5) return false; S.cards[id].n--; S.sells.push({ id, price: askPrice(id), left: 1+Math.floor(Math.random()*3) }); save(); return true; }
export function unsell(i) { const l = S.sells.splice(i, 1)[0]; if (l) addCard(l.id); }
export const sold = []; // sales to announce
export function tickMarket() { for (const l of S.sells) if (--l.left <= 0) { S.cash += l.price; sold.push(l); } S.sells = S.sells.filter(l => l.left > 0); newMarket(); }
