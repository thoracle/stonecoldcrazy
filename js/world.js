// Basalt Bay: a frozen volcanic harbour town. Builds the city, colliders, props, sky and weather.
import * as THREE from 'three';
import { Builder, PROPS, vmat } from './models.js';

export const N = 28, P = 62, ROAD = 14, H = N*P/2, B = P-ROAD, LIM = H+24;
const CH = 4, NC = N/CH; // blocks per render chunk
// D towers, M mid-rise, H houses, W docks, P park, L car park, R stunt yard, T Monolith, C station, X clinic, S respray, I frozen river
const hash = (i, j, k = 0) => { const s = Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453; return s-Math.floor(s); };
const riverJ = i => 14+Math.round(2.2*Math.sin(i*.42));
const FIXED = { '9,8': 'T', '20,20': 'T' };
for (const [t, l] of [['C', [[7, 7], [21, 6], [12, 20], [24, 21]]], ['X', [[11, 9], [4, 18], [22, 18], [18, 4]]], ['S', [[6, 10], [16, 7], [10, 19], [23, 24], [3, 3]]], ['G', [[7, 10], [21, 9], [11, 22], [2, 12], [25, 18]]], ['K', [[10, 10], [23, 12], [16, 22], [4, 6]]], ['V', [[11, 6], [19, 18]]]]) for (const [i, j] of l) FIXED[i+','+j] = t;
function plan(i, j) {
  if (FIXED[i+','+j]) return FIXED[i+','+j]; if (j === riverJ(i)) return 'I';
  const r = hash(i, j), a = Math.hypot(i-9, j-8), b = Math.hypot(i-20, j-20), edge = Math.min(i, j, N-1-i, N-1-j);
  if (r > .955) return 'R'; if (a < 4.3 || b < 3.2) return r < .06 ? 'P' : r < .14 ? 'L' : 'D';
  if (edge < 2 && (i < 2 || j > N-3) || (i < 6 && j > 20)) return r < .12 ? 'L' : 'W';
  if (a < 7.5 || b < 5.8) return r < .08 ? 'P' : r < .16 ? 'L' : 'M'; return r < .1 ? 'P' : r < .28 ? 'M' : 'H';
}
const MAP = Array.from({ length: N }, (_, j) => Array.from({ length: N }, (_, i) => plan(i, j)).join(''));
export function district(x, z) {
  const i = Math.floor((x+H)/P), j = Math.floor((z+H)/P), t = blockType(x, z);
  if (t === 'O') return 'THE SEA WALL'; if (t === 'I') return 'THE LONG FREEZE'; if (Math.hypot(i-9, j-8) < 4.3) return 'MONOLITH HILL'; if (Math.hypot(i-20, j-20) < 3.2) return 'EMBER CROSS';
  if (i < 6 && j > 20) return 'SLAGTOWN'; if (i < 2) return 'MAGPIE WHARF'; if (j > N-3) return 'CHOIR DOCKS'; return j < riverJ(i) ? (i < 14 ? 'OLD QUARRY' : 'CINDER HEIGHTS') : i < 14 ? 'THAWSIDE' : 'SOUTH SHELF';
}
export const road = i => -H + i*P;
export const blockC = i => -H + (i+.5)*P;
export const blockType = (x, z) => { const i = Math.floor((x+H)/P), j = Math.floor((z+H)/P); return MAP[j]?.[i] || 'O'; };
let seed = 1977;
const rnd = () => { seed = (seed*1664525+1013904223) >>> 0; return seed/4294967296; };
const rr = (a, b) => a+rnd()*(b-a), pick = a => a[Math.floor(rnd()*a.length)];

export const W = { colliders: [], ramps: [], props: [], places: { respray: [], clinic: [], station: [], garage: [], lot: [], showroom: [] }, parking: [], spots: [], night: 0, time: .77 };

/* collision -------------------------------------------------------------- */
const CELL = 31, grid = new Map(), propGrid = new Map(), key = (a, b) => a*1000+b;
function solid(x, z, w, d, h) {
  const c = { x0: x-w/2, x1: x+w/2, z0: z-d/2, z1: z+d/2, h }; W.colliders.push(c);
  for (let i = Math.floor((c.x0-4)/CELL); i <= Math.floor((c.x1+4)/CELL); i++) for (let j = Math.floor((c.z0-4)/CELL); j <= Math.floor((c.z1+4)/CELL); j++) {
    const k = key(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
  }
}
// Push a circle out of walls. Mutates p{x,z}; returns the hit normal or null. The normal is one shared object: copy it to keep it.
const hitN = { x: 0, z: 0 };
export function pushOut(p, r, y = 0) {
  let hit = null;
  const list = grid.get(key(Math.floor(p.x/CELL), Math.floor(p.z/CELL)));
  if (list) for (const c of list) {
    if (y > c.h) continue;
    const nx = Math.max(c.x0, Math.min(p.x, c.x1)), nz = Math.max(c.z0, Math.min(p.z, c.z1));
    const dx = p.x-nx, dz = p.z-nz, d2 = dx*dx+dz*dz;
    if (d2 >= r*r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); hitN.x = dx/d; hitN.z = dz/d; p.x = nx+hitN.x*r; p.z = nz+hitN.z*r; }
    else {
      const a = [p.x-c.x0, c.x1-p.x, p.z-c.z0, c.z1-p.z], m = a.indexOf(Math.min(...a));
      hitN.x = m === 0 ? -1 : m === 1 ? 1 : 0; hitN.z = m === 2 ? -1 : m === 3 ? 1 : 0;
      if (m === 0) p.x = c.x0-r; else if (m === 1) p.x = c.x1+r; else if (m === 2) p.z = c.z0-r; else p.z = c.z1+r;
    }
    hit = hitN;
  }
  const L = LIM-r-1;
  if (p.x > L) { p.x = L; hitN.x = -1; hitN.z = 0; hit = hitN; } if (p.x < -L) { p.x = -L; hitN.x = 1; hitN.z = 0; hit = hitN; }
  if (p.z > L) { p.z = L; hitN.x = 0; hitN.z = -1; hit = hitN; } if (p.z < -L) { p.z = -L; hitN.x = 0; hitN.z = 1; hit = hitN; }
  return hit;
}
// True if a circle overlaps a wall or the map edge (with a little slack)
export function overlaps(x, z, r, y = 0) {
  const L = LIM-r-.9; if (Math.abs(x) > L || Math.abs(z) > L) return true; const q = r-.05;
  for (const c of grid.get(key(Math.floor(x/CELL), Math.floor(z/CELL))) || []) if (y <= c.h && (x-Math.max(c.x0, Math.min(x, c.x1)))**2+(z-Math.max(c.z0, Math.min(z, c.z1)))**2 < q*q) return true;
  return false;
}
export function groundY(x, z) {
  if (blockType(x, z) === 'R') for (const r of W.ramps) {
    const dx = x-r.x, dz = z-r.z, f = dx*r.sx+dz*r.sz, s = dx*r.sz-dz*r.sx;
    if (Math.abs(f) < r.len/2 && Math.abs(s) < r.wid/2) return .15+(f/r.len+.5)*r.h;
  }
  const fx = ((x+H)%P+P)%P, fz = ((z+H)%P+P)%P, e = ROAD/2;
  if (Math.abs(x) > H+e || Math.abs(z) > H+e) return .15;
  return fx > e && fx < P-e && fz > e && fz < P-e ? .15 : 0;
}
// Ray against buildings and ground. Returns distance (or max).
// With `pad` it sweeps a ball of about that size instead of a thin ray, and ignores the ground.
export function rayWorld(ox, oy, oz, dx, dy, dz, max, pad = 0) {
  let best = max;
  if (!pad && dy < -1e-4) best = Math.min(best, oy/-dy);
  const ix = 1/(dx || 1e-9), iz = 1/(dz || 1e-9), iy = 1/(dy || 1e-9);
  // walk the collision grid cell by cell; colliders are registered in every cell they touch
  let cx = Math.floor(ox/CELL), cz = Math.floor(oz/CELL); const qx = dx < 0 ? -1 : 1, qz = dz < 0 ? -1 : 1, ddx = Math.abs(CELL*ix), ddz = Math.abs(CELL*iz);
  let tx = ((cx+(qx > 0 ? 1 : 0))*CELL-ox)*ix, tz = ((cz+(qz > 0 ? 1 : 0))*CELL-oz)*iz, at = 0;
  for (let n = 0; n < 40 && at < best; n++) {
    const list = grid.get(key(cx, cz));
    if (list) for (const c of list) {
      const r = pad && Math.min(pad, .55*Math.hypot(Math.max(c.x0-ox, ox-c.x1, 0), Math.max(c.z0-oz, oz-c.z1, 0))); // starting closer than that already: the ball is only as big as fits
      const a = (c.x0-r-ox)*ix, b = (c.x1+r-ox)*ix, e = (c.z0-r-oz)*iz, f = (c.z1+r-oz)*iz, g = (-1-oy)*iy, h = (c.h+r-oy)*iy;
      const t0 = Math.max(Math.min(a, b), Math.min(e, f), Math.min(g, h), 0), t1 = Math.min(Math.max(a, b), Math.max(e, f), Math.max(g, h));
      if (t0 <= t1 && t0 < best) best = t0;
    }
    if (tx < tz) { at = tx; tx += ddx; cx += qx; } else { at = tz; tz += ddz; cz += qz; }
  }
  return best;
}
export function los(a, b, ya = 1.4, yb = 1.2) {
  const dx = b.x-a.x, dy = (b.y||0)+yb-(a.y||0)-ya, dz = b.z-a.z, d = Math.hypot(dx, dy, dz) || 1;
  return rayWorld(a.x, (a.y||0)+ya, a.z, dx/d, dy/d, dz/d, d) >= d-.6;
}

/* textures --------------------------------------------------------------- */
function canvasTex(w, h, fn, nearest = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (nearest) t.magFilter = THREE.NearestFilter; t.anisotropy = 4; return t;
}
function wallMat(style) {
  const lit = [];
  for (let i = 0; i < 16; i++) lit.push(rnd() < .42 ? pick(['#ffd27a', '#ffb454', '#9fe6ff', '#ffe9b8']) : null);
  const draw = em => (g, w) => {
    const s = w/4;
    g.fillStyle = em ? '#000' : { office: '#d4dadd', brick: '#e6dfd6', metal: '#dde3e6', siding: '#f0eee8' }[style]; g.fillRect(0, 0, w, w);
    if (!em) {
      g.fillStyle = 'rgba(40,50,60,.16)';
      if (style === 'brick') for (let y = 0; y < w; y += 4) for (let x = (y/4%2)*4; x < w; x += 8) g.fillRect(x, y, 7, 1);
      if (style === 'metal') for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, w);
      if (style === 'siding') for (let y = 0; y < w; y += 5) g.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 16; i++) {
      const x = i%4*s, y = Math.floor(i/4)*s;
      if (style === 'metal' && (i > 3 || i%2)) continue;
      if (style === 'siding' && (i+Math.floor(i/4))%2) continue;
      const m = style === 'office' ? [.06, .22, .88, .62] : style === 'brick' ? [.28, .24, .44, .54] : [.2, .28, .6, .4];
      g.fillStyle = em ? (lit[i] || '#000') : (lit[i] ? '#6d7f8c' : '#34495a'); g.fillRect(x+m[0]*s, y+m[1]*s, m[2]*s, m[3]*s);
      if (!em) { g.fillStyle = '#f4fafc'; g.fillRect(x+m[0]*s, y+(m[1]+m[3])*s, m[2]*s, 2); }
    }
  };
  return new THREE.MeshLambertMaterial({ vertexColors: true, map: canvasTex(128, 128, draw(false)), emissiveMap: canvasTex(128, 128, draw(true)), emissive: '#ffffff', emissiveIntensity: .5 });
}
const SIGNS = ['FROSTBITE BAR', 'GRAVEL RECORDS', 'MAMMOTH DONUTS', 'PERMAFROST PAWN', 'NO THAW LOUNGE', 'SLAB GYM', 'ICEPICK TOOLS', 'COLD NOODLE', 'CONSTABULARY', 'MERCY-ISH CLINIC', 'SNOWJOB RESPRAY', 'HOTEL BASALT', 'YOUR GARAGE', 'HONEST-ISH AUTOS', 'DEPRECIATION HOUSE'];
const SCOL = ['#ff6a3d', '#ffd24a', '#ff7fb0', '#5cf0c8', '#7fd4ff', '#ff4a4a', '#ffb02e', '#b7ff5a', '#6fa8ff', '#ff6f6f', '#5cf0c8', '#ffdf8a', '#b7ff5a', '#ffd24a', '#ff7fb0'];

/* city ------------------------------------------------------------------- */
let walls, plain, signs, signMat, glowMat, poolMat, marks;
const chunks = [], chunkAt = (x, z) => { const f = v => Math.max(0, Math.min(NC-1, Math.floor((v+H)/(P*CH)))); return chunks[f(z)*NC+f(x)]; };
const use = c => ({ walls, plain, signs, marks } = c);
function tower(style, x, z, w, d, h, color, o = {}) {
  walls[style].box(x, .15, z, w, h, d, color, { uv: 12.8, noTop: true });
  plain.quad([x-w/2, h+.15, z+d/2], [x+w/2, h+.15, z+d/2], [x+w/2, h+.15, z-d/2], [x-w/2, h+.15, z-d/2], '#e9f2f5');
  if (!o.flat) for (const [a, b, c, e] of [[0, 1, w+.5, .4], [0, -1, w+.5, .4], [1, 0, .4, d+.5], [-1, 0, .4, d+.5]]) plain.box(x+a*w/2, h-.1, z+b*d/2, c, .8, e, '#f4fafc', { bottom: true });
  solid(x, z, w, d, h);
}
function sign(i, x, y, z, w, face) { // face: 0 +z, 1 +x, 2 -z, 3 -x
  const s = Math.sin(face*Math.PI/2), c = Math.cos(face*Math.PI/2), h = w/6, q = (a, yy) => [x+a*c+s*.12, yy, z-a*s+c*.12];
  const v = 1-i/SIGNS.length; signs.quad(q(-w/2, y), q(w/2, y), q(w/2, y+h), q(-w/2, y+h), '#ffffff', [0, v-1/SIGNS.length, 1, v]);
}
function prop(type, x, z, ry = 0) { W.props.push({ type, x, z, ry, y: .15, r: PROPS[type].r, down: 0 }); }
function ramp(x, z, dir, len, wid, h) {
  const sx = [0, 1, 0, -1][dir], sz = [1, 0, -1, 0][dir]; W.ramps.push({ x, z, sx, sz, len, wid, h });
  const q = (f, s, y) => [x+sx*f*len/2+sz*s*wid/2, y, z+sz*f*len/2-sx*s*wid/2], lo = .16, hi = .15+h, c = '#d9542b';
  plain.quad(q(-1, -1, lo), q(-1, 1, lo), q(1, 1, hi), q(1, -1, hi), '#e9b53a').quad(q(1, 1, 0), q(1, -1, 0), q(1, -1, hi), q(1, 1, hi), c);
  plain.quad(q(-1, 1, 0), q(1, 1, 0), q(1, 1, hi), q(-1, 1, lo), c).quad(q(1, -1, 0), q(-1, -1, 0), q(-1, -1, lo), q(1, -1, hi), c);
  // double-sided safety
  plain.quad(q(1, -1, hi), q(1, 1, hi), q(-1, 1, lo), q(-1, -1, lo), '#e9b53a');
}

function buildBlock(i, j) {
  const t = MAP[j][i], cx = blockC(i), cz = blockC(j), bs = 19; use(chunkAt(cx, cz));
  if (t === 'I') { // frozen river: drive on it, if you can
    plain.box(cx, 0, cz, B, .15, B, '#a9dcea').box(cx, .02, cz, B-3, .14, B-3, '#8fd0e2');
    for (let k = 0; k < 5; k++) { const x = cx+rr(-18, 18), z = cz+rr(-18, 18), a = rnd()*3, l = rr(4, 12); plain.box(x, .165, z, .18, .01, l, '#e9fbff', { ry: a }).box(x, .165, z, .14, .01, l*.5, '#e9fbff', { ry: a+1 }); }
    if (rnd() < .5) plain.cyl(cx+rr(-14, 14), .1, cz+rr(-14, 14), 1.2, 1.1, .08, '#1d4a5c', 7); if (rnd() < .4) prop('snowman', cx+rr(-15, 15), cz+rr(-15, 15), rnd()*6); return;
  }
  plain.box(cx, 0, cz, B, .15, B, '#b9c3c9').box(cx, .02, cz, B-8, .14, B-8, 'PRL'.includes(t) ? '#e4eef2' : '#9aa6ae');
  for (const [a, b] of [[-1, -1], [1, 1]]) { prop('lamp', cx+a*12, cz+b*23, b > 0 ? 0 : Math.PI); prop('lamp', cx+a*23, cz-b*12, a > 0 ? Math.PI/2 : -Math.PI/2); }
  for (let k = 0; k < 3; k++) { const s = pick([-1, 1]), q = rr(-18, 18); const v = rnd() < .5; prop(pick(['bin', 'hydrant', 'bin', 'crate']), cx+(v ? s*20.3 : q), cz+(v ? q : s*20.3)); }
  if (t === 'D') {
    const pal = ['#7d95a6', '#a9b8bf', '#5f7788', '#c2b8a8', '#6f6a86'];
    const layout = rnd() < .5 ? [[0, 0, 34, 34]] : [[-10, -10, 18, 18], [10, -10, 18, 18], [-10, 10, 18, 18], [10, 10, 18, 18]];
    for (const [x, z, w, d] of layout) {
      const h = layout.length === 1 ? rr(34, 62) : rr(16, 46), c = pick(pal); tower('office', cx+x, cz+z, w, d, h, c);
      if (h > 30) { const w2 = w*.6; walls.office.box(cx+x, h+.15, cz+z, w2, h*.3, w2, c, { uv: 12.8, noTop: true }); plain.box(cx+x, h*1.3, cz+z, w2+.6, .6, w2+.6, '#f4fafc').box(cx+x, h*1.3, cz+z, .4, 9, .4, '#d9542b'); }
      if (rnd() < .75) sign(Math.floor(rr(0, 8)), cx+x, 4.2, cz+z+(z >= 0 ? d/2 : -d/2), Math.min(w*.8, 14), z >= 0 ? 0 : 2);
    }
  } else if (t === 'M') {
    const pal = ['#b8735a', '#c99a6b', '#8f6a6e', '#a8a090', '#6f8a86'];
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const w = rr(13, 17), d = rr(13, 17), h = pick([9.6, 12.8, 16, 19.2]), x = cx+a*(bs-w/2), z = cz+b*(bs-d/2);
      tower('brick', x, z, w, d, h, pick(pal)); plain.box(x+2, h, z-2, 2, 1.8, 2, '#6b7680').box(x-3, h, z+3, 1, 2.4, 1, '#4b545c');
      if (rnd() < .7) sign(Math.floor(rr(0, 8)), x, 3.4, z+b*d/2, w*.8, b > 0 ? 0 : 2);
      plain.box(x, 2.9, z+b*(d/2+.5), w*.85, .18, 1.2, pick(['#d9542b', '#2fa7b8', '#e9b53a']), { bottom: true });
    }
  } else if (t === 'H') {
    const pal = ['#c4553f', '#e0b14e', '#4f8f9c', '#dcd6c8', '#7a9a6a'];
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const w = 10, d = 9, h = 5.2, x = cx+a*10.5, z = cz+b*11; walls.siding.box(x, .15, z, w, h, d, pick(pal), { uv: 12.8, noTop: true }); solid(x, z, w, d, h+3);
      plain.box(x, h+.1, z, w+1.4, 3.4, d+1.4, '#eaf3f6', { tx: .9, tz: .06, bottom: true }).box(x+3, h+1, z, 1, 3.2, 1, '#8c4a38').box(x, .15, z+b*(d/2+.1), 1.2, 2.2, .2, '#5a3626');
      if (rnd() < .6) prop('snowman', x+a*6.5, z+b*5.5, b > 0 ? 0 : Math.PI); prop('pine', x-a*7.4, z+b*2, 0);
    }
  } else if (t === 'W') {
    const pal = ['#7c8f99', '#9a5a3c', '#5c7a70', '#8a8678'], c = pick(pal);
    tower('metal', cx-5, cz-6, 28, 22, rr(8, 11), c); solid(cx+14, cz+13, 2.6, 8, 2.7); solid(cx+4, cz+13, 8, 2.6, 5.3);
    plain.box(cx+14, .15, cz+13, 2.6, 2.6, 8, pick(['#d9542b', '#2fa7b8', '#e9b53a'])).box(cx+4, .15, cz+13, 8, 2.6, 2.6, '#4f8f9c').box(cx+4, 2.75, cz+13, 8, 2.6, 2.6, '#c4553f');
    for (let k = 0; k < 5; k++) prop('crate', cx+rr(-18, -4), cz+rr(9, 18)); W.parking.push([cx+14, cz+1, 0]);
  } else if (t === 'P') {
    for (let k = 0; k < 16; k++) { const a = rnd()*6.3, r = rr(7, 18); prop('pine', cx+Math.cos(a)*r, cz+Math.sin(a)*r); }
    plain.cyl(cx, .1, cz, 6, 6, .12, '#9fd8e6', 10); prop('snowman', cx, cz, 0); W.spots.push([cx+3, cz+3]);
  } else if (t === 'L') {
    for (let k = 0; k < 6; k++) { plain.box(cx-15+k*6, .165, cz-10, .2, .01, 6, '#f2d04a').box(cx-15+k*6, .165, cz+10, .2, .01, 6, '#f2d04a'); if (k < 5 && k%2 === 0) W.parking.push([cx-12+k*6, cz-10, 0], [cx-12+k*6, cz+10, Math.PI]); }
    W.spots.push([cx, cz]);
  } else if (t === 'R') {
    ramp(cx-8, cz, 1, 14, 8, 3.6); ramp(cx+9, cz-11, 2, 12, 7, 3); ramp(cx+9, cz+11, 0, 12, 7, 3); W.spots.push([cx, cz+15]);
  } else if (t === 'T') {
    const cols = ['#39424d', '#2f3741', '#46505c'];
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const r = Math.hypot(a, b); if (r > 3.3) continue; const h = 58-r*13+rr(-5, 5); plain.cyl(cx+a*3.4+(b&1)*1.7, 0, cz+b*3, 2, 1.9, h, pick(cols), 6).cyl(cx+a*3.4+(b&1)*1.7, h, cz+b*3, 1.9, 1.5, .4, '#f4fafc', 6); }
    solid(cx+.8, cz, 24, 22, 45); W.spots.push([cx+18, cz+18]);
  } else if (t === 'G') { // your garage: the door is on the north side, like the respray's
    tower('metal', cx, cz+8, 36, 20, 8, '#5c7a70'); sign(12, cx, 5.8, cz-2, 20, 2); for (const q of [-9, 0, 9]) plain.box(cx+q, .15, cz-2.1, 7, 4.2, .3, q ? '#39424d' : '#10151a'); W.places.garage.push([cx, cz-9]);
  } else if (t === 'K') { // open lot with bunting, and stock you could simply take
    tower('siding', cx+12, cz+12, 12, 10, 4.5, '#e0b14e'); sign(13, cx+12, 4.9, cz+7, 12, 2); W.places.lot.push([cx+12, cz+3]);
    for (let k = 0; k < 4; k++) { const s = ['firstcar', 'mule', 'smug', 'schoolrun'][k]; W.parking.push([cx-15+k*6, cz-12, 0, s]); plain.box(cx-15+k*6, 4.4, cz-18, .9, .5, .05, ['#d9542b', '#f2d04a', '#2fa7b8', '#f4fafc'][k]); } plain.box(cx-6, 5, cz-18, 24, .05, .05, '#39424d').cyl(cx-18, .1, cz-18, .1, .08, 5, '#39424d', 5).cyl(cx+6, .1, cz-18, .1, .08, 5, '#39424d', 5);
  } else if (t === 'V') { // glass showroom
    tower('office', cx, cz+9, 34, 18, 12, '#c9d6dc'); sign(14, cx, 8, cz, 24, 2); W.places.showroom.push([cx, cz-5]); for (const [q, s] of [[-13, 'trustfund'], [13, 'divorce']]) { plain.cyl(cx+q, .1, cz-8, 3.6, 3.4, .12, '#f4fafc', 10); W.parking.push([cx+q, cz-8, Math.PI+q*.05, s]); }
  } else {
    const [st, c, s, nm] = { C: ['brick', '#5f7fb0', 8, 'station'], X: ['office', '#e0d6d0', 9, 'clinic'], S: ['metal', '#2fa7b8', 10, 'respray'] }[t];
    if (t === 'S') {
      tower(st, cx, cz+8, 34, 20, 9, c); sign(s, cx, 6.2, cz-2, 22, 2); plain.box(cx, .15, cz-2.1, 7, 4.6, .3, '#10151a'); W.places.respray.push([cx, cz-8]);
    } else { tower(st, cx, cz-4, 32, 26, 14, c); sign(s, cx, 9, cz+9, 24, 0); W.places[nm].push([cx, cz+16]); if (t === 'C') W.parking.push([cx-13, cz+14, Math.PI/2, 'cruiser'], [cx+13, cz+14, -Math.PI/2, 'cruiser']); }
  }
}

export function buildWorld(scene) {
  for (let k = 0; k < NC*NC; k++) chunks.push({ walls: { office: new Builder(), brick: new Builder(), metal: new Builder(), siding: new Builder() }, plain: new Builder(), signs: new Builder(), marks: new Builder(), x: -H+(k%NC+.5)*P*CH, z: -H+(Math.floor(k/NC)+.5)*P*CH, group: new THREE.Group(), inst: {} });
  const E = H+ROAD/2, S = LIM-E;
  const base = new Builder(); plain = base; plain.quad([-E, 0, E], [E, 0, E], [E, 0, -E], [-E, 0, -E], '#4a525b');
  for (const [x, z, w, d] of [[0, E+S/2, LIM*2, S], [0, -E-S/2, LIM*2, S], [E+S/2, 0, S, E*2], [-E-S/2, 0, S, E*2]]) plain.box(x, 0, z, w, .15, d, '#e4eef2');
  for (let i = 0; i <= N; i++) for (let k = 0; k < N; k++) {
    const r = road(i), c = blockC(k);
    const ca = chunkAt(r, c), cb = chunkAt(c, r); for (let m = -2; m <= 2; m++) { const q = c+m*9; ca.marks.quad([r-.12, .02, q+2], [r+.12, .02, q+2], [r+.12, .02, q-2], [r-.12, .02, q-2], '#f2d98a'); cb.marks.quad([q-2, .02, r+.12], [q+2, .02, r+.12], [q+2, .02, r-.12], [q-2, .02, r-.12], '#f2d98a'); }
    for (const e of [-1, 1]) for (let m = -2; m <= 2; m++) { const a = r+m*2.5, q = c+e*22.6; ca.marks.quad([a-.6, .02, q+1.3], [a+.6, .02, q+1.3], [a+.6, .02, q-1.3], [a-.6, .02, q-1.3], '#cfd8dc'); cb.marks.quad([q-1.3, .02, a+.6], [q+1.3, .02, a+.6], [q+1.3, .02, a-.6], [q-1.3, .02, a-.6], '#cfd8dc'); }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) buildBlock(i, j);
  // basalt-column sea wall, shoreline pines, drifting ice
  for (let a = -LIM; a <= LIM; a += 3.2) for (const s of [-1, 1]) for (const v of [0, 1]) {
    const o = s*(LIM+.6), h = rr(1, 3.4), c = pick(['#39424d', '#2f3741', '#46505c']); use(chunkAt(v ? o : a, v ? a : o)); plain.cyl(v ? o : a, -4, v ? a : o, 2, 1.9, h+4, c, 6).cyl(v ? o : a, h, v ? a : o, 1.9, 1.4, .25, '#f4fafc', 6);
  }
  for (let k = 0; k < 320; k++) { const a = rr(-H, H), s = pick([-1, 1])*(LIM-rr(5, 12)); prop('pine', k%2 ? a : s, k%2 ? s : a); }
  for (let k = 0; k < 170; k++) { const s = pick([-1, 1])*(LIM+rr(35, 190)), a = rr(-LIM, LIM), v = rnd() < .5; use(chunkAt(v ? s : a, v ? a : s)); plain.cyl(v ? s : a, -2.2, v ? a : s, rr(6, 20), rr(4, 12), rr(1, 7), pick(['#dff0f5', '#b9dce6']), 6, rnd()); }
  const ranges = new Builder(); for (let k = 0; k < 30; k++) { const a = k/30*6.283, r = rr(820, 900); ranges.cyl(Math.cos(a)*r, -20, Math.sin(a)*r, rr(80, 130), rr(3, 14), rr(60, 150), '#ffffff', 6, rnd()); }
  W.range = new THREE.Mesh(ranges.geo(), new THREE.MeshBasicMaterial({ color: '#56677a', fog: false })); W.range.frustumCulled = false; scene.add(W.range);
  const bm = new THREE.Mesh(base.geo(), vmat); bm.receiveShadow = true; scene.add(bm);

  signMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: canvasTex(768, SIGNS.length*128, (g, w, h) => {
    SIGNS.forEach((s, i) => { const y = i*128; g.fillStyle = '#0e1218'; g.fillRect(0, y, w, 128); g.strokeStyle = SCOL[i]; g.lineWidth = 7; g.strokeRect(10, y+10, w-20, 108); g.fillStyle = SCOL[i]; g.shadowColor = SCOL[i]; g.shadowBlur = 16; g.font = '900 68px "Arial Black", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w/2, y+68, w-60); g.shadowBlur = 0; });
  }, false) });
  W.wallMats = []; const wm = {}; for (const s of ['office', 'brick', 'metal', 'siding']) W.wallMats.push(wm[s] = wallMat(s));
  const markMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const c of chunks) {
    const add = (b, m, cast = true) => { if (!b.p.length) return; const x = new THREE.Mesh(b.geo(), m); x.castShadow = cast; x.receiveShadow = true; c.group.add(x); };
    for (const s in c.walls) add(c.walls[s], wm[s]); add(c.plain, vmat); add(c.marks, markMat, false); add(c.signs, signMat, false); c.walls = c.plain = c.marks = c.signs = null; scene.add(c.group);
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400).rotateX(-Math.PI/2), new THREE.MeshLambertMaterial({ color: '#2a5a6e', flatShading: true })); sea.position.y = -2; scene.add(sea); W.sea = sea;

  // instanced, knockable street furniture
  for (const p of W.props) p.c = chunkAt(p.x, p.z);
  for (const c of chunks) for (const t in PROPS) {
    const list = W.props.filter(p => p.c === c && p.type === t); if (!list.length) continue; PROPS[t].g ||= PROPS[t].geo(); const m = new THREE.InstancedMesh(PROPS[t].g, vmat, list.length);
    m.castShadow = t !== 'hydrant'; m.receiveShadow = true; c.inst[t] = m; c.group.add(m); list.forEach((p, i) => { p.i = i; setProp(p); }); m.computeBoundingSphere();
  }
  for (const p of W.props) { const k = key(Math.floor(p.x/CELL), Math.floor(p.z/CELL)); if (!propGrid.has(k)) propGrid.set(k, []); propGrid.get(k).push(p); }

  const glow = canvasTex(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }, false);
  W.glowTex = glow;
  const add2 = { map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  glowMat = new THREE.PointsMaterial({ ...add2, size: 5, color: '#ffc878' }); poolMat = new THREE.MeshBasicMaterial({ ...add2, vertexColors: true, opacity: .5 });
  for (const c of chunks) {
    const lamps = W.props.filter(p => p.type === 'lamp' && p.c === c), pts = new Float32Array(lamps.length*3), pool = new Builder(); if (!lamps.length) continue;
    lamps.forEach((p, i) => { const x = p.x+Math.sin(p.ry)*1.4, z = p.z+Math.cos(p.ry)*1.4; pts.set([x, 5.4, z], i*3); pool.quad([x-7, .18, z+7], [x+7, .18, z+7], [x+7, .18, z-7], [x-7, .18, z-7], '#ffc072'); });
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pts, 3)); c.lampPts = pg.attributes.position; c.pools = new THREE.Mesh(pool.geo(), poolMat); c.group.add(new THREE.Points(pg, glowMat), c.pools);
  }

  // snow
  const sn = new Float32Array(1400*3); for (let i = 0; i < sn.length; i++) sn[i] = Math.random()*60;
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sn, 3));
  W.snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: glow, color: '#ffffff', size: .28, transparent: true, depthWrite: false, opacity: .85 })); W.snow.frustumCulled = false; scene.add(W.snow);

  W.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, n: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b; uniform float n,t;
      float hs(vec3 p){ return fract(sin(dot(floor(p),vec3(12.98,78.23,37.71)))*43758.5); }
      void main(){ vec3 v=normalize(d); vec3 c=mix(a,b,pow(clamp(v.y*1.6,0.,1.),.6));
        float an=atan(v.x,v.z); float w=sin(an*3.+t*.12)*.09+sin(an*7.-t*.2)*.04+.38;
        float k=exp(-pow((v.y-w)*(v.y>w?5.:18.),2.))*(.55+.45*sin(an*46.+sin(t*.5+an*9.)*2.));
        c+=n*k*mix(vec3(.1,.8,.55),vec3(.55,.25,.8),clamp((v.y-w)*4.,0.,1.))*.7;
        c+=n*step(.9965,hs(v*170.))*step(.05,v.y)*.8;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` }));
  W.sky.frustumCulled = false; scene.add(W.sky);
  W.hemi = new THREE.HemisphereLight('#bfe0ff', '#5a5560', 1); scene.add(W.hemi);
  W.sun = new THREE.DirectionalLight('#ffd0a0', 2); W.sun.castShadow = true; W.sun.shadow.mapSize.set(2048, 2048); W.sun.shadow.bias = -.0006; W.sun.shadow.normalBias = .04;
  Object.assign(W.sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 10, far: 330 }); scene.add(W.sun, W.sun.target);
  scene.fog = new THREE.Fog('#88a', 60, 380);
}

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export function setProp(p) {
  Q.setFromAxisAngle(UP, p.ry);
  if (p.down) { AX.set(p.ax, 0, p.az); Q2.setFromAxisAngle(AX, p.down); Q.premultiply(Q2); }
  M4.compose(V.set(p.x, p.y, p.z), Q, ONE); const m = p.c.inst[p.type]; m.setMatrixAt(p.i, M4); m.instanceMatrix.needsUpdate = true;
}
const flying = new Set();
function lampLit(p, on) { p.c.lampPts.setY(p.i, on ? 5.4 : -50); p.c.lampPts.needsUpdate = true; const a = p.c.pools.geometry.attributes.position; for (let k = 0; k < 6; k++) a.setY(p.i*6+k, on ? .18 : -50); a.needsUpdate = true; }
export function propsNear(x, z, r, fn) {
  for (let i = Math.floor((x-r)/CELL); i <= Math.floor((x+r)/CELL); i++) for (let j = Math.floor((z-r)/CELL); j <= Math.floor((z+r)/CELL); j++)
    for (const p of propGrid.get(key(i, j)) || []) if (!p.down && (p.x-x)**2+(p.z-z)**2 < (r+p.r)**2) fn(p);
}
export function knock(p, vx, vz) {
  const s = Math.hypot(vx, vz) || 1; Object.assign(p, { down: .01, ax: vz/s, az: -vx/s, vx: vx*.8, vz: vz*.8, vy: Math.min(7, s*.3), hx: p.x, hz: p.z, hr: p.ry, t: 0 }); flying.add(p);
  if (p.type === 'lamp') lampLit(p, false);
}
function restoreProp(p) { Object.assign(p, { x: p.hx, z: p.hz, y: .15, down: 0, ry: p.hr }); flying.delete(p); if (p.type === 'lamp') lampLit(p, true); setProp(p); }
export function resetProps() { for (const p of [...flying]) restoreProp(p); }
// day/night keyframes: [time, horizon, zenith, sun colour, sun power, ambient, night]
const KEYS = [[0, '#12203a', '#050a1c', '#7fa8e0', .9, 1.15, 1], [.2, '#1c2c4a', '#0a1430', '#7fa8e0', .9, 1.15, 1], [.28, '#e89a78', '#3c5688', '#ffc09a', 1.7, 1.5, .35], [.4, '#bcd9e6', '#4e8fc0', '#fff2dc', 2.6, 2, 0], [.62, '#c4dbe4', '#5590bd', '#fff0d8', 2.6, 2, 0], [.74, '#f0935e', '#4a4a86', '#ffa86a', 2.2, 1.6, .35], [.82, '#8a4a6a', '#1b2350', '#c890c0', 1.1, 1.3, .85], [.9, '#12203a', '#050a1c', '#7fa8e0', .9, 1.15, 1], [1, '#12203a', '#050a1c', '#7fa8e0', .9, 1.15, 1]];
const ca = new THREE.Color(), cb = new THREE.Color();
const near60 = (a, v) => v-30+(((a-v+30)%60)+60)%60; // wrap into the box of snow around v
export function updateWorld(dt, cam, focus, scene, clock) {
  W.time = (W.time+dt/420)%1;
  let k = 0; while (KEYS[k+1][0] < W.time) k++;
  const a = KEYS[k], b = KEYS[k+1], f = (W.time-a[0])/(b[0]-a[0]), mix = i => a[i]+(b[i]-a[i])*f, col = i => ca.set(a[i]).lerp(cb.set(b[i]), f), u = W.sky.material.uniforms;
  u.a.value.copy(col(1)); scene.fog.color.copy(u.a.value); u.b.value.copy(col(2)); W.sun.color.copy(col(3)); W.sun.intensity = mix(4); W.hemi.intensity = mix(5); W.night = mix(6); u.n.value = W.night; u.t.value = clock;
  W.sky.position.copy(cam.position); W.range.position.set(cam.position.x, 0, cam.position.z); W.range.material.color.copy(u.b.value).lerp(u.a.value, .62);
  const reach = scene.fog.far+P*CH*.6; for (const c of chunks) c.group.visible = Math.max(Math.abs(c.x-cam.position.x), Math.abs(c.z-cam.position.z)) < reach;
  const an = W.time*6.283, hi = Math.abs(Math.cos(an))*.6+.45, sx = Math.sin(an)*.75, snap = 2;
  const fx = Math.round(focus.x/snap)*snap, fz = Math.round(focus.z/snap)*snap;
  W.sun.position.set(fx-sx*150, hi*150, fz+70); W.sun.target.position.set(fx, 0, fz);
  for (const m of W.wallMats) m.emissiveIntensity = .08+W.night*.95;
  glowMat.opacity = W.night; poolMat.opacity = W.night*.42; signMat.color.setScalar(.65+W.night*.5);
  const s = W.snow.geometry.attributes.position, A = s.array, c = cam.position;
  for (let i = 0; i < A.length; i += 3) { A[i] += Math.sin(clock*.7+i)*dt*.8; A[i+1] -= dt*(2.2+i%5*.3); A[i] = near60(A[i], c.x); A[i+1] = near60(A[i+1], c.y); A[i+2] = near60(A[i+2], c.z); }
  s.needsUpdate = true;
  for (const p of flying) {
    p.t += dt; p.vy -= 18*dt; p.x += p.vx*dt; p.z += p.vz*dt; p.y = Math.max(.15, p.y+p.vy*dt); if (p.y <= .16) { const k = Math.exp(-6.3*dt); p.vx *= k; p.vz *= k; p.vy = 0; }
    p.down = Math.min(1.5, p.down+dt*5);
    if (p.t > 45 && Math.hypot(p.hx-focus.x, p.hz-focus.z) > 130) { // council crews put it back once you have left
      restoreProp(p);
    }
    if (p.t < 3 || !p.down) setProp(p);
  }
}
