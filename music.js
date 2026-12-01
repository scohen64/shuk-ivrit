// All music is synthesized live in the browser; there are no audio files.
// "Hava Nagila": traditional melody. Notes checked against a public-domain file on Wikimedia Commons.
// "Hevenu Shalom Aleichem": traditional melody, after the Commons file by Rabanus Flavus (CC BY 4.0), rearranged.
// "shuk" (question music): original, written for this game in the hijaz mode.
const P = { C: 0, "C#": 1, D: 2, Eb: 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, Bb: 10, B: 11 };
const midi = n => { const m = /^([A-G][#b]?)(\d)$/.exec(n); return P[m[1]] + 12 * (+m[2] + 1); };
const hz = m => 440 * 2 ** ((m - 69) / 12);
const seq = s => { let t = 0; const out = []; for (const x of s.trim().split(/\s+/)) { if (x === "|") continue; const [n, d] = x.split(":"); if (n !== "-") out.push([t, +d, midi(n)]); t += +d; } return { notes: out, len: t }; };

const A = end => `E4:2 E4:3 G#4:1 F4:1 E4:1 | G#4:2 G#4:3 B4:1 A4:1 G#4:1 | A4:2 A4:3 C5:1 B4:1 A4:1 | G#4:2 F4:.5 E4:.5 F4:1 ${end}:4 |`;
const B = end => `G#4:1 G#4:2 F4:1 E4:1 E4:1 E4:2 | F4:1 F4:2 E4:1 D4:1 D4:1 D4:2 | D4:2 F4:1.5 E4:.5 D4:1 D4:1 A4:2 | G#4:2 F4:.5 E4:.5 F4:1 ${end}:4 |`;
const C = `A4:2 A4:2 A4:2 A4:2 | C5:1.5 B4:.5 A4:1 C5:1 B4:1 A4:1 A4:1 A4:1 | C5:1.5 B4:.5 A4:1 C5:1 B4:1 A4:1 B4:1 B4:1 | D5:1.5 C5:.5 B4:1 D5:1 C5:1 B4:1 B4:1 B4:1 | D5:1.5 C5:.5 B4:1 D5:1 C5:1 B4:1 B4:1 B4:1 | E5:8 |`;
const CH = { E: ["E2", "B2", "E3 G#3 B3"], Am: ["A2", "E3", "E3 A3 C4"], Dm: ["D3", "A2", "F3 A3 D4"], Gm: ["G2", "D3", "G3 Bb3 D4"], A: ["A2", "E3", "E3 A3 C#4"], D: ["D3", "A2", "F#3 A3 D4"], Cm: ["C3", "G2", "Eb3 G3 C4"] };
const havaChords = "E E Am E E E Am E E Dm Dm E E Dm Dm E Am Am Am E E E".split(" ");
const hevenu = `D4:1 F4:1 | A4:4 F4:3 E4:1 | E4:1 D4:3 -:1 D4:1 F4:1 A4:1 | D5:4 Bb4:3 A4:1 | A4:1 G4:3 -:1 G4:1 A4:1 Bb4:1 | A4:3 E4:1 A4:3 G4:1 | G4:1 F4:3 -:1 F4:1 E4:1 D4:1 | A4:2 A4:2 A4:2 A4:1 -:1 | A4:1 G4:1 F4:1 E4:1 D4:1 A3:1 |`;
const shuk = `D4:2 A3:1 D4:1 Eb4:1 D4:2 A3:1 | D4:2 F#4:1 G4:1 F#4:1 Eb4:1 D4:2 | G4:2 F#4:1 Eb4:1 F#4:2 D4:2 | C4:1 Eb4:1 D4:1 C4:1 Bb3:1 A3:3 |`;

function build({ tune, chords, pickup = 0, lead }) {
  const s = seq(tune), ev = s.notes.map(([t, d, n]) => ({ t, k: lead, n, d }));
  const beats = [[0, "dum"], [1.5, "ka"], [3, "tek"], [4, "dum"], [5, "ka"], [5.5, "ka"], [7, "tek"], [2, "clap"], [6, "clap"]];
  chords.forEach((c, b) => {
    const t0 = pickup + b * 8, [root, fifth, triad] = CH[c], tri = triad.split(" ").map(midi);
    const put = (t, o) => { t = (t0 + t) % s.len; ev.push({ t, ...o }); };
    put(0, { k: "bass", n: midi(root), d: 1.6 }); put(4, { k: "bass", n: midi(fifth), d: 1.6 });
    for (const x of [2, 6, 7]) tri.forEach(n => put(x, { k: "pluck", n, d: .8, v: x === 7 ? .5 : 1 }));
    for (const [x, k] of beats) put(x, { k });
  });
  return { ev: ev.sort((a, b) => a.t - b.t), len: s.len };
}
const TRACKS = {
  hava: { ...build({ tune: [A("G#4"), A("E4"), B("G#4"), B("E4"), C].join(" "), chords: havaChords, lead: "reed" }), bpm: () => 126 },
  finale: { ...build({ tune: [A("G#4"), A("E4"), B("G#4"), B("E4"), C].join(" "), chords: havaChords, lead: "reed" }), bpm: loop => Math.min(190, 136 + loop * 18) },
  hevenu: { ...build({ tune: hevenu, pickup: 2, chords: "Dm Dm Gm Gm A Dm A Dm".split(" "), lead: "reed" }), bpm: () => 138 },
  shuk: { ...build({ tune: shuk, chords: ["D", "D", "Cm", "D"], lead: "oud" }), bpm: () => 118 },
};
export { TRACKS };

export class Music {
  constructor(ctx) { this.given = ctx; this.vol = .7; this.muted = false; this.tense = false; }
  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const c = this.ctx = this.given || new (window.AudioContext || window.webkitAudioContext)();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.vol;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5;
    this.bus = c.createGain(); this.bus.gain.value = 1;
    this.fx = c.createGain(); this.fx.gain.value = 1;
    this.bus.connect(comp); this.fx.connect(comp); comp.connect(this.master); this.master.connect(c.destination);
    this.echo = c.createDelay(1); this.echo.delayTime.value = .19; const fb = c.createGain(); fb.gain.value = .22; this.echo.connect(fb); fb.connect(this.echo); fb.connect(comp);
    const nb = this.noise = c.createBuffer(1, c.sampleRate * .4, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    c.resume?.();
  }
  setVolume(v) { this.vol = v; this.apply(); }
  setMuted(m) { this.muted = m; this.apply(); }
  apply() { const g = this.muted ? 0 : this.vol; if (this.master) this.master.gain.setTargetAtTime(g, this.ctx.currentTime, .03); if (this.song) this.song.volume = g; }
  useFile(url) { if (this.song) { this.song.pause(); URL.revokeObjectURL(this.song.src); } this.song = url ? new Audio(url) : null; if (this.song) { this.song.loop = true; this.apply(); } if (this.name === "lobby") { this.name = null; this.play("lobby"); } }
  // play("lobby") uses the teacher's own song if one was chosen, otherwise Hava Nagila
  play(name) {
    if (this.name === name) return; this.stop(); this.name = name; this.tense = false;
    if (name === "lobby" && this.song) { this.song.play().catch(() => {}); return; }
    this.init(); const tr = TRACKS[name === "lobby" ? "hava" : name]; if (!tr) return;
    this.tr = tr; this.i = 0; this.loop = 0; this.pt = this.ctx.currentTime + .08; this.p = 0;
    this.bus.gain.cancelScheduledValues(0); this.bus.gain.setValueAtTime(1, this.ctx.currentTime);
    this.tick(); this.timer = setInterval(() => this.tick(), 40);
  }
  stop() { clearInterval(this.timer); this.tr = null; this.name = null; if (this.song) this.song.pause(); if (this.ctx) this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, .05); }
  tick(until = this.ctx.currentTime + .3) {
    if (!this.tr) return;
    if (this.pt < this.ctx.currentTime - .5) this.pt = this.ctx.currentTime + .05; // after the tab was asleep
    for (;;) {
      const tr = this.tr, e = tr.ev[this.i], spe = 30 / (tr.bpm(this.loop) * (this.tense ? 1.2 : 1));
      const nextT = e ? e.t : tr.len, when = this.pt + (nextT - this.p) * spe;
      if (when > until) return;
      this.pt = when; this.p = nextT;
      if (!e) { this.p = 0; this.i = 0; this.loop++; continue; }
      this.voice(e, when, spe); this.i++;
    }
  }
  env(g, t, peak, a, d, hold = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d); }
  osc(type, f, t, dur, out, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(out); o.start(t); o.stop(t + dur); return o; }
  hit(t, freq, q, peak, dur, out) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q; this.env(g, t, peak, .001, dur); s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + .02); }
  voice(e, t, spe) {
    const c = this.ctx, out = this.bus, dur = (e.d || 1) * spe, v = e.v ?? 1;
    if (e.k === "dum") { const g = c.createGain(); this.env(g, t, .75, .003, .24); g.connect(out); const o = this.osc("sine", 150, t, .3, g); o.frequency.exponentialRampToValueAtTime(62, t + .09); }
    else if (e.k === "tek") { this.hit(t, 2600, 1.6, .5, .07, out); this.hit(t, 900, 5, .35, .05, out); }
    else if (e.k === "ka") this.hit(t, 3400, 2, .22, .04, out);
    else if (e.k === "clap") for (const o of [0, .012, .024]) this.hit(t + o, 1500, 1.2, .2, o === .024 ? .11 : .02, out);
    else if (e.k === "bass") { const g = c.createGain(); this.env(g, t, .42, .008, dur * .8, dur * .2); g.connect(out); this.osc("triangle", hz(e.n), t, dur + .1, g); }
    else if (e.k === "pluck") { const g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(500, t + .15); this.env(g, t, .085 * v, .003, .17); f.connect(g); g.connect(out); this.osc("sawtooth", hz(e.n), t, .25, f); }
    else if (e.k === "oud") { const g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 3; f.frequency.setValueAtTime(3600, t); f.frequency.exponentialRampToValueAtTime(700, t + .22); this.env(g, t, .3, .003, Math.max(.22, dur * .95)); f.connect(g); g.connect(out); g.connect(this.echo); this.osc("sawtooth", hz(e.n), t, dur + .4, f); this.osc("sawtooth", hz(e.n + 12), t, dur + .4, f, 6); }
    else if (e.k === "reed") { // clarinet/accordion colour: two squares through a soft filter, with vibrato on long notes
      const g = c.createGain(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2300; this.env(g, t, .17, .018, .07, Math.max(.02, dur - .1)); f.connect(g); g.connect(out); g.connect(this.echo);
      const o1 = this.osc("square", hz(e.n), t, dur + .1, f, -5), o2 = this.osc("sawtooth", hz(e.n), t, dur + .1, f, 6);
      if (e.d >= 3) { const l = c.createGain(); l.gain.setValueAtTime(0, t); l.gain.linearRampToValueAtTime(18, t + dur * .7); l.connect(o1.detune); l.connect(o2.detune); this.osc("sine", 5.6, t, dur + .1, l); }
    }
  }
  tone(n, t, d, type = "triangle", peak = .3) { const g = this.ctx.createGain(); this.env(g, t, peak, .005, d); g.connect(this.fx); this.osc(type, hz(midi(n)), t, d + .05, g); }
  sfx(kind) {
    if (!this.ctx) return; const t = this.ctx.currentTime + .01;
    if (kind === "pop") { this.tone("A5", t, .12); this.tone("E5", t + .05, .12); }
    else if (kind === "tick") this.hit(t, 2600, 4, .55, .05, this.fx);
    else if (kind === "ready") ["D4", "F#4", "A4", "D5"].forEach((n, i) => this.tone(n, t + i * .11, .3));
    else if (kind === "reveal") { ["D5", "F#5", "A5", "D5"].forEach((n, i) => this.tone(n, t + i * .07, .5, "triangle", .25)); for (let i = 0; i < 8; i++) this.hit(t + i * .035, 2600, 1.6, .12 + i * .04, .05, this.fx); }
    else if (kind === "fanfare") ["E4", "G#4", "B4", "E5", "B4", "E5"].forEach((n, i) => this.tone(n, t + i * .13, i === 5 ? 1.2 : .25, "sawtooth", .16));
  }
}
