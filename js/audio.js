// Sound: the background track (music/magic.mp3, looping) and real recordings only (sfx/, see CREDITS.md). Nothing is synthesised.
const ONCE = ['land', 'smash', 'tinkle', 'whoosh', 'jet', 'bird', 'wing', 'wood', 'wreck', 'splash', 'bounce', 'chute', 'ignite', 'rev', 'hiss', 'cheer'];
const GAP = { land: .3, splash: .4, wreck: 1, smash: .15, bird: .07, wing: .3, wood: .09, whoosh: .12, tinkle: .1, ignite: .5, rev: 1, hiss: .5, cheer: 2 };
// Loops: length in seconds of one seamless turn (the files run on a little so any decoder delay is harmless); engines also carry the note they were recorded at.
const LOOP = { eng1: [1.89456, 22], eng2: [.66422, 48], eng3: [.88277, 97], eng4: [.95671, 150], wind: [5.5], flap: [3.4], burn: [4.6], roll: [2.8], water: [4.2] };
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, up = (x, a, b) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export class Sound {
  constructor() { this.on = false; this.muted = false; this.buf = {}; this.last = {}; this.raw = {}; for (const n of [...ONCE, ...Object.keys(LOOP)]) this.raw[n] = fetch(`sfx/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); }
  start() {
    if (this.on) return; const C = new (window.AudioContext || window.webkitAudioContext)(); C.resume(); this.wire(C);
    this.mus = C.createGain(); this.mus.gain.value = 0; this.mus.gain.linearRampToValueAtTime(1, C.currentTime + 2); this.mus.connect(this.master);
    const m = this.song = new Audio('music/magic.mp3'); m.loop = true; m.preload = 'auto'; C.createMediaElementSource(m).connect(this.mus); m.play().catch(() => { });
  }
  wire(C) {
    this.c = C; this.on = true; this.master = C.createGain(); this.master.gain.value = this.muted ? 0 : .8; this.master.connect(C.destination);
    const L = this.fx = C.createDynamicsCompressor(); L.threshold.value = -9; L.ratio.value = 10; L.attack.value = .002; L.release.value = .12; L.connect(this.master);
    const G = this.g = {}, tone = (type, f) => { const q = C.createBiquadFilter(); q.type = type; q.frequency.value = f; q.Q.value = .5; q.connect(this.bed); return q; };
    this.bed = C.createGain(); this.bed.gain.value = 1; this.bed.connect(this.master); this.f = { eng: tone('lowpass', 900), air: tone('lowpass', 600), burn: tone('lowpass', 1200), roll: tone('lowpass', 1500), water: tone('lowpass', 3000) };
    for (const n in LOOP) { const g = G[n] = { v: C.createGain(), s: null, to: {} }; g.v.gain.value = 0; g.v.connect(n.startsWith('eng') ? this.f.eng : n === 'wind' || n === 'flap' ? this.f.air : this.f[n]); }
    return this.ready = Promise.all(Object.keys(this.raw).map(n => this.raw[n].then(b => b && C.decodeAudioData(b.slice(0))).then(b => { if (!b) return; this.buf[n] = b; const l = LOOP[n]; if (!l) return; const s = G[n].s = C.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = .1; s.loopEnd = .1 + l[0]; s.connect(G[n].v); s.start(0, .1); }).catch(() => { })));
  }
  mute(m) { this.muted = m; if (this.on) this.master.gain.setTargetAtTime(m ? 0 : .8, this.c.currentTime, .05); }
  pause(p) { if (!this.on) return; if (p) { this.song?.pause(); this.c.suspend(); } else { this.c.resume(); this.song?.play().catch(() => { }); } }
  // name, loudness 0..1, speed (1 = as recorded), delay in seconds. Each play differs a little so repeats don't sound like a machine.
  play(n, k = 1, rate = 1, wait = 0) {
    const b = this.on && this.buf[n]; if (!b || k <= .01) return; const C = this.c, t = (this.at ?? C.currentTime) + wait; if (t - (this.last[n] ?? -9) < (GAP[n] ?? .06)) return; this.last[n] = t;
    const s = C.createBufferSource(), g = C.createGain(); s.buffer = b; s.playbackRate.value = rate * (n === 'jet' ? 1 : .94 + Math.random() * .12); g.gain.value = Math.min(1, k); s.connect(g).connect(this.fx); s.start(t);
  }
  to(p, v, k, o, id) { if (Math.abs((o[id] ?? -1) - v) < .004 * (Math.abs(v) + .02)) return; o[id] = v; p.setTargetAtTime(v, this.at ?? this.c.currentTime, k); }
  // The ride, about forty times a second. s: kind, v (m/s), rpm, load, boost, ground, suit, crash, inside, slip, rough, sand, snow, wet, jet (0..1 near the airliner), slow (1 = normal time)
  drive(dt, s) {
    if (!this.on || (this.tick = (this.tick || 0) + dt) < .024) return; this.tick = 0; const G = this.g, F = this.f, T = this.o ||= {}, sl = .5 + .5 * s.slow, air = !s.ground, ride = !s.suit && !s.crash, L = s.load;
    /* engine: one note, carried by whichever recordings lie nearest to it. It drops on every gear change and screams on nitro. */
    const car = s.kind === 'buggy', eng = ride && s.kind !== 'board'; let f = (car ? 17 + 62 * s.rpm : 19 + 96 * s.rpm ** 1.15) * (1 + (s.boost ? .20 : 0) + (air ? .05 * L : 0)); f *= sl;
    let e = eng ? (.15 + .27 * L + (s.boost ? .10 : 0)) * (s.inside ? 1.2 : 1) : 0, sum = 0; const w = {}; for (const n of ['eng1', 'eng2', 'eng3', 'eng4']) { const d = Math.abs(Math.log2(f / LOOP[n][1])); w[n] = Math.max(0, 1 - d / 1.05) ** 1.4; sum += w[n] * w[n]; }
    for (const n in w) { this.to(G[n].v.gain, e * w[n] / Math.sqrt(sum || 1), .035, T, n); if (G[n].s) this.to(G[n].s.playbackRate, cl(f / LOOP[n][1], .35, 2.6), .03, T, n + 'r'); }
    this.to(F.eng.frequency, (650 + 3600 * L * (.4 + .6 * s.rpm) + (s.boost ? 2600 : 0)) * sl, .06, T, 'fe');
    if (this.was && !s.boost && ride) this.play('hiss', .2, .9); this.was = s.boost && ride;
    /* nitro: a rocket burning for as long as the button really gives power */
    this.to(G.burn.v.gain, Math.max(s.boost && ride ? .62 : 0, .30 * s.jet), s.boost ? .05 : .22, T, 'burn'); this.to(F.burn.frequency, (s.boost ? 3800 : 700) * sl, s.boost ? .12 : .3, T, 'fb'); if (G.burn.s) this.to(G.burn.s.playbackRate, (s.boost ? 1.15 : .7) * sl, .1, T, 'rb');
    /* wind: silent on the ground until really fast, then only as much as the speed earns */
    const wi = s.crash ? 0 : s.suit ? .20 + .42 * up(s.v, 30, 110) : air ? .34 * up(s.v, 38, 125) : .13 * up(s.v, 70, 130); this.to(G.wind.v.gain, wi, .22, T, 'wind'); this.to(F.air.frequency, (380 + 1900 * up(s.v, 30, 130)) * sl, .2, T, 'fw'); if (G.wind.s) this.to(G.wind.s.playbackRate, (.85 + .5 * up(s.v, 30, 130)) * sl, .2, T, 'rw');
    this.to(G.flap.v.gain, s.suit ? .18 + .34 * up(s.v, 40, 110) : 0, .1, T, 'flap'); if (G.flap.s) this.to(G.flap.s.playbackRate, (.9 + .6 * up(s.v, 30, 110)) * sl, .15, T, 'rf');
    /* tyres on dirt, sand or snow, or the board on water */
    const on = s.ground && !s.suit, go = up(s.v, 3, 60), sk = cl(s.slip * 2.2); this.to(G.roll.v.gain, on && s.kind !== 'board' ? (s.crash ? .5 : 1) * go * (s.inside ? .10 : .26 + .30 * sk + .10 * cl(s.rough / 6)) : 0, .05, T, 'roll');
    this.to(F.roll.frequency, (s.sand > .5 ? 900 : s.snow > .5 ? 1300 : 2100) * (.6 + .5 * go + .5 * sk) * sl, .1, T, 'fr'); if (G.roll.s) this.to(G.roll.s.playbackRate, (.75 + .7 * go) * (s.sand > .5 ? .8 : 1) * sl, .08, T, 'rr');
    this.to(G.water.v.gain, on && s.kind === 'board' ? .16 + .5 * go + .3 * sk : 0, .07, T, 'water'); if (G.water.s) this.to(G.water.s.playbackRate, (.8 + .7 * go) * sl, .1, T, 'rwa'); this.to(F.water.frequency, (1400 + 4200 * go) * sl, .1, T, 'fwa');
  }
}
