// Stone Cold Crazy: simulation. Player, traffic, crowds, law, gangs, heat, contracts.
import * as THREE from 'three';
import { VEH, makeVehicle, paintVehicle, makePed, posePed, setGun, charMat, makeHeli, makePickup, PROPS } from './models.js';
import { W, N, P, H, road, blockC, blockType, district, overlaps, resetProps, pushOut, groundY, rayWorld, los, propsNear, knock } from './world.js';
import { puff, tracer, flashAt, boomFx, shake } from './fx.js';
import { play, engine, siren, audio } from './audio.js';
import { S, RARITY, draw, CARDS, CHASSIS, NPCS, SLOTS, GARAGE_MAX, feeFor, sum, worn, wear, addCard, addCar, loseCar, sawCar, streetGun, jobCards, sold, hooks, save, saveSoon } from './cards.js';

export const WEAPONS = [
  { id: 'fists', name: 'KNUCKLES', dmg: 22, rate: .38, range: 2.1 },
  { id: 'pistol', name: 'SNUBNOSE', dmg: 24, rate: .24, range: 90, spread: .008, pack: 40, auto: false },
  { id: 'smg', name: 'CHATTERBOX', dmg: 12, rate: .075, range: 75, spread: .028, pack: 120, auto: true },
  { id: 'shotgun', name: 'DOORKNOCKER', dmg: 15, rate: .8, range: 32, spread: .075, pellets: 8, pack: 20 },
  { id: 'grenade', name: 'SNOWGLOBE', dmg: 130, rate: .8, pack: 6 },
  { id: 'rocket', name: 'LAST WORD', dmg: 170, rate: 1.1, pack: 5 },
];
export const HEAT = [0, 20, 80, 190, 350, 500, 680];
export const HEAT_NAMES = ['ICE COLD', 'CHILLY', 'THAWING', 'RUNNING WARM', 'RED HOT', 'SCORCHING', 'STONE COLD CRAZY'];
const UNIT = {
  cop: { f: 'law', hp: 55, gun: 'pistol', dmg: 6, rate: .85, range: 30, sp: 5.6 }, tac: { f: 'law', hp: 100, gun: 'smg', dmg: 4, rate: .2, range: 34, sp: 5.4 },
  rime: { f: 'law', hp: 160, gun: 'smg', dmg: 7, rate: .24, range: 42, sp: 5.8 },
  magpie: { f: 'gang', hp: 50, gun: 'pistol', dmg: 6, rate: .6, range: 28, sp: 6 }, choir: { f: 'gang', hp: 80, gun: 'shotgun', dmg: 6, rate: 1.2, range: 20, sp: 5.4 },
};
//            cruiser tacvan apc tank heli gang
const FORCE = [[0, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 1], [3, 0, 0, 0, 0, 1], [2, 2, 0, 0, 1, 2], [1, 2, 1, 0, 1, 2], [0, 2, 2, 1, 1, 3]];
const R = (a = 1, b = 0) => b+Math.random()*(a-b), pick = a => a[Math.floor(Math.random()*a.length)], cl = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { a = (a+Math.PI)%(Math.PI*2); return (a < 0 ? a+Math.PI*2 : a)-Math.PI; }, dist = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);
const CARCOL = ['#c4553f', '#e0b14e', '#4f8f9c', '#dcd6c8', '#7a9a6a', '#8a6fb0', '#5a6f86', '#d98aa0'];
export const G = { peds: [], cars: [], shots: [], pickups: [], heli: null, scene: null, heat: 0, level: 0, seen: 0, clock: 0, mayhem: 0, combo: 1, comboT: 0, best: 0, cash: 200, wrecks: 0, state: 'menu', contract: null, done: 0, msgs: [], cam: { yaw: 0, pitch: -.15 }, quality: 1 };
Object.defineProperty(G, 'cash', { get: () => S.cash, set: v => { S.cash = Math.max(0, Math.round(v)); save(); } }); // money lives in the save
G.pops = []; G.st = {}; G.gun = {}; G.got = []; G.own = null;
// What the worn cards add up to, per gun in hand, and the same for the garage car that is out
export function recalc() {
  G.st = sum(worn()); for (const k of ['sidearm', 'long', 'heavy']) { const id = S.fit[k]; G.gun[k] = id ? { id, gun: CARDS[id].gun, st: sum([...worn(), id]) } : null; }
  if (me) { const was = me.max || 100; me.max = Math.round(100*(1+G.st.hp)); if (me.max !== was) me.hp = Math.min(me.max, me.hp*me.max/was); me.weapons = S.ammo; if (me.w && !holds(me.w)) { me.w = 0; setGun(me.m, 'fists'); } }
  if (G.own && !G.own.gone && !G.own.wreck) tune(G.own);
}
hooks.change = recalc;
const holds = k => k === 0 || Object.values(G.gun).some(g => g && g.gun === WEAPONS[k]?.id), gunOf = k => Object.values(G.gun).find(g => g && g.gun === WEAPONS[k].id);
export const OWN_HULL = 1.5; // your own car is built to last longer than one off the street
function tune(c) { const b = VEH[c.type], t = sum(c.own.parts), f = c.hp/c.s.hp; c.s = { ...b, acc: b.acc*(1+t.acc), top: b.top*(1+t.top), grip: b.grip*(1+t.grip), hp: b.hp*(OWN_HULL+t.hull), ice: t.ice, ram: t.ram, nitro: t.nitro, mend: t.mend, luck: t.luck }; c.hp = f*c.s.hp; }
export const input = { f: 0, s: 0, sprint: false, jump: false, fire: false, fireP: false, aim: false, use: false, horn: false };
let me, spawnT = 0, forceT = 0, idleCam = 0, revT = 0; const ray = { t: 0, o: null, kind: '' };
const say = (text, big, sub) => G.msgs.push({ text, big, sub });
export const near = (list, o) => list.reduce((a, b) => Math.hypot(a[0]-o.x, a[1]-o.z) <= Math.hypot(b[0]-o.x, b[1]-o.z) ? a : b);
const vol = e => cl(1.1-dist(e, me)/90, 0, 1);

/* ---------------------------------------------------------------- peds */
export function newPed(kind, x, z, ai = 'walk') {
  const u = UNIT[kind], m = makePed(kind.startsWith('civ') || u || kind === 'player' ? kind : 'civ0');
  const p = { isPed: true, kind, f: u ? u.f : kind === 'player' ? 'me' : 'civ', u, x, z, y: groundY(x, z), vx: 0, vy: 0, vz: 0, h: R(6.28), hp: u ? u.hp : 30, m, ai, phase: R(6), cd: R(1.5, .5), t: 0, dead: false, down: 0, r: .38, aim: 0, side: pick([-1, 1]) };
  if (u) setGun(m, u.gun); G.scene.add(m.root); G.peds.push(p); return p;
}
export function spawnPlayer(x, z) {
  if (!me) { me = newPed('player', x, z, 'me'); G.me = me; me.w = 0; recalc(); }
  Object.assign(me, { x, z, y: .15, vx: 0, vy: 0, vz: 0, hp: me.max, armor: 0, dead: false, down: 0, car: null, busted: 0, deadT: 0, cd: 0 }); me.m.root.visible = true; me.m.body.rotation.set(0, 0, 0);
}
export function give(id, n) { S.ammo[id] = Math.min(9999, Math.round((S.ammo[id] || 0)+n)); save(); }
const usable = k => !!WEAPONS[k] && (k === 0 || holds(k) && me.weapons[WEAPONS[k].id] > 0);
// The weapon the toggle goes to: the last one used, or if that is gone the best of the rest. -1 if there is nothing else.
export function otherWeapon() { if (me.prev !== undefined && me.prev !== me.w && usable(me.prev)) return me.prev; for (let k = WEAPONS.length-1; k >= 0; k--) if (k !== me.w && usable(k)) return k; return -1; }
export function toggleWeapon() { const k = otherWeapon(); if (k >= 0) { selectWeapon(0, k); play('door'); } }
export const weaponCard = k => k ? gunOf(k)?.id : null;
export function selectWeapon(d, abs) {
  let i = abs ?? me.w; const ok = usable;
  if (abs === undefined) do i = (i+d+WEAPONS.length)%WEAPONS.length; while (!ok(i)); if (ok(i)) { if (i !== me.w) me.prev = me.w; me.w = i; setGun(me.m, WEAPONS[i].id); }
}
function removePed(p) { G.scene.remove(p.m.root); p.gone = true; }
function hurt(p, dmg, by, kx = 0, kz = 0, how = 'SHOT') {
  if (p.dead || p.gone || p.safe > G.clock) return;
  if (p === me) {
    if (G.state !== 'play') return; G.hurtT = .35; G.lastHurt = G.clock; dmg *= 1-G.st.armor; const a = Math.min(me.armor, dmg*.7); me.armor -= a; me.hp -= dmg-a; if (me.hp <= 0) die('wasted'); return;
  }
  p.hp -= dmg; puff(p.x, p.y+1.2, p.z, { n: 4, color: ['#f4fafc', '#d9542b'], sp: 2.5, size: .1, life: .4 });
  if (by === me) { if (p.f === 'law') { crime(Math.min(6, dmg/4)); p.angry = true; } else if (p.f === 'gang') { G.grudge = G.clock+60; crime(2); } else crime(5); }
  if (p.f === 'civ') panic(p, 22);
  if (p.hp <= 0) {
    p.dead = true; p.t = 0; p.down = .01; p.vx = kx; p.vz = kz; p.vy = 2+Math.min(7, Math.hypot(kx, kz)*.35); p.y += .05;
    if (p.f !== 'civ' || R() < .5) drop('cash', p.x, p.z, p.f === 'civ' ? R(30, 5) : R(90, 30));
    if (p.u && R() < .35) drop(p.u.gun, p.x+.7, p.z, WEAPONS.find(w => w.id === p.u.gun).pack*.5, false, streetGun(p.u.gun)); else if (p.u && R() < .4) drop('ammo', p.x+.7, p.z, 1);
    if (R() < (LOOT[p.f] || 0)*(1+(G.st.luck || 0))) drop('card', p.x-.8, p.z+.3, 1, false, draw(1+(G.st.luck || 0)));
    if (by === me) { if (p.f === 'law') { crime(15); mayhem(150, p, how === 'SHOT' ? 'LAW DOWN' : how); } else if (p.f === 'gang') { crime(5); mayhem(120, p, how === 'SHOT' ? 'GANGSTER DOWN' : how); if (G.contract?.kind === 'gang' && p.kind === G.contract.g && (p.job === G.contract || dist(p, G.contract) < 70)) G.contract.n--; } else { crime(13); mayhem(40, p, how); } }
  }
}
function panic(c, r) { for (const p of G.peds) if (p.f === 'civ' && !p.dead && dist(p, c) < r) { p.ai = 'flee'; p.t = R(9, 5); p.from = { x: c.x, z: c.z }; } }
export function crime(n) {
  if (G.state !== 'play') return; G.heat = Math.min(950, G.heat+n*(1-(G.st.chill || 0))); const l = HEAT.findLastIndex(h => G.heat >= h); G.peak = Math.max(G.peak || 0, l);
  if (l > G.level) { if (!G.level) { G.met = false; G.wantT = G.clock; } G.level = l; G.seen = G.clock; say(HEAT_NAMES[l], false, 'HEAT RISING'); play('heat'); forceT = Math.min(forceT, 1.5); } else if (G.level) G.seen = Math.max(G.seen, G.clock-4);
}
// Points, and the number that flies off whatever earned them. Quick repeats of the same thing in one place add up in one number.
function mayhem(n, at, label) {
  const got = label === 'JOB DONE' ? n : Math.round(n*G.combo*(1+G.level*.25)); G.mayhem += got; const x = at.x, y = (at.y || 0)+2, z = at.z, l = G.pops.findLast(q => q.label === label && q.t < .3 && Math.hypot(q.x-x, q.z-z) < 5 && q.at === at);
  if (l) { l.n += got; l.t = Math.min(l.t, .05); } else { G.pops.push({ x, y, z, n: got, label, at, t: 0 }); if (G.pops.length > 16) G.pops.shift(); }
  if (label !== 'CRASH') G.combo = Math.min(10, G.combo+.25); G.comboT = 5; } // bumping traffic keeps a streak going, but does not build one
export function cool(full) { G.level = full ? 0 : Math.max(0, G.level-1); G.heat = HEAT[G.level]; G.seen = G.clock; if (!G.level) for (const p of G.peds) if (p.f === 'law') { p.angry = false; p.tg = null; p.tt = 0; } play('cool'); say(HEAT_NAMES[G.level], false, 'COOLING OFF'); }

/* ---------------------------------------------------------------- cars */
export function newCar(type, x, z, h, o = {}) {
  const s = VEH[type], color = o.color || ({ cruiser: '#f2f5f6', tacvan: '#39424d', apc: '#dfe9ee', tank: '#e6eef2', plow: '#e8772e', breadbox: '#efe9dc' })[type] || pick(CARCOL), m = makeVehicle(type, color);
  const c = { isCar: true, type, s, m, x, z, y: groundY(x, z), vy: 0, vx: 0, vz: 0, h, hp: s.hp, driver: o.driver || null, crew: o.crew || 0, unit: o.unit, color, own: o.own || null, spin: 0, roll: 0, steer: 0, burn: 0, stuck: 0, rev: 0, cd: R(2, .5), thr: 0, lean: 0, pitch: 0, tur: 0, idle: 0 };
  G.scene.add(m.root); G.cars.push(c); if (c.own) { G.own = c; tune(c); } return c;
}
function removeCar(c) { G.scene.remove(c.m.root); c.gone = true; if (c === G.own) G.own = null; } // a garage car left behind is back in the garage
const speed = c => c.vx*Math.sin(c.h)+c.vz*Math.cos(c.h);
function drive(c, thr, steer, hand, dt) {
  const s = c.s, sn = Math.sin(c.h), cs = Math.cos(c.h); let f = c.vx*sn+c.vz*cs, l = -c.vx*cs+c.vz*sn; c.thr = thr; c.steer += (steer-c.steer)*Math.min(1, dt*9);
  const g = groundY(c.x, c.z), air = c.y > g+.15, ice = g > 0 && blockType(c.x, c.z) === 'I' ? .25+.75*Math.min(1, s.ice || 0) : 1;
  if (!air) {
    if (thr > 0) f += (f < 0 ? s.acc*2.2 : s.acc*Math.max(0, 1-f/s.top))*thr*dt; else if (thr < 0) f += (f > 1 ? -s.acc*2.4 : -s.acc*.7*Math.max(0, 1+f/(s.top*.35)))*-thr*dt;
    f -= f*(thr ? .05 : .5)*dt; if (hand) f -= Math.sign(f)*Math.min(Math.abs(f), 11*dt); const l0 = l; l *= Math.exp(-(hand ? 1.5 : s.grip)*ice*dt); f += Math.sign(f)*Math.abs(l0-l)*.25;
    c.h = wrap(c.h+c.steer*s.turn*cl(f/7, -1, 1)/(1+Math.abs(f)/55)*(hand ? 1.45 : 1)*dt);
    c.slip = Math.abs(l); if (c.slip > 5 && R() < .5) puff(c.x-sn*s.len*.35, c.y+.2, c.z-cs*s.len*.35, { n: 1, color: '#f0f7fa', sp: 1.5, up: 1.4, size: .35, life: .6, g: 1, grow: .8 });
  }
  c.h = wrap(c.h+c.spin*dt); c.spin *= Math.exp(-4*dt); const s2 = Math.sin(c.h), c2 = Math.cos(c.h); if (air) return move(c, dt);
  c.vx = f*s2-l*c2; c.vz = f*c2+l*s2; move(c, dt);
}
function crash(c, imp) {
  if (imp < 3.5) return; play('crash', vol(c)*cl(imp/14, .2, 1)); puff(c.x, c.y+.8, c.z, { n: Math.min(10, imp|0), color: ['#ffd27a', '#c9d3d9'], sp: imp*.5, size: .12, life: .5 });
  if (c === me.car) shake.v = Math.max(shake.v, Math.min(.5, imp*.02)); if (imp > 7) carHurt(c, (imp-6)*2.2/Math.sqrt(c.s.mass)/(1+(c.s.ram || 0)), null);
}
function move(c, dt) {
  const ox = c.x, oz = c.z; c.x += c.vx*dt; c.z += c.vz*dt; const sn = Math.sin(c.h), cs = Math.cos(c.h), hl = c.s.len*.33, rad = c.s.wid*.52, g0 = groundY(c.x, c.z);
  if (g0 > c.y+.9) { c.x = ox; c.z = oz; crash(c, Math.hypot(c.vx, c.vz)); c.vx *= -.35; c.vz *= -.35; }
  for (const q of [hl, -hl]) {
    const p = { x: c.x+sn*q, z: c.z+cs*q }, a = p.x, b = p.z, n = pushOut(p, rad, c.y);
    if (n) { const nx = n.x, nz = n.z; c.x += p.x-a; c.z += p.z-b; const vn = c.vx*nx+c.vz*nz; if (vn < 0) { c.vx -= nx*vn*1.35; c.vz -= nz*vn*1.35; c.vx *= .97; c.vz *= .97; c.spin += cl((nx*cs-nz*sn)*Math.sign(q)*-vn*.12, -2, 2); crash(c, -vn); } }
  }
  // wedged between two walls: go back to the last pose that fitted
  const fits = (x, z, h) => !overlaps(x+Math.sin(h)*hl, z+Math.cos(h)*hl, rad, c.y) && !overlaps(x-Math.sin(h)*hl, z-Math.cos(h)*hl, rad, c.y);
  if (fits(c.x, c.z, c.h)) c.ok = [c.x, c.z, c.h];
  else {
    if (!c.ok || Math.hypot(c.ok[0]-c.x, c.ok[1]-c.z) > 4) { // never had a good pose, or was thrown far from it: take the nearest gap
      c.ok = null; for (let r = .5; r < 26 && !c.ok; r += .75) for (let k = 0; k < 16 && !c.ok; k++) { const x = c.x+Math.sin(k*.3927)*r, z = c.z+Math.cos(k*.3927)*r; for (const h of [c.h, 0, Math.PI/2]) if (fits(x, z, h)) { c.ok = [x, z, h]; break; } }
    }
    if (c.ok) { [c.x, c.z, c.h] = c.ok; c.vx *= .3; c.vz *= .3; c.spin = 0; }
  }
  const sp = Math.hypot(c.vx, c.vz);
  propsNear(c.x, c.z, c.s.len*.45, p => {
    if (c.y > 1.5 || sp < 1) return; const dx = p.x-c.x, dz = p.z-c.z, f = dx*sn+dz*cs, l = dx*cs-dz*sn; if (Math.abs(f) > c.s.len/2+p.r || Math.abs(l) > c.s.wid/2+p.r*.6) return;
    const k = PROPS[p.type].hard; knock(p, c.vx, c.vz); const lose = Math.min(.6, k*.16/c.s.mass); c.vx *= 1-lose; c.vz *= 1-lose; play('crash', vol(c)*.5); puff(p.x, 1, p.z, { n: 5, color: ['#f4fafc', '#a97a45'], sp: 4, size: .15 }); if (c === me.car) { const snow = p.type === 'snowman'; mayhem(5, p, snow ? 'SNOWMAN' : 'SMASH'); if (snow) { G.snowmen = (G.snowmen || 0)+1; mayhem(50, p, 'SNOWMAN'); } }
  });
  const gy = groundY(c.x, c.z);
  if (c.y <= gy+.12 && c.vy <= .5) { if (gy > c.y+.005) c.vy = Math.min(13, (gy-c.y)/dt); else if (c.y-gy > .1) c.vy = 0; else c.vy = 0; c.y = gy; if (c.vy > 0) c.rise = c.vy; c.vy = 0; if (c.airT > .35) { play('crash', vol(c)*.5); puff(c.x, c.y+.2, c.z, { n: 8, color: '#f0f7fa', sp: 5, size: .3, life: .5 }); if (c === me.car && c.airT > .7) { const tip = Math.round(c.airT*4)*10; mayhem(c.airT*150, c, 'BIG AIR'); G.cash += tip; say('AIR '+c.airT.toFixed(1)+'s  +$'+tip, false, 'STUNT'); } } c.airT = 0; c.was = gy; }
  else { if (!c.airT && c.rise) { c.vy = Math.min(12, c.rise); c.rise = 0; } c.airT = (c.airT || 0)+dt; c.vy -= 20*dt; c.y += c.vy*dt; if (c.y < gy) c.y = gy; }
  if (gy === .15 || gy === 0) c.rise = c.airT ? c.rise : 0;
}
const blame = (c, by) => { c.by = by; c.byT = G.clock; }; // who gets the credit if it burns out soon
function carHurt(c, d, by) {
  if (c.gone || c.wreck) return; c.hp -= d; if (by === me && c.driver && c.driver !== 'me') { crime(c.s.law ? 6 : 2); if (c.driver === 'civ') { c.scared = 8; } }
  if (by === me) blame(c, me); if (c.hp <= 0 && !c.burn) { c.burn = c === me.car ? 4 : 2.5; if (c === me.car) say('BAIL OUT!', false, 'SHE\'S GONNA BLOW'); }
}
function wreck(c) {
  if (G.clock-c.byT > 10) c.by = null;
  c.wreck = true; c.t = 0; c.burn = 0; for (const m of [c.m.body, c.m.detail, c.m.turret, ...c.m.wheels]) if (m) m.material = charMat; if (c.m.siren) c.m.siren.forEach(s => s.visible = false);
  if (c.by === me) { crime(c.s.law ? 25 : 14); mayhem(c.type === 'tank' ? 2500 : c.s.law ? 400 : 200, c, c.type === 'tank' ? 'TANK WRECKED' : 'WRECKED'); G.wrecks++; drop('cash', c.x+2.5, c.z, c.s.law ? R(120, 60) : R(70, 35)); if (c.driver === 'gang' && G.contract?.kind === 'gang' && c.unit === G.contract.g) G.contract.n--; } if (c === me.car) { exitCar(true); hurt(me, 85, null); }
  if (c.own) { loseCar(c.own.id); if (c === G.own) G.own = null; say('YOUR '+c.s.name.toUpperCase()+' IS GONE', false, 'ITS CARDS ARE SAFE'); c.own = null; }
  c.driver = null; c.vy = 6; c.y += .2; explode(c.x, c.y, c.z, 7, 90, c.by);
}
export function explode(x, y, z, r, dmg, by) {
  boomFx(x, y, z, r); const c = { x, z }; play('boom', cl(1.2-dist(c, me)/140, .1, 1)); shake.v = Math.max(shake.v, cl(1-dist(c, me)/50, 0, .8)); if (by === me) crime(8);
  for (const p of G.peds) { const d = dist(p, c); if (d < r && Math.abs(p.y-y) < r && !(p === me && me.car)) { const k = 1-d/r; hurt(p, dmg*(.35+k)*(p === me && by && by !== me ? .4 : 1), by, (p.x-x)/(d+.5)*k*14, (p.z-z)/(d+.5)*k*14, 'BLOWN UP'); } }
  for (const q of G.cars) { const d = dist(q, c); if (d < r+1.5 && d > .01) { const k = 1-d/(r+1.5); if (!q.wreck) { blame(q, by); carHurt(q, dmg*(.4+k)*1.1, by); } q.vx += (q.x-x)/d*k*12/q.s.mass; q.vz += (q.z-z)/d*k*12/q.s.mass; q.spin += R(3, -3)*k/q.s.mass; if (q.s.mass < 3) { q.y += .2; q.vy = 5*k; } } }
  if (G.heli && Math.hypot(G.heli.x-x, G.heli.y-y, G.heli.z-z) < r+3) { G.heli.hp -= dmg*1.6; G.heli.by = by; }
  propsNear(x, z, r, p => knock(p, (p.x-x)*3, (p.z-z)*3)); panic(c, 45);
}

/* ------------------------------------------------------------- shooting */
function carRay(c, ox, oy, oz, dx, dy, dz, max) {
  const s = Math.sin(c.h), k = Math.cos(c.h), px = ox-c.x, pz = oz-c.z; if (px*px+pz*pz > (max+6)**2) return max;
  const lx = px*k-pz*s, lz = px*s+pz*k, vx = dx*k-dz*s, vz = dx*s+dz*k; let t0 = 0, t1 = max;
  for (const [o, d, a, b] of [[lx, vx, -c.s.wid/2, c.s.wid/2], [lz, vz, -c.s.len/2, c.s.len/2], [oy, dy, c.y, c.y+c.s.h]]) { const i = 1/(d || 1e-9), u = (a-o)*i, v = (b-o)*i; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
  return t0 <= t1 ? t0 : max;
}
function cast(ox, oy, oz, dx, dy, dz, max, skip) {
  ray.t = rayWorld(ox, oy, oz, dx, dy, dz, max); ray.o = null; ray.kind = ray.t < max ? 'world' : '';
  for (const p of G.peds) {
    if (p === skip || p.dead || (p === me && me.car)) continue; const px = p.x-ox, pz = p.z-oz, t = (px*dx+pz*dz)/(dx*dx+dz*dz || 1); if (t < 0 || t > ray.t) continue;
    const ex = px-dx*t, ez = pz-dz*t, y = oy+dy*t-p.y; if (ex*ex+ez*ez < .2 && y > 0 && y < 1.85) { ray.t = t; ray.o = p; ray.kind = y > 1.45 ? 'head' : 'ped'; }
  }
  for (const c of G.cars) {
    if (c === skip || c === skip?.car) continue; const t = carRay(c, ox, oy, oz, dx, dy, dz, ray.t); if (t < ray.t) { ray.t = t; ray.o = c; ray.kind = 'car'; }
  }
  const e = G.heli; if (e && skip !== e) { const t = (e.x-ox)*dx+(e.y+.7-oy)*dy+(e.z-oz)*dz; if (t > 0 && t < ray.t && Math.hypot(ox+dx*t-e.x, oy+dy*t-e.y-.7, oz+dz*t-e.z) < 2) { ray.t = t; ray.o = e; ray.kind = 'heli'; } }
  return ray;
}
function bullet(ox, oy, oz, dx, dy, dz, range, dmg, by) {
  const r = cast(ox, oy, oz, dx, dy, dz, range, by), x = ox+dx*r.t, y = oy+dy*r.t, z = oz+dz*r.t; tracer(ox+dx, oy+dy, oz+dz, x, y, z);
  if (r.kind === 'world') puff(x, y, z, { n: 3, color: ['#f4fafc', '#9aa6ae'], sp: 2, size: .09, life: .35 });
  else if (r.kind === 'car') { puff(x, y, z, { n: 3, color: '#ffd27a', sp: 3, size: .07, life: .25 }); carHurt(r.o, dmg*.55, by); if (by === me) G.hitT = .08; if (r.o === me.car && by !== me) hurt(me, dmg*.22, by); }
  else if (r.kind === 'heli') { r.o.hp -= dmg; r.o.by = by; puff(x, y, z, { n: 3, color: '#ffd27a', size: .1 }); if (by === me) crime(3); }
  else if (r.o) { hurt(r.o, dmg*(r.kind === 'head' ? 2.5 : 1), by, dx*4, dz*4, r.kind === 'head' ? 'HEADSHOT' : 'SHOT'); play('hit', vol(r.o)*.6); if (by === me) G.hitT = .12; }
}
const cd = new THREE.Vector3();
export function camDir() { const c = Math.cos(G.cam.pitch); return cd.set(Math.sin(G.cam.yaw)*c, Math.sin(G.cam.pitch), Math.cos(G.cam.yaw)*c); }
/* Aiming. aimShot() works out the next shot exactly as fire() will take it, so the red dot on the HUD is where it lands: cover in front
   of the gun, range, thrown arcs and aim assist included. Assist bends a near miss onto someone hostile, and while the trigger or aim is
   held and the player is not steering the view, turns the view toward them. */
const ASSIST = [{ bend: 0, cone: 0, pull: 0, drag: 1 }, { bend: .04, cone: .13, pull: 2, drag: .75 }, { bend: .12, cone: .5, pull: 5.5, drag: .55 }];
let lock = null;
function gunNow() { const base = WEAPONS[me.w], gs = me.w ? gunOf(me.w)?.st || G.st : G.st; return { gs, w: me.w ? { ...base, dmg: base.dmg*(1+gs.dmg), rate: base.rate/(1+gs.rate), spread: (base.spread || 0)*(1-gs.steady) } : { ...base, dmg: base.dmg*(1+gs.melee) } }; }
const hostile = o => !!o && (o === G.heli || (o.isPed ? !o.dead && (o.f === 'law' ? G.level > 0 || o.angry : o.f === 'gang' && (o.ai === 'hunt' || G.level > 1 || G.grudge > G.clock)) : !o.wreck && o.hp > 0 && (o.driver === 'gang' || o.driver === 'law' && G.level > 0)));
// Best target within `cone` of the view: hostile, in range, and with nothing solid in the way. The current one is a little sticky.
function findTarget(cone, d, range, ox, oy, oz) {
  const cp = G.camera.position, found = []; const test = (o, h, r) => {
    const x = o.x, y = o.y+h, z = o.z, l = Math.hypot(x-ox, y-oy, z-oz); if (l > range || l < .5) return; const ax = x-cp.x, ay = y-cp.y, az = z-cp.z, m = Math.hypot(ax, ay, az), a = Math.acos(cl((ax*d.x+ay*d.y+az*d.z)/m, -1, 1)), lim = (cone+Math.atan(r/m))*(o === lock ? 1.35 : 1); if (a < lim) found.push({ o, x, y, z, l, s: a*(o === lock ? .5 : 1)+l*.001 });
  };
  for (const p of G.peds) if (p !== me && hostile(p)) test(p, p.down > 0 ? .4 : 1.15, .3); for (const c of G.cars) if (c !== me.car && hostile(c)) test(c, c.s.h*.5, .8); if (G.heli) test(G.heli, .7, 1.2);
  found.sort((a, b) => a.s-b.s); for (const t of found.slice(0, 4)) { const r = cast(ox, oy, oz, (t.x-ox)/t.l, (t.y-oy)/t.l, (t.z-oz)/t.l, t.l, me); if (r.o === t.o || r.t > t.l-.6 || r.o?.isPed) return t; } return null;
}
function aimShot() {
  const car = me.car, d = camDir().clone(), cp = G.camera.position, A = ASSIST[G.assist ?? 1];
  if (car?.type === 'tank') { const a = car.tur+car.h, s = { x: car.x+Math.sin(a)*5.4, y: car.y+1.95, z: car.z+Math.cos(a)*5.4, vx: Math.sin(a)*70, vy: d.y*70+5, vz: Math.cos(a)*70 }; for (let t = 0; t < 4; t += .1) { const v = Math.hypot(s.vx, s.vy, s.vz), q = cast(s.x, s.y, s.z, s.vx/v, s.vy/v, s.vz/v, v*.1, me), k = q.t/v; s.x += s.vx*k; s.y += s.vy*k; s.z += s.vz*k; if (q.t < v*.1) break; s.vy -= .6; } return { x: s.x, y: s.y, z: s.z, spread: 0, o: ray.o }; }
  const { w } = gunNow(); if (!w.pack) return null; const thrown = w.id === 'grenade', slow = thrown || w.id === 'rocket', range = w.range || 190;
  const sx = -Math.cos(G.cam.yaw), sz = Math.sin(G.cam.yaw), oy = me.y+(car ? car.s.h*.8 : 1.32), want = car ? 1.2 : .35, side = Math.max(0, Math.min(want, rayWorld(me.x, oy, me.z, sx, 0, sz, want+.12)-.12)), ox = me.x+sx*side, oz = me.z+sz*side;
  // look along the crosshair from beside the player on, so nothing behind them counts
  const skip = Math.max(0, (me.x-cp.x)*d.x+(oy-cp.y)*d.y+(me.z-cp.z)*d.z)+.2, see = cast(cp.x+d.x*skip, cp.y+d.y*skip, cp.z+d.z*skip, d.x, d.y, d.z, 190, me), far = skip+Math.max(see.t, 1.5); let tx = cp.x+d.x*far, ty = cp.y+d.y*far, tz = cp.z+d.z*far;
  if (see.o?.isPed && hostile(see.o)) lock = see.o; else if (A.bend && !slow) { const t = findTarget(A.bend, d, range, ox, oy, oz); lock = t?.o || null; if (t) { tx = t.x; ty = t.y; tz = t.z; } } else lock = null;
  let dx = tx-ox, dy = ty-oy, dz = tz-oz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const out = { ox, oy, oz, dx, dy, dz, spread: (w.spread || 0)*(input.aim ? .4 : 1)*(car ? 1.6 : 1) };
  if (thrown) { const s = { x: ox, y: oy, z: oz, vx: dx*19, vy: dy*19+5, vz: dz*19 }; for (let t = 0; t < 1.7; t += .04) flyNade(s, .04); return Object.assign(out, { x: s.x, y: s.y, z: s.z, o: null }); }
  const r = cast(ox, oy, oz, dx, dy, dz, range, me); return Object.assign(out, { x: ox+dx*r.t, y: oy+dy*r.t, z: oz+dz*r.t, o: r.o, far: r.t >= range });
}
// Once a frame: the dot, and the pull toward a target
function updateAim(dt) {
  const tank = me.car?.type === 'tank'; G.aim = null; if (me.dead || me.down > 0) return; const a = aimShot(), A = ASSIST[G.assist ?? 1]; if (!a) return; a.hot = hostile(a.o); G.aim = a;
  if (!A.pull || idleCam < .12 || !(input.fire || input.aim) || me.w === 4 && !tank) return; const t = findTarget(A.cone, camDir().clone(), tank ? 120 : WEAPONS[me.w].range || 120, me.x, me.y+(me.car ? me.car.s.h*.8 : 1.32), me.z); if (!t) return;
  const c = G.camera.position, x = t.x-c.x, y = t.y-c.y, z = t.z-c.z, k = 1-Math.exp(-A.pull*dt); G.cam.yaw = wrap(G.cam.yaw+wrap(Math.atan2(x, z)-G.cam.yaw)*k); if (!tank) G.cam.pitch = cl(G.cam.pitch+(Math.atan2(y, Math.hypot(x, z))-G.cam.pitch)*k, -1.1, .75);
}
function fire() {
  const { w, gs } = gunNow(), car = me.car, d = camDir().clone(); me.aimT = 1;
  if (car?.type === 'tank') { if (me.cd > 0) return; me.cd = 1.5; const a = car.tur+car.h, x = car.x+Math.sin(a)*5.4, z = car.z+Math.cos(a)*5.4; shell(x, car.y+1.95, z, Math.sin(a)*70, d.y*70+5, Math.cos(a)*70, me, 'shell'); car.vx -= Math.sin(a)*2; car.vz -= Math.cos(a)*2; shake.v = .4; return; }
  if (me.cd > 0 || (!w.auto && !input.fireP)) return; me.cd = w.rate;
  if (!me.car) me.h = G.cam.yaw;
  if (w.id === 'fists') {
    if (car) return; play('swing'); me.punch = .25; const t = G.peds.filter(p => p !== me && !p.dead && dist(p, me) < w.range && Math.abs(wrap(Math.atan2(p.x-me.x, p.z-me.z)-me.h)) < 1).sort((a, b) => dist(a, me)-dist(b, me))[0]; if (t) me.h = Math.atan2(t.x-me.x, t.z-me.z);
    if (t) { hurt(t, w.dmg, me, Math.sin(me.h)*5, Math.cos(me.h)*5, 'KNOCKOUT'); play('hit'); t.x += Math.sin(me.h)*.4; t.z += Math.cos(me.h)*.4; } else for (const c of G.cars) if (dist(c, me) < 3) { carHurt(c, 4, me); play('crash', .4); break; } return;
  }
  if (!(me.weapons[w.id] > 0)) { play('empty'); selectWeapon(1); return; } me.weapons[w.id]--; saveSoon();
  const { ox, oy, oz, dx, dy, dz, spread: k } = aimShot();
  flashAt(ox+dx, oy+dy, oz+dz, 30); puff(ox+dx*1.1, oy+dy, oz+dz*1.1, { n: 2, color: '#ffe08a', sp: .6, up: .3, size: .13, life: .07, g: 0 }); panic(me, 28); if (G.peds.some(p => p.f === 'civ' && !p.dead && dist(p, me) < 25)) crime(.6);
  if (w.id === 'grenade') { shell(ox, oy, oz, dx*19, dy*19+5, dz*19, me, 'grenade', 1+gs.dmg); play('swing'); return; } if (w.id === 'rocket') { shell(ox, oy, oz, dx*48, dy*48, dz*48, me, 'rocket', 1+gs.dmg); play('rocket'); return; }
  play(w.id); G.cam.pitch += w.dmg*.0004; for (let i = 0; i < (w.pellets || 1); i++) bullet(ox, oy, oz, dx+R(k, -k), dy+R(k, -k), dz+R(k, -k), w.range, w.dmg, me);
}
const shotGeo = new THREE.BoxGeometry(.2, .2, .6), shotMat = new THREE.MeshBasicMaterial({ color: '#ffb02e' }), nadeMat = new THREE.MeshBasicMaterial({ color: '#7fd8e8' });
function shell(x, y, z, vx, vy, vz, by, kind, pow = 1) { const m = new THREE.Mesh(shotGeo, kind === 'grenade' ? nadeMat : shotMat); G.scene.add(m); if (kind === 'shell') play('boom', cl(1-Math.hypot(x-me.x, z-me.z)/120, .1, .7)); G.shots.push({ x, y, z, vx, vy, vz, by, kind, pow, m, t: 0 }); }
function flyNade(s, dt) { s.vy -= 16*dt; s.x += s.vx*dt; s.y += s.vy*dt; s.z += s.vz*dt; const q = { x: s.x, z: s.z }, n = pushOut(q, .2, s.y); if (n) { if (Math.abs(n.x) > .5) s.vx *= -.4; else s.vz *= -.4; s.x = q.x; s.z = q.z; } const g = groundY(s.x, s.z)+.15; if (s.y < g) { s.y = g; s.vy *= -.35; s.vx *= .6; s.vz *= .6; } }
function updateShots(dt) {
  for (const s of G.shots) {
    s.t += dt; if (s.kind === 'shell') s.vy -= 6*dt; const v = Math.hypot(s.vx, s.vy, s.vz), st = v*dt; let hit = false;
    if (s.kind === 'grenade') { flyNade(s, dt); hit = s.t > 1.7; }
    else { const r = cast(s.x, s.y, s.z, s.vx/v, s.vy/v, s.vz/v, st, s.by); hit = r.t < st || s.t > 4; const k = Math.min(r.t, st)/v; s.x += s.vx*k; s.y += s.vy*k; s.z += s.vz*k; puff(s.x, s.y, s.z, { n: 1, color: '#c9d3d9', sp: .4, up: .3, size: .25, life: .5, g: 0, grow: .7 }); }
    s.m.position.set(s.x, s.y, s.z); s.m.lookAt(s.x+s.vx, s.y+s.vy, s.z+s.vz); if (hit) { s.gone = true; G.scene.remove(s.m); explode(s.x, Math.max(.1, s.y-.3), s.z, s.kind === 'grenade' ? 7 : 8, (s.kind === 'grenade' ? 130 : 170)*s.pow, s.by); }
  }
  G.shots = G.shots.filter(s => !s.gone);
}
function aiShoot(from, oy, t, dmg, range, acc, gun) {
  const ty = t === me && me.car ? me.car.y+.9 : (t.y || 0)+1.1, dx = t.x-from.x, dy = ty-oy, dz = t.z-from.z, l = Math.hypot(dx, dy, dz); const mv = t === me ? Math.hypot(me.car ? me.car.vx : me.vx, me.car ? me.car.vz : me.vz) : 0, k = (.035+mv*.0035+l*.0007)/acc;
  play(gun, vol(from)*.7); flashAt(from.x, oy, from.z, 12); for (let i = 0; i < (gun === 'shotgun' ? 4 : 1); i++) bullet(from.x, oy, from.z, dx/l+R(k, -k), dy/l+R(k, -k)*.6, dz/l+R(k, -k), range+8, dmg, from);
}

/* ---------------------------------------------------------------- pickups */
export const LOOT = { civ: .05, law: .1, gang: .14 }; // chance that someone drops a card, any card, when they go down. Card luck raises it.
export function drop(kind, x, z, n, fixed, card) { const m = makePickup(kind, kind === 'card' ? RARITY[CARDS[card].rarity].col : ''); G.scene.add(m); G.pickups.push({ kind, card: card || null, x, z, n: Math.ceil(n), m, fixed, t: 0, off: 0 }); }
// A card into the collection. The HUD shows it; an empty slot puts it straight on.
export function gain(id) { const fresh = addCard(id), c = CARDS[id]; if (fresh && SLOTS.includes(c.kind) && !S.fit[c.kind]) wear(id); if (fresh && c.gun && !(S.ammo[c.gun] > 0)) give(c.gun, WEAPONS.find(w => w.id === c.gun).pack); G.got.push({ id, fresh }); return fresh; }
function ammoBox() { for (const g of Object.values(G.gun)) if (g) give(g.gun, Math.ceil(WEAPONS.find(w => w.id === g.gun).pack*.6*(1+G.st.ammo))); }
function updatePickups(dt) {
  for (const p of G.pickups) {
    p.t += dt; if (p.fixed && dist(p, me) > 130) { p.m.visible = false; p.off = Math.max(0, p.off-dt); continue; } p.m.visible = true; if (p.off > 0) { p.off -= dt; p.m.visible = p.off <= 0; continue; } p.m.position.set(p.x, groundY(p.x, p.z)+.75+Math.sin(p.t*3)*.1, p.z); p.m.rotation.y = p.t*2;
    if (dist(p, me) < (me.car ? 2.6 : 1.3) && me.y < 2 && !me.dead) {
      if (p.kind === 'health') { if (me.hp >= me.max) continue; me.hp = Math.min(me.max, me.hp+p.n*me.max/100); } else if (p.kind === 'armor') { if (me.armor >= 100) continue; me.armor = 100; } else if (p.kind === 'cash') G.cash += p.n*(1+G.st.cash); else if (p.kind === 'ammo') ammoBox(); else if (p.kind === 'card') gain(p.card); else { give(p.kind, p.n*(1+G.st.ammo)); if (p.card) gain(p.card); }
      play(p.kind === 'cash' ? 'cash' : 'pickup'); if (p.kind !== 'cash' && !p.card) say(p.kind === 'health' ? 'PATCHED UP' : p.kind === 'armor' ? 'PADDED UP' : p.kind === 'ammo' ? 'AMMO' : WEAPONS.find(w => w.id === p.kind).name); if (p.fixed) { p.off = 60; p.m.visible = false; } else p.gone = true;
    } else if (!p.fixed && p.t > 40) p.gone = true;
  }
  G.pickups = G.pickups.filter(p => !p.gone || (G.scene.remove(p.m), false));
}

/* --------------------------------------------------------------- player */
// Somewhere clear to stand next to a vehicle: preferred door first, then the other, then the ends.
function doorSpot(c, side = 1, r = .4) {
  const s = Math.sin(c.h), k = Math.cos(c.h), w = c.s.wid/2+r+.15, l = c.s.len/2+r+.15;
  const spots = []; for (const f of [.3, -1.2, 1.5]) spots.push([side*w, f], [-side*w, f]); spots.push([0, -l], [0, l], [side*.7, -l], [-side*.7, l]);
  for (const [a, f] of spots) {
    const x = c.x+k*a+s*f, z = c.z-s*a+k*f, dx = x-c.x, dz = z-c.z, d = Math.hypot(dx, dz);
    if (overlaps(x, z, r, c.y) || rayWorld(c.x, c.y+.8, c.z, dx/d, 0, dz/d, d) < d) continue;
    if (G.cars.some(o => { if (o === c || o.gone || Math.abs(o.y-c.y) > 1.5) return false; const ex = x-o.x, ez = z-o.z, os = Math.sin(o.h), ok = Math.cos(o.h); return Math.abs(ex*os+ez*ok) < o.s.len/2+r && Math.abs(ex*ok-ez*os) < o.s.wid/2+r; })) continue;
    return { x, z };
  }
  return null;
}
function exitCar(force) {
  const c = me.car; if (!c) return; if (!force && Math.abs(speed(c)) > 14) { me.hp = Math.max(1, me.hp-Math.abs(speed(c))*.6); me.down = .6; }
  let q = doorSpot(c), roof = 0; if (!q) { q = { x: c.x, z: c.z }; roof = c.s.h+.1; } // completely boxed in: climb out through the roof
  me.onRoof = roof ? c : null; Object.assign(me, { x: q.x, z: q.z, y: roof ? c.y+roof : Math.max(c.y, groundY(q.x, q.z)), vx: roof ? 0 : c.vx*.4, vz: roof ? 0 : c.vz*.4, vy: 0, car: null }); if (c.driver === 'me') c.driver = null; c.idle = 0; me.m.root.visible = true; play('door'); engine(false, 0);
}
function enterCar(c) {
  if (c.driver === 'civ') { const q = doorSpot(c, -1) || me, p = newPed('civ'+Math.floor(R(12)), q.x, q.z, 'flee'); p.t = 10; p.from = me; crime(9); mayhem(50, c, 'CARJACKED'); } else if (c.driver) { const k = c.unit || 'cop'; const q = doorSpot(c, -1) || me, p = newPed(k, q.x, q.z, 'hunt'); p.angry = true; crime(c.s.law ? 20 : 4); mayhem(120, c, 'CARJACKED'); } else if (c.s.law) crime(12);
  if (sawCar(c.type)) say(CHASSIS[c.type].name.toUpperCase(), false, 'NEW IN YOUR COLLECTION'); c.driver = 'me'; c.crew = 0; me.car = c; me.onRoof = null; me.m.root.visible = false; play('door'); say(c.s.name.toUpperCase(), false, c.own ? 'YOURS' : ''); if (G.contract?.kind === 'steal' && c === G.contract.car && !G.contract.got) { G.contract.got = true; crime(25); Object.assign(G.contract, far(120, 280)); say('GET IT TO THE DROP', false, 'HOT PLATES'); }
}
// Garage, car lot or showroom door you are standing (or stopped) at
export function placeAt() { if (me.car?.leaving) { const q = near(W.places.garage, me); if (Math.hypot(q[0]-me.x, q[1]-me.z) < 9) return null; me.car.leaving = false; } if (me.car && Math.abs(speed(me.car)) > 3) return null; for (const k of me.car ? ['garage'] : ['garage', 'lot', 'showroom']) { const q = near(W.places[k], me); if (Math.hypot(q[0]-me.x, q[1]-me.z) < (me.car ? 6 : 4)) return k; } return null; }
// Why the car you are in cannot be kept, or '' if it can
export function cantKeep() { const c = me.car; if (!c) return 'Drive a car in to keep it.'; if (c.own) return 'This one is already yours.'; if (!CHASSIS[c.type]) return 'No government vehicles. Too much paperwork.'; if (G.contract?.car === c) return 'That one is spoken for. Finish the job.'; if (G.level) return 'Lose the heat first.'; if (S.cars.length >= GARAGE_MAX) return 'The garage is full. Sell one first.'; return S.cash < feeFor(c.type) ? 'You need $'+feeFor(c.type).toLocaleString()+' for the paperwork.' : ''; }
export function keepCar() { if (cantKeep()) return false; const c = me.car; S.cash -= feeFor(c.type); c.own = addCar(c.type, c.color); if (G.own && G.own !== c) removeCar(G.own); G.own = c; c.parked = false; tune(c); return true; }
export function driveOut(rec, at) {
  if (me.dead || me.car?.own === rec) return false; if (me.car) exitCar(true); if (G.own) removeCar(G.own); const q = at || near(W.places.garage, me), x = q[0], z = q[1]-4;
  for (const c of G.cars) if (Math.hypot(c.x-x, c.z-z) < 6 && c !== G.contract?.car) removeCar(c); G.cars = G.cars.filter(c => !c.gone); const c = newCar(rec.type, x, z, Math.PI/2, { color: rec.color, own: rec }); enterCar(c); c.leaving = true; Object.assign(me, { x, z }); return true;
}
export function dropOwn(rec) { if (G.own?.own !== rec) return; if (me.car === G.own) exitCar(true); if (G.own) removeCar(G.own); G.cars = G.cars.filter(c => !c.gone); }
export const buyAt = (type, color) => { const r = S.cash >= CHASSIS[type].price && addCar(type, color); if (r) G.cash -= CHASSIS[type].price; return r; };
function use() {
  const pl = !(me.car?.burn > 0) && placeAt(); if (pl && G.openPlace) return G.openPlace(pl);
  if (me.car) return exitCar(); if (!G.contract) for (const s of G.phones) if (dist(s, me) < 2.6) return startContract(s);
  let b = null, bd = 4.2; for (const c of G.cars) if (!c.wreck && c.hp > 0) { const d = dist(c, me)-c.s.len*.25; if (d < bd && Math.abs(c.y-me.y) < 2) { bd = d; b = c; } } if (b) enterCar(b);
}
const sprayFee = () => 75*Math.max(1, G.level); // the hotter you are, the more paint it takes
function updateMe(dt) {
  me.cd = (me.cd || 0)-dt; me.aimT = Math.max(0, (me.aimT || 0)-dt*1.2); me.punch = Math.max(0, (me.punch || 0)-dt);
  if (input.use) { input.use = false; if (!me.dead && me.down <= 0) use(); }
  const fwd = input.f, str = input.s;
  if (me.car) {
    const c = me.car; if (c.s.mend && c.hp < c.s.hp && !c.burn) c.hp = Math.min(c.s.hp, c.hp+c.s.mend*dt);
    if (c.s.nitro) { c.nit = c.nit ?? 1; c.boost = input.sprint && c.nit > 0 && fwd > 0 && !c.airT; if (c.boost) { c.nit -= dt*.4; if (c.nit <= 0) c.nit = -.15; const k = 34*c.s.nitro*dt; if (speed(c) < c.s.top*1.35) { c.vx += Math.sin(c.h)*k; c.vz += Math.cos(c.h)*k; } puff(c.x-Math.sin(c.h)*c.s.len*.5, c.y+.4, c.z-Math.cos(c.h)*c.s.len*.5, { n: 2, color: ['#7fe4ff', '#f4fafc', '#ffb02e'], sp: 1, up: .6, size: .22, life: .25, g: 0 }); } else c.nit = Math.min(1, c.nit+dt*.09); }
    drive(c, fwd, -str, input.jump, dt); Object.assign(me, { x: c.x, z: c.z, y: c.y, vx: c.vx, vz: c.vz, h: c.h }); const sp = speed(c); engine(true, cl(Math.abs(sp)/c.s.top+(fwd ? .12 : 0), .05, 1.1)); if (input.horn) { input.horn = false; play('horn'); for (const p of G.peds) if (p.f === 'civ' && dist(p, c) < 18 && !p.dead) { p.ai = 'flee'; p.t = 3; p.from = { x: c.x, z: c.z }; } }
    if (c.m.turret) { c.tur += cl(wrap(G.cam.yaw-c.h-c.tur), -1.8*dt, 1.8*dt); }
    idleCam += dt; revT = sp < -3 ? revT+dt : 0; if (idleCam > .9 && !input.aim && !input.fire && (sp > 3 || revT > 1.4)) { const want = revT ? c.h+Math.PI : c.h; G.cam.yaw += wrap(want-G.cam.yaw)*Math.min(1, dt*3.2); G.cam.pitch += (-.16-G.cam.pitch)*Math.min(1, dt*2); }
    const R0 = near(W.places.respray, c); if (Math.hypot(c.x-R0[0], c.z-R0[1]) < 5 && Math.abs(sp) < 6 && (G.level || c.hp < c.s.hp*.8) && !(G.sprayT > G.clock)) { if (c.s.law) { G.sprayT = G.clock+4; say('WE DON\'T DO GOVERNMENT WORK', false, 'SNOWJOB RESPRAY'); } else if (G.cash < sprayFee()) { G.sprayT = G.clock+4; say('COME BACK WITH $'+sprayFee(), false, 'SNOWJOB RESPRAY'); } else { const fee = sprayFee(), col = pick(CARCOL.filter(q => q !== c.color)); G.cash -= fee; c.color = col; paintVehicle(c.m, col); if (c.own) c.own.color = col; save(); say('-$'+fee, false, 'RESPRAYED'); c.hp = c.s.hp; c.burn = 0; G.sprayT = G.clock+8; puff(c.x, 1, c.z, { n: 40, color: ['#2fa7b8', '#f4fafc'], sp: 6, size: .5, life: 1.2, g: 1 }); if (G.level) cool(true); } }
  } else {
    engine(false, 0); input.horn = false; idleCam += dt; if (me.down > 0) { const k = Math.exp(-3.1*dt); me.down -= dt; me.vx *= k; me.vz *= k; } else {
      const y = G.cam.yaw, sn = Math.sin(y), cs = Math.cos(y); let dx = sn*fwd-cs*str, dz = cs*fwd+sn*str; const l = Math.hypot(dx, dz), sp = (input.aim ? 3 : input.sprint ? 9 : 5.6)*(1+G.st.speed); if (l > 1) { dx /= l; dz /= l; }
      if (l > .2 && idleCam > (G.touch ? .35 : 1.2) && !input.aim && !input.fire) { const a = wrap(Math.atan2(dx, dz)-y); if (Math.abs(a) < 2.4) G.cam.yaw = wrap(y+Math.sin(a)*(G.touch ? 1.5 : .6)*dt); } // drift round behind whoever is running, unless the player is looking about
      const k = Math.min(1, dt*(me.y > groundY(me.x, me.z)+.1 ? 2 : 11)); me.vx += (dx*sp-me.vx)*k; me.vz += (dz*sp-me.vz)*k; const face = input.aim || me.aimT > 0 ? y : l > .1 ? Math.atan2(dx, dz) : me.h; me.h += wrap(face-me.h)*Math.min(1, dt*12);
      if (input.jump && (me.onRoof ? me.vy <= 0 && me.y <= me.onRoof.y+me.onRoof.s.h+.02 : me.y <= groundY(me.x, me.z)+.02)) { me.vy = 7; me.y += .03; }
    }
    walkBody(me, dt); const moving = Math.hypot(me.vx, me.vz); me.phase += moving*dt*1.9; posePed(me.m, me.phase, cl(moving/6, 0, 1.1), me.punch > 0 ? 1 : me.w && (input.aim || me.aimT > 0) ? (me.w > 2 ? 2 : 1) : 0); me.m.body.rotation.x = me.down > 0 ? -1.4 : moving > 7 ? .14 : 0;
    me.m.root.position.set(me.x, me.y+(me.down > 0 ? .3 : 0), me.z); me.m.root.rotation.y = me.h;
  }
  const soon = me.cd > 0 && me.cd < .15; // a click just before the gun is ready counts when it is
  if ((input.fire || input.fireP) && !me.dead && me.down <= 0) fire(); if (!soon) input.fireP = false; if (G.clock-(G.lastHurt || 0) > 8 && me.hp < 50) me.hp = Math.min(50, me.hp+4*dt);
}
// Keep people outside vehicles. Fast cars are left to pedHits, which knocks them flying.
function carsBlock(p) {
  let hit = null;
  for (const c of G.cars) {
    if (p.onRoof === c) continue;
    const dx = p.x-c.x, dz = p.z-c.z; if (dx*dx+dz*dz > 25 || Math.abs(c.y-p.y) > 1.5 || c.vx*c.vx+c.vz*c.vz > 16) continue;
    const s = Math.sin(c.h), k = Math.cos(c.h), f = dx*s+dz*k, l = dx*k-dz*s, of = c.s.len/2+p.r-Math.abs(f), ol = c.s.wid/2+p.r-Math.abs(l); if (of <= 0 || ol <= 0) continue;
    if (ol < of) { const q = Math.sign(l || 1)*ol; p.x += k*q; p.z -= s*q; hit = { x: k*Math.sign(q), z: -s*Math.sign(q) }; } else { const q = Math.sign(f || 1)*of; p.x += s*q; p.z += k*q; hit = { x: s*Math.sign(q), z: k*Math.sign(q) }; }
  }
  return hit;
}
function walkBody(p, dt) {
  const nx = p.x+p.vx*dt, nz = p.z+p.vz*dt; if (groundY(nx, nz) <= p.y+.65) { p.x = nx; p.z = nz; } const car = carsBlock(p), n = pushOut(p, p.r, p.y); p.wall = n ? { x: n.x, z: n.z } : car; let g = groundY(p.x, p.z);
  if (p.onRoof) { const c = p.onRoof, dx = p.x-c.x, dz = p.z-c.z, s = Math.sin(c.h), k = Math.cos(c.h); if (c.gone || Math.abs(dx*s+dz*k) > c.s.len/2+p.r || Math.abs(dx*k-dz*s) > c.s.wid/2+p.r) p.onRoof = null; else g = c.y+c.s.h; } if (p.y > g+.02 || p.vy > 0) { p.vy -= 20*dt; p.y += p.vy*dt; if (p.y <= g) { p.y = g; p.vy = 0; } } else p.y = g;
}

/* ------------------------------------------------------------------ AI */
const corner = q => ({ x: blockC(q.i)+[-1, 1, 1, -1][q.k]*22, z: blockC(q.j)+[-1, -1, 1, 1][q.k]*22 });
function nextCorner(p) {
  const q = p.q; if (R() < .3) { const [di, dj, k] = [[-1, 0, 1], [0, -1, 2], [1, 0, 3], [0, 1, 0]][q.k], i = q.i+di, j = q.j+dj; if (i >= 0 && j >= 0 && i < N && j < N) { p.q = { i, j, k }; return; } } q.k = (q.k+p.side+4)%4;
}
function targetOf(p) { // law and gangs will happily fight each other
  if (p.tt > G.clock && p.tg && !p.tg.dead && !p.tg.gone) return p.tg; p.tt = G.clock+1+R(); let b = p.f === 'law' ? (G.level || p.angry ? me : null) : (p.angry || G.level > 1 || G.grudge > G.clock ? me : null), bd = b && !me.dead ? dist(me, p)*.55 : 1e9; if (me.dead) b = null;
  for (const q of G.peds) if (!q.dead && q.u && q.f !== p.f) { const d = dist(p, q); if (d < 22 && d < bd) { b = q; bd = d; } } return p.tg = b;
}
function updatePed(p, dt) {
  if (p.dead) {
    p.t += dt; p.down = Math.min(1.5, p.down+dt*7); p.vy -= 20*dt; p.x += p.vx*dt; p.z += p.vz*dt; p.y += p.vy*dt; pushOut(p, .3, p.y); const g = groundY(p.x, p.z)+.15; if (p.y < g) { const k = Math.exp(-21*dt); p.y = g; p.vy *= -.25; p.vx *= k; p.vz *= k; } p.m.body.rotation.x = -p.down; p.m.root.position.set(p.x, p.t > 10 ? p.y-(p.t-10)*.3 : p.y, p.z); if (p.t > 12 || dist(p, me) > 150) removePed(p); return;
  }
  const d = dist(p, me); if (d > 170) return removePed(p); let vx = 0, vz = 0, sp = 1.5, face = null; p.aim = 0; p.cd -= dt;
  if (p.ai === 'flee') { sp = 6.2; const a = Math.atan2(p.x-p.from.x, p.z-p.from.z)+Math.sin(p.phase*.3)*.4; vx = Math.sin(a); vz = Math.cos(a); p.t -= dt; if (p.t <= 0) { p.ai = 'walk'; p.q = null; } }
  else if (p.u) {
    const t = targetOf(p), u = p.u;
    if (t) {
      const td = dist(t, p), dx = (t.x-p.x)/(td || 1), dz = (t.z-p.z)/(td || 1); if (!(p.lt > G.clock)) { p.lt = G.clock+.25+R(.2); p.sees = td < 70 && los(p, t); if (t === me && p.f === 'law') { if (td < 90) G.met = true; if (p.sees && td < 55) G.seen = G.clock; } }
      const arrest = p.f === 'law' && t === me && G.level === 1 && !p.angry, want = arrest ? 1 : u.range*.45; sp = u.sp; face = Math.atan2(dx, dz); if (td > want || !p.sees) { vx = dx; vz = dz; if (p.wall || p.slide > G.clock) { if (p.wall) { p.slide = G.clock+.8; p.sn = { x: p.wall.x, z: p.wall.z }; } const s = p.side; vx = dx*.3-p.sn.z*s; vz = dz*.3+p.sn.x*s; if (R() < dt*.25) p.side *= -1; } } else if (!arrest) { vx = dz*p.side*.35; vz = -dx*p.side*.35; if (R() < dt*.5) p.side *= -1; }
      if (arrest) { if (td < 1.7 && !me.car && Math.hypot(me.vx, me.vz) < 6.5) { me.busted += dt*1.4; } else if (me.car && td < 3.2 && Math.abs(speed(me.car)) < 1.5) me.busted += dt*.8; }
      else if (p.sees && td < u.range) { p.aim = u.gun === 'pistol' ? 1 : 2; if (p.cd <= 0) { p.cd = u.rate*R(1.4, .8); if (u.gun === 'smg') { p.burst = (p.burst || 0)+1; if (p.burst > 5) { p.burst = 0; p.cd = 1.2; } } aiShoot(p, p.y+1.3, t, u.dmg, u.range, 1, u.gun); } }
      if (vx*vx+vz*vz > .01 && td > want) face = null;
    } else { walk(); if (p.f === 'law' && d > 70 && !G.level) return removePed(p); }
  } else walk();
  function walk() { if (!p.q) { const i = cl(Math.floor((p.x+H)/P), 0, N-1), j = cl(Math.floor((p.z+H)/P), 0, N-1); let b = 0, bd = 1e9; for (let k = 0; k < 4; k++) { const c = corner({ i, j, k }), e = dist(c, p); if (e < bd) { bd = e; b = k; } } p.q = { i, j, k: b }; } const c = corner(p.q), e = dist(c, p); if (e < 1.2) nextCorner(p); vx = (c.x-p.x)/(e || 1); vz = (c.z-p.z)/(e || 1); if (p.wall) { vx += p.wall.z; vz -= p.wall.x; } }
  const l = Math.hypot(vx, vz); if (l > 1) { vx /= l; vz /= l; } const k = Math.min(1, dt*8); p.vx += (vx*sp-p.vx)*k; p.vz += (vz*sp-p.vz)*k; walkBody(p, dt); const mv = Math.hypot(p.vx, p.vz); if (face === null && mv > .3) face = Math.atan2(p.vx, p.vz); if (face !== null) p.h += wrap(face-p.h)*Math.min(1, dt*9);
  p.phase += mv*dt*2.2; posePed(p.m, p.phase, cl(mv/5, 0, 1), p.aim); if (p.ai === 'flee') p.m.armL.rotation.x = p.m.armR.rotation.x = -2.8; p.m.root.position.set(p.x, p.y, p.z); p.m.root.rotation.y = p.h;
}
function pedHits() {
  for (const c of G.cars) {
    const v = Math.hypot(c.vx, c.vz); if (v < 4 || c.y > 1.6) continue; const s = Math.sin(c.h), k = Math.cos(c.h);
    for (const p of G.peds) { if (p.dead || p === me && me.car || p.hitBy === c && p.hitT > G.clock) continue; const dx = p.x-c.x, dz = p.z-c.z; if (Math.abs(dx*s+dz*k) < c.s.len/2+.35 && Math.abs(dx*k-dz*s) < c.s.wid/2+.3 && p.y < c.y+1.3) {
      if (c.driver !== 'me' && p.u && p.f === (c.s.law ? 'law' : c.driver)) { p.x += (dx*k-dz*s > 0 ? k : -k)*.3; p.z -= (dx*k-dz*s > 0 ? s : -s)*.3; continue; }
      p.hitBy = c; p.hitT = G.clock+.7; play('hit', vol(p)); if (p === me) { hurt(me, v*1.7, null); me.down = .8; me.vx = c.vx*.7; me.vz = c.vz*.7; me.vy = 4; me.y += .05; } else { hurt(p, v*7, c.driver === 'me' ? me : null, c.vx*.9, c.vz*.9, 'ROADKILL'); c.vx *= .96; c.vz *= .96; }
    } }
  }
}
/* road network driving */
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function nearestEdge(c) { const i = Math.round((c.x+H)/P), j = Math.round((c.z+H)/P), onV = Math.abs(c.x-road(cl(i, 0, N))) < Math.abs(c.z-road(cl(j, 0, N))); const s = Math.sin(c.h), k = Math.cos(c.h); if (onV) { const d = k > 0 ? 1 : -1, a = cl(d > 0 ? Math.floor((c.z+H)/P) : Math.ceil((c.z+H)/P), 0, N); return { i: cl(i, 0, N), j: a, d: d > 0 ? 1 : 3 }; } const d = s > 0 ? 1 : -1; return { i: cl(d > 0 ? Math.floor((c.x+H)/P) : Math.ceil((c.x+H)/P), 0, N), j: cl(j, 0, N), d: d > 0 ? 0 : 2 }; }
const okNode = (i, j) => i >= 0 && j >= 0 && i <= N && j <= N;
function steerTo(c, x, z, top, dt, hand) { const a = wrap(Math.atan2(x-c.x, z-c.z)-c.h), v = speed(c), want = top*(Math.abs(a) > .7 ? .4 : Math.abs(a) > .3 ? .7 : 1); drive(c, cl((want-v)*.4, -1, 1), cl(a*2.4, -1, 1), hand && Math.abs(a) > .9 && v > 12, dt); }
function follow(c, dt, top, goal) {
  if (!c.e || !okNode(c.e.i+DIRS[c.e.d][0], c.e.j+DIRS[c.e.d][1])) { c.e = nearestEdge(c); if (!okNode(c.e.i+DIRS[c.e.d][0], c.e.j+DIRS[c.e.d][1])) c.e.d = (c.e.d+2)%4; }
  const [dx, dz] = DIRS[c.e.d], ni = c.e.i+dx, nj = c.e.j+dz, ex = road(ni), ez = road(nj), left = (ex-c.x)*dx+(ez-c.z)*dz;
  if (c.nd === undefined) { const o = [0, 1, 3].map(k => (c.e.d+k)%4).filter(k => okNode(ni+DIRS[k][0], nj+DIRS[k][1])); if (goal) o.sort((a, b) => Math.hypot(road(ni+DIRS[a][0])-goal.x, road(nj+DIRS[a][1])-goal.z)-Math.hypot(road(ni+DIRS[b][0])-goal.x, road(nj+DIRS[b][1])-goal.z)); c.nd = goal ? o[0] : o.includes(c.e.d) && R() < .55 ? c.e.d : pick(o); if (c.nd === undefined) c.nd = (c.e.d+2)%4; }
  const turn = c.nd !== c.e.d, [tx, tz] = DIRS[c.nd], lane = 3.3; if (left < (turn ? (c.nd === (c.e.d+1)%4 ? 5 : -1) : 2)) { c.e = { i: ni, j: nj, d: c.nd }; c.nd = undefined; return follow(c, dt, top, goal); }
  const look = 7+Math.abs(speed(c))*.35, f = Math.min(left+3, look); let x = dx ? c.x+dx*f : ex-dz*lane, z = dz ? c.z+dz*f : ez+dx*lane; if (turn && left < look) { x = ex+tx*4-tz*lane; z = ez+tz*4+tx*lane; } steerTo(c, x, z, turn && left < 18 ? Math.min(top, 8.5) : top, dt, !!goal);
}
function blocked(c) {
  const s = Math.sin(c.h), k = Math.cos(c.h), reach = c.s.len/2+2.5+Math.abs(speed(c))*.55, chk = (o, r) => { const dx = o.x-c.x, dz = o.z-c.z, f = dx*s+dz*k; return f > 0 && f < reach+r && Math.abs(dx*k-dz*s) < 1.1+r*.5; };
  for (const o of G.cars) if (o !== c && chk(o, o.s.len*.45)) return true; for (const p of G.peds) if (!p.dead && !(p === me && me.car) && chk(p, .4)) return true; return false;
}
function unstick(c, dt) { const v = Math.hypot(c.vx, c.vz); if (c.rev > 0) { c.rev -= dt; drive(c, -1, c.side || 1, false, dt); return true; } if (v < 1.2) { c.stuck += dt; if (c.stuck > 1.4) { c.stuck = 0; c.rev = 1.1; c.side = pick([-1, 1]); c.e = null; c.nd = undefined; c.fails = (c.fails || 0)+1; } } else c.stuck = 0; return false; }
function unload(c, n) { if (c.hold > G.clock) return; c.hold = G.clock+.8; const had = c.crew; for (let i = 0; i < n && c.crew > 0; i++) { c.crew--; const q = doorSpot(c, i%2 ? 1 : -1); if (!q) { c.crew++; break; } const p = newPed(c.unit, q.x, q.z, 'hunt'); p.cd = R(1.2, .6); p.angry = p.f === 'gang'; } if (c.crew <= 0 && c.type !== 'tank') c.driver = null; if (c.crew < had) play('door', vol(c)); }
function updateCar(c, dt) {
  const d = dist(c, me), m = c.m; if (c !== me.car && d > (c.driver ? 190 : 210) && !(G.contract?.car === c)) return removeCar(c);
  if (c.wreck) { c.t += dt; drive(c, 0, 0, true, dt); if (R() < dt*6 && c.t < 12) puff(c.x, c.y+1, c.z, { n: 1, color: '#2b2d33', sp: .5, up: 2, size: .5, life: 1.5, g: -1, grow: .8 }); if (c.t > 25 && d > 30) return removeCar(c); }
  else if (c !== me.car) {
    if (!c.driver) { drive(c, 0, 0, true, dt); if (c.s.law || c.unit) { c.idle += dt; if (c.idle > 25 && d > 70 && !c.parked) return removeCar(c); } }
    else if (c.driver === 'civ') { if (c.scared > 0) c.scared -= dt; const b = blocked(c) && !(c.push > 0); if (b) { c.wait = (c.wait || 0)+dt; if (c.wait > 4) { c.wait = 0; c.push = 2; play('horn', vol(c)*.6); } drive(c, speed(c) > .5 ? -1 : 0, 0, false, dt); } else { c.push = Math.max(0, (c.push || 0)-dt); if (!unstick(c, dt)) follow(c, dt, c.scared > 0 ? 24 : 11); } }
    else { // pursuit
      const law = c.driver === 'law', hot = !me.dead && (law ? G.level > 0 : true), sees = d < 90 && (c.lt > G.clock ? c.sees : (c.lt = G.clock+.3, c.sees = los(c, me, 1.6, 1.2))); if (law && d < 90) G.met = true; if (law && sees && d < 45 && hot) G.seen = G.clock;
      if (!hot) follow(c, dt, 12); else { const ps = me.car ? Math.hypot(me.vx, me.vz) : 0, stopAt = me.car ? 9 : 17;
        if (c.type === 'tank') { if (d > 34 || !sees) { if (!unstick(c, dt)) follow(c, dt, 14, me); } else drive(c, 0, 0, true, dt); const a = Math.atan2(me.x-c.x, me.z-c.z); c.tur += cl(wrap(a-c.h-c.tur), -1.3*dt, 1.3*dt); c.cd -= dt; if (c.cd < 0 && sees && d < 75 && Math.abs(wrap(a-c.h-c.tur)) < .08) { c.cd = 4.2; const y = a+R(.05, -.05), T = d/60; shell(c.x+Math.sin(y)*5.4, c.y+1.95, c.z+Math.cos(y)*5.4, Math.sin(y)*60, (me.y+.8-c.y-1.95)/T+3*T, Math.cos(y)*60, c, 'shell'); } }
        else if (d < stopAt && ps < 4 && sees) { drive(c, 0, 0, true, dt); if (Math.hypot(c.vx, c.vz) < 2.5) { if (G.peds.filter(p => p.u && !p.dead).length < 14) unload(c, 4); } }
        else if (!unstick(c, dt)) { if (sees && d < 42) { const T = cl(d/30, 0, .9); steerTo(c, me.x+me.vx*T, me.z+me.vz*T, c.s.top, dt, true); c.e = null; c.nd = undefined; } else follow(c, dt, c.s.top*.75, me); }
        if (c.type !== 'tank' && sees && d < 32 && c.crew > 0 && (G.level > 1 || !law)) { c.cd -= dt; if (c.cd < 0) { const u = UNIT[c.unit]; c.cd = u.gun === 'smg' ? .28 : 1.1; if (R() < .12) c.cd = 1.5; aiShoot(c, c.y+c.s.h*.85, me, u.dmg, 34, .55, u.gun); } }
        if ((c.fails || 0) > 4 && d > 40) return removeCar(c); }
    }
  }
  if (c.gone) return; if (c.burn > 0) { c.burn -= dt; puff(c.x+Math.sin(c.h)*c.s.len*.3, c.y+1, c.z+Math.cos(c.h)*c.s.len*.3, { n: 1, color: ['#ffb02e', '#ff6a2e', '#2b2d33'], sp: 1, up: 3, size: .4, life: .6, g: -2 }); if (c.burn <= 0) wreck(c); } else if (!c.wreck && c.hp < c.s.hp*.4 && R() < dt*9) puff(c.x+Math.sin(c.h)*c.s.len*.35, c.y+1, c.z+Math.cos(c.h)*c.s.len*.35, { n: 1, color: '#6b7680', sp: .5, up: 2, size: .3, life: 1, g: -1, grow: .6 });
  const v = speed(c), hl = c.s.len*.35, s = Math.sin(c.h), k = Math.cos(c.h), tp = c.airT > .05 ? cl(-c.vy*.03, -.3, .4) : Math.atan2(groundY(c.x-s*hl, c.z-k*hl)-groundY(c.x+s*hl, c.z+k*hl), hl*2); c.pitch += (cl(tp, -.5, .5)-c.pitch)*Math.min(1, dt*10); c.lean += (cl(c.steer*v*.004, -.09, .09)-c.lean)*Math.min(1, dt*6);
  m.root.position.set(c.x, c.y+(c.pitch < -.05 || c.pitch > .05 ? .25 : 0), c.z); m.root.rotation.y = c.h; m.tilt.rotation.set(c.pitch, 0, c.lean); c.roll += v*dt/.4; m.wheels.forEach((w, i) => { w.rotation.x = c.roll; w.rotation.y = i < 2 ? c.steer*.45 : 0; }); if (m.turret) m.turret.rotation.y = c.tur; if (m.siren && !c.wreck) { const on = c.driver === 'law' && G.level > 0, f = Math.floor(G.clock*7)%2; m.siren.forEach((q, i) => q.material.color.set(on ? (f === i ? q.userData.c : '#222') : '#555')); }
}
function carHits() {
  const A = G.cars; for (let i = 0; i < A.length; i++) for (let j = i+1; j < A.length; j++) {
    const a = A[i], b = A[j], dx = b.x-a.x, dz = b.z-a.z, rr = (a.s.len+b.s.len)/2; if (dx*dx+dz*dz > rr*rr || Math.abs(a.y-b.y) > 1.6) continue;
    for (const p of [.3, -.3]) for (const q of [.3, -.3]) { const ax = a.x+Math.sin(a.h)*a.s.len*p, az = a.z+Math.cos(a.h)*a.s.len*p, bx = b.x+Math.sin(b.h)*b.s.len*q, bz = b.z+Math.cos(b.h)*b.s.len*q; let nx = bx-ax, nz = bz-az; const d = Math.hypot(nx, nz), r = (a.s.wid+b.s.wid)*.54; if (d >= r || d < .01) continue; nx /= d; nz /= d; const ma = a.s.mass, mb = b.s.mass, t = ma+mb, o = r-d; a.x -= nx*o*mb/t; a.z -= nz*o*mb/t; b.x += nx*o*ma/t; b.z += nz*o*ma/t;
      const rv = (b.vx-a.vx)*nx+(b.vz-a.vz)*nz; if (rv < 0) { const J = -rv*1.3/t; a.vx -= nx*J*mb; a.vz -= nz*J*mb; b.vx += nx*J*ma; b.vz += nz*J*ma; a.spin += cl((nx*Math.cos(a.h)-nz*Math.sin(a.h))*-p*J*mb*.5, -2.5, 2.5); b.spin += cl((nx*Math.cos(b.h)-nz*Math.sin(b.h))*q*J*ma*.5, -2.5, 2.5); if (-rv > 4) { const mine = a === me.car || b === me.car; if (mine) { const other = a === me.car ? b : a; blame(other, me); if (me.car.s.ram) carHurt(other, -rv*me.car.s.ram*1.6, me); if (other.driver && other.driver !== 'me') { crime(other.s.law ? 5 : 1.5); mayhem(15, other, 'CRASH'); if (other.driver === 'civ') other.scared = 5; } } if (ma > 8 && -rv > 4) carHurt(b, 90, a === me.car ? me : null); if (mb > 8 && -rv > 4) carHurt(a, 90, b === me.car ? me : null); } crash(a, -rv*mb/t*1.5); crash(b, -rv*ma/t*1.5); } }
  }
}
/* ------------------------------------------------------------- helicopter */
function updateHeli(dt) {
  let e = G.heli; if (!e) return; e.t += dt; const d = dist(e, me);
  if (e.hp <= 0) { if (!e.fall) { e.fall = 1; e.vy = 1; if (e.by === me) { crime(40); mayhem(1200, e, 'BIRD DOWN'); } } e.vy -= 9*dt; e.y += e.vy*dt; e.m.root.rotation.y += dt*7; e.m.root.rotation.z = .3; e.x += e.vx*dt; e.z += e.vz*dt; e.m.root.position.set(e.x, e.y, e.z); puff(e.x, e.y+1, e.z, { n: 2, color: ['#2b2d33', '#ff6a2e'], sp: 1, size: .6, life: 1, g: -1 }); if (e.y < rayGround(e)) { explode(e.x, Math.max(.2, e.y), e.z, 11, 160, null); G.scene.remove(e.m.root); G.heli = null; G.heliT = G.clock+25; } return; }
  const away = G.level < 4 || me.dead, a = e.t*.35, tx = away ? e.x+200 : me.x+Math.sin(a)*24+me.vx*.6, tz = away ? e.z+120 : me.z+Math.cos(a)*24+me.vz*.6; e.vx += (cl(tx-e.x, -26, 26)-e.vx)*dt*1.1; e.vz += (cl(tz-e.z, -26, 26)-e.vz)*dt*1.1; e.x += e.vx*dt; e.z += e.vz*dt; const hy = blockType(e.x, e.z) === 'D' || blockType(e.x, e.z) === 'T' ? 74 : 26; e.y += (hy-e.y)*dt*.9;
  if (away && d > 220) { G.scene.remove(e.m.root); G.heli = null; return; } e.m.root.position.set(e.x, e.y, e.z); e.m.root.rotation.set(0, Math.atan2(me.x-e.x, me.z-e.z), 0); e.m.rotor.rotation.y += dt*28; e.m.beam.visible = W.night > .3 && !away; e.m.beam.scale.y = e.y/30*1.1; e.m.beam.scale.x = e.m.beam.scale.z = e.y/30; e.m.beam.rotation.x = -Math.atan2(d, e.y);
  if (!(e.lt > G.clock)) { e.lt = G.clock+.3; e.sees = !away && d < 50 && los(e, me, -1, 1.2); } if (e.sees) { G.seen = G.clock; e.cd -= dt; if (e.cd < 0) { e.n = (e.n || 0)+1; e.cd = e.n%9 === 0 ? 2.2 : .13; aiShoot(e, e.y-.6, me, 4, 100, .9, 'smg'); } }
}
const rayGround = e => W.colliders.some(c => e.x > c.x0 && e.x < c.x1 && e.z > c.z0 && e.z < c.z1 && e.y < c.h) ? 1e3 : .6;

/* ------------------------------------------------------------- spawning */
function inView(x, z) { const a = Math.atan2(x-me.x, z-me.z); return Math.abs(wrap(a-G.cam.yaw)) < .9; }
function roadSpot(min, max, hide = true) { for (let t = 0; t < 24; t++) { const i = Math.floor(R(N+1)), k = Math.floor(R(N)), f = R(.8, .2), v = R() < .5, dir = R() < .5 ? 1 : -1; const x = v ? road(i)-dir*3.3 : road(k)+f*P, z = v ? road(k)+f*P : road(i)+dir*3.3, d = Math.hypot(x-me.x, z-me.z); if (d < min || d > max || (hide && d < 110 && inView(x, z)) || G.cars.some(c => Math.hypot(c.x-x, c.z-z) < 9)) continue; return { x, z, h: v ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI/2 : -Math.PI/2) }; } return null; }
function spawner(dt) {
  spawnT -= dt; forceT -= dt; const q = G.quality;
  if (spawnT <= 0) {
    spawnT = .35; const civ = G.cars.filter(c => c.driver === 'civ').length, walkers = G.peds.filter(p => p.f === 'civ' && !p.dead).length; if (civ < 6+q*5) { const s = roadSpot(70, 165); if (s) { const c = newCar(pick(['mule', 'mule', 'mule', 'firstcar', 'firstcar', 'smug', 'smug', 'breadbox', 'breadbox', 'hauler', 'hauler', 'schoolrun', 'schoolrun', 'hearse', 'shiv', 'plow', 'divorce', R() < .25 ? 'trustfund' : 'influencer']), s.x, s.z, s.h, { driver: 'civ' }); c.vx = Math.sin(s.h)*8; c.vz = Math.cos(s.h)*8; } }
    if (walkers < 8+q*8) { const a = R(6.28), d = R(85, 38), x = me.x+Math.sin(a)*d, z = me.z+Math.cos(a)*d; if (Math.abs(x) < H && Math.abs(z) < H && !(d < 70 && inView(x, z) && los({ x, z }, me))) { const i = cl(Math.floor((x+H)/P), 0, N-1), j = cl(Math.floor((z+H)/P), 0, N-1), k = Math.floor(R(4)), c = corner({ i, j, k }), e = corner({ i, j, k: (k+1)%4 }), f = R(), w = blockType(x, z) === 'W' && G.peds.filter(p => p.f === 'gang' && !p.dead).length < 5; newPed(w ? (x+z < 0 ? 'magpie' : 'choir') : 'civ'+Math.floor(R(12)), c.x+(e.x-c.x)*f, c.z+(e.z-c.z)*f); } }
    for (const p of W.parking) if (!(p.car && !p.car.gone && dist(p.car, { x: p[0], z: p[1] }) < 60)) { const d = Math.hypot(p[0]-me.x, p[1]-me.z); if (d < 150 && d > 60 && R() < .3 && !G.cars.some(c => Math.hypot(c.x-p[0], c.z-p[1]) < 5)) { p.car = newCar(p[3] || pick(['mule', 'firstcar', 'hauler', 'schoolrun', 'smug', 'shiv']), p[0], p[1], p[2]); p.car.parked = true; } }
  }
  if (forceT <= 0 && !me.dead) {
    forceT = Math.max(2, 5-G.level*.5); const F = FORCE[G.level], n = (t, g) => G.cars.filter(c => !c.wreck && c.driver === g && (g === 'gang' || c.type === t)).length, send = (t, unit, crew, g, o = {}) => { const s = roadSpot(60, 130) || roadSpot(60, 150, false); if (s) newCar(t, s.x, s.z, s.h, { driver: g, unit, crew, ...o }); };
    if (n('cruiser', 'law') < F[0]) send('cruiser', 'cop', 2, 'law'); if (n('tacvan', 'law') < F[1]) send('tacvan', 'tac', 4, 'law'); if (n('apc', 'law') < F[2]) send('apc', 'rime', 4, 'law'); if (n('tank', 'law') < F[3]) send('tank', 'rime', 1, 'law');
    if (n('', 'gang') < F[5] && R() < .6) { const mag = R() < .5; send(mag ? 'shiv' : 'hauler', mag ? 'magpie' : 'choir', mag ? 2 : 3, 'gang', { color: mag ? '#1a1c20' : '#8c3b1c' }); if (!G.warned) { G.warned = true; say('THERE\'S A PRICE ON YOUR HEAD', false, 'GANG HIT SQUAD'); } }
    if (F[4] && !G.heli && G.clock > (G.heliT || 0)) { const m = makeHeli(); G.scene.add(m.root); const a = R(6.28); G.heli = { x: me.x+Math.sin(a)*140, z: me.z+Math.cos(a)*140, y: 60, vx: 0, vz: 0, vy: 0, hp: 220, m, t: a, cd: 2, f: 'law' }; say('EYES IN THE SKY', false, 'RIMEGUARD'); }
  }
}

/* ------------------------------------------------------------- contracts */
export function setupCity() {
  for (const q of W.places.clinic) drop('health', q[0], q[1], 100, true); G.phones = []; for (const [x, z] of W.spots) if (G.phones.every(p => Math.hypot(p.x-x, p.z-z) > 170)) G.phones.push({ x, z });
  const ids = Object.keys(NPCS), byHome = [...G.phones].sort((a, b) => Math.hypot(a.x-G.home[0], a.z-G.home[1])-Math.hypot(b.x-G.home[0], b.z-G.home[1])); ids.forEach((k, i) => { if (byHome[i*2]) byHome[i*2].npc = k; }); G.done = Math.min(10, S.jobs); const bs = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) bs.push([blockC(i), blockC(j)]);
  const kinds = ['health', 'ammo', 'armor', 'ammo', 'health', 'ammo', 'health', 'armor']; bs.forEach(([x, z], i) => { const b = blockType(x, z); if ((i*7+Math.floor(i/N)*3)%5 === 0 && b !== 'I') { const k = kinds[Math.floor(i*.618)%8]; drop(k, x+(i%4 ? 21 : -21), z+(i%3 ? 15 : -15), k === 'health' ? 60 : WEAPONS.find(w => w.id === k)?.pack || 1, true); } });
}
// A spot on a road between min and max away, or the nearest thing to it
function far(min, max) { const l = []; for (let i = 0; i <= N; i++) for (let k = 0; k < N; k++) { const x = road(i), z = blockC(k), d = Math.hypot(x-me.x, z-me.z); l.push({ x, z, off: Math.max(0, min-d, d-max) }); } const ok = l.filter(q => !q.off), { x, z } = ok.length ? pick(ok) : l.reduce((a, b) => b.off < a.off ? b : a); return { x, z }; }
let lastKind = '';
function startContract(at) {
  const npc = at?.npc || pick(Object.keys(NPCS));
  const kind = pick(['steal', 'courier', 'gang', 'heat'].filter(k => k !== lastKind)), pay = Math.round((400+G.done*80)*({ heat: 1.6, gang: 1.4 }[kind] || 1)/10)*10; lastKind = kind; let c;
  if (kind === 'steal') { const a = far(90, 190), car = newCar(pick(['shiv', 'plow', 'hauler']), a.x+3.3, a.z, 0, { color: '#ff7fb0' }); car.parked = true; c = { title: 'HOT PLATES', text: `Boost the pink ${car.s.name}`, car, x: a.x, z: a.z, time: 90 }; }
  if (kind === 'courier') c = { title: 'COLD CALL', text: 'Hit every drop before time runs out', n: 4+Math.min(4, G.done), time: 48, ...far(80, 170) };
  if (kind === 'gang') { const a = far(80, 170), g = pick(['magpie', 'choir']), n = 4+Math.min(4, Math.floor(G.done/3)); c = { title: 'BAD BLOOD', text: `Put ${n} ${g === 'magpie' ? 'Magpies' : 'Iron Choir'} on ice`, n, g, ...a, time: 150 }; S.ammo.pistol = Math.max(S.ammo.pistol || 0, 40); if (me.w === 0) selectWeapon(0, 1); }
  if (kind === 'heat') c = { title: 'HEAT STROKE', goal: G.done < 8 ? 2 : 3, text: `Reach ${HEAT_NAMES[G.done < 8 ? 2 : 3]}, then lose the heat. A car and a respray help`, stage: 0, time: 300, x: null };
  G.contract = { npc, pay, ...c }; G.contract.kind = kind; play('pickup'); say(c.title, 'start', c.text); say(NPCS[npc].offer, false, NPCS[npc].name.toUpperCase());
}
function endContract(ok) { const c = G.contract; G.contract = null; if (c.car && c.car !== me.car) c.car.parked = false; if (ok) { G.done = Math.min(10, G.done+1); G.cash += c.pay; mayhem(250, me, 'JOB DONE'); play('win'); say('CONTRACT DONE', 'end', '+$'+c.pay); const npc = c.npc || 'frost'; say(NPCS[npc].done, false, NPCS[npc].name.toUpperCase()); for (const id of jobCards(npc, (G.st.luck || 0)+(me.car?.s.luck || 0))) gain(id); for (const l of sold.splice(0)) say('SOLD '+CARDS[l.id].name.toUpperCase(), false, '+$'+l.price); } else { play('lose'); say('CONTRACT BLOWN', 'end', c.title); } }
function updateContract(dt) {
  const c = G.contract; if (!c) return; c.time -= dt; if (c.time <= 0) return endContract(false);
  if (c.kind === 'steal') { if (c.car.wreck || c.car.gone) return endContract(false); if (!c.got) { c.x = c.car.x; c.z = c.car.z; } else if (me.car === c.car && dist(me, c) < 6) { endContract(true); } }
  if (c.kind === 'courier' && dist(me, c) < 6) { c.n--; play('pickup'); if (c.n <= 0) return endContract(true); c.time += 12; Object.assign(c, far(70, 150)); say(c.n+' TO GO'); }
  if (c.kind === 'gang') { if (c.n <= 0) return endContract(true); const d = dist(me, c); if (d < 75) G.grudge = G.clock+20; if (d < 120 && G.peds.filter(p => p.job === c && !p.dead && !p.gone).length < Math.min(c.n, 4)) { // out of sight if at all possible
    c.wait = (c.wait || 0)+dt; for (let t = 0; t < 6; t++) { const q = { x: c.x+R(26, -26), z: c.z+R(26, -26) }; pushOut(q, .5); const e = dist(q, me); if (e < 12 || c.wait < 4 && e < 85 && inView(q.x, q.z) && los({ x: q.x, z: q.z }, me)) continue; newPed(c.g, q.x, q.z, 'hunt').job = c; c.wait = 0; break; } } }
  if (c.kind === 'heat') { if (c.stage === 0 && G.level >= (c.goal || 3)) { c.stage = 1; c.text = 'Now lose the heat'; say('NOW DISAPPEAR', false, c.title); } else if (c.stage && G.level === 0) return endContract(true); }
}

/* ------------------------------------------------------------- lifecycle */
function die(how) { if (me.dead) return; me.dead = true; me.deadT = 0; G.how = how; if (how === 'wasted') { if (me.car) exitCar(true); me.m.body.rotation.x = -1.5; me.m.root.position.set(me.x, me.y+.2, me.z); play('lose'); } else play('door'); engine(false, 0); G.cash = Math.floor(G.cash*(how === 'busted' ? .8 : .9)); G.run = { score: G.mayhem, level: G.peak || 0, wrecks: G.wrecks, how }; G.newBest = G.mayhem > G.best; if (G.newBest) G.best = G.mayhem; G.onEnd?.(); }
export function respawn() {
  for (const s of G.shots) G.scene.remove(s.m); G.shots = []; G.hurtT = G.hitT = G.comboT = 0; G.lastHurt = -99; G.msgs.length = G.pops.length = 0; shake.v = 0;
  const at = G.how === 'restart' ? G.home : near(G.how === 'busted' ? W.places.station : W.places.clinic, me); if (me.car) exitCar(true); if (G.contract) G.contract = null; for (const p of G.peds) if (p !== me && p.u) removePed(p); for (const c of G.cars) if (c.driver === 'law' || c.driver === 'gang') removeCar(c); if (G.heli) { G.scene.remove(G.heli.m.root); G.heli = null; }
  if (G.own) removeCar(G.own); spawnPlayer(at[0], at[1]); me.safe = G.clock+3; Object.assign(G, { heat: 0, level: 0, peak: 0, mayhem: 0, combo: 1, wrecks: 0, grudge: 0, warned: false }); selectWeapon(0, 0); me.prev = undefined; G.cam.yaw = 0; G.cam.pitch = -.12;
}
// Brand new run: traffic, street furniture, pickups and the score start again. Cards, cars and cash are yours to keep.
export function restart() {
  G.how = 'restart'; respawn(); for (const c of G.cars) removeCar(c); for (const p of G.peds) if (p !== me) removePed(p); G.cars = []; G.peds = [me];
  for (const p of G.pickups) if (p.fixed) p.off = 0; else G.scene.remove(p.m); G.pickups = G.pickups.filter(p => p.fixed); for (const p of W.parking) p.car = null; resetProps();
  G.own = null; Object.assign(G, { snowmen: 0, sprayT: 0, heliT: 0, ds: '', dsT: 0 }); G.cam.yaw = 2.6; W.time = .77; starterCar();
}
export function starterCar() { newCar('smug', G.home[0]+5, G.home[1]-3, Math.PI, { color: '#e0b14e' }).parked = true; }
export function look(dx, dy) { if (G.aim?.hot) { const k = ASSIST[G.assist ?? 1].drag; dx *= k; dy *= k; } // the view moves slower across a target
  G.cam.yaw = wrap(G.cam.yaw-dx); G.cam.pitch = cl(G.cam.pitch-dy, -1.1, .75); idleCam = 0; }
/* The follow camera. A padded sweep from the player back to where the camera wants to be says how far it may go. Feelers either
   side start pulling it in before a corner arrives, and it glides back out slowly. Squeezed against a wall it climbs and looks
   down over the player instead of pushing into their head; with a gun up it stays level so the crosshair stays true. */
const C = { d: 6, off: 0, y: null, lift: 0, tilt: 0, hop: 0, x: 0, z: 0, bx: 0, bz: 0, car: null }, PAD = .3, ease = (r, dt) => 1-Math.exp(-r*dt);
export function updateCamera(dt) {
  const cam = G.camera, car = me.car, v = car ? Math.hypot(car.vx, car.vz) : 0, aim = input.aim && !car, armed = !car && (input.aim || input.fire || me.aimT > 0), want = car ? car.s.len*1.15+3.2+v*.05 : aim ? 2.5 : 4.8, top = me.y+(car ? car.s.h+1 : 1.75);
  if (C.y === null || Math.hypot(me.x-C.x, me.z-C.z) > 12) Object.assign(C, { d: want, off: 0, y: top, lift: 0, tilt: 0, hop: 0, bx: 0, bz: 0, car });
  if (C.car !== car) { // getting in or out: glide across rather than jump, if nothing is in the way
    const x = C.x+C.bx-me.x, z = C.z+C.bz-me.z, l = Math.hypot(x, z); C.car = car; const free = l > .01 && rayWorld(me.x, top, me.z, x/l, 0, z/l, l, PAD) >= l; C.bx = free ? x : 0; C.bz = free ? z : 0;
  } else if (C.bx || C.bz) { const k = 1-ease(7, dt); C.bx *= k; C.bz *= k; if (Math.hypot(C.bx, C.bz) < .01) C.bx = C.bz = 0; }
  C.x = me.x; C.z = me.z; C.y = Math.abs(top-C.y) > 3 ? top : C.y+(top-C.y)*ease(14, dt); const px = me.x+C.bx, pz = me.z+C.bz;

  // standing with a wall behind and not looking about: swing round to the open side
  const back = (a, max, ax = px, az = pz) => { const c = Math.cos(G.cam.pitch), y = G.cam.yaw+a; return rayWorld(ax, C.y, az, -Math.sin(y)*c, -Math.sin(G.cam.pitch), -Math.cos(y)*c, max, PAD); };
  if (!car && !armed && !me.dead && idleCam > .7 && Math.hypot(me.vx, me.vz) < 1 && C.d < want*.6) { const l = back(-.6, want), r = back(.6, want); if (Math.abs(l-r) > .3) G.cam.yaw = wrap(G.cam.yaw+(r > l ? 1 : -1)*.9*dt); }

  const d = camDir(), sx = -Math.cos(G.cam.yaw), sz = Math.sin(G.cam.yaw), side = car ? 0 : aim ? .75 : .5, room = side ? Math.min(side, rayWorld(px, C.y, pz, sx, 0, sz, side+.1, .42)) : 0; C.off = Math.min(side ? room : 9, C.off+(room-C.off)*ease(8, dt)); const ox = px+sx*C.off, oz = pz+sz*C.off;
  const clear = rayWorld(ox, C.y, oz, -d.x, -d.y, -d.z, want, PAD); let soft = clear; if (!aim) for (const [a, slack] of [[.16, .3], [.36, 1.1], [.62, 2.4]]) soft = Math.min(soft, back(a, want, ox, oz)+slack, back(-a, want, ox, oz)+slack);
  const run = Math.hypot(me.vx, me.vz); if (run > 1) for (const [t, slack] of [[.12, .3], [.28, 1.2]]) { // and where the player will be in a moment, for running or driving past a corner
    const ux = me.vx/run, uz = me.vz/run, l = Math.max(0, rayWorld(ox, C.y, oz, ux, 0, uz, run*t+.1, PAD)-.1); soft = Math.min(soft, back(0, want, ox+ux*l, oz+uz*l)+slack);
  }
  for (const c of G.cars) if (c !== car && c.s.h > 1.6) { const t = carRay(c, ox, C.y, oz, -d.x, -d.y, -d.z, want); if (t < want && t > .8) soft = Math.min(soft, Math.max(.8, t-.4)); } // vans and tanks may block the view, but never make it jump
  C.d = Math.min(clear, C.d+(soft-C.d)*ease(soft < C.d ? 16 : 3.5, dt)); const D = Math.max(0, d.y > .01 ? Math.min(C.d, (C.y-me.y-.4)/d.y) : C.d);

  const near = car ? 1 : .2, q = cl(1-(C.d-near)/(Math.min(want, aim ? 2.5 : 4.8+(car ? want-4.8 : 0))*.72-near), 0, 1), s2 = q*q*(3-2*q); C.lift += (s2*(armed ? .45 : 1.3)-C.lift)*ease(8, dt); C.tilt += ((armed ? 0 : s2*cl(G.cam.pitch+.75, 0, .42))-C.tilt)*ease(armed ? 16 : 8, dt);
  const x = ox-d.x*D, z = oz-d.z*D; let y = C.y-d.y*D+C.lift, need = 0, must = 0; const floor = groundY(x, z); need = Math.max(0, floor+.4-y); must = Math.max(0, floor+.15-y);
  for (const c of G.cars) { // never sit inside a vehicle: rise over its roof, in good time if possible
    if (c === car) continue; const ax = x-c.x, az = z-c.z, sn = Math.sin(c.h), k = Math.cos(c.h), l = Math.abs(ax*sn+az*k)-c.s.len/2, w = Math.abs(ax*k-az*sn)-c.s.wid/2; if (l > 1 || w > 1 || y < c.y-.5) continue; const up = c.y+c.s.h+.7-y; need = Math.max(need, up); if (l < .35 && w < .35) must = Math.max(must, up);
  }
  C.hop = Math.max(must, C.hop+(need-C.hop)*ease(need > C.hop ? 12 : 4, dt)); y += C.hop;
  const s = shake.v*.5; cam.position.set(x+R(s, -s), y+R(s, -s), z+R(s, -s)); if (s > .01) pushOut(cam.position, .25, cam.position.y);
  const p = Math.max(-1.35, G.cam.pitch-C.tilt), cp = Math.cos(p); cam.lookAt(cam.position.x+Math.sin(G.cam.yaw)*cp, cam.position.y+Math.sin(p), cam.position.z+Math.cos(G.cam.yaw)*cp);
  const fov = 64+(car ? Math.min(16, v*.4) : aim ? -14 : input.sprint ? 4 : 0); if (Math.abs(cam.fov-fov) > .1) { cam.fov += (fov-cam.fov)*ease(6, dt); cam.updateProjectionMatrix(); }
  me.m.root.visible = !car && Math.hypot(cam.position.x-me.x, cam.position.y-me.y-1.6, cam.position.z-me.z) > .75;
}
export function update(dt) {
  G.clock += dt; G.hurtT = Math.max(0, (G.hurtT || 0)-dt); G.hitT = Math.max(0, (G.hitT || 0)-dt); me.busted = Math.max(0, (me.busted || 0)-dt*.5);
  if (!me.dead) { updateMe(dt); updateAim(dt); } else { G.aim = null; { me.deadT += dt; if (me.car) drive(me.car, 0, 0, true, dt); } }
  for (const p of G.peds) if (p !== me && !p.gone) updatePed(p, dt); for (const c of [...G.cars]) if (!c.gone) updateCar(c, dt); carHits(); pedHits(); const junk = G.cars.filter(c => c.wreck && !c.gone); if (junk.length > 12) removeCar(junk.reduce((a, b) => b.t > a.t ? b : a)); G.peds = G.peds.filter(p => !p.gone); G.cars = G.cars.filter(c => !c.gone); updateShots(dt); updateHeli(dt); updatePickups(dt); spawner(dt); if (!me.dead) updateContract(dt);
  if (me.busted > 2 && !me.dead) die('busted'); if ((G.comboT -= dt) <= 0) G.combo = 1; if (G.level && !G.met && G.clock-G.wantT < 20) G.seen = Math.max(G.seen, G.clock-3); // nobody has come to look yet
  if (G.level && G.clock-G.seen > 6+G.level) cool(); else if (!G.level && G.heat > 0) G.heat = Math.max(0, G.heat-dt*1.2);
  const ds = district(me.x, me.z); if (ds !== G.ds && (G.dsT = (G.ds2 === ds ? G.dsT : 0)+dt) > 1.2) { G.ds = ds; say(ds, false, 'NOW ENTERING'); } G.ds2 = ds;
  let sv = 0; if (G.level) for (const c of G.cars) if (c.driver === 'law' && c.type !== 'tank') sv = Math.max(sv, 1-dist(c, me)/110); siren(Math.max(0, sv), G.heli ? cl(1-Math.hypot(G.heli.x-me.x, G.heli.y-me.y, G.heli.z-me.z)/150, 0, 1) : 0); audio.driving = !!me.car && !me.dead;
}
