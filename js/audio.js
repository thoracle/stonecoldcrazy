// Everything you hear is synthesised live with WebAudio. No samples, no recordings.
let ac, sfx, mus, noise, eng, sir, rot, seqTimer, step = 0, nextT = 0, song;
export const STATIONS = ['SLAB FM', 'PERMAFROST 88', 'RADIO OFF'];
export const audio = { station: 0, driving: false };
export function initAudio(v) {
  vols = v; held = false; if (ac) { wake(true); return; } build();
}
let vols = { sound: 1, music: 1 }, held = false, failed = 0, check = 0; // held: paused on purpose
function build() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC(); lastHit = 0;
  const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
  sfx = ac.createGain(); mus = ac.createGain(); sfx.connect(comp); mus.connect(comp);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1;
  const o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(sfx); o.start(); o2.start(); eng = { o, o2, f, g };
  const s = ac.createOscillator(), sg = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); s.type = 'triangle'; s.frequency.value = 820; l.frequency.value = .9; lg.gain.value = 260; l.connect(lg); lg.connect(s.frequency); sg.gain.value = 0; s.connect(sg); sg.connect(sfx); s.start(); l.start(); sir = sg;
  const rn = ac.createBufferSource(), rf = ac.createBiquadFilter(), chop = ac.createGain(), rl = ac.createOscillator(), rd = ac.createGain(); rot = ac.createGain(); rn.buffer = noise; rn.loop = true; rf.type = 'lowpass'; rf.frequency.value = 260; chop.gain.value = .5; rl.frequency.value = 12; rd.gain.value = .5; rot.gain.value = 0; rl.connect(rd); rd.connect(chop.gain); rn.connect(rf); rf.connect(chop); chop.connect(rot); rot.connect(sfx); rn.start(); rl.start();
  setVolumes(vols.sound, vols.music); compose(); nextT = ac.currentTime+.1; clearInterval(seqTimer); seqTimer = setInterval(sequence, 60);
}
export function setVolumes(s, m) { vols = { sound: s, music: m }; if (ac) { sfx.gain.value = s*.8; mus.gain.value = m*.42; } }
export function suspend(on) { held = on; if (ac) on ? ac.suspend().catch(() => {}) : wake(false); }
// Calls, Siri, screen locks and app switches stop the sound on iOS, and it may only come back inside a tap. So try on return, try again
// on the next tap, and if the old context is stuck for good, build a new one inside that tap.
function wake(gesture) {
  if (!ac || held || document.hidden || ac.state === 'running') { if (ac?.state === 'running') failed = 0; return; }
  if (gesture && (ac.state === 'interrupted' || failed > 0)) { ac.close().catch(() => {}); build(); failed = 0; } ac.resume().catch(() => {});
  clearTimeout(check); check = setTimeout(() => { if (!held && !document.hidden) failed = ac.state === 'running' ? 0 : failed+1; }, 400);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) ac?.suspend().catch(() => {}); else wake(false); });
for (const ev of ['pageshow', 'focus']) addEventListener(ev, () => wake(false));
for (const ev of ['pointerdown', 'touchend', 'keydown']) addEventListener(ev, () => wake(true), { capture: true, passive: true });
function burst(t, dur, freq, vol, type = 'lowpass', out = sfx, end = 80) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(end, t+dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t+dur); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()*.5); s.stop(t+dur);
}
function tone(t, dur, f0, f1, vol, type = 'sine', out = sfx, cut) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t+dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t+dur); let n = o; if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); n = f; } n.connect(g); g.connect(out); o.start(t); o.stop(t+dur);
}
let lastHit = 0;
export function play(name, vol = 1) {
  if (!ac || vol < .02 || ac.state !== 'running') return;
  const t = ac.currentTime;
  if (name === 'pistol') { burst(t, .16, 3800, .5*vol); tone(t, .09, 260, 60, .4*vol); }
  else if (name === 'smg') { burst(t, .09, 4600, .34*vol); tone(t, .05, 320, 90, .22*vol); }
  else if (name === 'shotgun') { burst(t, .34, 2600, .85*vol); tone(t, .18, 170, 40, .6*vol); }
  else if (name === 'rocket') burst(t, .7, 900, .6*vol, 'bandpass', sfx, 2600);
  else if (name === 'boom') { burst(t, 1.3, 1500, 1.1*vol, 'lowpass', sfx, 40); tone(t, .8, 110, 24, 1*vol); }
  else if (name === 'crash') { if (t-lastHit < .08) return; lastHit = t; burst(t, .25, 2200, .6*vol, 'bandpass', sfx, 300); tone(t, .14, 130, 50, .4*vol, 'square'); }
  else if (name === 'hit') { burst(t, .1, 700, .5*vol); tone(t, .1, 160, 60, .4*vol); }
  else if (name === 'swing') burst(t, .12, 900, .2*vol, 'bandpass', sfx, 2000);
  else if (name === 'pickup') { tone(t, .1, 620, 620, .18, 'square'); tone(t+.08, .16, 930, 930, .18, 'square'); }
  else if (name === 'cash') { tone(t, .06, 1240, 1240, .14, 'square'); tone(t+.06, .14, 1660, 1660, .14, 'square'); }
  else if (name === 'heat') { tone(t, .35, 240, 520, .2, 'sawtooth', sfx, 1400); tone(t+.2, .4, 360, 780, .16, 'sawtooth', sfx, 1400); }
  else if (name === 'cool') { tone(t, .5, 700, 300, .14); }
  else if (name === 'door') { burst(t, .09, 500, .5); tone(t, .07, 120, 70, .3); }
  else if (name === 'horn') { tone(t, .35, 370, 368, .13*vol, 'sawtooth', sfx, 1500); tone(t, .35, 466, 464, .13*vol, 'sawtooth', sfx, 1500); }
  else if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(t+i*.1, .22, f, f, .15, 'square'));
  else if (name === 'lose') [330, 262, 196, 131].forEach((f, i) => tone(t+i*.2, .4, f, f*.96, .2, 'sawtooth', sfx, 900));
  else if (name === 'empty') tone(t, .03, 900, 700, .1, 'square');
}
export function engine(on, rev, vol = 1) {
  if (!ac) return; const t = ac.currentTime, f = 38+rev*120;
  eng.o.frequency.setTargetAtTime(f, t, .06); eng.o2.frequency.setTargetAtTime(f*.502, t, .06); eng.f.frequency.setTargetAtTime(200+rev*900, t, .08); eng.g.gain.setTargetAtTime(on ? .13*vol : 0, t, .1);
}
// The law from afar: sirens, and the helicopter's rotor
export function siren(v, heli = 0) { if (ac) { sir.gain.setTargetAtTime(v*.07, ac.currentTime, .2); rot.gain.setTargetAtTime(heli*.9, ac.currentTime, .2); } }

/* procedural radio: each "song" is random riffs over random minor-ish changes */
const R = n => Math.floor(Math.random()*n), hz = n => 55*2**(n/12), PENT = [0, 3, 5, 7, 10, 12, 15];
function compose() {
  const rock = audio.station === 0;
  song = { root: R(8)-2, bpm: rock ? 138+R(34) : 96+R(18), bars: 0, prog: [0, [3, 5, -2][R(3)], [0, 5, 7][R(3)], [-4, -2, 3][R(3)]], riff: [...Array(16)].map((_, i) => i%4 === 0 || Math.random() < .45 ? PENT[R(rock ? 4 : 5)] : null), lead: [...Array(32)].map(() => Math.random() < .4 ? PENT[R(7)]+24 : null), kick: [...Array(16)].map((_, i) => i%8 === 0 || Math.random() < .2) };
}
function sequence() {
  if (ac.state !== 'running') return;
  if (nextT < ac.currentTime) nextT = ac.currentTime+.05;
  while (nextT < ac.currentTime+.2) {
    const on = audio.driving && audio.station < 2;
    if (on) {
      const s = step%16, bar = Math.floor(step/16), b = song.root+song.prog[bar%4], t = nextT, L = 60/song.bpm/4, rock = audio.station === 0;
      if (song.kick[s]) tone(t, .16, 140, 38, .9, 'sine', mus);
      if (s%8 === 4) burst(t, .16, 3200, .55, 'highpass', mus, 1200);
      if (s%2 === 0) burst(t, .04, 7000, .18, 'highpass', mus, 6000);
      const r = song.riff[s];
      if (r !== null) { const f = hz(b+r); if (rock) { for (const m of [1, 1.498, 2.003]) tone(t, L*1.8, f*m, f*m, .2, 'sawtooth', mus, 1500); } else tone(t, L*1.6, f, f, .32, 'square', mus, 500); }
      if (!rock && s%4 === 2) for (const m of [0, 3, 7]) tone(t, L*3, hz(b+m+24), hz(b+m+24), .07, 'sawtooth', mus, 1800);
      const l = song.lead[step%32]; if (l !== null && bar%8 > 3) tone(t, L*2, hz(b+l), hz(b+l)*(rock ? 1.01 : 1), .1, rock ? 'square' : 'triangle', mus, 2600);
      if (step > 0 && step%(16*32) === 0) compose();
    }
    step++; nextT += 60/song.bpm/4;
  }
}
export function nextStation() { audio.station = (audio.station+1)%3; if (ac) { step = 0; compose(); } return STATIONS[audio.station]; }
