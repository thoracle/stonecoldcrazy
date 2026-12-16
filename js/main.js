// Boot, input, HUD, menus and the frame loop.
import * as THREE from 'three';
import { buildWorld, updateWorld, W, N, P, H, ROAD, road, blockC, blockType } from './world.js';
import { initFx, updateFx } from './fx.js';
import { initAudio, setVolumes, suspend, nextStation, engine, siren, audio, STATIONS } from './audio.js';
import * as Cd from './cards.js';
import { openUI, closeUI, uiOpen, openCreator, applyLook, hudCards } from './ui.js';
import { makePed, restylePed, posePed } from './models.js';
import { artPic } from './preview.js';
import { newPed, LOOT, G, input, recalc, placeAt, gain, driveOut, keepCar, WEAPONS, HEAT_NAMES, spawnPlayer, setupCity, update, updateCamera, look, selectWeapon, toggleWeapon, otherWeapon, weaponCard, near, respawn, restart, starterCar, drop, give, newCar, explode, crime, cool } from './game.js';

const $ = id => document.getElementById(id), body = document.body, view = $('view');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('scc.'+k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('scc.'+k, JSON.stringify(v)); } catch { /* private mode */ } } };
const touch = matchMedia('(pointer:coarse)').matches; G.touch = touch; if (touch) body.classList.add('touch');
const opt = { sound: .8, music: .6, sens: 1, invert: false, gfx: touch ? 0 : 2, assist: touch ? 2 : 1 };
{ // never trust what is in storage: an old or damaged save must not stop the game
  const s = store.get('settings', {}) || {}, num = (k, a, b) => { if (Number.isFinite(s[k])) opt[k] = Math.max(a, Math.min(b, s[k])); };
  num('sound', 0, 1); num('music', 0, 1); num('sens', .3, 2.5); num('gfx', 0, 2); opt.gfx = Math.round(opt.gfx); num('assist', 0, 2); opt.assist = Math.round(opt.assist); if (typeof s.invert === 'boolean') opt.invert = s.invert;
}
const savedScores = () => { const l = store.get('scores', []); return Array.isArray(l) ? l.filter(s => s && typeof s.name === 'string' && Number.isFinite(s.score)) : []; };
{ const b = store.get('best', 0); G.best = Number.isFinite(b) ? b : 0; }
const keepBest = () => { const b = +store.get('best', 0) || 0, m = Math.max(b, G.best, G.mayhem); if (m > b) store.set('best', m); }; addEventListener('pagehide', keepBest);

/* renderer */
let renderer; const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 1, .16, 1300);
try { renderer = new THREE.WebGLRenderer({ canvas: view, antialias: !touch, preserveDrawingBuffer: location.search.includes('debug'), powerPreference: 'high-performance' }); } catch { $('status').textContent = 'This browser could not start WebGL, which the game needs. Try updating it or turning on hardware acceleration.'; $('play').disabled = true; throw new Error('no webgl'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.type = THREE.PCFShadowMap;
G.scene = scene; G.camera = camera;
function applyOpt() {
  const g = +opt.gfx; G.quality = g; G.assist = +opt.assist; renderer.setPixelRatio(Math.min(devicePixelRatio, [1, 1.25, 2][g])); const sh = g > 0; if (renderer.shadowMap.enabled !== sh) { renderer.shadowMap.enabled = sh; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  if (scene.fog) { scene.fog.far = [240, 340, 460][g]; scene.fog.near = [40, 55, 70][g]; } setVolumes(opt.sound, opt.music); size();
}
let still = 0; // frames still to draw while the picture stands still
function size() { if (!innerWidth || !innerHeight) return; still = 2; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', size);
Cd.load(); buildWorld(scene); initFx(scene); G.home = [blockC(8)+21, blockC(10)+16]; spawnPlayer(...G.home); setupCity(); G.cam.yaw = 2.6; starterCar(); applyLook(); applyOpt();

/* markers */
// Beacons: a light up into the sky that clears the rooftops, and a ring on the ground the size of the spot you have to reach
const shaft = r => { const g = new THREE.CylinderGeometry(r, r, 260, 12, 6, true).translate(0, 130, 0), q = g.attributes.position, c = new Float32Array(q.count*4); for (let i = 0; i < q.count; i++) c.set([1, 1, 1, (1-q.getY(i)/260)**1.4], i*4); g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g; }, WIDE = shaft(1.5), CORE = shaft(.5);
function beacon(color, r, opacity) {
  const root = new THREE.Group(), mat = o => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false, vertexColors: true }), wide = new THREE.Mesh(WIDE, mat(0)), core = new THREE.Mesh(CORE, mat(0)), ringM = mat(.8); ringM.vertexColors = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(r-.35, r, 32).rotateX(-Math.PI/2), ringM); ring.position.y = .3; root.add(wide, core, ring); root.visible = false; scene.add(root);
  return { root, set(x, z, reach) { // fades with distance, thickens so it still reads from across town, and thins out when you stand in it
    const d = Math.hypot(x-camera.position.x, z-camera.position.z), k = Math.min(1, Math.max(0, (reach-d)/(reach*.3))); root.visible = k > 0; if (!root.visible) return; root.position.set(x, 0, z); const w = 1+d/160, near = Math.min(1, .25+d/30); wide.scale.set(w, 1, w); core.scale.set(w, 1, w); wide.material.opacity = opacity*.45*k*near; core.material.opacity = opacity*k*near; const p = 1+.06*Math.sin(G.clock*4); ring.scale.set(p, 1, p); } };
}
const goal = beacon('#ffd23f', 6, .9);
const phones = G.phones.map(p => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(.5), new THREE.MeshBasicMaterial({ color: '#ff8a3d' })); m.position.set(p.x, 2.2, p.z); const post = new THREE.Mesh(new THREE.BoxGeometry(.7, 1.5, .5), new THREE.MeshLambertMaterial({ color: '#d9542b' })); post.position.set(p.x, .9, p.z); scene.add(m, post); p.beacon = beacon(p.npc ? '#ff6a3d' : '#ff9a52', 2.6, p.npc ? .8 : .5); if (p.npc) { const n = Cd.NPCS[p.npc], d = restylePed(makePed('player'), { ...Cd.DEFAULT_LOOK, ...n }); d.root.position.set(p.x+1.1, .15, p.z+.2); scene.add(d.root); p.ped = d; } return m; });

/* input */
const keys = {}; let locked = false, noLock = false;
const axes = () => { input.f = (keys.KeyW || keys.ArrowUp ? 1 : 0)-(keys.KeyS || keys.ArrowDown ? 1 : 0); input.s = (keys.KeyD || keys.ArrowRight ? 1 : 0)-(keys.KeyA || keys.ArrowLeft ? 1 : 0); input.jump = !!keys.Space; input.sprint = !!(keys.ShiftLeft || keys.ShiftRight); };
addEventListener('keydown', e => {
  if (uiOpen()) { if (e.code === 'Escape' || e.code === 'KeyG' && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); if (!e.repeat) closeUI(); } return; }
  if (G.state !== 'play') { if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP' && G.state === 'pause')) back(e.code === 'KeyP'); return; } if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  keys[e.code] = true; axes(); if (/Space|Arrow|Tab/.test(e.code)) e.preventDefault();
  if (e.code === 'KeyG' || e.code === 'Tab') return cardsFrom('gear'); if (e.code === 'KeyE' || e.code === 'KeyF') input.use = true; if (e.code === 'KeyQ') toggleWeapon(); if (e.code === 'KeyH') input.horn = true; if (e.code === 'KeyR' && G.me.car) toast(nextStation(), 'RADIO'); if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (/^Digit[1-6]$/.test(e.code)) selectWeapon(0, +e.code[5]-1);
});
addEventListener('keyup', e => { const was = keys[e.code]; keys[e.code] = false; if (was || !touch) axes(); });
const K = .0023; addEventListener('mousemove', e => { if (G.state === 'play' && (locked || noLock)) look(e.movementX*K*opt.sens, e.movementY*K*opt.sens*(opt.invert ? -1 : 1)); });
view.addEventListener('mousedown', e => { if (G.state !== 'play') return; if (!locked && !touch) { const free = noLock; lock(); if (!free) return; } if (e.button === 0) { input.fire = input.fireP = true; } if (e.button === 2) input.aim = true; });
addEventListener('mouseup', e => { if (e.button === 0) input.fire = false; if (e.button === 2) input.aim = false; }); addEventListener('contextmenu', e => e.preventDefault());
// One notch of a wheel is one weapon, however small (on a Mac) or sideways (with Shift held). A trackpad sends many small steps, so add those up and take a breath between changes.
let roll = 0, rollT = 0, rolled = 0; addEventListener('wheel', e => { if (G.state !== 'play') return; const t = e.timeStamp, d = (e.deltaY || e.deltaX)*(e.deltaMode ? 33 : 1); if (!d) return; if (t-rollT > 250) roll = 40*Math.sign(d); else if (d*roll < 0) roll = 0; rollT = t; if (t-rolled < 150) return; roll += d; if (Math.abs(roll) >= 40) { selectWeapon(roll > 0 ? 1 : -1); roll = 0; rolled = t; } }, { passive: true });
function lock() { if (touch || !view.requestPointerLock) { noLock = true; return; } try { const p = view.requestPointerLock(); p?.catch?.(() => { noLock = true; }); } catch { noLock = true; } }
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === view; if (locked) noLock = false; if (was && !locked && G.state === 'play' && !G.me.dead) pause(); });
addEventListener('blur', () => clearInput()); // a key let go in another window is never reported
matchMedia('(orientation:portrait) and (pointer:coarse) and (max-width:700px)').addEventListener('change', e => { if (e.matches) pause(); }); // the turn-your-phone screen covers the game
addEventListener('storage', e => { if (e.key !== 'scc.save' && e.key !== null || Cd.stale) return; Cd.outdated(); if (G.state === 'cards') return location.reload(); pause(); $('status').textContent = $('stale').textContent = 'You have played in another tab since. Carry on here to load that progress.'; });
document.addEventListener('visibilitychange', () => { if (document.hidden && G.state === 'play') pause(); });
function clearInput() { for (const k in keys) keys[k] = false; Object.assign(input, { f: 0, s: 0, sprint: false, jump: false, fire: false, fireP: false, aim: false, use: false, horn: false }); document.querySelectorAll('#touch .down').forEach(b => b.classList.remove('down')); }

/* iPhone and iPad, as an app on the Home Screen */
// iOS reads this when the icon is added. An iPhone draws under its status bar strip; an iPad (which calls itself a Mac) keeps its clock.
if (/iPhone|iPod/.test(navigator.userAgent)) document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content = 'black-translucent';
// Opened with the phone already on its side, the page can be laid out as if upright. Rewriting the viewport tag makes iOS measure again.
function nudge() { const m = document.querySelector('meta[name="viewport"]'), side = screen.orientation ? screen.orientation.type.startsWith('landscape') : Math.abs(window.orientation) === 90; if (!side || innerWidth > innerHeight) return; const c = m.content; m.content = c+',height=device-height'; requestAnimationFrame(() => { m.content = c; scrollTo(0, 0); size(); }); }
if (navigator.standalone) { nudge(); for (const t of [250, 1000, 2500]) setTimeout(nudge, t); addEventListener('orientationchange', () => setTimeout(nudge, 300)); }
// iOS Safari can leave what was under a closed screen unpainted: lift the view onto a fresh layer for two frames
const repaint = () => { for (const id of ['view', 'touch']) { const s = $(id).style; s.transform = 'translateZ(0)'; requestAnimationFrame(() => requestAnimationFrame(() => { s.transform = ''; })); } };
{ const o = new MutationObserver(l => { if (l.some(m => m.target.hidden)) repaint(); }); for (const e of document.querySelectorAll('.panel, #cards, #creator')) o.observe(e, { attributeFilter: ['hidden'] }); }

/* touch */
// iOS ignores user-scalable=no, and touch-action on the page does not reach the buttons. Taps on the game never become page gestures;
// menus keep scrolling and clicking, without pinch. If the page is already zoomed, a pinch is let through so it can be undone.
const zoomed = () => (window.visualViewport?.scale || 1) > 1.02, block = e => { if (e.cancelable && !(zoomed() && e.touches?.length > 1)) e.preventDefault(); };
for (const id of ['touch', 'view']) for (const ev of ['touchstart', 'touchmove', 'touchend']) $(id).addEventListener(ev, block, { passive: false });
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => { if (!zoomed()) e.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1) block(e); }, { passive: false }); document.addEventListener('dblclick', e => e.preventDefault());
{ const st = $('stick'), nub = st.firstElementChild; let sid = null; const mv = e => { const r = st.getBoundingClientRect(); let x = (e.clientX-r.left-r.width/2)/50, y = (e.clientY-r.top-r.height/2)/50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } nub.style.transform = `translate(${x*38}px,${y*38}px)`; input.s = Math.abs(x) < .15 ? 0 : x; input.f = Math.abs(y) < .15 ? 0 : -y; };
  st.onpointerdown = e => { if (sid !== null) return; sid = e.pointerId; st.setPointerCapture(sid); mv(e); }; st.onpointermove = e => { if (e.pointerId === sid) mv(e); }; st.onpointerup = st.onpointercancel = e => { if (e.pointerId !== sid) return; sid = null; input.s = input.f = 0; nub.style.transform = ''; };
  const lk = $('look'); let lid = null; const lp = {}, at = (o, e) => { o.x = e.clientX; o.y = e.clientY; }, drag = (o, e) => { look((e.clientX-o.x)*.006*opt.sens, (e.clientY-o.y)*.005*opt.sens*(opt.invert ? -1 : 1)); at(o, e); }; // each finger keeps its own last point
  lk.onpointerdown = e => { if (lid !== null || !touch) return; lid = e.pointerId; at(lp, e); lk.setPointerCapture(lid); }; lk.onpointermove = e => { if (e.pointerId === lid) drag(lp, e); }; lk.onpointerup = lk.onpointercancel = e => { if (e.pointerId === lid) lid = null; };
  document.querySelectorAll('#touch button').forEach(b => { const k = b.dataset.k, bp = {}; b.onpointerdown = e => { b.setPointerCapture(e.pointerId); at(bp, e); if (G.state !== 'play') return; if (k === 'pause') return pause(); if (k === 'weapon') return selectWeapon(1); if (k === 'other') return toggleWeapon(); if (k === 'cards') return cardsFrom('gear'); if (k === 'use') { input.use = true; return; } if (k === 'sprint') { if (G.me.car && !G.me.car.s.nitro) { toast(nextStation(), 'RADIO'); return; } input.sprint = !input.sprint; b.classList.toggle('down', input.sprint); return; } input[k] = true; if (k === 'fire') input.fireP = true; b.classList.add('down'); }; b.onpointermove = e => { if (k === 'fire' && input.fire) drag(bp, e); }; b.onpointerup = b.onpointercancel = () => { if (k === 'fire' || k === 'jump') { input[k] = false; b.classList.remove('down'); } }; });
}

/* menus */
const panels = [...document.querySelectorAll('.panel')]; let backTo = null, from = null, pausedAt = 0;
function show(id) { panels.forEach(p => p.hidden = p.id !== id); if (id === 'news') { $('newdot').classList.remove('on'); store.set('seen', latest); } if (id === 'scores') loadBoard(); if (id) { const p = $(id); p.scrollTop = 0; p.tabIndex = -1; p.focus({ preventScroll: true }); } else if (G.state === 'menu') from?.focus(); }
// Escape: out of whatever is on top
function back(p) { if (!$('creator').hidden) return $('cr-back').click(); const b = panels.find(q => !q.hidden)?.querySelector('.back'); if (b && !p) return b.click(); if (G.state === 'pause' && performance.now()-pausedAt > 400) resume(); }
document.querySelectorAll('[data-panel]').forEach(b => b.onclick = () => { from = b; backTo = G.state === 'pause' ? 'paused' : null; show(b.dataset.panel); }); document.querySelectorAll('.back').forEach(b => b.onclick = () => show(backTo));
function start() { if (Cd.stale) return location.reload(); if (G.me.dead) respawn(); $('big').classList.remove('on'); $('play').textContent = 'Continue'; initAudio(opt); body.classList.remove('menu'); show(null); clearInput(); G.state = 'play'; suspend(false); lock(); if (touch) { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } if (!G.intro) { G.intro = true; big('BASALT BAY', touch ? 'Orange lights mean work.' : 'Press E by a car. Orange lights in the sky mean work.'); } }
// The card screens hold the game, wherever they were opened from, and hand it back the same way
function cardsFrom(tab, place) { const from = G.state; if (!['play', 'menu', 'pause'].includes(from) || (G.me.dead && from === 'play')) return; if (Cd.stale) return location.reload(); G.state = 'cards'; clearInput(); engine(false, 0); siren(0); if (from === 'pause') suspend(false); show(null); if (from === 'play' && document.pointerLockElement) document.exitPointerLock(); openUI(tab, place, () => { applyLook(); if (from === 'menu') { G.state = 'menu'; $('m-cards').focus(); return; } if (from === 'pause') { G.state = 'pause'; suspend(true); show('paused'); return; } resume(); }); }
G.openPlace = p => cardsFrom(p === 'garage' ? 'garage' : 'dealer', p);
$('m-cards').onclick = () => cardsFrom('gear'); $('p-cards').onclick = () => cardsFrom('gear'); $('m-look').onclick = () => openCreator();
$('fresh').onclick = e => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Sure? This deletes your cards, cars and cash'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Start fresh'; }, 5000); return; } Cd.wipe(); location.reload(); };
addEventListener('pagehide', () => Cd.flush());
// Starting over is free, unless it is a way out of trouble: then it costs what being arrested would, and a burning car is lost
const hotRun = () => G.level > 0 || G.own?.burn > 0;
function bail() { if (!hotRun()) return; G.cash = Math.floor(G.cash*.8); if (G.own?.burn > 0) Cd.loseCar(G.own.own.id); }
function pause() { if (G.state !== 'play' || G.me.dead) return; G.state = 'pause'; pausedAt = performance.now(); $('restart').textContent = hotRun() ? 'Restart (costs a fifth of your cash)' : 'Restart'; clearInput(); suspend(true); keepBest(); show('paused'); if (document.pointerLockElement) document.exitPointerLock(); }
function resume() { if (Cd.stale) return location.reload(); G.state = 'play'; show(null); clearInput(); suspend(false); lock(); }
$('play').onclick = () => Cd.S.look ? start() : openCreator(start); $('resume').onclick = resume; $('restart').onclick = () => { bail(); keepBest(); G.best = Math.max(G.best, G.mayhem); restart(); $('feed').replaceChildren(); resume(); };
$('quit').onclick = $('tomenu').onclick = () => { keepBest(); $('hurt').style.opacity = 0; G.state = 'menu'; body.classList.add('menu'); show(null); engine(false, 0); siren(0); };
for (const [k, id] of [['sound', 's-sound'], ['music', 's-music'], ['sens', 's-sens'], ['invert', 's-invert'], ['gfx', 's-gfx'], ['assist', 's-assist']]) { const e = $(id), c = e.type === 'checkbox'; c ? e.checked = opt[k] : e.value = opt[k]; e.oninput = () => { opt[k] = c ? e.checked : +e.value; store.set('settings', opt); applyOpt(); }; }
let latest = ''; fetch('changelog.json').then(r => r.json()).then(list => {
  latest = list[0].version; if (store.get('seen', '') !== latest) $('newdot').classList.add('on'); const el = (t, x, par) => { const e = document.createElement(t); if (x) e.textContent = x; par.append(e); return e; };
  for (const r of list) { const d = el('div', '', $('newslist')); d.className = 'rel'; el('h3', `${r.version}  ${r.title}`, d); el('small', r.date, d); for (const [k, t] of [['new', 'New'], ['fixed', 'Fixed']]) if (r[k]?.length) { el('h4', t, d); const u = el('ul', '', d); r[k].forEach(x => el('li', x, u)); } } $('status').textContent = Cd.note || 'Version '+latest;
}).catch(() => { $('newslist').textContent = 'The update list could not be loaded.'; $('status').textContent = Cd.note; });

/* scores: Flask leaderboard when it is there, this browser otherwise */
let api = false; const ready = location.hostname.endsWith('github.io') ? Promise.resolve() : fetch('api/scores').then(r => { api = r.ok && r.headers.get('content-type')?.includes('json'); }).catch(() => {});
async function loadBoard() { await ready; let l = savedScores(); if (api) try { l = await (await fetch('api/scores')).json(); } catch { /* keep local */ } $('board').replaceChildren(...l.slice(0, 10).map(s => { const i = document.createElement('li'), v = document.createElement('span'); i.textContent = s.name; v.textContent = s.score.toLocaleString(); i.append(v); return i; })); if (!l.length) $('board').textContent = 'No scores yet. Go cause some trouble.'; }
G.onEnd = () => { keepBest(); setTimeout(() => { if (document.pointerLockElement) document.exitPointerLock(); G.state = 'over'; clearInput(); siren(0); const r = G.run; $('overtitle').textContent = r.how === 'busted' ? 'In the cooler' : 'Stone cold'; $('overstats').textContent = `Mayhem ${r.score.toLocaleString()}${G.newBest && r.score ? ', a new best' : ' (best '+G.best.toLocaleString()+')'}. Peak trouble: ${HEAT_NAMES[r.level].toLowerCase()}. Vehicles wrecked: ${r.wrecks}.`; $('scoreform').hidden = !r.score; $('initials').value = store.get('name', ''); show('over'); }, 2600); big(G.how === 'busted' ? 'IN THE COOLER' : 'STONE COLD', G.how === 'busted' ? 'Busted. Bail takes a fifth of your cash.' : 'Patched up, for a tenth of your cash.'); };
$('scoreform').onsubmit = async e => { e.preventDefault(); const name = ($('initials').value.trim() || 'COLE').toUpperCase().slice(0, 12), s = { name, score: G.run.score }; store.set('name', name); if (G.run.saved) return; G.run.saved = true; const l = savedScores(); l.push(s); l.sort((a, b) => b.score-a.score); store.set('scores', l.slice(0, 10)); $('scoreform').hidden = true; await ready; if (api) fetch('api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) }).catch(() => {}); };
$('again').onclick = () => { respawn(); $('big').classList.remove('on'); resume(); };

/* HUD */
const set = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.textContent = v; } }; let bigT = 0;
function big(t, s) { $('big').children[0].textContent = t; $('big').children[1].textContent = s || ''; $('big').classList.add('on'); bigT = 3.4; }
function toast(t, s) { const d = document.createElement('div'); if (s) { const m = document.createElement('small'); m.textContent = s; d.append(m); } d.append(t); $('feed').append(d); while ($('feed').children.length > 3) $('feed').firstChild.remove(); setTimeout(() => d.remove(), 2600); }
const mapImg = document.createElement('canvas'), MS = 1; { const L = (H+30)*2*MS; mapImg.width = mapImg.height = L; const g = mapImg.getContext('2d'); g.fillStyle = '#c9dbe2'; g.fillRect(0, 0, L, L); const t = v => (v+H+30)*MS; g.fillStyle = '#46525e'; g.fillRect(t(-H-7), t(-H-7), (2*H+14)*MS, (2*H+14)*MS); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const b = blockType(blockC(i), blockC(j)); g.fillStyle = { P: '#7fae98', R: '#d8b766', I: '#a9dcea', L: '#93a1ab', S: '#4fc3d4', T: '#2f3741' }[b] || '#b4c2ca'; const s = P-ROAD; g.fillRect(t(blockC(i)-s/2), t(blockC(j)-s/2), s*MS, s*MS); } g.fillStyle = '#8999a5'; for (const c of W.colliders) g.fillRect(t(c.x0), t(c.z0), (c.x1-c.x0)*MS, (c.z1-c.z0)*MS); }
const mg = $('map').getContext('2d');
function drawMap() {
  const me = G.me, a = G.cam.yaw, z = me.car ? .62 : .85; mg.fillStyle = '#2a5a6e'; mg.fillRect(0, 0, 180, 180); mg.save(); mg.translate(90, 90); mg.rotate(a+Math.PI); mg.scale(z, z); mg.drawImage(mapImg, (-me.x-H-30)*1, (-me.z-H-30)*1, mapImg.width/MS, mapImg.height/MS); mg.restore();
  const s = Math.sin(a), c = Math.cos(a), dot = (x, y, col, r = 4, clamp, ch) => { const dx = x-me.x, dz = y-me.z; let px = (-dx*c+dz*s)*z, py = -(dx*s+dz*c)*z; const l = Math.hypot(px, py); if (l > 80) { if (!clamp) return; px *= 80/l; py *= 80/l; } mg.fillStyle = '#10161c'; mg.fillRect(90+px-r-1, 90+py-r-1, r*2+2, r*2+2); mg.fillStyle = col; mg.fillRect(90+px-r, 90+py-r, r*2, r*2); if (ch) { mg.fillStyle = '#10161c'; mg.font = '900 11px Arial'; mg.textAlign = 'center'; mg.fillText(ch, 90+px, 94+py); } };
  for (const k of G.cars) if (!k.wreck) { if (k.driver === 'law') dot(k.x, k.z, G.clock%.5 < .25 ? '#ff4a3a' : '#5a8cff', 3); else if (k.driver === 'gang') dot(k.x, k.z, '#b06aff', 3); } for (const p of G.peds) if (p.u && !p.dead && (p.f === 'law' || p.tg === me)) dot(p.x, p.z, p.f === 'law' ? '#5a8cff' : '#b06aff', 2);
  if (!G.contract) { for (const p of G.phones) dot(p.x, p.z, '#ff8a3d', 3); if (!Cd.S.jobs) { const p = G.phones.reduce((a, b) => Math.hypot(b.x-me.x, b.z-me.z) < Math.hypot(a.x-me.x, a.z-me.z) ? b : a); dot(p.x, p.z, '#ff8a3d', 5, true, '!'); } } const r = near(W.places.respray, me); dot(r[0], r[1], '#4fc3d4', 6, G.level > 0, 'S'); const gq = near(W.places.garage, me), lq = near(W.places.lot, me), vq = near(W.places.showroom, me); dot(gq[0], gq[1], '#b7ff5a', 6, G.me.car && !G.me.car.own && !G.level, 'G'); dot(lq[0], lq[1], '#8fdc9c', 5, false, '$'); dot(vq[0], vq[1], '#ff7fb0', 5, false, '$'); const x = near(W.places.clinic, me); dot(x[0], x[1], '#ff8a8a', 5, false, '+'); if (G.heli) dot(G.heli.x, G.heli.z, '#fff', 4, true); if (G.contract && G.contract.x != null) dot(G.contract.x, G.contract.z, '#ffc45a', 5, true);
  mg.save(); mg.translate(90, 90); mg.rotate(-(me.h-a)); mg.beginPath(); mg.moveTo(0, -9); mg.lineTo(6, 7); mg.lineTo(0, 3); mg.lineTo(-6, 7); mg.fillStyle = '#ff6a3d'; mg.strokeStyle = '#10161c'; mg.lineWidth = 2; mg.stroke(); mg.fill(); mg.restore();
}
// Points fly off whatever earned them, hang for a moment, then shoot up into the score
const popEls = Array.from({ length: 16 }, () => { const e = document.createElement('div'); e.append(document.createElement('b'), document.createElement('span')); $('pops').append(e); return e; }), PV = new THREE.Vector3(), calm = matchMedia('(prefers-reduced-motion: reduce)'); let bumpT = 0;
function pops(dt) {
  $('mayhem').style.transform = bumpT > 0 ? `scale(${1+bumpT*1.4})` : ''; bumpT = Math.max(0, bumpT-dt);
  for (const q of G.pops) { q.t += dt; if (q.t >= 1.25 && !calm.matches) bumpT = .16; } G.pops = G.pops.filter(q => q.t < 1.25);
  if (G.pops.length) camera.updateMatrixWorld(); const tx = innerWidth-60, ty = 34;
  popEls.forEach((e, i) => {
    const q = G.pops[i]; if (!q) { if (e.className) e.className = ''; return; } const cls = 'on'+(q.n >= 1000 ? ' huge' : q.n >= 150 ? ' mid' : ''), txt = '+'+q.n.toLocaleString(); if (e.className !== cls) e.className = cls; if (e.firstChild.textContent !== txt) e.firstChild.textContent = txt; if (e.lastChild.textContent !== q.label) e.lastChild.textContent = q.label;
    PV.set(q.x, q.y, q.z).project(camera); const back = PV.z > 1 ? -1 : 1; let x = Math.min(innerWidth-90, Math.max(90, (PV.x*back+1)/2*innerWidth)), y = back < 0 ? innerHeight*.7 : Math.min(innerHeight-70, Math.max(90, (1-PV.y)/2*innerHeight)), s = 1, o = 1;
    if (calm.matches) o = Math.min(1, (1.25-q.t)*3); else { const a = Math.min(1, q.t/.16), f = Math.max(0, (q.t-.8)/.45)**2; s = a < 1 ? .3+1.1*a : 1+.4*Math.max(0, 1-(q.t-.16)/.12); y -= 55*(1-(1-Math.min(1, q.t/.8))**3); x += (tx-x)*f; y += (ty-y)*f; s *= 1-.55*f; o = 1-.5*f; }
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${s.toFixed(3)})`; e.style.opacity = o.toFixed(2);
  });
}
// The red dot: the next shot's landing point on screen. The ring is its spread.
const dotEl = $('dot'), ringEl = dotEl.firstElementChild;
function dot() {
  const car = G.me.car, a = car ? null : G.aim; $('cross').style.display = a || car ? 'none' : ''; // no marker at all while driving
  if (!a) { dotEl.className = ''; return; } camera.updateMatrixWorld(); PV.set(a.x, a.y, a.z).project(camera); if (PV.z > 1) { dotEl.className = ''; return; }
  dotEl.className = 'on'+(a.hot ? ' hot' : '')+(a.far ? ' far' : '')+(G.hitT > 0 ? ' hit' : ''); dotEl.style.transform = `translate(${((PV.x+1)/2*innerWidth).toFixed(1)}px,${((1-PV.y)/2*innerHeight).toFixed(1)}px)`;
  const r = a.spread*innerHeight/2/Math.tan(camera.fov*Math.PI/360); ringEl.style.display = r > 8 ? 'block' : 'none'; if (r > 8) ringEl.style.width = ringEl.style.height = (r*2).toFixed(0)+'px';
}
// The other weapon: a picture on the button by FIRE, or a line by the gun's name with a keyboard
const gunName = k => { const id = weaponCard(k); return id ? Cd.CARDS[id].name.toUpperCase() : WEAPONS[k].name; }, otherBtn = document.querySelector('.t-other'); let otherKey = '';
function other(tank) {
  const k = tank ? -1 : otherWeapon(), id = k > 0 ? weaponCard(k) : '', n = k > 0 ? Math.floor(G.me.weapons[WEAPONS[k].id]) : '', key = k+id+n; if (key === otherKey) return; otherKey = key;
  otherBtn.hidden = k < 0; set('other', k < 0 || touch ? '' : 'Q  '+gunName(k)); if (k < 0) return; const [im, b] = otherBtn.children; im.hidden = !id; if (id) { const u = artPic(Cd.CARDS[id].art); if (im.src !== u) im.src = u; } b.textContent = id ? n : 'FISTS'; otherBtn.setAttribute('aria-label', 'Switch to '+gunName(k).toLowerCase());
}
let jobKey = '';
function job(c) {
  const time = c ? `${Math.floor(c.time/60)}:${String(Math.floor(c.time%60)).padStart(2, '0')}` : '', text = c ? (c.kind === 'gang' || c.kind === 'courier' ? c.n+' left. ' : '')+(c.got ? 'Deliver it to the marker' : c.text) : '', k = time+text; if (k === jobKey) return; jobKey = k; const e = $('job'); if (!c) return e.replaceChildren();
  if (!e.firstChild) e.append(document.createElement('em'), document.createElement('b'), document.createElement('p')); const [t, b, p] = e.children; t.textContent = time; t.className = c.time < 15 ? 'low' : ''; b.textContent = c.title; p.textContent = text;
}
const pips = [...document.querySelectorAll('#tube i')]; let mapT = 0;
function hud(dt) {
  const me = G.me, w = WEAPONS[me.w]; for (const m of G.msgs.splice(0)) if (!m.big) toast(m.text, m.sub); else if (touch && m.big === 'end') toast(m.sub, m.text); else if (!(touch && m.big === 'start')) big(m.text, m.sub); // phones have no room for both: the mission panel says what to do
  if (bigT > 0 && (bigT -= dt) <= 0) $('big').classList.remove('on');
  pips.forEach((p, i) => p.classList.toggle('on', i < G.level)); $('heat').classList.toggle('hidden-from', G.level > 0 && G.clock-G.seen > 3); set('heatname', HEAT_NAMES[G.level]); set('mayhem', G.mayhem.toLocaleString()); set('combo', G.combo > 1.2 ? 'x'+G.combo.toFixed(1) : ''); set('cash', '$'+G.cash.toLocaleString());
  $('hp').firstChild.style.width = Math.max(0, me.hp/me.max*100)+'%'; if (!touch || bigT <= 0) hudCards(dt); pops(dt); if (touch) { set('b-run', me.car ? me.car.s.nitro ? 'NITRO' : 'RADIO' : 'RUN'); set('b-jump', me.car ? 'BRAKE' : 'JUMP'); } $('ar').firstChild.style.width = me.armor+'%'; const tank = me.car?.type === 'tank', g = $('gun').children; other(tank); g[0].textContent = tank ? 'MAIN GUN' : gunName(me.w); g[1].textContent = tank || !me.w ? '' : Math.floor(me.weapons[w.id] || 0); set('speed', me.car ? Math.round(Math.hypot(me.vx, me.vz)*3.6)+' km/h  '+STATIONS[audio.station]+(me.car.s.nitro ? `  Nitro ${Math.max(0, Math.round((me.car.nit ?? 1)*100))}%` : '') : '');
  $('hurt').style.opacity = Math.min(.8, G.hurtT*2+(me.hp < me.max*.25 ? .25 : 0)); dot(); $('bust').style.display = me.busted > .1 ? 'block' : 'none'; $('bust').firstChild.style.width = me.busted*50+'%'; set('bustword', me.car ? 'BEING ARRESTED: DRIVE!' : 'BEING ARRESTED: RUN!');
  const c = G.contract; job(c);
  let h = ''; const key = touch ? 'USE' : 'E', pl = !me.dead && !(me.car?.burn > 0) && placeAt(); if (me.dead) h = ''; else if (pl) h = `${key}: ${pl === 'garage' ? (me.car && !me.car.own ? 'garage, keep this car' : 'garage') : pl === 'lot' ? 'browse the car lot' : 'browse the showroom'}`; else if (me.car?.burn > 0) h = `${key}: BAIL OUT`; else if (me.car) { if (Math.hypot(me.vx, me.vz) < 3) { const at = (l, r) => l.some(q => Math.hypot(q[0]-me.x, q[1]-me.z) < r); if (!c && at(G.phones.map(p => [p.x, p.z]), 6)) h = 'Get out to take this job'; else if (at(W.places.lot, 7)) h = 'Get out to browse the car lot'; else if (at(W.places.showroom, 7)) h = 'Get out to browse the showroom'; } } else if (!me.car) { if (!c && G.phones.some(p => Math.hypot(p.x-me.x, p.z-me.z) < 2.6)) { const q = G.phones.find(p => Math.hypot(p.x-me.x, p.z-me.z) < 2.6); h = `${key}: ${q.npc ? 'work for '+Cd.NPCS[q.npc].name : 'answer the phone'}`; } else if (G.cars.some(k => !k.wreck && k.hp > 0 && Math.hypot(k.x-me.x, k.z-me.z)-k.s.len*.25 < 4.2)) h = `${key}: get in`; } set('hint', h);
  if ((mapT -= dt) < 0) { mapT = .04; drawMap(); }
}

/* loop */
const manual = new URLSearchParams(location.search).get('debug') === 'manual'; let last = performance.now(), menuA = 0, sky = 0;
export function frame(dt) {
  if (G.state === 'play') { const n = Math.ceil(dt/.02); for (let i = 0; i < n; i++) update(dt/n); updateCamera(dt); hud(dt); }
  else if (G.state === 'menu') { menuA += dt*.05; const r = 190; const mx = blockC(9), mz = blockC(8); camera.position.set(mx+Math.sin(menuA)*r, 98, mz+Math.cos(menuA)*r); camera.lookAt(mx+Math.sin(menuA+1.2)*60, 20, mz+Math.cos(menuA+1.2)*40); }
  if (G.state !== 'pause') { sky += dt; updateFx(dt); updateWorld(dt, camera, G.state === 'menu' ? camera.position : G.me, scene, sky); }
  const c = G.contract, menu = G.state === 'menu'; if (c && c.x != null && !menu) goal.set(c.x, c.z, 4000); else goal.root.visible = false; for (const p of G.phones) if (c || menu) p.beacon.root.visible = false; else p.beacon.set(p.x, p.z, p.npc ? 750 : 320); for (const p of phones) { p.visible = !c; p.rotation.y += dt*2; } for (const p of G.phones) if (p.ped) { const d = Math.hypot(p.x-G.me.x, p.z-G.me.z); p.ped.root.visible = d < 160; if (d < 30) { p.ped.root.rotation.y = Math.atan2(G.me.x-p.x-1.1, G.me.z-p.z); posePed(p.ped, G.clock*2, .08, 0); } }
}
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.1, (t-last)/1000); last = t; if (body.dataset.manual || manual || G.state === 'cards') return; if (G.state !== 'pause') still = 2; else if (still-- <= 0) return; frame(dt); renderer.render(scene, camera); }
view.addEventListener('webglcontextrestored', () => { still = 2; });
requestAnimationFrame(loop);
if (new URLSearchParams(location.search).has('debug')) window.SCC = { toggleWeapon, otherWeapon, newPed, goal, LOOT, Cd, gain, driveOut, keepCar, openUI, closeUI, G, W, input, frame, render: () => renderer.render(scene, camera), info: renderer.info, give: (gun, n) => { const id = Cd.IDS.find(i => Cd.CARDS[i].gun === gun); if (!Cd.S.cards[id]) Cd.addCard(id); Cd.wear(id); give(gun, n); }, newCar, explode, crime, cool, selectWeapon, respawn, restart, look, start, spawnPlayer, drop, pause, renderer };
