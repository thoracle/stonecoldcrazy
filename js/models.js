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
function pedGeos(kind) {
  if (pedCache[kind]) return pedCache[kind];
  const o = OUTFITS[kind], u = new Builder();
  u.box(0, .78, 0, .5, .62, .3, o.coat, { tx: 1.12, tz: 1.05, bottom: true });
  u.box(0, .7, 0, .54, .16, .34, o.coat, { tx: .94 });
  u.box(0, .92, .01, .07, .46, .33, o.trim);
  u.box(0, 1.46, 0, .28, .3, .28, o.skin, { tx: .95, bottom: true });
  if (o.scarf) u.box(0, 1.38, 0, .42, .13, .38, o.scarf);
  if (o.hat === 'none') u.box(0, 1.68, -.03, .31, .13, .33, o.hair, { tx: .8, tz: .8 }).box(0, 1.5, -.13, .31, .2, .08, o.hair);
  if (o.hat === 'cap') u.box(0, 1.7, 0, .34, .11, .34, o.hair, { tx: 1.12, tz: 1.1 }).box(0, 1.69, .2, .3, .03, .16, '#111');
  if (o.hat === 'beanie') u.box(0, 1.66, 0, .32, .17, .32, o.hair, { tx: .7, tz: .7 });
  if (o.hat === 'fur') u.box(0, 1.6, -.02, .4, .22, .38, o.hair, { tx: .9, tz: .9 });
  if (o.hat === 'helm') u.box(0, 1.6, -.01, .36, .23, .38, o.hair, { tx: .75, tz: .75 }).box(0, 1.54, .14, .27, .09, .05, o.trim);
  if (o.skin !== '#22262c' && kind !== 'rime') u.box(-.07, 1.6, .141, .05, .05, .01, '#14161a').box(.07, 1.6, .141, .05, .05, .01, '#14161a');
  const arm = new Builder().box(0, -.52, 0, .15, .54, .17, o.coat, { tx: 1.15, tz: 1.1 }).box(0, -.62, 0, .13, .12, .14, o.skin, { bottom: true });
  const leg = new Builder().box(0, -.68, 0, .19, .72, .21, o.legs, { tx: 1.1, tz: 1.1 }).box(0, -.78, .04, .2, .14, .33, '#191b20', { bottom: true });
  return pedCache[kind] = { upper: u.geo(), arm: arm.geo(), leg: leg.geo() };
}
const gunGeos = {
  pistol: new Builder().box(0, -.64, .16, .06, .1, .3, '#2a2e35').geo(),
  smg: new Builder().box(0, -.64, .22, .08, .12, .5, '#23272d').box(0, -.82, .2, .06, .2, .08, '#15171a').geo(),
  shotgun: new Builder().box(0, -.63, .34, .08, .09, .85, '#3a3d42').box(0, -.67, .2, .1, .08, .3, '#7a4a28').geo(),
  rocket: new Builder().box(0, -.6, .2, .18, .18, 1.2, '#4e5b3c', { bottom: true }).box(0, -.58, .85, .13, .13, .2, '#d9542b').geo(),
  grenade: new Builder().cyl(0, -.74, .05, .1, .07, .16, '#7fd8e8', 6).geo(),
};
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
  mule:    { name: 'Mule',            len: 4.6, wid: 2.0, h: 1.5, top: 30, acc: 13, grip: 7,   turn: 2.5, mass: 1,   hp: 100 },
  shiv:    { name: 'Shiv GT',         len: 4.4, wid: 2.0, h: 1.2, top: 44, acc: 22, grip: 7.5, turn: 2.7, mass: .9,  hp: 85 },
  breadbox:{ name: 'Breadbox',        len: 5.4, wid: 2.2, h: 2.4, top: 25, acc: 9,  grip: 6,   turn: 2.0, mass: 1.7, hp: 140 },
  hauler:  { name: 'Hauler',          len: 5.2, wid: 2.1, h: 1.8, top: 31, acc: 13, grip: 5.5, turn: 2.3, mass: 1.5, hp: 135 },
  plow:    { name: 'Widowmaker Plow', len: 6.8, wid: 2.7, h: 2.8, top: 23, acc: 10, grip: 8,   turn: 1.7, mass: 4,   hp: 300 },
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
export function makePickup(kind) {
  const b = new Builder();
  if (kind === 'health') b.box(0, -.1, 0, .7, .24, .24, '#ff5a4a', { bottom: true }).box(0, -.33, 0, .24, .7, .24, '#ff5a4a', { bottom: true });
  else if (kind === 'armor') b.box(0, -.35, 0, .6, .7, .3, '#57c7e0', { tx: 1.15, bottom: true });
  else if (kind === 'cash') b.box(0, -.12, 0, .5, .16, .28, '#7fc98a', { bottom: true }).box(0, -.125, 0, .12, .18, .29, '#f4f0e4', { bottom: true });
  const root = new THREE.Group();
  if (gunGeos[kind]) { const m = new THREE.Mesh(gunGeos[kind], vmat); m.position.set(0, .95, -.2); m.scale.setScalar(1.5); root.add(m); }
  else root.add(new THREE.Mesh(pickGeo[kind] ||= b.geo(), vmat));
  if (kind !== 'cash') {
    const ring = new THREE.Mesh(ringGeo, ringMats[kind] ||= new THREE.MeshBasicMaterial({ color: kind === 'health' ? '#ff8a70' : kind === 'armor' ? '#7fe4ff' : '#ffc45a' }));
    ring.rotation.x = Math.PI/2; ring.position.y = -.5; root.add(ring);
  }
  return root;
}
