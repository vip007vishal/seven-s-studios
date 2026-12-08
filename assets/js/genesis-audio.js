/* COSMIC GENESIS: sound design.
 * Entirely synthesised with the native Web Audio API (no recordings, no external assets, nothing to license).
 *
 * The animation clock is the only clock. genesis calls sync(t, ...) from its single scheduler with the master time; this module
 * (a) drives its continuous layers as pure functions of t and (b) fires one-shot cues when t comes within a short look-ahead of them,
 * scheduling each on the AudioContext clock so it lands exactly on its visual moment. A jump in t (seek, replay, a returning tab)
 * never replays the past: the whole sound graph is rebuilt for the new time and only cues that are still ahead are scheduled.
 */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { window.S7Audio = { supported: false }; return; }

  var C = null;                       // timing, injected by genesis: BANG, D, END, ACC0, PEAK, INS0, COMP0, SHK
  var ctx = null, noiseBuf = null, verbBuf = null, shaperCurve = null;
  var enabled = false, held = false, G = null, cues = [], idx = 0, lastT = NaN, small = false;
  var NOTES = [659.3, 740, 880, 987.8, 1108.7, 1318.5];
  var LOOK = 0.45;                    // seconds of animation time scheduled ahead

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sm(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ───────────── shared resources, built once ───────────── */
  function resources() {
    if (noiseBuf) return;
    var sr = ctx.sampleRate, n = sr * 3, b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), r = rng(7);
    for (var i = 0; i < n; i++) d[i] = r() * 2 - 1;
    noiseBuf = b;
    var secs = small ? 1.8 : 3.0, len = Math.floor(sr * secs), v = ctx.createBuffer(2, len, sr), r2 = rng(91);   // a dark, wide room tail
    for (var ch = 0; ch < 2; ch++) {
      var dd = v.getChannelData(ch), lp = 0;
      for (var k = 0; k < len; k++) { var e = Math.pow(1 - k / len, 2.6); lp += ((r2() * 2 - 1) - lp) * (0.25 + 0.6 * (1 - k / len)); dd[k] = lp * e * (k < 400 ? k / 400 : 1); }
    }
    verbBuf = v;
    shaperCurve = new Float32Array(1024);
    for (var s = 0; s < 1024; s++) { var x = s / 512 - 1; shaperCurve[s] = Math.tanh(x * 3.2) / Math.tanh(3.2); }
  }

  /* ───────────── the graph ───────────── */
  function build() {
    var g = { cont: [], dead: false };
    var out = ctx.createGain(), lim = ctx.createDynamicsCompressor(), comp = ctx.createDynamicsCompressor();
    lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    comp.threshold.value = -9; comp.knee.value = 10; comp.ratio.value = 2.5; comp.attack.value = 0.006; comp.release.value = 0.3;
    out.gain.value = 0; comp.connect(lim); lim.connect(out); out.connect(ctx.destination);
    g.out = out; g.comp = comp;
    function bus(v, dest) { var n = ctx.createGain(); n.gain.value = v; n.connect(dest); return n; }
    g.duck = bus(1, comp);                                  // everything built before the release passes through here: the pre-impact silence
    g.amb = bus(0.1, g.duck); g.mech = bus(0.15, g.duck); g.energy = bus(0.17, g.duck);   // the build-up sits well below the release: that is the dynamic range
    g.imp = bus(0.85, comp);                                // the release and its aftermath are never ducked
    g.post = bus(0.4, comp);
    var conv = ctx.createConvolver(); conv.buffer = verbBuf; var wet = ctx.createGain(); wet.gain.value = 0.9; conv.connect(wet); wet.connect(comp); g.verb = conv;
    var dly = ctx.createDelay(1), fb = ctx.createGain(), dlp = ctx.createBiquadFilter(); dly.delayTime.value = 0.29; fb.gain.value = 0.36; dlp.type = 'lowpass'; dlp.frequency.value = 3800;
    dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(conv); dlp.connect(comp); g.dly = dly;
    function send(from, amt, to) { var s = ctx.createGain(); s.gain.value = amt; from.connect(s); s.connect(to); }
    send(g.amb, 0.45, conv); send(g.mech, 0.2, conv); send(g.energy, 0.38, conv); send(g.energy, 0.16, dly); send(g.imp, 0.3, conv); send(g.post, 0.42, conv);
    g.shaper = ctx.createWaveShaper(); g.shaper.curve = shaperCurve; g.shaper.oversample = '2x';
    continuous(g);
    return g;
  }
  function noise(dest, when, dur, loop) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(when, Math.random() * 2); if (dur) s.stop(when + dur); s.connect(dest); return s;
  }
  function osc(type, f, dest, when, dur) {
    var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(when || 0); if (dur) o.stop(when + dur); o.connect(dest); return o;
  }
  function filt(type, f, q, dest) { var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q || 0.7; if (dest) n.connect(dest); return n; }
  function gain(v, dest) { var n = ctx.createGain(); n.gain.value = v; if (dest) n.connect(dest); return n; }
  function pan(p, dest) { if (!ctx.createStereoPanner) return dest; var n = ctx.createStereoPanner(); n.pan.value = p; n.connect(dest); return n; }

  /* long-running layers: created once per session, their gains/frequencies follow the master time */
  function continuous(g) {
    var now = ctx.currentTime, K = g.cont, i;
    function keep(n) { K.push(n); return n; }
    // 01 void: a sub tone that is felt more than heard, and wide air
    g.sub = gain(0, g.amb); g.subO = keep(osc('sine', 41, g.sub, now)); keep(osc('sine', 61.6, gain(0.25, g.sub), now));
    g.air = gain(0, g.amb); var af = filt('bandpass', 1800, 0.7, pan(0, g.air)); keep(noise(af, now));
    var lfo = keep(osc('sine', 0.07, gain(900, af.frequency), now));
    var airHi = gain(0, g.amb); g.airHi = airHi; var hp = filt('highpass', 6500, 0.5, pan(0.6, airHi)); keep(noise(hp, now));
    // 02 core: a soft resonant tone with a glassy harmonic, breathing slowly
    g.core = gain(0, g.energy); var cl = filt('lowpass', 900, 1.2, g.core);
    [110, 164.8, 220.3].forEach(function (f, k) { var o = keep(osc(k ? 'triangle' : 'sine', f, cl, now)); o.detune.value = (k - 1) * 5; });
    g.glass = gain(0, g.energy); [659.3, 988.2].forEach(function (f, k) { var o = keep(osc('sine', f, pan(k ? 0.4 : -0.4, g.glass), now)); o.detune.value = k * 7; });
    var br = keep(osc('sine', 0.23, gain(0.5, g.glass.gain), now));
    // 03 rings: three voices with their own pitch and rate; rate and pitch follow the real rotation speed
    g.ring = [];
    [[520, 0.9, -0.55, 'sine'], [392, 0.66, 0.55, 'triangle'], [293.7, 0.46, 0, 'sine']].forEach(function (c, r) {
      var v = {}; v.g = gain(0, g.mech);
      var band = filt('bandpass', c[0], 9, pan(c[2], v.g)); keep(noise(band, now)); v.band = band;
      var tg = gain(0.5, pan(c[2], v.g)), tp = filt('lowpass', 1400, 1.0, tg);        // the tone's amplitude is its own slow LFO: the rotation
      v.tone = keep(osc(c[3], c[0] * 0.5, tp, now)); v.lfo = keep(osc('sine', c[1], gain(0.5, tg.gain), now)); v.f = c[0]; v.rate = c[1];
      g.ring.push(v);
    });
    // 04 tension: layered synth rising with the speed, a tritone against it, filtered noise, and deepening sub pressure
    g.rise = gain(0, g.energy); var rl = filt('lowpass', 300, 2, pan(0, g.rise)); g.riseF = rl; g.riseO = [];
    [-9, 0, 9].forEach(function (d, k) { var o = keep(osc('sawtooth', 110, rl, now)); o.detune.value = d; g.riseO.push(o); });
    g.tri = gain(0, g.energy); g.triO = keep(osc('sine', 155.6, pan(0.2, g.tri), now));
    g.rn = gain(0, g.energy); var rnf = filt('bandpass', 1000, 1.4, pan(-0.2, g.rn)); g.rnF = rnf; keep(noise(rnf, now));
    g.press = gain(0, g.amb); g.pressO = keep(osc('sine', 55, g.press, now)); var pw = filt('lowpass', 140, 1, g.press); keep(noise(pw, now));
    // 06 compression: a descending pull, reversed air and rising tension
    g.suck = gain(0, g.energy); g.suckO = keep(osc('sine', 110, g.suck, now));
    g.rev = gain(0, g.energy); var rf = filt('bandpass', 400, 2.2, pan(0, g.rev)); g.revF = rf; keep(noise(rf, now));
    g.whine = gain(0, g.energy); g.whineO = keep(osc('sine', 3000, pan(0.3, g.whine), now));
    // 09 afterwards: a deep spacious rumble, shimmer that drifts across the field, then the resolving harmony
    g.tail = gain(0, g.post); var tl = filt('lowpass', 150, 0.8, g.tail); keep(noise(tl, now)); keep(osc('sine', 46, gain(0.4, g.tail), now));
    g.shim = gain(0, g.post); var sh = filt('bandpass', 7200, 3, null); var sp = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    keep(noise(sh, now)); if (sp) { sh.connect(sp); sp.connect(g.shim); keep(osc('sine', 0.17, gain(0.8, sp.pan), now)); } else sh.connect(g.shim);
    g.res = gain(0, g.post); var rl2 = filt('lowpass', 1600, 0.7, g.res);
    [110, 164.8, 246.9, 370.0, 493.9].forEach(function (f, k) { var o = keep(osc(k < 2 ? 'sine' : 'triangle', f, k < 2 ? g.res : pan(k % 2 ? 0.5 : -0.5, rl2), now)); o.detune.value = (k - 2) * 4; });
    rl2.connect(g.res);
  }
  function T(p, v, now, tc) { p.setTargetAtTime(v, now, tc || 0.07); }
  /* every continuous level is a pure function of the master time and the rings' real speed */
  function levels(g, t, spin) {
    var now = ctx.currentTime, B = C.BANG, post = t > B;
    var preOn = 1 - sm(B - 0.3, B - 0.05, t);                      // the pre-release layers are gone just before the release
    var pc = post ? 0 : 1;
    T(g.sub.gain, (0.34 * sm(0.2, 2.4, t)) * (1 - sm(B + 2, B + 5, t) * 0.7) * (post ? 1 : 1) * (1 - sm(C.COMP0, B - 0.2, t)), now);
    T(g.subO.frequency, 41 - 3 * sm(2, 8, t), now);
    T(g.air.gain, 0.2 * sm(0.0, 1.6, t) * (1 - sm(B + 2, B + 6, t) * 0.5) * (1 - sm(C.END - 2, C.END, t)), now);
    T(g.airHi.gain, 0.05 * sm(0.4, 2.2, t) * (1 + 1.5 * sm(C.INS0, B - 0.4, t)) * preOn + 0.06 * (post ? sm(B + 0.4, B + 1.2, t) * (1 - sm(B + 3, B + 7, t)) : 0), now);
    T(g.core.gain, 0.2 * sm(1.4, 3.0, t) * (1 - sm(B - 2.2, B - 0.3, t) * 0.8) * preOn, now);
    T(g.glass.gain, 0.045 * sm(1.7, 3.2, t) * preOn, now);
    var rs = sm(3.0, 5.0, t) * preOn, ramp = 0.35 + 0.65 * sm(C.ACC0, C.PEAK, t);
    for (var i = 0; i < 3; i++) {
      var v = g.ring[i];
      T(v.g.gain, 0.17 * rs * ramp, now);
      T(v.lfo.frequency, v.rate * (0.7 + 0.42 * spin), now, 0.05);
      T(v.band.frequency, v.f * (1 + 0.045 * spin), now, 0.05);
      T(v.tone.frequency, v.f * 0.5 * (1 + 0.03 * spin), now, 0.05);
    }
    var rise = Math.pow(sm(C.ACC0, B - 0.25, t), 1.5) * preOn;
    T(g.rise.gain, 0.1 * rise, now); T(g.riseF.frequency, 260 + 4800 * Math.pow(sm(C.ACC0, B - 0.25, t), 2), now);
    for (var j = 0; j < 3; j++) T(g.riseO[j].frequency, 110 * Math.pow(2.9, sm(C.ACC0, B - 0.25, t)), now);
    T(g.tri.gain, 0.05 * sm(C.INS0, B - 0.4, t) * preOn, now); T(g.triO.frequency, 155.6 * Math.pow(2.4, sm(C.ACC0, B - 0.25, t)), now);
    T(g.rn.gain, 0.11 * Math.pow(sm(C.ACC0 + 0.5, B - 0.25, t), 1.7) * preOn, now); T(g.rnF.frequency, 700 + 6000 * Math.pow(sm(C.ACC0, B - 0.25, t), 2), now);
    T(g.press.gain, 0.3 * sm(C.ACC0, B - 0.4, t) * preOn, now); T(g.pressO.frequency, 58 - 12 * sm(C.ACC0, B - 0.3, t), now);
    var cs = sm(C.COMP0, B - 0.22, t) * (t < B - 0.2 ? 1 : 0);
    T(g.suck.gain, 0.48 * cs, now, 0.05); T(g.suckO.frequency, 120 * Math.pow(0.23, cs), now, 0.05);
    T(g.rev.gain, 0.3 * Math.pow(cs, 1.6), now, 0.05); T(g.revF.frequency, 350 + 7500 * Math.pow(cs, 1.8), now, 0.05);
    T(g.whine.gain, 0.04 * Math.pow(cs, 2), now, 0.05); T(g.whineO.frequency, 2400 + 3600 * cs, now, 0.05);
    T(g.tail.gain, post ? 0.5 * sm(B, B + 0.5, t) * (1 - sm(B + 2.5, B + 9, t)) : 0, now, 0.25);
    T(g.shim.gain, post ? 0.07 * sm(B + 0.7, B + 1.8, t) * (1 - sm(B + 3.5, B + 7.5, t)) : 0, now, 0.2);
    T(g.res.gain, 0.12 * sm(C.D + 11.0, C.END - 1.2, t) * (post ? 1 : 0), now, 0.4);
  }

  /* ───────────── one-shot voices ───────────── */
  function env(gn, w, a, peak, dur) {   // a quick attack, an exponential release
    gn.gain.cancelScheduledValues(w); gn.gain.setValueAtTime(0.0001, w); gn.gain.linearRampToValueAtTime(peak, w + a); gn.gain.exponentialRampToValueAtTime(0.0001, w + a + dur);
  }
  function sweep(p, w, f0, f1, dur) { p.setValueAtTime(f0, w); p.exponentialRampToValueAtTime(Math.max(f1, 1), w + dur); }
  function burst(dest, w, dur, type, f0, f1, q, peak, a, p, shape) {   // a shaped noise event
    var gn = gain(0, null), f = filt(type, f0, q, null); if (f1 && f1 !== f0) sweep(f.frequency, w, f0, f1, dur);
    var n = noise(f, w, dur + a + 0.1); f.connect(shape ? shapeNode(gn) : gn); gn.connect(p ? pan(p, dest) : dest); env(gn, w, a, peak, dur); return gn;
  }
  function shapeNode(gn) { var s = ctx.createWaveShaper(); s.curve = shaperCurve; s.connect(gn); return s; }
  function thump(dest, w, f0, f1, dur, peak, sat) {
    var gn = gain(0, dest), o = osc('sine', f0, sat ? shapeNode(gn) : gn, w, dur + 0.2); sweep(o.frequency, w, f0, f1, Math.min(0.6, dur)); env(gn, w, 0.004, peak, dur);
  }
  function modal(dest, w, f, dur, peak, p) {   // an inharmonic metal body: a struck bar
    var out = gain(1, p !== undefined ? pan(p, dest) : dest), R = [1, 2.76, 5.4, 8.93, 11.34];
    for (var i = 0; i < R.length; i++) { if (f * R[i] > 14000) break; var gn = gain(0, out), o = osc('sine', f * R[i] * (1 + (Math.random() - 0.5) * 0.01), gn, w, dur + 0.1); env(gn, w, 0.002, peak / (1 + i * 0.9), dur / (1 + i * 0.55)); }
    burst(out, w, 0.04, 'bandpass', f * 3, 0, 1.5, peak * 0.6, 0.001, 0, false);
  }
  function chime(dest, w, f, dur, peak, p) {   // a crystalline bell
    var out = gain(1, p !== undefined ? pan(p, dest) : dest), P = [1, 2.0, 3.01, 4.2];
    for (var i = 0; i < P.length; i++) { var gn = gain(0, out), o = osc('sine', f * P[i], gn, w, dur + 0.1); env(gn, w, 0.004 + i * 0.002, peak / (1 + i * 1.2), dur / (1 + i * 0.7)); }
  }
  var V = {
    pulse: function (g, w, a) {                          // an organic core pulse: a soft thud with a glassy overtone
      thump(g.energy, w, 95, 48, 0.55, 0.34 * a.k, false); chime(g.energy, w, 880 * (1 + a.k * 0.1), 0.9, 0.028 * a.k, a.p);
    },
    crackle: function (g, w, a) {                        // irregular electrical crackle
      burst(g.energy, w, a.d, 'bandpass', a.f, 0, 2.2, 0.16 * a.k, 0.0008, a.p, true);
      if (a.k > 0.6) burst(g.energy, w + 0.012, a.d * 0.7, 'highpass', 3000, 0, 0.7, 0.06 * a.k, 0.0005, -a.p, true);
    },
    ping: function (g, w, a) { modal(g.mech, w, a.f, a.d, 0.05 * a.k, a.p); },
    duck: function (g, w) {                              // the breath before the release
      g.duck.gain.cancelScheduledValues(w); g.duck.gain.setValueAtTime(g.duck.gain.value, w); g.duck.gain.linearRampToValueAtTime(0.03, w + 0.1);
      g.duck.gain.setValueAtTime(0.03, w + 0.24); g.duck.gain.linearRampToValueAtTime(1, w + 0.55);
    },
    impact: function (g, w) {
      var d = g.imp;
      thump(d, w, 82, 27, 2.1, 0.95, true); thump(d, w, 41, 33, 3.4, 0.5, false);
      burst(d, w, 0.16, 'highpass', 2600, 0, 0.6, 0.75, 0.0008, 0, false);             // the white-lavender crack
      burst(d, w, 0.34, 'bandpass', 1100, 300, 0.9, 0.55, 0.001, 0, true);
      var cg = gain(0, d), co = osc('sine', 3100, cg, w, 0.4); sweep(co.frequency, w, 3100, 1500, 0.3); env(cg, w, 0.001, 0.16, 0.28);
      // expanding plasma: a broadband whoosh, widened by two decorrelated halves, with a violet sweep over a resonant body
      [-0.7, 0.7].forEach(function (p, i) { burst(d, w + i * 0.014, 3.4, 'bandpass', 220, 4600, 0.8, 0.34, 0.04, p, false); });
      burst(d, w + 0.05, 5.5, 'bandpass', 4200, 500, 0.7, 0.2, 0.25, 0.4, false); burst(d, w + 0.05, 5.5, 'bandpass', 3800, 420, 0.7, 0.2, 0.3, -0.4, false);
      var lp = filt('lowpass', 90, 1.4, null), sg = gain(0, pan(0.2, d)); sweep(lp.frequency, w, 90, 1400, 1.1); lp.connect(sg);
      [0, 1].forEach(function (k) { var o = osc('sawtooth', 55, lp, w, 3.2); o.detune.value = k ? 12 : -12; sweep(o.frequency, w, 55, 330, 1.2); }); env(sg, w, 0.05, 0.16, 2.8);
    },
    shock: function (g, w, a) {                          // three different pressure fronts
      var d = g.imp;
      if (a.n === 0) { burst(d, w, 0.11, 'highpass', 4200, 0, 0.7, 0.5, 0.0006, 0, false); var o = gain(0, d), s = osc('sine', 1900, o, w, 0.2); sweep(s.frequency, w, 1900, 260, 0.14); env(o, w, 0.0008, 0.3, 0.12); }
      if (a.n === 1) { thump(d, w, 92, 33, 2.4, 0.7, true); burst(d, w, 1.4, 'lowpass', 400, 90, 0.8, 0.45, 0.02, 0, false); }
      if (a.n === 2) { [-0.8, 0.8].forEach(function (p, i) { burst(d, w + i * 0.03, 5.5, 'lowpass', 200, 110, 0.7, 0.4, 0.7, p, false); }); burst(d, w, 5, 'bandpass', 700, 220, 0.6, 0.12, 0.9, 0, false); }
    },
    tear: function (g, w, a) {                           // metal tearing: a rasping sweep through distortion
      burst(g.imp, w, a.d, 'bandpass', 1800, 420, 5, 0.34, 0.02, a.p, true); burst(g.imp, w + 0.02, a.d * 0.8, 'bandpass', 900, 2600, 3, 0.2, 0.03, -a.p, true);
    },
    clank: function (g, w, a) { modal(g.imp, w, a.f, a.d, a.k, a.p); thump(g.imp, w, a.f * 0.5, a.f * 0.28, a.d * 0.5, a.k * 0.5, false); },
    tick: function (g, w, a) { modal(g.post, w, a.f, a.d, a.k, a.p); },
    pass: function (g, w, a) {                           // a fast pass-by as debris leaves: pans across the field
      var gn = gain(0, null), f = filt('bandpass', a.f0, 2.4, gn); sweep(f.frequency, w, a.f0, a.f1, a.d); var n = noise(f, w, a.d + 0.2);
      var p = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (p) { p.pan.setValueAtTime(a.p0, w); p.pan.linearRampToValueAtTime(a.p1, w + a.d); gn.connect(p); p.connect(g.post); } else gn.connect(g.post);
      env(gn, w, a.d * 0.4, a.k, a.d * 0.6);
    },
    stream: function (g, w, a) {                         // a crystalline sweep leaving the core, each stream a related note in its own place
      var d = g.post, f = NOTES[a.i];
      chime(d, w + 0.02, f, 1.6, 0.075, a.p); chime(d, w + 0.16, f * 1.5, 1.2, 0.03, -a.p * 0.6);
      var gn = gain(0, pan(a.p, d)), o = osc('sine', f * 0.5, gn, w, 0.9); sweep(o.frequency, w, f * 0.5, f * 2, 0.7); env(gn, w, 0.3, 0.05, 0.5);
      burst(d, w, 0.7, 'bandpass', 2000, 8000, 3, 0.03, 0.25, a.p, false);
    },
    trace: function (g, w) {                             // a clean, glassy trace as the outline is drawn
      var d = g.post, gn = gain(0, pan(0, d)), o = osc('sine', 660, gn, w, 2.5), o2 = osc('triangle', 990, gn, w, 2.5);
      sweep(o.frequency, w, 660, 1760, 2.2); sweep(o2.frequency, w, 990, 2640, 2.2); env(gn, w, 1.2, 0.05, 1.2);
    },
    build: function (g, w) {                             // a soft harmonic swell as the solid emblem builds
      var d = g.post, sw = gain(0, d), lp = filt('lowpass', 1800, 0.8, sw);
      [220, 329.6, 440, 554.4, 659.3].forEach(function (f, k) { var o = osc(k % 2 ? 'triangle' : 'sine', f, lp, w, 3.4); o.detune.value = (k - 2) * 5; });
      env(sw, w, 1.6, 0.1, 1.9);
    },
    final: function (g, w) {                             // the refined crystalline resonance: the emblem completes
      [440, 659.3, 880, 1318.5, 1760].forEach(function (f, k) { chime(g.post, w + k * 0.07, f, 3.2 - k * 0.2, 0.05 / (1 + k * 0.3), (k - 2) * 0.3); });
      thump(g.post, w, 110, 98, 2.4, 0.12, false);
    },
    settle: function (g, w) { chime(g.post, w, 987.8, 2.6, 0.03, 0.2); chime(g.post, w + 0.3, 1318.5, 2.2, 0.02, -0.2); }
  };

  /* ───────────── the cue list, built from the real timeline ───────────── */
  function buildCues() {
    var B = C.BANG, D = C.D, r = rng(2025), L = [], i, t;
    function add(t, type, a) { L.push({ t: t, type: type, a: a || {} }); }
    // core pulses: slow and organic, then quickening into the overload
    t = 1.55; for (i = 0; t < B - 0.35 && i < 80; i++) {
      var iv = t < C.INS0 ? 1.55 - 0.5 * sm(1.5, C.INS0, t) : 0.95 - 0.8 * sm(C.INS0, B - 0.5, t);
      add(t, 'pulse', { k: 0.5 + 0.55 * sm(1.5, B - 0.5, t) + (r() - 0.5) * 0.15, p: (r() - 0.5) * 0.5 }); t += Math.max(0.11, iv * (0.9 + r() * 0.2));
    }
    // irregular electrical crackles from the start of the instability, denser as the limit nears
    t = C.INS0; while (t < B - 0.22) { var dens = 3 + 24 * sm(C.INS0, B - 0.3, t); t += (0.4 + r() * 1.2) / dens; add(t, 'crackle', { f: 900 + r() * 5200, d: 0.015 + r() * 0.05, k: 0.3 + r() * 0.7, p: (r() - 0.5) * 1.6 }); }
    // metallic ring resonance getting faster and less stable
    t = 3.4; while (t < B - 0.3) { var rr = 1 + 7 * sm(C.ACC0, B - 0.5, t); t += (0.5 + r() * 0.9) / rr; add(t, 'ping', { f: [520, 392, 293.7][(r() * 3) | 0] * (r() < 0.5 ? 1 : 1.5) * (1 + 0.15 * sm(C.ACC0, B, t)), d: 0.25 + r() * 0.4, k: 0.6 + 0.8 * sm(C.ACC0, B, t), p: (r() - 0.5) * 1.2 }); }
    add(B - 0.24, 'duck');
    // the release
    add(B, 'impact');
    [[0, 0], [0.08, 1], [0.3, 2]].forEach(function (s, n) { add(B + (C.SHK ? C.SHK[n][4] : s[0]), 'shock', { n: n }); });
    add(B + 0.02, 'tear', { d: 0.55, p: -0.5 }); add(B + 0.3, 'tear', { d: 0.7, p: 0.55 }); add(B + 0.62, 'tear', { d: 0.5, p: -0.2 });
    // the three rings give way, then plates and fragments: big structural clanks first, small ticks last and quietest
    [[0.05, 520, -0.5], [0.14, 392, 0.5], [0.26, 293.7, 0]].forEach(function (c) { add(B + c[0], 'clank', { f: c[1] * 0.55, d: 1.9, k: 0.3, p: c[2] }); });
    for (i = 0; i < 10; i++) add(B + 0.1 + i * 0.1 + r() * 0.08, 'clank', { f: 260 + r() * 480, d: 0.55 + r() * 0.5, k: 0.1 + r() * 0.07, p: (r() - 0.5) * 1.8 });
    for (i = 0; i < 24; i++) add(B + 0.2 + Math.pow(r(), 1.3) * 2.3, 'tick', { f: 900 + r() * 2600, d: 0.12 + r() * 0.2, k: 0.025 + r() * 0.03, p: (r() - 0.5) * 1.9 });
    [[1.1, -0.9, 0.9], [1.5, 0.9, -0.8], [1.95, -0.7, 0.6], [0.5, 0.8, -0.9]].forEach(function (c, k) { add(B + c[0], 'pass', { f0: 900 + k * 500, f1: 5200 - k * 600, d: 0.7, p0: c[1], p1: c[2], k: 0.07 }); });
    // six streams, on their real starts
    for (i = 0; i < 6; i++) add(10.2 + D + 0.4 * i, 'stream', { i: i, p: -0.85 + i * 0.34 });
    // the emblem and the composition
    add(10.1 + D, 'trace'); add(11.0 + D, 'build'); add(13.2 + D, 'final'); add(14.55 + D, 'settle');
    L.sort(function (a, b) { return a.t - b.t; });
    return L;
  }

  /* ───────────── lifecycle ───────────── */
  function kill(g, fade) {
    if (!g || g.dead) return; g.dead = true;
    var now = ctx.currentTime, p = g.out.gain; p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(0, now + fade);
    setTimeout(function () { g.cont.forEach(function (n) { try { n.stop(); } catch (e) {} }); try { g.out.disconnect(); } catch (e) {} }, fade * 1000 + 80);
  }
  function seekCues(t) { idx = 0; while (idx < cues.length && cues[idx].t < t - 0.05) idx++; }
  function start(t, rate) {
    kill(G, 0.12);
    G = build(); seekCues(t);
    var now = ctx.currentTime; G.out.gain.setValueAtTime(0, now); G.out.gain.linearRampToValueAtTime(held ? 0 : 0.8, now + 0.5);
  }
  var api = {
    supported: true, graph: function () { return G; },
    debug: function () { return { state: ctx && ctx.state, g: !!G, idx: idx, cues: cues.length, lastT: lastT, enabled: enabled, gain: G ? +G.out.gain.value.toFixed(3) : null }; },
    config: function (c) { C = c; cues = buildCues(); small = !!c.small; },
    get enabled() { return enabled; },
    /* user activation: create or resume the context, then the next sync joins the current phase */
    enable: function () {
      if (!C) return false;
      try {
        if (!ctx) { ctx = new AC({ latencyHint: 'interactive' }); resources(); }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { return false; }
      enabled = true; lastT = NaN; return true;
    },
    disable: function () {
      enabled = false; if (G) { kill(G, 0.25); G = null; }
    },
    stop: function (fade) { if (G) { kill(G, fade || 0.4); G = null; } lastT = NaN; },
    hold: function (on) {                                // a hidden tab: fade out and suspend; the animation clock is paused with it
      held = on; if (!ctx || !enabled) return;
      if (on) { if (G) { var n = ctx.currentTime; G.out.gain.cancelScheduledValues(n); G.out.gain.setValueAtTime(G.out.gain.value, n); G.out.gain.linearRampToValueAtTime(0, n + 0.15); } setTimeout(function () { if (held && ctx.state === 'running') ctx.suspend(); }, 200); }
      else { ctx.resume(); if (G) { var m = ctx.currentTime; G.out.gain.cancelScheduledValues(m); G.out.gain.setValueAtTime(G.out.gain.value, m); G.out.gain.linearRampToValueAtTime(0.8, m + 0.3); } }
    },
    /* called every frame from the single scheduler */
    sync: function (t, playing, rate, spin) {
      if (!enabled || !ctx) return;
      if (!playing || t >= C.END) { if (G) { kill(G, t >= C.END ? 2.2 : 0.4); G = null; } lastT = NaN; return; }
      if (ctx.state === 'suspended' && !held) ctx.resume();
      if (ctx.state !== 'running') { lastT = NaN; return; }
      rate = rate || 1;
      if (!G || isNaN(lastT) || t < lastT - 0.001 || t - lastT > 1.0) start(t, rate);   // first frame, replay, seek or a returning tab: rebuild for this moment, never replay the past
      lastT = t;
      levels(G, t, spin || 1);
      var hz = t + LOOK * rate, now = ctx.currentTime;
      while (idx < cues.length && cues[idx].t <= hz) {
        var c = cues[idx++], w = now + Math.max(0, (c.t - t) / rate) + 0.005;
        if (c.t < t - 0.25) continue;                    // a cue that has already passed is never played late
        try { V[c.type](G, w, c.a); } catch (e) {}
      }
    }
  };
  window.S7Audio = api;
})();
