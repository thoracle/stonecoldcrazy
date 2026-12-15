// One small extra renderer for everything you look at up close: card art, car pictures, the turning figure.
import * as THREE from 'three';
import { makeArt, makeVehicle } from './models.js';
let R, scene, cam, obj = null, host = null, raf = 0, spin = .5, vel = 0, dist = 5, want = 5, lookY = 0, wantY = 0, last = 0, drag = null, auto = true; const cache = {};
function init() {
  if (R) return true; try { R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); } catch { return false; }
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.25; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(30, 1, .1, 100);
  scene.add(new THREE.HemisphereLight('#e4f4ff', '#6a5a5a', 2.2)); const k = new THREE.DirectionalLight('#fff0dc', 2.6), r = new THREE.DirectionalLight('#58c8e0', 2.4); k.position.set(3, 5, 5); r.position.set(-5, 3, -4); scene.add(k, r);
  const c = R.domElement; c.className = 'viewer'; c.onpointerdown = e => { drag = e.clientX; auto = false; c.setPointerCapture(e.pointerId); }; c.onpointermove = e => { if (drag !== null) { vel = (e.clientX-drag)*.012; spin += vel; drag = e.clientX; } }; c.onpointerup = c.onpointercancel = () => { drag = null; }; return true;
}
function shoot(o, w, h, pos, at) { if (!init()) return ''; const on = obj; if (on) scene.remove(on); R.setPixelRatio(1); R.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix(); cam.position.set(...pos); cam.lookAt(...at); scene.add(o); R.render(scene, cam); const u = R.domElement.toDataURL(); scene.remove(o); if (on) { scene.add(on); fit(); } return u; }
export function artPic(art) { if (cache[art]) return cache[art]; const g = makeArt(art); g.rotation.y = /snub|second|cannon1|chatter|gossip|peace|knocker|caller|lastword/.test(art) ? -.32 : -.5; return cache[art] = shoot(g, 264, 176, [0, 1.1, 5], [0, -.08, 0]); }
export function carPic(type, color) { const k = type+color; if (cache[k]) return cache[k]; const g = makeVehicle(type, color).root; g.rotation.y = .75; return cache[k] = shoot(g, 330, 180, [0, 3.2, 10.6], [0, .85, 0]); }
function fit() { if (!host) return; const w = host.clientWidth || 300, h = host.clientHeight || 300; R.setPixelRatio(Math.min(2, devicePixelRatio)); R.setSize(w, h, false); cam.aspect = w/h; cam.updateProjectionMatrix(); }
// Show a model in `el`, turning slowly until dragged
export function show(el, o, d, y) { if (!init()) return; hide(); host = el; obj = o; scene.add(o); el.append(R.domElement); fit(); dist = want = d; lookY = wantY = y; auto = true; last = performance.now(); tick(last); }
export function focus(d, y, face) { want = d; wantY = y; if (face) { auto = false; spin = Math.atan2(Math.sin(spin), Math.cos(spin)); vel = 0; turnTo = .25; } else turnTo = null; }
let turnTo = null;
export function swap(o) { if (!obj) return; scene.remove(obj); obj = o; scene.add(o); }
export function hide() { cancelAnimationFrame(raf); if (obj) scene.remove(obj); obj = host = null; turnTo = null; R?.domElement.remove(); }
function tick(t) {
  if (!host) return; if (!host.isConnected) return hide(); raf = requestAnimationFrame(tick); const dt = Math.min(.05, (t-last)/1000); last = t; if (R.domElement.width !== Math.round(host.clientWidth*R.getPixelRatio())) fit();
  if (auto) spin += dt*.5; else if (drag === null) { if (turnTo !== null) spin += (turnTo-spin)*Math.min(1, dt*6); else { spin += vel; vel *= .92; } } else turnTo = null;
  dist += (want-dist)*Math.min(1, dt*6); lookY += (wantY-lookY)*Math.min(1, dt*6); obj.rotation.y = spin; cam.position.set(0, lookY+dist*.1, dist); cam.lookAt(0, lookY, 0); R.render(scene, cam);
}
