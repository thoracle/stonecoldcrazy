// Particles, tracers, flashes: one instanced mesh of little cubes does nearly everything.
import * as THREE from 'three';
const MAX = 700, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
let mesh, head = 0, tr = [], flash, ring = []; const P = [];
export const shake = { v: 0 };
export function initFx(scene) {
  mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX); mesh.frustumCulled = false;
  for (let i = 0; i < MAX; i++) { P.push({ life: 0 }); mesh.setColorAt(i, C.set('#fff')); mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); } scene.add(mesh);
  const tm = new THREE.MeshBasicMaterial({ color: '#ffe6a0' }); for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.05, .05, 1), tm); m.visible = false; m.userData.t = 0; scene.add(m); tr.push(m); }
  flash = new THREE.PointLight('#ffb060', 0, 45, 1.5); scene.add(flash);
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, depthWrite: false })); m.visible = false; scene.add(m); ring.push(m); }
}
export function puff(x, y, z, o = {}) {
  const { n = 6, color = '#fff', sp = 3, up = 2, size = .2, life = .6, g = 9, grow = 0, vx = 0, vz = 0 } = o;
  for (let i = 0; i < n; i++) {
    const p = P[head], a = Math.random()*6.28, s = Math.random()*sp; mesh.setColorAt(head, C.set(Array.isArray(color) ? color[Math.floor(Math.random()*color.length)] : color)); head = (head+1)%MAX;
    Object.assign(p, { x, y, z, vx: vx+Math.cos(a)*s, vy: up*(.4+Math.random()), vz: vz+Math.sin(a)*s, size: size*(.6+Math.random()*.8), life, max: life, g, grow, r: Math.random()*6 });
  }
  mesh.instanceColor.needsUpdate = true;
}
export function tracer(ax, ay, az, bx, by, bz) {
  const m = tr.find(t => !t.visible); if (!m) return; m.position.set((ax+bx)/2, (ay+by)/2, (az+bz)/2); m.scale.z = Math.max(.1, Math.hypot(bx-ax, by-ay, bz-az)); m.lookAt(bx, by, bz); m.visible = true; m.userData.t = .05;
}
export function flashAt(x, y, z, i) { if (i >= flash.intensity) { flash.position.set(x, y, z); flash.intensity = i; } }
export function boomFx(x, y, z, r) {
  puff(x, y+.5, z, { n: 26, color: ['#ffb02e', '#ff6a2e', '#ffe08a'], sp: r*2.2, up: 7, size: .55, life: .7, g: 8 });
  puff(x, y+1, z, { n: 14, color: ['#2b2d33', '#44474f'], sp: 3, up: 4, size: .7, life: 1.8, g: -1, grow: 1.4 });
  puff(x, y+.5, z, { n: 12, color: '#16181c', sp: r*2, up: 10, size: .25, life: 1.3, g: 16 });
  const m = ring.find(q => !q.visible) || ring[0]; m.visible = true; m.position.set(x, y+1, z); m.userData = { t: 0, r }; flashAt(x, y+3, z, 400);
}
export function updateFx(dt) {
  for (let i = 0; i < MAX; i++) {
    const p = P[i]; if (p.life <= 0) continue; p.life -= dt; p.vy -= p.g*dt; p.x += p.vx*dt; p.y += p.vy*dt; p.z += p.vz*dt; p.size += p.grow*dt; if (p.y < .05) { p.y = .05; p.vy *= -.3; p.vx *= .6; p.vz *= .6; }
    const s = p.life <= 0 ? 0 : p.size*Math.min(1, p.life/p.max*2); M.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.r+p.life*3, p.r, 0)), S.setScalar(s)); mesh.setMatrixAt(i, M);
  }
  mesh.instanceMatrix.needsUpdate = true;
  for (const m of tr) if (m.visible && (m.userData.t -= dt) <= 0) m.visible = false;
  for (const m of ring) if (m.visible) { const u = m.userData; u.t += dt*4; m.scale.setScalar(.5+u.r*Math.sqrt(Math.min(1, u.t))); m.material.opacity = Math.max(0, .8*(1-u.t)); if (u.t >= 1) m.visible = false; }
  flash.intensity *= Math.exp(-dt*9); if (flash.intensity < .5) flash.intensity = 0; shake.v *= Math.exp(-dt*5);
}
