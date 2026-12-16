// Low-poly geometry builder plus every character / vehicle / prop model. All original, all code.
import * as THREE from 'three';

const _c = new THREE.Color();
export class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  quad(a, b, c, d, color, uv) {
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2], vx = d[0]-a[0], vy = d[1]-a[1], vz = d[2]-a[2];
    let nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    _c.set(color);
    uv = uv || [0, 0, 1, 1];
    const U = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], V = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.p.push(...V[i]); this.n.push(nx, ny, nz); this.c.push(_c.r, _c.g, _c.b); this.u.push(...U[i]);
    }
    return this;
  }
  // Box with its base at y. opts: ry rotation, tx/tz top scale, sx/sz top shift, uv metres per tile, noTop, bottom
  box(x, y, z, w, h, d, color, o = {}) {
    const { ry = 0, tx = 1, tz = 1, sx = 0, sz = 0, uv = 0, noTop = false, bottom = false } = o;
    const s = Math.sin(ry), c = Math.cos(ry);
    const P = (px, py, pz) => [x + px*c + pz*s, y + py, z - px*s + pz*c];
    const W = w/2, D = d/2, a = W*tx, b = D*tz;
    const B = [P(-W, 0, D), P(W, 0, D), P(W, 0, -D), P(-W, 0, -D)];
    const T = [P(sx-a, h, sz+b), P(sx+a, h, sz+b), P(sx+a, h, sz-b), P(sx-a, h, sz-b)];
    const uw = uv ? [0, 0, Math.max(.25, Math.round(w/uv*4)/4), h/uv] : null;
    const ud = uv ? [0, 0, Math.max(.25, Math.round(d/uv*4)/4), h/uv] : null;
    this.quad(B[0], B[1], T[1], T[0], color, uw);
    this.quad(B[1], B[2], T[2], T[1], color, ud);
    this.quad(B[2], B[3], T[3], T[2], color, uw);
    this.quad(B[3], B[0], T[0], T[3], color, ud);
    if (!noTop) this.quad(T[0], T[1], T[2], T[3], color);
    if (bottom) this.quad(B[3], B[2], B[1], B[0], color);
    return this;
  }
  // Vertical n-sided prism / cone
  cyl(x, y, z, r0, r1, h, color, n = 6, rot = 0) {
    for (let i = 0; i < n; i++) {
      const a = rot + i/n*Math.PI*2, b = rot + (i+1)/n*Math.PI*2;
      const p = (t, r, yy) => [x + Math.sin(t)*r, yy, z + Math.cos(t)*r];
      this.quad(p(a, r0, y), p(b, r0, y), p(b, r1, y+h), p(a, r1, y+h), color);
      if (r1 > 0.01) this.quad([x, y+h, z], p(a, r1, y+h), p((a+b)/2, r1, y+h), p(b, r1, y+h), color);
    }
    return this;
  }
  // Wheel-like cylinder along X
  wheel(r, w, color, hub, n = 8) {
    const p = (t, x, rr = r) => [x, Math.cos(t)*rr, Math.sin(t)*rr];
    for (let i = 0; i < n; i++) {
      const a = i/n*Math.PI*2, b = (i+1)/n*Math.PI*2;
      this.quad(p(a, -w/2), p(b, -w/2), p(b, w/2), p(a, w/2), color);
      for (const s of [-1, 1]) {
        const A = s > 0 ? a : b, B = s > 0 ? b : a;
        this.quad([s*w/2, 0, 0], p(A, s*w/2), p((A+B)/2, s*w/2), p(B, s*w/2), color);
        this.quad([s*(w/2+.02), 0, 0], p(A, s*(w/2+.02), r*.55), p((A+B)/2, s*(w/2+.02), r*.55), p(B, s*(w/2+.02), r*.55), hub);
      }
    }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
}

export const vmat = new THREE.MeshLambertMaterial({ vertexColors: true });

/* ---------------------------------------------------------------- people */
const SKINS = ['#f0c8a0', '#c98d62', '#8a5a3c', '#5c3a28', '#e2b088'];
const COATS = ['#b5442f', '#2f6f8f', '#d9a441', '#5d7a4a', '#7b4b94', '#c9c4b8', '#394150', '#d06a8a'];
const OUTFITS = {
  player: { coat: '#e8e2d2', trim: '#d9542b', legs: '#27303d', skin: '#c98d62', hair: '#1c1a1e', hat: 'none', scarf: '#d9542b' },
  cop: { coat: '#2b4f8c', trim: '#f2d04a', legs: '#1b2740', skin: '#e2b088', hat: 'cap', hair: '#1b2740' },
  tac: { coat: '#22262c', trim: '#6d7884', legs: '#22262c', skin: '#22262c', hat: 'helm', hair: '#3a424b' },
  rime: { coat: '#e6eef2', trim: '#3fb6c9', legs: '#aebdc6', skin: '#1a2026', hat: 'helm', hair: '#f4fafc' },
  magpie: { coat: '#14161a', trim: '#f4f4f0', legs: '#14161a', skin: '#f0c8a0', hat: 'beanie', hair: '#f4f4f0', scarf: '#f4f4f0' },
  choir: { coat: '#8c3b1c', trim: '#2a2421', legs: '#3b332e', skin: '#c98d62', hat: 'helm', hair: '#5a5149', scarf: '#d98a3a' },
};
for (let i = 0; i < 12; i++) OUTFITS['civ'+i] = {
  coat: COATS[i % 8], trim: COATS[(i*3+2) % 8], legs: ['#2c3442', '#4b3f36', '#5a6270'][i % 3],
  skin: SKINS[i % 5], hat: ['beanie', 'none', 'fur'][i % 3], hair: ['#2a1c14', '#c9a05a', '#6b3320', '#d9d4cc'][i % 4], scarf: i % 2 ? COATS[(i+4) % 8] : null };

const pedCache = {};
const pedGeos = kind => pedCache[kind] ||= buildPed(OUTFITS[kind], kind);
// Anyone with a made-up look: the player and the people who give work. `hat` is a worn head card's art.
function buildPed(o, kind = '') {
  const u = new Builder(), fem = o.body === 'f';
  if (fem) u.box(0, .78, 0, .42, .34, .28, o.coat, { tx: .92, bottom: true }).box(0, 1.1, 0, .39, .3, .27, o.coat, { tx: 1.3, tz: 1.05 }).box(0, .68, 0, .5, .2, .34, o.coat, { tx: .84 });
  else { u.box(0, .78, 0, .5, .62, .3, o.coat, { tx: 1.12, tz: 1.05, bottom: true }); u.box(0, .7, 0, .54, .16, .34, o.coat, { tx: .94 }); }
  if (o.vest) u.box(0, .92, 0, fem ? .52 : .6, .42, .38, o.vest, { tx: 1.02 });
  u.box(0, .92, .01, .07, .46, .33, o.trim);
  u.box(0, 1.46, 0, .28, .3, .28, o.skin, { tx: .95, bottom: true });
  if (o.scarf) u.box(0, 1.38, 0, .42, .13, .38, o.scarf);
  if (o.hat === 'none' && !o.hs) u.box(0, 1.68, -.03, .31, .13, .33, o.hair, { tx: .8, tz: .8 }).box(0, 1.5, -.13, .31, .2, .08, o.hair);
  const hc = o.hatCol || o.hair; if (o.hat === 'cap') u.box(0, 1.7, 0, .34, .11, .34, hc, { tx: 1.12, tz: 1.1 }).box(0, 1.69, .2, .3, .03, .16, '#111');
  if (o.hat === 'beanie') u.box(0, 1.66, 0, .34, .18, .34, hc, { tx: .7, tz: .7 });
  if (o.hat === 'fur') u.box(0, 1.6, -.02, .4, .22, .38, hc, { tx: .9, tz: .9 });
  if (o.hat === 'helm') u.box(0, 1.6, -.01, .36, .23, .38, hc, { tx: .75, tz: .75 }).box(0, o.hs ? 1.68 : 1.54, .14, .27, .09, .05, o.trim);
  if (o.hs) { // a made-up face: whites, iris, brows, hair and beard
    for (const q of [-1, 1]) u.box(q*.07, 1.59, .141, .08, .05, .006, '#f4f7f8').box(q*.066, 1.588, .146, .042, .054, .006, o.eyes || '#3a2418').box(q*.07, 1.655, .142, .09, .018, .012, o.hs === 'bald' ? '#3a2c24' : o.hair);
    u.box(0, 1.54, .142, .045, .07, .03, o.skin, { tx: .6 }).box(0, 1.505, .142, .09, .014, .006, '#8a4a40');
    const H = o.hair, F = o.fh, under = !!o.hat && o.hat !== 'none', cap = h => { if (!under) u.box(0, 1.7, -.015, .32, h, .33, H, { tx: .84, tz: .84 }); u.box(0, 1.56, -.125, .31, .17, .09, H); };
    if (o.hs === 'short') { cap(.11); for (const q of [-1, 1]) u.box(q*.146, 1.6, -.03, .03, .12, .17, H); }
    if (o.hs === 'long') { cap(.12); u.box(0, 1.2, -.16, .36, .5, .1, H, { tx: .9 }); for (const q of [-1, 1]) u.box(q*.16, 1.32, -.03, .06, .4, .2, H); }
    if (o.hs === 'bun') { cap(.1); if (!under) u.cyl(0, 1.78, -.1, .09, .07, .14, H, 6); for (const q of [-1, 1]) u.box(q*.146, 1.6, -.04, .03, .12, .15, H); }
    if (o.hs === 'curly') { cap(.1); for (const [x, y, z, r] of [[-.17, 1.5, -.02, .17], [.17, 1.5, -.02, .17], [0, 1.48, -.2, .2]].concat(under ? [] : [[-.09, 1.69, .07, .19], [.09, 1.69, .07, .19], [0, 1.73, -.06, .24], [-.12, 1.67, -.1, .2], [.12, 1.67, -.1, .2]])) u.box(x, y, z, r, r, r, H, { tx: .86, tz: .86 }); }
    if (o.hs === 'mohawk' && !under) u.box(0, 1.7, -.02, .07, .2, .34, H, { tz: .85 });
    if (F === 'stubble') u.box(0, 1.47, .02, .285, .09, .255, '#4a3a32', { tx: 1 }).box(0, 1.5, .143, .1, .02, .004, '#8a4a40');
    if (F === 'moustache' || F === 'beard' || F === 'goatee') u.box(0, 1.52, .145, .15, .035, .02, H);
    if (F === 'goatee') u.box(0, 1.42, .13, .1, .085, .05, H, { tx: 1.1 });
    if (F === 'beard') u.box(0, 1.38, .075, .3, .15, .17, H, { tx: 1.02 }).box(0, 1.505, .155, .08, .014, .008, '#8a4a40');
  } else if (o.skin !== '#22262c' && kind !== 'rime') u.box(-.07, 1.6, .141, .05, .05, .01, '#14161a').box(.07, 1.6, .141, .05, .05, .01, '#14161a');
  const arm = new Builder().box(0, -.52, 0, .15, .54, .17, o.coat, { tx: 1.15, tz: 1.1 }).box(0, -.62, 0, .13, .12, .14, o.skin, { bottom: true });
  const leg = new Builder().box(0, -.68, 0, .19, .72, .21, o.legs, { tx: 1.1, tz: 1.1 }).box(0, -.78, .04, .2, .14, .33, '#191b20', { bottom: true });
  return { upper: u.geo(), arm: arm.geo(), leg: leg.geo() };
}
const gunGeos = {
  pistol: new Builder().box(0, -.64, .16, .06, .1, .3, '#2a2e35').geo(),
  smg: new Builder().box(0, -.64, .22, .08, .12, .5, '#23272d').box(0, -.82, .2, .06, .2, .08, '#15171a').geo(),
  shotgun: new Builder().box(0, -.63, .34, .08, .09, .85, '#3a3d42').box(0, -.67, .2, .1, .08, .3, '#7a4a28').geo(),
  rocket: new Builder().box(0, -.6, .2, .18, .18, 1.2, '#4e5b3c', { bottom: true }).box(0, -.58, .85, .13, .13, .2, '#d9542b').geo(),
  grenade: new Builder().cyl(0, -.74, .05, .1, .07, .16, '#7fd8e8', 6).geo(),
};
const HATS = { beanie: '#c4553f', fur: '#6b5a48', helm: '#f2b92e', cap: '#39505e' };
// look: what the creator saved; cards: { head, coat } art of worn cards, so gear shows on the body
export function restylePed(parts, look, cards = {}) {
  const old = parts.own, g = buildPed({ ...look, scarf: look.trim, hat: cards.head || 'none', hatCol: HATS[cards.head], vest: cards.coat === 'vest' ? '#4a5560' : null });
  parts.upper.geometry = g.upper; parts.armL.geometry = parts.armR.geometry = g.arm; parts.legL.geometry = parts.legR.geometry = g.leg; parts.own = g; if (old) for (const k in old) old[k].dispose();
  const f = look.body === 'f'; parts.armL.position.x = f ? .31 : .35; parts.armR.position.x = -parts.armL.position.x; parts.armL.scale.x = parts.armR.scale.x = parts.armL.scale.z = parts.armR.scale.z = f ? .86 : 1; return parts;
}
export function makePed(kind) {
  const g = pedGeos(kind), root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const mk = (geo, x, y) => { const m = new THREE.Mesh(geo, vmat); m.position.set(x, y, 0); m.castShadow = true; body.add(m); return m; };
  const parts = { root, body, upper: mk(g.upper, 0, 0), armL: mk(g.arm, .35, 1.36), armR: mk(g.arm, -.35, 1.36), legL: mk(g.leg, .14, .78), legR: mk(g.leg, -.14, .78) };
  parts.gun = new THREE.Mesh(gunGeos.pistol, vmat); parts.gun.visible = false; parts.armR.add(parts.gun);
  return parts;
}
export function setGun(parts, id) {
  parts.gun.visible = !!gunGeos[id];
  if (gunGeos[id]) parts.gun.geometry = gunGeos[id];
}
// phase: walk cycle, sp: 0..1 stride, aim: raise gun arm
export function posePed(p, phase, sp, aim, sit) {
  const s = Math.sin(phase) * sp;
  p.legL.rotation.x = sit ? -1.4 : s; p.legR.rotation.x = sit ? -1.4 : -s;
  p.armL.rotation.x = aim === 2 ? -1.35 : -s*.9; p.armL.rotation.y = aim === 2 ? -.5 : 0;
  p.armR.rotation.x = aim ? -1.5 : s*.9;
  p.body.position.y = Math.abs(Math.cos(phase)) * .05 * sp;
}

/* -------------------------------------------------------------- vehicles */
// len/wid in metres, top m/s, acc m/s², mass relative
export const VEH = {
  mule:    { name: 'Regional Manager', len: 4.6, wid: 2.0, h: 1.5, top: 30, acc: 13, grip: 7,   turn: 2.5, mass: 1,   hp: 100 },
  shiv:    { name: 'Midlife GT',      len: 4.4, wid: 2.0, h: 1.2, top: 44, acc: 22, grip: 7.5, turn: 2.7, mass: .9,  hp: 85 },
  breadbox:{ name: 'Gig Economy',        len: 5.4, wid: 2.2, h: 2.4, top: 25, acc: 9,  grip: 6,   turn: 2.0, mass: 1.7, hp: 140 },
  hauler:  { name: 'Tax Write-Off',          len: 5.2, wid: 2.1, h: 1.8, top: 31, acc: 13, grip: 5.5, turn: 2.3, mass: 1.5, hp: 135 },
  plow:    { name: 'Double Overtime', len: 6.8, wid: 2.7, h: 2.8, top: 23, acc: 10, grip: 8,   turn: 1.7, mass: 4,   hp: 300 },
  firstcar:{ name: 'First Car',       len: 3.5, wid: 1.8, h: 1.5, top: 24, acc: 10, grip: 6.5, turn: 2.9, mass: .75, hp: 75 },
  smug:    { name: 'The Smugness',    len: 4.3, wid: 1.9, h: 1.5, top: 28, acc: 15, grip: 7,   turn: 2.6, mass: 1,   hp: 95 },
  schoolrun:{ name: 'School Run',     len: 5.0, wid: 2.2, h: 1.9, top: 30, acc: 13, grip: 6.2, turn: 2.2, mass: 1.8, hp: 160 },
  hearse:  { name: 'Early Retirement',len: 6.0, wid: 2.1, h: 1.7, top: 31, acc: 11, grip: 6,   turn: 2.0, mass: 1.7, hp: 170 },
  divorce: { name: 'Third Divorce',   len: 4.1, wid: 1.9, h: 1.2, top: 42, acc: 21, grip: 8,   turn: 3.0, mass: .8,  hp: 80 },
  influencer:{ name: 'Brand Ambassador', len: 4.9, wid: 2.2, h: 2.0, top: 36, acc: 18, grip: 7, turn: 2.4, mass: 2, hp: 190 },
  trustfund:{ name: 'Trust Fund',     len: 4.6, wid: 2.1, h: 1.1, top: 50, acc: 26, grip: 8.5, turn: 2.8, mass: .95, hp: 95 },
  cruiser: { name: 'Constable',       len: 4.7, wid: 2.0, h: 1.5, top: 37, acc: 18, grip: 7.5, turn: 2.6, mass: 1.2, hp: 130, law: true },
  tacvan:  { name: 'Battering Van',   len: 5.8, wid: 2.4, h: 2.5, top: 34, acc: 15, grip: 7,   turn: 2.2, mass: 2.4, hp: 240, law: true },
  apc:     { name: 'Rime Crawler',    len: 6.4, wid: 2.8, h: 2.4, top: 30, acc: 14, grip: 9,   turn: 2.0, mass: 4.5, hp: 480, law: true },
  tank:    { name: 'Glacier',         len: 7.2, wid: 3.6, h: 2.5, top: 19, acc: 12, grip: 12,  turn: 1.5, mass: 12,  hp: 1100, law: true },
};
const GLASS = '#1d2a38', LAMP = '#fff3c4', TAIL = '#ff3b2e', DARK = '#1a1c20';
const vehCache = {};
function vehGeos(t) {
  if (vehCache[t]) return vehCache[t];
  const s = VEH[t], b = new Builder(), d = new Builder(), L = s.len, W = s.wid, W1 = '#ffffff', SH = '#c8c8c8';
  let wr = .36, axle = L*.31, ww = .26;
  const lamps = (y, z = L/2, x = W*.34) => { for (const q of [-1, 1]) { d.box(q*x, y, z-.02, .36, .16, .06, LAMP); d.box(q*x, y, -z+.02, .34, .14, .06, TAIL); } };
  const cabin = (y, z, w, h, l, tx = .78, tz = .62, sz = 0) => { d.box(0, y, z, w, h, l, GLASS, { tx, tz, sz }); b.box(0, y+h-.02, z+sz, w*tx+.03, .07, l*tz+.03, W1, { tx: .94, tz: .9 }); };
  if (t === 'mule' || t === 'cruiser') {
    b.box(0, .34, 0, W, .46, L, W1, { tx: .97, tz: .98, bottom: true }).box(0, .8, 1.45, W*.93, .1, 1.5, W1, { tz: .8, tx: .9, sz: -.1 }).box(0, .8, -1.75, W*.93, .12, 1, W1, { tz: .85, tx: .9 });
    cabin(.8, -.25, W*.92, .58, 2.6);
    if (t === 'cruiser') {
      d.box(0, 1.43, -.25, 1.2, .07, .3, DARK).box(0, .42, L/2+.06, 1.5, .4, .12, DARK);
      for (const q of [-1, 1]) d.box(q*W/2, .42, -.2, .03, .3, 2.2, '#f2d04a');
    }
    lamps(.56);
  } else if (t === 'shiv') {
    b.box(0, .26, 0, W, .4, L, W1, { tx: .93, tz: .95, bottom: true }).box(0, .64, 1.2, W*.86, .14, 1.9, W1, { tz: .45, sz: -.5, tx: .8 });
    cabin(.64, -.4, W*.84, .46, 2.3, .7, .42, -.12);
    b.box(0, .95, -1.95, W*.92, .06, .4, W1).box(.7, .66, -1.95, .08, .3, .2, SH).box(-.7, .66, -1.95, .08, .3, .2, SH);
    d.box(0, .67, 1.35, .3, .1, 1.5, '#f4f0e4', { tz: .6, sz: -.28 });
    lamps(.44);
  } else if (t === 'firstcar') { // round little box, one door from another car
    b.box(0, .32, 0, W, .5, L, W1, { tx: .92, tz: .92, bottom: true }); cabin(.8, -.15, W*.9, .6, 2.3, .8, .78);
    d.box(W/2-.02, .4, .1, .05, .4, 1, '#5a6f86', { tx: .8 }).box(-.3, 1.42, -.2, .5, .1, .9, '#8c6a42').box(0, .34, -L/2-.02, 1.5, .16, .1, '#8f989f'); lamps(.58, L/2-.08); wr = .3; axle = L*.32;
  } else if (t === 'smug') { // teardrop with a fin of self regard
    b.box(0, .3, 0, W, .48, L, W1, { tx: .9, tz: .94, bottom: true }); cabin(.76, -.3, W*.88, .62, 3.1, .74, .42, .1); d.box(0, 1.36, -.75, .08, .2, .4, '#8fdc9c').box(0, .46, L/2, .7, .12, .06, '#8fdc9c').box(0, .35, 0, W+.02, .08, L*.7, '#8fdc9c'); lamps(.58, L/2-.06);
  } else if (t === 'schoolrun') {
    b.box(0, .46, 0, W, .62, L, W1, { tx: .97, tz: .97, bottom: true }).box(0, 1.06, 1.75, W*.94, .16, 1.3, W1, { tz: .85, tx: .93 }); cabin(1.06, -.55, W*.94, .76, 3.4, .86, .84);
    for (const q of [-1, 1]) d.box(q*.75, 1.88, -.6, .07, .08, 2.4, '#9aa3ab'); d.box(0, 1.1, -L/2-.03, .34, .3, .04, '#ffd24a', { ry: 0 }).box(0, .44, L/2+.05, W*.9, .26, .12, DARK); lamps(.8); wr = .44;
  } else if (t === 'hearse') {
    b.box(0, .36, 0, W, .5, L, W1, { tx: .96, tz: .98, bottom: true }).box(0, .84, 2.1, W*.9, .12, 1.6, W1, { tz: .85, tx: .9 }); cabin(.84, -.75, W*.92, .7, 4.2, .84, .9); d.box(0, 1, -1.5, W*.93+.02, .34, 1.6, '#e9e2d0', { tx: .9 }).box(0, .6, 0, W+.01, .05, L*.9, '#c9a44a'); lamps(.58);
  } else if (t === 'divorce') { // open two seater
    b.box(0, .28, 0, W, .42, L, W1, { tx: .9, tz: .92, bottom: true }).box(0, .68, 1.05, W*.82, .1, 1.7, W1, { tz: .6, sz: -.2 }).box(0, .68, -1.45, W*.84, .16, 1, W1, { tz: .7, tx: .85 }); d.box(0, .68, .3, W*.8, .38, .12, GLASS, { tx: .86, sz: -.22 }).box(0, .69, -.4, W*.78, .04, 1.1, '#3a1f1a');
    for (const q of [-1, 1]) d.box(q*.4, .7, -.6, .5, .38, .5, '#b5442f', { tz: .5, sz: -.12 }); lamps(.46, L/2-.07);
  } else if (t === 'influencer') { // gold plated shoebox
    b.box(0, .56, 0, W, .66, L, W1, { bottom: true }).box(0, 1.2, 1.75, W*.96, .1, 1.3, W1); cabin(1.2, -.5, W*.97, .74, 3.5, .97, .95); d.box(0, .62, L/2+.04, 1.3, .5, .06, '#e9b53a').box(0, .56, 0, W+.04, .09, L*.96, '#e9b53a').box(0, .85, -L/2-.16, .8, .8, .26, DARK).box(0, 1.98, .85, 1.6, .1, .14, LAMP); lamps(.94, L/2, W*.4); wr = .5;
  } else if (t === 'trustfund') { // pure wedge
    b.box(0, .22, 0, W, .34, L, W1, { tx: .94, tz: .97, bottom: true }).box(0, .56, -.2, W*.9, .3, 3.9, W1, { tz: .34, tx: .72, sz: -.75 }); d.box(0, .62, .25, W*.7, .36, 1.9, GLASS, { tz: .3, tx: .8, sz: -.55 }); b.box(0, 1.02, -2.05, W*1.02, .05, .45, W1);
    for (const q of [-1, 1]) d.box(q*.8, .6, -2.05, .07, .44, .3, DARK).box(q*(W/2-.02), .34, -1, .06, .24, .7, DARK); d.box(0, .3, -L/2-.02, .9, .14, .08, '#ff8a3d'); lamps(.4, L/2-.04); wr = .37;
  } else if (t === 'breadbox') {
    b.box(0, .4, -.5, W, 1.95, L-1.2, W1, { tx: .95, tz: .98, bottom: true }).box(0, .4, 2.1, W*.97, .72, 1.2, W1, { tz: .8, sz: -.1, bottom: true });
    d.box(0, 1.12, 1.95, W*.9, .8, .8, GLASS, { tz: .25, sz: -.28, tx: .92 }); d.box(0, 1.25, -.6, W+.03, .28, L-1.8, '#d9542b'); lamps(.62);
  } else if (t === 'hauler') {
    b.box(0, .5, 0, W, .5, L, W1, { tx: .98, bottom: true }).box(0, 1, 1.75, W*.94, .16, 1.5, W1, { tz: .85, tx: .92, sz: -.1 });
    cabin(1, .4, W*.92, .66, 1.6, .84, .66);
    for (const q of [-1, 1]) b.box(q*(W/2-.08), 1, -1.6, .14, .3, 2, W1); b.box(0, 1, -2.5, W, .3, .14, W1);
    d.box(0, 1.005, -1.5, W-.3, .02, 1.9, DARK); d.box(0, .5, L/2+.08, W*.9, .5, .14, DARK); lamps(.75); wr = .44;
  } else if (t === 'plow') {
    b.box(0, .6, -.2, W, .6, L-.8, W1, { bottom: true }).box(0, 1.2, 1.5, W*.95, .5, 1.8, W1, { tz: .9 });
    d.box(0, 1.7, 1.2, W*.88, .95, 1.7, GLASS, { tx: .9, tz: .8 }); b.box(0, 2.63, 1.2, W*.84, .1, 1.5, W1);
    d.box(0, 1.2, -1.6, W*.96, 1.1, 3, '#5c6670', { tx: 1.06 }).box(0, .1, L/2-.1, W+.7, 1.15, .22, '#e9b53a', { sz: .25 }).box(0, 2.72, 1.2, .4, .16, .3, '#ffae2b'); lamps(1.15, L/2-.6); wr = .56; ww = .4;
  } else if (t === 'tacvan') {
    b.box(0, .5, -.4, W, 1.9, L-1, W1, { tx: .9, tz: .97, bottom: true }).box(0, .5, 2.2, W*.96, .85, 1.3, W1, { tz: .8, sz: -.1, bottom: true });
    d.box(0, 1.35, 2.02, W*.84, .7, .7, GLASS, { tz: .25, sz: -.22 }).box(0, 1.5, -.5, W+.0, .3, L-2, '#f2d04a', { tx: .96 }).box(0, 2.4, 1.2, 1.4, .07, .3, DARK).box(0, .4, L/2+.1, W, .7, .2, DARK); lamps(.8); wr = .46;
  } else if (t === 'apc') {
    b.box(0, .6, 0, W, .75, L, W1, { tz: .94, bottom: true }).box(0, 1.35, -.2, W, .85, L-.7, W1, { tx: .72, tz: .74, sz: -.3 });
    d.box(0, 1.5, 2.1, W*.62, .22, .5, GLASS).box(0, 2.2, -.4, .9, .35, .9, '#8fa3ad').box(0, 2.32, .4, .12, .12, 1.2, DARK).box(0, .96, 0, W+.03, .14, L-.6, '#3fb6c9'); lamps(.95); wr = .56; ww = .42;
  } else if (t === 'tank') {
    b.box(0, .7, 0, 2.3, .8, L*.94, W1, { tz: .86, bottom: true }).box(0, 1.2, -.2, W*.96, .2, L*.9, SH);
    for (const q of [-1, 1]) d.box(q*1.38, .05, 0, .8, 1.12, L, '#2c3238', { tz: .86 }).box(q*1.38, 1.4, -.6, .6, .1, 3, '#3fb6c9');
    lamps(1.1, L/2-.2, .7);
  }
  const wheel = new Builder().wheel(wr, ww, '#17181b', '#9aa3ab').geo();
  return vehCache[t] = { body: b.geo(), detail: d.geo(), wheel, wr, axle };
}
const turretGeo = new Builder().box(0, 0, 0, 2.3, .75, 2.8, '#dfe9ee', { tx: .7, tz: .75 }).box(0, .3, 2.7, .26, .26, 3.2, '#8fa3ad', { bottom: true }).box(0, .22, 4.2, .4, .4, .4, '#2c3238', { bottom: true }).geo();
const sirenGeo = new THREE.BoxGeometry(.5, .16, .28);
const bodyMats = {};
const tint = c => bodyMats[c] || (bodyMats[c] = new THREE.MeshLambertMaterial({ vertexColors: true, color: c }));
export const charMat = new THREE.MeshLambertMaterial({ color: '#18181a' });
export function paintVehicle(m, color) { m.body.material = tint(color); }
export function makeVehicle(type, color) {
  const g = vehGeos(type), s = VEH[type], root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt);
  const body = new THREE.Mesh(g.body, tint(color)), detail = new THREE.Mesh(g.detail, vmat);
  body.castShadow = true; detail.castShadow = true; tilt.add(body, detail);
  const wheels = [];
  if (type !== 'tank') for (const z of [1, -1]) for (const x of [1, -1]) {
    const w = new THREE.Mesh(g.wheel, vmat); w.rotation.order = 'YXZ'; w.position.set(x*(s.wid/2-.1), g.wr, z*g.axle); tilt.add(w); wheels.push(w);
  }
  const out = { root, tilt, body, detail, wheels };
  if (type === 'tank') { out.turret = new THREE.Mesh(turretGeo, vmat); out.turret.position.set(0, 1.5, -.2); out.turret.castShadow = true; tilt.add(out.turret); }
  if (s.law && type !== 'tank') {
    const y = { cruiser: 1.58, tacvan: 2.55, apc: 2.62 }[type], z = { cruiser: -.25, tacvan: 1.2, apc: -1 }[type];
    out.siren = ['#ff3322', '#2f7bff'].map((c, i) => {
      const m = new THREE.Mesh(sirenGeo, new THREE.MeshBasicMaterial({ color: c })); m.position.set(i ? .32 : -.32, y, z); m.userData.c = c; tilt.add(m); return m;
    });
  }
  return out;
}

let heli;
export function makeHeli() { return heli ||= buildHeli(); } // only one ever flies at a time
function buildHeli() {
  const b = new Builder();
  b.box(0, 0, .5, 1.7, 1.5, 3, '#e6eef2', { tx: .7, tz: .7, bottom: true }).box(0, .35, 1.6, 1.4, .8, 1.2, GLASS, { tx: .7, tz: .5, sz: -.2, bottom: true })
   .box(0, .7, -2.6, .4, .45, 4, '#aebdc6', { bottom: true }).box(0, .9, -4.4, .12, 1.3, .7, '#3fb6c9').box(0, 1.5, .2, .25, .4, .25, DARK);
  for (const q of [-1, 1]) b.box(q*.85, -.55, .4, .1, .1, 3.2, DARK, { bottom: true }).box(q*.7, -.5, .4, .08, .6, .08, DARK);
  const root = new THREE.Group(), m = new THREE.Mesh(b.geo(), vmat); m.castShadow = true; root.add(m);
  const rotor = new THREE.Mesh(new Builder().box(0, 0, 0, 9, .05, .3, '#333a42', { bottom: true }).box(0, 0, 0, .3, .05, 9, '#333a42', { bottom: true }).geo(), vmat);
  rotor.position.y = 1.95; root.add(rotor);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(5, 30, 10, 1, true).translate(0, -15, 0),
    new THREE.MeshBasicMaterial({ color: '#cfeeff', transparent: true, opacity: .1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  root.add(beam);
  return { root, rotor, beam };
}

/* ----------------------------------------------------------------- props */
export const PROPS = {
  lamp: { r: .25, hard: 1.2, h: 6, geo: () => new Builder().cyl(0, 0, 0, .16, .09, 5.6, '#39424d', 5).box(0, 5.5, .7, .14, .12, 1.7, '#39424d').box(0, 5.38, 1.4, .34, .12, .6, '#ffe2a0', { bottom: true }).geo() },
  pine: { r: .5, hard: 3, h: 6, geo: () => new Builder().cyl(0, 0, 0, .25, .18, 1.2, '#4b3527', 5).cyl(0, .9, 0, 1.8, .25, 2.2, '#2f5a4c', 7).cyl(0, 2.3, 0, 1.4, .18, 2, '#376a58', 7, .4).cyl(0, 3.7, 0, 1, 0, 2, '#dbe9ec', 7, .8).geo() },
  bin: { r: .4, hard: .2, h: 1, geo: () => new Builder().cyl(0, 0, 0, .32, .38, .95, '#4f6b5a', 6).cyl(0, .95, 0, .42, .2, .15, '#39424d', 6).geo() },
  hydrant: { r: .3, hard: .5, h: .9, geo: () => new Builder().cyl(0, 0, 0, .18, .16, .7, '#2fa7b8', 6).cyl(0, .7, 0, .22, .05, .2, '#f2d04a', 6).box(0, .4, 0, .55, .14, .14, '#f2d04a').geo() },
  crate: { r: .7, hard: .3, h: 1.1, geo: () => new Builder().box(0, 0, 0, 1.1, 1.1, 1.1, '#a97a45').box(0, .45, 0, 1.16, .18, 1.16, '#6f4d2a').geo() },
  snowman: { r: .6, hard: .15, h: 1.8, geo: () => new Builder().cyl(0, 0, 0, .55, .45, .8, '#f4fafc', 7).cyl(0, .75, 0, .4, .32, .55, '#f4fafc', 7).cyl(0, 1.28, 0, .27, .2, .38, '#f4fafc', 7).box(0, 1.42, .3, .07, .07, .3, '#e8772e').box(0, 1.64, 0, .5, .05, .5, DARK).box(0, 1.66, 0, .32, .3, .32, DARK).geo() },
};

const pickGeo = {}, ringGeo = new THREE.TorusGeometry(.75, .04, 4, 6), ringMats = {};
export function makePickup(kind, col = '') { // col: rarity colour of a card
  const key = kind+col;
  const b = new Builder();
  if (kind === 'health') b.box(0, -.1, 0, .7, .24, .24, '#ff5a4a', { bottom: true }).box(0, -.33, 0, .24, .7, .24, '#ff5a4a', { bottom: true });
  else if (kind === 'armor') b.box(0, -.35, 0, .6, .7, .3, '#57c7e0', { tx: 1.15, bottom: true });
  else if (kind === 'ammo') b.box(0, -.25, 0, .7, .4, .45, '#5c6b3c', { bottom: true }).box(0, .15, 0, .74, .08, .49, '#3f4a2a').box(0, -.12, .23, .4, .14, .02, '#f2d04a');
  else if (kind === 'card') b.box(0, -.4, 0, .66, .92, .06, col, { bottom: true }).box(0, -.33, .032, .54, .78, .01, '#17212a').box(0, -.33, -.032, .54, .78, .01, '#17212a').box(0, -.12, .04, .26, .26, .01, col).box(0, -.12, -.04, .26, .26, .01, col);
  else if (kind === 'cash') b.box(0, -.12, 0, .5, .16, .28, '#7fc98a', { bottom: true }).box(0, -.125, 0, .12, .18, .29, '#f4f0e4', { bottom: true });
  const root = new THREE.Group();
  if (gunGeos[kind]) { const m = new THREE.Mesh(gunGeos[kind], vmat); m.position.set(0, .95, -.2); m.scale.setScalar(1.5); root.add(m); }
  else root.add(new THREE.Mesh(pickGeo[key] ||= b.geo(), vmat));
  if (kind !== 'cash') {
    const ring = new THREE.Mesh(ringGeo, ringMats[key] ||= new THREE.MeshBasicMaterial({ color: kind === 'health' ? '#ff8a70' : kind === 'armor' ? '#7fe4ff' : col || '#ffc45a' }));
    ring.rotation.x = Math.PI/2; ring.position.y = -.5; root.add(ring);
  }
  return root;
}

/* ------------------------------------------------------------- card art */
// Guns lie along X with the muzzle to the right, so they read in profile
const ART = {
  snub: b => b.box(.35, 0, 0, .9, .3, .24, '#7d8a94').box(-.1, -.12, 0, .46, .5, .42, '#5c6670').box(-.5, -.75, 0, .4, .85, .26, '#8a5a34', { sx: .22 }).box(-.42, .28, 0, .2, .16, .12, '#39424d').box(.72, .3, 0, .1, .1, .08, '#39424d').box(.02, -.42, 0, .34, .08, .1, '#39424d'),
  second: b => b.box(.2, .02, 0, 1.6, .36, .28, '#4f6b82').box(.1, -.2, 0, 1.3, .22, .24, '#27303d').box(-.5, -.95, 0, .46, .8, .26, '#27303d', { sx: .16 }).box(.1, -.45, 0, .36, .08, .1, '#27303d').box(.2, .12, .145, .9, .08, .01, '#7fe4ff').box(.92, .38, 0, .1, .1, .08, '#7fe4ff'),
  cannon1: b => b.box(.35, -.05, 0, 1.7, .52, .38, '#c9d3d9').box(-.25, -.25, 0, .7, .75, .56, '#8f989f').box(-.72, -1, 0, .5, .95, .34, '#5a3626', { sx: .22 }).box(.4, .47, 0, 1.5, .08, .16, '#e9b53a').box(1.2, .02, 0, .06, .38, .42, '#e9b53a').box(-.75, .42, 0, .26, .22, .16, '#8f989f'),
  chatter: b => b.box(-.1, -.1, 0, 1.5, .42, .3, '#39424d').box(.95, .02, 0, .7, .16, .16, '#7d8a94').box(.25, -.9, 0, .26, .85, .2, '#22262c', { sx: .12 }).box(-.45, -.75, 0, .32, .7, .24, '#8a5a34', { sx: .12 }).box(-1.1, .02, 0, .7, .1, .12, '#7d8a94').box(-1.42, -.35, 0, .12, .5, .2, '#7d8a94').box(.1, .32, 0, .5, .1, .12, '#7d8a94'),
  gossip: b => b.box(-.1, -.08, 0, 1.6, .46, .32, '#5a6f9a').box(1.02, .04, 0, .7, .22, .22, '#27303d').cyl(.2, -.85, 0, .4, .4, .3, '#27303d', 10).box(.2, -.58, 0, .24, .55, .2, '#27303d').box(-.5, -.78, 0, .34, .72, .24, '#27303d', { sx: .12 }).box(-1.15, -.2, 0, .62, .4, .2, '#27303d').box(-.1, .1, .165, .9, .1, .01, '#f2d04a'),
  peace: b => b.box(0, -.12, 0, 1.9, .5, .34, '#f4efe2').box(1.25, .02, 0, .8, .2, .2, '#e9b53a').box(.35, -.95, 0, .3, .9, .22, '#e9b53a', { sx: .18 }).box(-.5, -.82, 0, .36, .74, .26, '#8a5a34', { sx: .12 }).box(-1.25, -.3, 0, .75, .44, .22, '#f4efe2').box(0, .38, 0, 1.1, .1, .16, '#e9b53a').box(.1, .04, .175, .5, .2, .01, '#8fdc9c').box(1.6, -.04, 0, .14, .32, .3, '#8a5a34'),
  knocker: b => b.box(.6, .06, 0, 1.9, .16, .18, '#5c6670').box(.5, -.12, 0, 1.5, .16, .16, '#39424d').box(.5, -.2, 0, .7, .28, .28, '#8a5a34').box(-.45, -.16, 0, .6, .42, .28, '#39424d').box(-1.15, -.42, 0, .95, .42, .24, '#8a5a34', { tx: .9, sx: .12 }),
  caller: b => b.box(.6, .1, .12, 1.8, .18, .18, '#9aa3ab').box(.6, .1, -.12, 1.8, .18, .18, '#9aa3ab').box(.4, -.14, 0, 1, .24, .4, '#4a2a5c').box(-.45, -.16, 0, .6, .5, .44, '#c9a44a').box(-1.15, -.46, 0, .95, .46, .3, '#4a2a5c', { tx: .9, sx: .12 }).box(1.46, .06, 0, .1, .26, .5, '#c9a44a'),
  popper: b => b.cyl(0, -.8, 0, .16, .55, 1.1, '#d06aa8', 8).cyl(0, .3, 0, .58, .58, .1, '#f2d04a', 8).box(.1, .5, .1, .12, .12, .12, '#4fc3d4').box(-.3, .62, 0, .12, .12, .12, '#8fdc9c').box(.38, .7, -.1, .12, .12, .12, '#ff6a3d').box(-.05, .85, .1, .12, .12, .12, '#f4fafc').box(0, -1, 0, .05, .24, .05, '#f4fafc'),
  globe: b => b.cyl(0, -.85, 0, .72, .6, .3, '#8a5a34', 10).cyl(0, -.55, 0, .5, .78, .5, '#a9dcea', 10).cyl(0, -.05, 0, .78, .62, .4, '#c4ecf5', 10).cyl(0, .35, 0, .62, .2, .26, '#dff6fb', 10).box(0, .58, 0, .3, .12, .16, '#5c6670').box(.28, .56, 0, .34, .06, .1, '#d9542b').box(.1, -.4, .74, .2, .2, .04, '#d9542b').box(.1, -.2, .74, .28, .14, .04, '#f4fafc', { tx: .1 }),
  lastword: b => b.box(0, -.1, 0, 2.3, .42, .42, '#5c6b3c', { bottom: true }).box(1.3, -.06, 0, .5, .34, .34, '#d9542b', { tx: .8 }).box(-1.2, -.16, 0, .16, .54, .54, '#39424d', { bottom: true }).box(1.05, -.16, 0, .14, .54, .54, '#39424d', { bottom: true }).box(.2, -.7, 0, .24, .62, .2, '#27303d').box(-.4, -.7, 0, .24, .62, .2, '#27303d').box(.1, .32, 0, .4, .26, .12, '#27303d').box(-.1, .08, .215, .9, .12, .01, '#f2d04a'),
  beanie: b => b.cyl(0, -.5, 0, .62, .6, .3, '#8c3b2a', 8).cyl(0, -.2, 0, .58, .2, .6, '#c4553f', 8).cyl(0, .4, 0, .16, .12, .2, '#f4fafc', 6),
  fur: b => b.box(0, -.45, 0, 1.3, .5, 1.2, '#6b5a48', { tx: .94, tz: .94 }).box(0, .05, 0, 1, .4, .9, '#4b3f36', { tx: .85, tz: .85 }).box(.66, -.8, 0, .16, .5, .5, '#6b5a48').box(-.66, -.8, 0, .16, .5, .5, '#6b5a48'),
  helm: b => b.cyl(0, -.35, 0, .85, .82, .1, '#d99a1f', 10).cyl(0, -.25, 0, .66, .36, .6, '#f2b92e', 10).box(0, -.2, 0, .16, .62, 1.16, '#f7d45a', { tz: .5 }),
  cap: b => b.cyl(0, -.2, 0, .6, .46, .45, '#39505e', 8).box(0, -.22, .7, .8, .08, .6, '#22313a', { tx: .7 }).box(0, -.1, .56, .3, .24, .08, '#f2d04a'),
  parka: b => b.box(0, -.8, 0, 1, 1.3, .5, '#4f7f94', { tx: 1.1 }).box(.72, -.65, 0, .3, 1.15, .36, '#3f6a7e', { sx: -.12 }).box(-.72, -.65, 0, .3, 1.15, .36, '#3f6a7e', { sx: .12 }).box(0, .42, 0, .8, .3, .6, '#e9e2d0', { tx: .8 }).box(0, -.78, .26, .06, 1.2, .03, '#f2d04a'),
  vest: b => b.box(0, -.7, 0, 1.05, 1.1, .5, '#4a5560', { tx: 1.05 }).box(.36, .4, 0, .24, .3, .46, '#39424d').box(-.36, .4, 0, .24, .3, .46, '#39424d').box(0, -.5, .27, .8, .3, .1, '#2a3138').box(0, 0, .28, .5, .22, .08, '#f2d04a'),
  gloves: b => { for (const q of [-1, 1]) b.box(q*.5, -.6, 0, .5, .35, .34, '#d9542b').box(q*.5, -.25, 0, .55, .55, .32, '#8c3b2a', { tx: .9 }).box(q*.5-q*.36, -.12, 0, .2, .34, .26, '#8c3b2a', { sx: -q*.06 }); return b; },
  boots: b => { for (const q of [-1, 1]) b.box(q*.42, -.6, .1, .44, .14, 1.1, '#22262c').box(q*.42, -.46, .12, .4, .3, 1, '#7a4a28', { tz: .86 }).box(q*.42, -.18, -.2, .4, .7, .44, '#8f5a34').box(q*.42, .46, -.2, .46, .14, .5, '#e9e2d0'); return b; },
  dice: b => { for (const [x, y, z, r] of [[-.4, -.5, 0, .4], [.45, -.4, .2, .9]]) { b.box(x, y, z, .75, .75, .75, '#f4f0e4', { ry: r, bottom: true }); for (const [u, v] of [[-.18, .2], [.18, .55], [0, .375], [-.18, .55], [.18, .2]]) b.box(x+Math.sin(r)*.38+Math.cos(r)*u, y+v-.05, z+Math.cos(r)*.38-Math.sin(r)*u, .11, .11, .02, '#d9542b', { ry: r }); } return b; },
  book: b => b.box(0, -.5, 0, 1.1, .12, 1.4, '#2f6f5a').box(.03, -.38, 0, 1, .28, 1.3, '#f4f0e4').box(0, -.1, 0, 1.1, .12, 1.4, '#3f8f74').box(0, .02, 0, .6, .02, .5, '#f2d04a'),
  phone: b => b.box(0, -.85, 0, .9, 1.7, .16, '#22262c', { bottom: true }).box(0, -.6, .09, .76, 1.3, .02, '#4fc3d4').box(0, .1, .11, .5, .14, .02, '#f4fafc').box(.2, -.2, .11, .4, .14, .02, '#ffc45a'),
  gem: b => b.cyl(0, -.9, 0, .02, .5, .7, '#9fe6f5', 6).cyl(0, -.2, 0, .5, .3, .5, '#dff6fb', 6).cyl(0, .3, 0, .3, .02, .6, '#b9ecf7', 6).cyl(.45, -.7, .2, .16, .01, .9, '#7fd4e8', 5),
  engine: b => { b.box(0, -.6, 0, 1.1, .7, 1.3, '#5c6670', { bottom: true }).box(0, .1, 0, .5, .2, 1.2, '#d9542b').box(0, .3, 0, .8, .18, .8, '#9aa3ab'); for (const q of [-1, 1]) for (const z of [-.4, 0, .4]) b.box(q*.6, -.1, z, .3, .36, .26, '#c9d3d9').box(q*.82, -.35, z, .14, .3, .16, '#e0843a'); return b; },
  turbo: b => b.cyl(0, -.5, 0, .7, .6, .5, '#9aa3ab', 10).cyl(0, 0, 0, .42, .3, .3, '#e0843a', 8).box(.75, -.45, .1, .8, .4, .4, '#c9d3d9').cyl(0, .3, 0, .22, .05, .2, '#ffc45a', 6),
  tire: b => { const w = new Builder().wheel(.85, .5, '#22252a', '#c9d3d9', 12); for (const k of ['p', 'n', 'c', 'u']) for (const v of w[k]) b[k].push(v); return b; },
  spiked: b => { ART.tire(b); for (let i = 0; i < 12; i++) { const a = i/12*6.283; b.box(0, Math.cos(a)*.93-.05, Math.sin(a)*.93, .12, .1, .1, '#ffc45a', { bottom: true }); } return b; },
  tape: b => b.cyl(0, -.35, 0, .75, .75, .55, '#9aa3ab', 14).cyl(0, .2, 0, .4, .4, .03, '#c9a06a', 12).cyl(0, .23, 0, .32, .32, .02, '#1a1c20', 12).box(.75, -.35, .3, .1, .55, .8, '#c9d3d9'),
  plate: b => { b.box(0, -.8, 0, 1.5, 1.6, .22, '#6b7680', { bottom: true }).cyl(0, 0, .16, .34, .3, .06, '#c9d3d9', 8); for (const x of [-.6, .6]) for (const y of [-.65, .5]) b.box(x, y, .13, .14, .14, .06, '#f2d04a'); return b; },
  bumper: b => b.box(0, -.4, 0, 2, .3, .3, '#c9d3d9', { bottom: true }).box(-.5, -.5, .1, .16, .9, .2, '#9aa3ab').box(.5, -.5, .1, .16, .9, .2, '#9aa3ab').box(0, .3, .1, 1.3, .16, .2, '#c9d3d9', { bottom: true }).box(0, .5, 0, .34, .34, .12, '#f2d04a'),
  nitro: b => b.cyl(0, -.9, 0, .42, .42, 1.2, '#2fa7b8', 10).cyl(0, .3, 0, .42, .16, .28, '#2fa7b8', 10).cyl(0, .58, 0, .1, .1, .22, '#f2d04a', 6).cyl(0, -.4, 0, .43, .43, .24, '#f4fafc', 10).box(0, .74, 0, .4, .1, .12, '#d9542b'),
  spanner: b => b.box(0, -.9, 0, .26, 1.3, .14, '#c9d3d9', { bottom: true }).box(-.24, .38, 0, .22, .5, .16, '#9aa3ab').box(.24, .38, 0, .22, .5, .16, '#9aa3ab').box(0, .3, 0, .6, .2, .16, '#9aa3ab', { bottom: true }),
  dog: b => b.box(0, -.7, -.1, .6, .6, .9, '#a97a45', { tz: .8 }).box(0, -.05, .25, .6, .5, .55, '#c49458', { tx: .85 }).box(0, -.05, .6, .3, .24, .26, '#e0b98a').box(0, .12, .74, .12, .1, .06, '#14161a').box(.34, .0, .2, .1, .4, .26, '#6f4d2a').box(-.34, .0, .2, .1, .4, .26, '#6f4d2a').box(.14, .28, .5, .07, .07, .04, '#14161a').box(-.14, .28, .5, .07, .07, .04, '#14161a'),
};
// A model to look at: card art, centred on the origin
export function makeArt(art) {
  const g = new THREE.Group(); if (!ART[art] && gunGeos[art]) { const m = new THREE.Mesh(gunGeos[art], vmat); m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere; m.scale.setScalar(.95/s.radius); m.position.copy(s.center).multiplyScalar(-.95/s.radius); g.add(m); }
  else g.add(new THREE.Mesh((ART[art] || ART.gem)(new Builder()).geo(), vmat)); return g;
}
