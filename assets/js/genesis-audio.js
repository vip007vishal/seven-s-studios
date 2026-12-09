/* COSMIC GENESIS: cinematic animation sound effects engine.
 * Strictly event-driven VFX sound design using the native Web Audio API — no background music, no melodies, no chords.
 *
 * The animation clock is the only clock. services-genesis.js calls sync(t, playing, rate, spin) from its single scheduler;
 * this module:
 *   (a) drives continuous physical layers (core pressure, three distinct mechanical rings, compression suction, post-bang air/rumble)
 *       as pure functions of master time t and instantaneous ring speed omega (derived from real spin), and
 *   (b) fires one-shot cues when t comes within a short look-ahead window, scheduling each on the AudioContext clock so it lands
 *       on its exact visual moment. A jump in t (seek, replay, returning tab) rebuilds the graph for the new time and never replays the past.
 */
(function () {
  'use strict';
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) { window.S7Audio = { supported: false }; return; }

  var C = null;                       // timing, injected by genesis: BANG, D, END, ACC0, PEAK, INS0, COMP0, SHK
  var ctx = null;
  var noiseBuf = null, pinkBuf = null, crackleBuf = null, verbBuf = null, ringBufs = null;
  var shaperCurve = null, softClipCurve = null;
  var enabled = false, held = false, G = null, cues = [], idx = 0, lastT = NaN, small = false;
  var prevSpin = NaN, prevSpinT = NaN, omega = 1.0;
  var LOOK = 0.45;                    // seconds of animation time scheduled ahead

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sm(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /* ───────────── shared buffers & waveshapers, built once ───────────── */
  function resources() {
    if (noiseBuf) return;
    var sr = ctx.sampleRate, i, k;

    // 1. White noise buffer (3s)
    var nLen = sr * 3, nb = ctx.createBuffer(1, nLen, sr), nd = nb.getChannelData(0), r1 = rng(7);
    for (i = 0; i < nLen; i++) nd[i] = r1() * 2 - 1;
    noiseBuf = nb;

    // 2. Pink/brown turbulent noise buffer (3s) for deep air, pressure & plasma body
    var pb = ctx.createBuffer(1, nLen, sr), pd = pb.getChannelData(0), r2 = rng(31);
    var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (i = 0; i < nLen; i++) {
      var w = r2() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    pinkBuf = pb;

    // 3. Electrical crackle & arc buffer (2.5s): sparse high-voltage impulses with micro-ringing
    var cLen = Math.floor(sr * 2.5), cb = ctx.createBuffer(1, cLen, sr), cd = cb.getChannelData(0), r3 = rng(109);
    var cEnv = 0, cOsc = 0, cFreq = 0.25;
    for (i = 0; i < cLen; i++) {
      if (r3() < 0.0028) { cEnv = 0.4 + r3() * 0.6; cFreq = 0.18 + r3() * 0.55; cOsc = 0; }
      cOsc += cFreq;
      cd[i] = Math.sin(cOsc) * cEnv + (r3() < 0.0007 ? (r3() * 2 - 1) * 0.85 : 0);
      cEnv *= 0.985;
    }
    crackleBuf = cb;

    // 4. Three distinct seamless mechanical rotational texture buffers (2.2s each)
    //    Baked with phase-locked periodicities so looping is glitch-free and playbackRate scales cleanly with omega.
    var rLen = Math.floor(sr * 2.2), TAU = Math.PI * 2;
    var ringSpecs = [
      // Ring 0: Inner precision gyroscope — fine gear ticks (36/cycle), crisp bearing scrape, tight high metallic resonance
      { ticks: 36, modes: [[1480, 0.22], [2890, 0.14], [4320, 0.08]], grit: 0.22, rumble: 0.15, seed: 401 },
      // Ring 1: Mid articulated armour ring — segmented plate clatter (16/cycle), mid metallic friction, hollow frame ring
      { ticks: 16, modes: [[590, 0.28], [1160, 0.18], [1840, 0.10]], grit: 0.34, rumble: 0.26, seed: 509 },
      // Ring 2: Outer heavy structural frame — massive bearing thrum (8/cycle), deep structural groan, heavy low resonance
      { ticks: 8,  modes: [[185, 0.36], [335, 0.22], [540, 0.12]],  grit: 0.30, rumble: 0.45, seed: 617 }
    ];
    ringBufs = ringSpecs.map(function (sp) {
      var buf = ctx.createBuffer(1, rLen, sr), d = buf.getChannelData(0), rr = rng(sp.seed);
      var lp = 0, bp = 0, hp = 0;
      for (i = 0; i < rLen; i++) {
        var ph = i / rLen;
        var w = rr() * 2 - 1;
        lp += (w - lp) * 0.03;
        bp += (w - bp) * 0.18;
        hp = w - bp;
        // Periodic bearing/gear pulse train
        var tickPhase = (ph * sp.ticks) % 1;
        var tick = Math.exp(-tickPhase * 18) * (0.6 + 0.4 * Math.sin(ph * TAU * 3));
        // Periodic structural eccentricity (subtle wobble per revolution)
        var ecc = 0.72 + 0.28 * Math.sin(ph * TAU * 2) * Math.cos(ph * TAU);
        var mod = 0;
        for (k = 0; k < sp.modes.length; k++) {
          var mf = Math.round(sp.modes[k][0] * 2.2) / 2.2; // integer cycles in 2.2s for seamless loop
          mod += Math.sin(ph * TAU * mf) * sp.modes[k][1] * (0.35 + 0.65 * tick);
        }
        var sample = (mod + hp * sp.grit * (0.4 + 0.6 * tick) + lp * sp.rumble) * ecc;
        d[i] = clamp(sample * 0.75, -0.95, 0.95);
      }
      return buf;
    });

    // 5. Space/metallic impulse response (1.8s mobile, 3.0s desktop)
    var secs = small ? 1.8 : 3.0, vLen = Math.floor(sr * secs), vb = ctx.createBuffer(2, vLen, sr), r4 = rng(91);
    for (var ch = 0; ch < 2; ch++) {
      var dd = vb.getChannelData(ch), vlp = 0;
      for (k = 0; k < vLen; k++) {
        var e = Math.pow(1 - k / vLen, 2.8);
        vlp += ((r4() * 2 - 1) - vlp) * (0.22 + 0.58 * (1 - k / vLen));
        dd[k] = vlp * e * (k < 360 ? k / 360 : 1);
      }
    }
    verbBuf = vb;

    // 6. Waveshapers: aggressive plasma saturation & smooth master punch
    shaperCurve = new Float32Array(1024);
    softClipCurve = new Float32Array(1024);
    for (var s = 0; s < 1024; s++) {
      var x = s / 512 - 1;
      shaperCurve[s] = Math.tanh(x * 3.8) / Math.tanh(3.8);
      softClipCurve[s] = Math.tanh(x * 1.9) / Math.tanh(1.9);
    }
  }

  /* ───────────── audio graph & bus architecture ───────────── */
  function build() {
    var g = { cont: [], dead: false, voices: 0 };
    var out = ctx.createGain(), lim = ctx.createDynamicsCompressor(), comp = ctx.createDynamicsCompressor();
    lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.0015; lim.release.value = 0.1;
    comp.threshold.value = -10; comp.knee.value = 9; comp.ratio.value = 2.6; comp.attack.value = 0.005; comp.release.value = 0.25;
    out.gain.value = 0; comp.connect(lim); lim.connect(out); out.connect(ctx.destination);
    g.out = out; g.comp = comp;

    function bus(v, dest) { var n = ctx.createGain(); n.gain.value = v; n.connect(dest); return n; }

    // Pre-impact master duck bus (drops sharply right before BANG for vacuum contrast)
    g.duck = bus(1, comp);

    // Distinct functional buses
    g.core = bus(0.32, g.duck);      // core pulses, internal pressure, electrical arcs
    g.mech = bus(0.30, g.duck);      // three rotating mechanical rings
    g.compBus = bus(0.34, g.duck);   // inward compression suction & tension
    g.amb = bus(0.18, g.duck);       // void / air movement

    g.imp = bus(0.92, comp);         // Big Bang & three shock fronts (never ducked)
    g.destruct = bus(0.75, comp);    // metallic ring tearing & heavy structural rupture
    g.debris = bus(0.55, comp);      // flying plates, chips, stereo pass-bys
    g.stream = bus(0.58, comp);      // six energy jets
    g.logo = bus(0.48, comp);        // S-logo trace, materialisation, locking impact
    g.post = bus(0.42, comp);        // post-bang environmental tail

    // Controlled reverb & delay with independent dry/wet routing
    var conv = ctx.createConvolver(); conv.buffer = verbBuf;
    var wet = ctx.createGain(); wet.gain.value = small ? 0.55 : 0.72;
    var verbHp = ctx.createBiquadFilter(); verbHp.type = 'highpass'; verbHp.frequency.value = 140; // keep sub-bass out of reverb
    conv.connect(verbHp); verbHp.connect(wet); wet.connect(comp); g.verb = conv;

    var dly = ctx.createDelay(1), fb = ctx.createGain(), dlp = ctx.createBiquadFilter();
    dly.delayTime.value = 0.24; fb.gain.value = 0.30; dlp.type = 'lowpass'; dlp.frequency.value = 3400;
    dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(conv); dlp.connect(comp); g.dly = dly;

    function send(from, amt, to) { var s = ctx.createGain(); s.gain.value = amt; from.connect(s); s.connect(to); }
    send(g.amb, 0.30, conv);
    send(g.core, 0.22, conv);
    send(g.mech, 0.12, conv);        // keep mechanical rings tight and detailed
    send(g.compBus, 0.25, conv);
    send(g.imp, 0.28, conv);
    send(g.destruct, 0.26, conv);
    send(g.debris, 0.24, conv);
    send(g.debris, 0.14, dly);
    send(g.stream, 0.22, conv);
    send(g.stream, 0.16, dly);
    send(g.logo, 0.30, conv);
    send(g.post, 0.35, conv);

    g.shaper = ctx.createWaveShaper(); g.shaper.curve = shaperCurve; g.shaper.oversample = '2x';
    continuous(g);
    return g;
  }

  function bufSrc(buf, dest, when, dur, loop, rate) {
    var s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = !!loop;
    if (rate) s.playbackRate.value = rate;
    s.start(when, loop ? Math.random() * Math.max(0.1, buf.duration - 0.1) : 0);
    if (dur) s.stop(when + dur);
    s.connect(dest);
    return s;
  }
  function noise(dest, when, dur) { return bufSrc(noiseBuf, dest, when, dur, true); }
  function pink(dest, when, dur) { return bufSrc(pinkBuf, dest, when, dur, true); }
  function osc(type, f, dest, when, dur) {
    var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(when || 0); if (dur) o.stop(when + dur); o.connect(dest); return o;
  }
  function filt(type, f, q, dest) { var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q || 0.7; if (dest) n.connect(dest); return n; }
  function gain(v, dest) { var n = ctx.createGain(); n.gain.value = v; if (dest) n.connect(dest); return n; }
  function pan(p, dest) { if (!ctx.createStereoPanner) return dest; var n = ctx.createStereoPanner(); n.pan.value = clamp(p, -1, 1); n.connect(dest); return n; }

  /* ───────────── continuous physical layers ───────────── */
  function continuous(g) {
    var now = ctx.currentTime, K = g.cont;
    function keep(n) { K.push(n); return n; }

    // 01 Void & spatial air movement (non-musical)
    g.air = gain(0, g.amb);
    var af = filt('bandpass', 900, 0.6, pan(0, g.air));
    keep(pink(af, now));
    keep(osc('sine', 0.09, gain(500, af.frequency), now));

    g.airHi = gain(0, g.amb);
    var ahp = filt('highpass', 4800, 0.5, pan(0.35, g.airHi));
    keep(noise(ahp, now));

    // 02 Core internal pressure & plasma resonance (non-musical, pressurised body)
    g.coreSub = gain(0, g.core);
    g.coreSubO = keep(osc('sine', 42, g.coreSub, now));
    g.coreThrob = keep(osc('sine', 1.4, gain(0.35, g.coreSub.gain), now));

    g.coreBody = gain(0, g.core);
    var cbf = filt('bandpass', 180, 2.2, g.coreBody);
    g.coreBodyF = cbf;
    keep(pink(cbf, now));

    g.corePlasma = gain(0, g.core);
    var cpf = filt('bandpass', 1100, 1.8, pan(0, g.corePlasma));
    g.corePlasmaF = cpf;
    keep(bufSrc(crackleBuf, cpf, now, 0, true, 0.85));

    // 03 Three distinct mechanical orbital rings
    //    Each has: pre-baked mechanical texture (playbackRate scales with omega), resonant metal filter, low rumble, and HF whine.
    var ringCfg = [
      { pan: -0.58, fRes: 1420, qRes: 4.5, fWhine: 2400, fRumble: 140, baseRate: 0.72, gain: 0.34 }, // Ring 0: inner precision gyro
      { pan:  0.58, fRes: 610,  qRes: 3.8, fWhine: 1350, fRumble: 105, baseRate: 0.65, gain: 0.36 }, // Ring 1: mid articulated armour
      { pan:  0.0,  fRes: 230,  qRes: 3.2, fWhine: 760,  fRumble: 78,  baseRate: 0.58, gain: 0.40 }  // Ring 2: outer heavy frame
    ];
    g.ring = ringCfg.map(function (c, idx) {
      var v = { cfg: c };
      v.g = gain(0, g.mech);
      var pNode = pan(c.pan, v.g);

      // Primary mechanical texture source (playbackRate tracks omega)
      v.resF = filt('bandpass', c.fRes, c.qRes, pNode);
      v.tex = keep(bufSrc(ringBufs[idx], v.resF, now, 0, true, c.baseRate));

      // Low mechanical rumble & bearing vibration
      var rG = gain(0.55, pNode);
      v.rumbleF = filt('lowpass', c.fRumble, 1.2, rG);
      keep(pink(v.rumbleF, now));

      // Controlled HF metallic whine (filtered narrow-band noise + subtle modulated sine)
      v.whineG = gain(0, pNode);
      var wf = filt('bandpass', c.fWhine, 6.0, v.whineG);
      v.whineF = wf;
      keep(noise(wf, now));

      // Rotational wobble LFO (modulates filter slightly as ring tumbles)
      v.lfo = keep(osc('sine', 0.8, gain(c.fRes * 0.08, v.resF.frequency), now));
      return v;
    });

    // 04 Mechanical strain & pressure buildup near peak speed
    g.strain = gain(0, g.mech);
    var stF = filt('bandpass', 420, 2.0, pan(0, g.strain));
    g.strainF = stF;
    keep(pink(stF, now));

    // 05 Compression inward pull (COMP0 -> BANG): descending pressure + reversed air + tight HF tension
    g.suck = gain(0, g.compBus);
    g.suckO = keep(osc('sine', 115, g.suck, now));
    var suckN = filt('lowpass', 220, 1.4, g.suck);
    g.suckNF = suckN;
    keep(pink(suckN, now));

    g.revAir = gain(0, g.compBus);
    var raf = filt('bandpass', 400, 2.0, pan(0, g.revAir));
    g.revAirF = raf;
    keep(noise(raf, now));

    g.compTight = gain(0, g.compBus);
    var ctf = filt('bandpass', 2800, 8.0, pan(0.15, g.compTight));
    g.compTightF = ctf;
    keep(noise(ctf, now));

    // 06 Post-bang environmental rumble & expanding air tail
    g.tail = gain(0, g.post);
    var tl = filt('lowpass', 170, 0.85, g.tail);
    keep(pink(tl, now));
    keep(osc('sine', 44, gain(0.35, g.tail), now));

    g.postAir = gain(0, g.post);
    var paf = filt('bandpass', 1600, 0.9, null);
    var pap = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    keep(pink(paf, now));
    if (pap) { paf.connect(pap); pap.connect(g.postAir); keep(osc('sine', 0.14, gain(0.65, pap.pan), now)); }
    else paf.connect(g.postAir);
  }

  function T(p, v, now, tc) { p.setTargetAtTime(v, now, tc || 0.06); }

  /* every continuous level is a pure function of master time t and instantaneous speed omega */
  function levels(g, t, w) {
    var now = ctx.currentTime, B = C.BANG, post = t > B;
    var preOn = 1 - sm(B - 0.26, B - 0.04, t);
    var awake = sm(1.2, 3.0, t);
    var instab = sm(C.INS0, B - 0.1, t);
    var comp = t < B ? sm(C.COMP0, B - 0.22, t) : 0;
    var normW = clamp((w - 1) / 13.4, 0, 1); // 0 at base speed, 1 at PEAK (14.4x)

    // Void air
    T(g.air.gain, 0.24 * sm(0.0, 1.5, t) * (1 - sm(B + 2, B + 7, t) * 0.65) * (1 - sm(C.END - 2, C.END, t)), now);
    T(g.airHi.gain, (0.04 * awake + 0.10 * instab) * preOn + 0.05 * (post ? sm(B + 0.3, B + 1.2, t) * (1 - sm(B + 3, B + 7, t)) : 0), now);

    // Core pressure & plasma
    var coreAmp = awake * (1 - comp * 0.45) * preOn;
    T(g.coreSub.gain, 0.44 * coreAmp * (0.65 + 0.55 * instab), now);
    T(g.coreSubO.frequency, 44 - 7 * comp + 6 * instab, now);
    T(g.coreThrob.frequency, 1.2 + 4.8 * instab + 3.0 * comp, now, 0.08);
    T(g.coreBody.gain, 0.36 * coreAmp * (0.5 + 0.7 * instab), now);
    T(g.coreBodyF.frequency, 140 + 260 * instab + 180 * comp, now);
    T(g.corePlasma.gain, (0.06 * awake + 0.26 * Math.pow(instab, 1.3)) * preOn, now);
    T(g.corePlasmaF.frequency, 900 + 2400 * instab, now);

    // Three mechanical rings (form between t=3.0..5.0, accelerate ACC0..PEAK, vanish at BANG)
    for (var i = 0; i < 3; i++) {
      var v = g.ring[i], c = v.cfg;
      var form = sm(3.0 + 0.45 * i, 4.5 + 0.45 * i, t) * preOn;
      var amp = c.gain * form * (0.55 + 0.65 * Math.pow(normW, 0.7));
      T(v.g.gain, amp, now, 0.05);
      // Playback rate scales cleanly with real angular speed (0.7x up to ~2.4x)
      var rate = c.baseRate * (0.85 + 1.55 * Math.pow(normW, 0.75));
      T(v.tex.playbackRate, rate, now, 0.05);
      T(v.resF.frequency, c.fRes * (1 + 0.35 * normW), now, 0.05);
      T(v.rumbleF.frequency, c.fRumble * (1 + 0.8 * normW), now, 0.05);
      T(v.whineG.gain, 0.14 * Math.pow(normW, 1.4) * form, now, 0.05);
      T(v.whineF.frequency, c.fWhine * (1 + 0.45 * normW), now, 0.05);
      T(v.lfo.frequency, (0.65 + i * 0.22) * (1 + 3.2 * normW), now, 0.05);
    }

    // Mechanical strain near max speed
    T(g.strain.gain, 0.28 * Math.pow(normW, 1.8) * preOn, now, 0.05);
    T(g.strainF.frequency, 280 + 1800 * normW, now, 0.05);

    // Compression inward suction (COMP0 -> BANG - 0.22)
    var cs = comp * (t < B - 0.21 ? 1 : 0);
    T(g.suck.gain, 0.56 * cs, now, 0.04);
    T(g.suckO.frequency, 118 * Math.pow(0.26, cs), now, 0.04);
    T(g.suckNF.frequency, 280 - 180 * cs, now, 0.04);
    T(g.revAir.gain, 0.38 * Math.pow(cs, 1.4), now, 0.04);
    T(g.revAirF.frequency, 320 + 6200 * Math.pow(cs, 1.7), now, 0.04);
    T(g.compTight.gain, 0.09 * Math.pow(cs, 2.0), now, 0.04);
    T(g.compTightF.frequency, 2200 + 3400 * cs, now, 0.04);

    // Post-bang environmental rumble & air
    T(g.tail.gain, post ? 0.52 * sm(B, B + 0.35, t) * (1 - sm(B + 2.5, B + 9.5, t)) : 0, now, 0.22);
    T(g.postAir.gain, post ? 0.16 * sm(B + 0.2, B + 1.0, t) * (1 - sm(B + 3.5, B + 8.5, t)) : 0, now, 0.2);
  }

  /* ───────────── one-shot VFX voice primitives ───────────── */
  function maxVoices() { return small ? 24 : 48; }
  function trackVoice(g, node) {
    g.voices++;
    var done = false;
    node.onended = function () { if (!done) { done = true; g.voices = Math.max(0, g.voices - 1); } };
  }
  function canSpawn(g, critical) { return critical || g.voices < maxVoices(); }

  function env(gn, w, a, peak, dur) {
    gn.gain.cancelScheduledValues(w);
    gn.gain.setValueAtTime(0.0001, w);
    gn.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), w + a);
    gn.gain.exponentialRampToValueAtTime(0.0001, w + a + dur);
  }
  function sweep(p, w, f0, f1, dur) {
    p.setValueAtTime(Math.max(f0, 1), w);
    p.exponentialRampToValueAtTime(Math.max(f1, 1), w + Math.max(dur, 0.01));
  }
  function shapeNode(gn) {
    var s = ctx.createWaveShaper(); s.curve = shaperCurve; s.connect(gn); return s;
  }
  function burst(g, dest, w, dur, type, f0, f1, q, peak, a, p, shape, usePink) {
    var gn = gain(0, null), f = filt(type, f0, q, null);
    if (f1 && f1 !== f0) sweep(f.frequency, w, f0, f1, dur);
    var src = bufSrc(usePink ? pinkBuf : noiseBuf, f, w, dur + a + 0.08, true);
    trackVoice(g, src);
    f.connect(shape ? shapeNode(gn) : gn);
    gn.connect(p ? pan(p, dest) : dest);
    env(gn, w, a, peak, dur);
    return gn;
  }
  function thump(g, dest, w, f0, f1, dur, peak, sat, p) {
    var out = p ? pan(p, dest) : dest;
    var gn = gain(0, out), o = osc('sine', f0, sat ? shapeNode(gn) : gn, w, dur + 0.15);
    trackVoice(g, o);
    sweep(o.frequency, w, f0, f1, Math.min(0.65, dur));
    env(gn, w, 0.003, peak, dur);
  }
  function modal(g, dest, w, f, dur, peak, p) {
    var out = gain(1, p !== undefined ? pan(p, dest) : dest);
    var R = [1, 2.756, 5.404, 8.933, 11.34];
    for (var i = 0; i < R.length; i++) {
      if (f * R[i] > 13500) break;
      var gn = gain(0, out);
      var o = osc('sine', f * R[i] * (1 + (Math.random() - 0.5) * 0.014), gn, w, dur + 0.08);
      if (i === 0) trackVoice(g, o);
      env(gn, w, 0.0015, peak / (1 + i * 0.85), dur / (1 + i * 0.6));
    }
    burst(g, out, w, 0.035, 'bandpass', Math.min(f * 2.8, 9000), f * 1.4, 1.6, peak * 0.55, 0.001, 0, false, false);
  }

  /* ───────────── event-driven VFX cues ───────────── */
  var V = {
    // Core organic pulse: deep sub-pressure thud + low-mid plasma surge (no musical chime)
    pulse: function (g, w, a) {
      if (!canSpawn(g, false)) return;
      var k = a.k;
      thump(g, g.core, w, 88 + k * 24, 38, 0.42 + k * 0.18, 0.36 * k, k > 0.65, a.p);
      burst(g, g.core, w, 0.28 + k * 0.15, 'bandpass', 160 + k * 140, 75, 1.4, 0.18 * k, 0.02, a.p, false, true);
    },

    // Irregular electrical arc / plasma snap
    crackle: function (g, w, a) {
      if (!canSpawn(g, false)) return;
      var src = bufSrc(crackleBuf, null, w, a.d + 0.05, false, 0.8 + a.k * 0.9);
      trackVoice(g, src);
      var f = filt('bandpass', a.f, 2.0, null), gn = gain(0, pan(a.p, g.core));
      src.connect(f); f.connect(shapeNode(gn));
      env(gn, w, 0.0006, 0.26 * a.k, a.d);
      if (a.k > 0.65 && !small) {
        burst(g, g.core, w + 0.006, a.d * 0.65, 'highpass', 3600, 1800, 0.8, 0.10 * a.k, 0.0005, -a.p, true, false);
      }
    },

    // Mechanical ring articulation / bearing tick
    ping: function (g, w, a) {
      if (!canSpawn(g, false)) return;
      modal(g, g.mech, w, a.f, a.d, 0.08 * a.k, a.p);
    },

    // Brief dynamic vacuum right before Big Bang
    duck: function (g, w) {
      g.duck.gain.cancelScheduledValues(w);
      g.duck.gain.setValueAtTime(g.duck.gain.value, w);
      g.duck.gain.linearRampToValueAtTime(0.02, w + 0.09);
      g.duck.gain.setValueAtTime(0.02, w + 0.23);
      g.duck.gain.linearRampToValueAtTime(1, w + 0.55);
    },

    // The Big Bang: initial rupture -> massive sub & upper-bass impact -> expanding plasma blast -> delayed rumble
    impact: function (g, w) {
      var d = g.imp;
      // 1. Initial rupture: razor-sharp HF transient + broadband crack
      burst(g, d, w, 0.09, 'highpass', 3200, 1200, 0.6, 0.82, 0.0005, 0, true, false);
      burst(g, d, w, 0.26, 'bandpass', 1400, 260, 0.85, 0.72, 0.0008, 0, true, false);
      // 2. Massive impact: sub-bass weight (40 Hz) + upper-bass punch (95 Hz) for laptop/mobile speakers
      thump(g, d, w, 115, 34, 1.6, 0.92, true, 0);
      thump(g, d, w, 52, 26, 2.8, 0.78, false, 0);
      // 3. Expanding plasma & wide rushing air (decorrelated L/R)
      [-0.72, 0.72].forEach(function (p, i) {
        burst(g, d, w + i * 0.012, 3.2, 'bandpass', 240, 4200, 0.75, 0.42, 0.03, p, false, true);
      });
      burst(g, d, w + 0.04, 4.8, 'bandpass', 3400, 380, 0.7, 0.24, 0.22, 0.35, false, true);
      burst(g, d, w + 0.04, 4.8, 'bandpass', 3000, 320, 0.7, 0.24, 0.26, -0.35, false, true);
      // 4. High-frequency electrical fragmentation in the blast wake
      var fragSrc = bufSrc(crackleBuf, null, w + 0.02, 1.4, false, 1.3);
      trackVoice(g, fragSrc);
      var ff = filt('highpass', 1800, 0.8, null), fg = gain(0, d);
      fragSrc.connect(ff); ff.connect(shapeNode(fg));
      env(fg, w + 0.02, 0.01, 0.32, 1.3);
    },

    // Three distinct shock fronts (SHK[n][4])
    shock: function (g, w, a) {
      var d = g.imp;
      if (a.n === 0) {
        // Front 1: sharp, fast, explosive pressure crack
        burst(g, d, w, 0.12, 'highpass', 3800, 1100, 0.7, 0.56, 0.0005, 0, true, false);
        thump(g, d, w, 240, 68, 0.22, 0.45, true, 0);
      } else if (a.n === 1) {
        // Front 2: heavier low-frequency shock impact with strong expanding body
        thump(g, d, w, 102, 32, 2.2, 0.78, true, 0);
        burst(g, d, w, 1.5, 'lowpass', 480, 85, 0.85, 0.52, 0.015, 0, false, true);
      } else {
        // Front 3: broad, delayed pressure wave with long LF tail
        [-0.75, 0.75].forEach(function (p, i) {
          burst(g, d, w + i * 0.028, 5.2, 'lowpass', 220, 95, 0.7, 0.42, 0.55, p, false, true);
        });
        burst(g, d, w, 4.4, 'bandpass', 620, 180, 0.6, 0.16, 0.7, 0, false, true);
      }
    },

    // Metallic structural tearing & shear
    tear: function (g, w, a) {
      if (!canSpawn(g, true)) return;
      burst(g, g.destruct, w, a.d, 'bandpass', 2100, 380, 4.5, 0.44, 0.015, a.p, true, false);
      burst(g, g.destruct, w + 0.02, a.d * 0.85, 'bandpass', 820, 2400, 3.2, 0.28, 0.025, -a.p, true, false);
    },

    // Heavy metallic impact / armour plate break
    clank: function (g, w, a) {
      if (!canSpawn(g, true)) return;
      modal(g, g.destruct, w, a.f, a.d, a.k, a.p);
      thump(g, g.destruct, w, a.f * 0.48, a.f * 0.24, a.d * 0.45, a.k * 0.55, false, a.p);
    },

    // Small metal chip / fragment tick
    tick: function (g, w, a) {
      if (!canSpawn(g, false)) return;
      modal(g, g.debris, w, a.f, a.d, a.k, a.p);
    },

    // Departing debris passing through stereo field (Doppler pitch drop + pan sweep)
    pass: function (g, w, a) {
      if (!canSpawn(g, false)) return;
      var gn = gain(0, null), f = filt('bandpass', a.f0, 2.6, gn);
      sweep(f.frequency, w, a.f0, a.f1, a.d);
      var src = bufSrc(pinkBuf, f, w, a.d + 0.15, true, 1.1);
      trackVoice(g, src);
      var p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (p) { p.pan.setValueAtTime(a.p0, w); p.pan.linearRampToValueAtTime(a.p1, w + a.d); gn.connect(p); p.connect(g.debris); }
      else gn.connect(g.debris);
      env(gn, w, a.d * 0.35, a.k, a.d * 0.65);
    },

    // Six energy streams: distinct plasma discharge + focused energy jet + HF air rush + electrical trail (NO musical notes)
    stream: function (g, w, a) {
      if (!canSpawn(g, true)) return;
      var d = g.stream, i = a.i, p = a.p;
      // Spectral variation per stream without any musical pitch
      var jetF0 = 360 + i * 75, jetF1 = 2200 + (i % 3) * 650;
      // 1. Initial plasma discharge & low-mid thrust
      thump(g, d, w, 150 + i * 18, 52, 0.24, 0.34, true, p * 0.4);
      // 2. Focused energy jet sweep
      burst(g, d, w + 0.01, 0.85, 'bandpass', jetF0, jetF1, 2.4, 0.28, 0.08, p, true, true);
      // 3. Rushing HF air texture
      burst(g, d, w + 0.04, 0.95, 'highpass', 2800 + i * 320, 1400, 0.7, 0.16, 0.12, p, false, false);
      // 4. Fading electrical trail
      var trSrc = bufSrc(crackleBuf, null, w + 0.08, 1.1, false, 0.9 + i * 0.12);
      trackVoice(g, trSrc);
      var tf = filt('bandpass', 1800 + i * 260, 1.6, null), tg = gain(0, pan(p, d));
      trSrc.connect(tf); tf.connect(tg);
      env(tg, w + 0.08, 0.05, 0.14, 1.0);
    },

    // S-logo outline trace: thin high-energy electrical filament sizzling across stereo
    trace: function (g, w) {
      if (!canSpawn(g, true)) return;
      var d = g.logo, dur = 1.9;
      var src = bufSrc(crackleBuf, null, w, dur + 0.1, true, 1.35);
      trackVoice(g, src);
      var f = filt('bandpass', 3200, 2.8, null), gn = gain(0, null);
      sweep(f.frequency, w, 2400, 5200, dur);
      src.connect(f); f.connect(gn);
      var p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (p) { p.pan.setValueAtTime(-0.45, w); p.pan.linearRampToValueAtTime(0.45, w + dur); gn.connect(p); p.connect(d); }
      else gn.connect(d);
      env(gn, w, 0.15, 0.20, dur - 0.15);
      // Fine filament air hiss
      burst(g, d, w, dur, 'highpass', 5200, 3800, 0.9, 0.08, 0.2, 0, false, false);
    },

    // S-logo solid materialisation: rising pressurised granulation & restrained metallic/crystalline body (NO chord)
    build: function (g, w) {
      if (!canSpawn(g, true)) return;
      var d = g.logo, dur = 2.2;
      burst(g, d, w, dur, 'bandpass', 220, 1400, 2.2, 0.22, 1.1, 0, false, true);
      burst(g, d, w + 0.2, dur - 0.2, 'bandpass', 1600, 3600, 4.0, 0.10, 0.9, 0, false, false);
    },

    // S-logo completion: deep, precise locking impact + decaying physical resonance (NO musical chord)
    final: function (g, w) {
      if (!canSpawn(g, true)) return;
      var d = g.logo;
      thump(g, d, w, 125, 42, 1.4, 0.46, true, 0);
      modal(g, d, w, 290, 2.2, 0.12, 0);
      burst(g, d, w, 0.14, 'bandpass', 1800, 600, 1.4, 0.18, 0.002, 0, false, false);
    },

    // Natural physical settle: subtle air/energy dissipation, no chimes
    settle: function (g, w) {
      if (!canSpawn(g, false)) return;
      burst(g, g.post, w, 2.0, 'bandpass', 900, 320, 1.1, 0.05, 0.3, 0, false, true);
    }
  };

  /* ───────────── cue list, derived strictly from shared timeline ───────────── */
  function buildCues() {
    var B = C.BANG, D = C.D, r = rng(2025), L = [], i, t;
    function add(t, type, a) { L.push({ t: t, type: type, a: a || {} }); }

    // 1. Core pulses: deep organic pressure, quickening and growing irregular into overload
    t = 1.45;
    for (i = 0; t < B - 0.35 && i < 80; i++) {
      var iv = t < C.INS0 ? 1.45 - 0.45 * sm(1.4, C.INS0, t) : 0.9 - 0.76 * sm(C.INS0, B - 0.5, t);
      add(t, 'pulse', { k: 0.45 + 0.65 * sm(1.4, B - 0.4, t) + (r() - 0.5) * 0.16, p: (r() - 0.5) * 0.45 });
      t += Math.max(0.11, iv * (0.85 + r() * 0.3));
    }

    // 2. Electrical activity: sparse micro-arcs during awakening, aggressive discharges during instability
    t = 2.2;
    while (t < B - 0.22) {
      var inInstab = t >= C.INS0;
      var dens = inInstab ? (5 + 26 * sm(C.INS0, B - 0.3, t)) : (1.2 + 2.5 * sm(2.2, C.INS0, t));
      t += (0.35 + r() * 1.15) / dens;
      if (t >= B - 0.22) break;
      add(t, 'crackle', {
        f: (inInstab ? 1200 : 1800) + r() * 4800,
        d: 0.014 + r() * (inInstab ? 0.055 : 0.025),
        k: (inInstab ? 0.45 : 0.2) + r() * (inInstab ? 0.65 : 0.3),
        p: (r() - 0.5) * 1.5
      });
    }

    // 3. Mechanical ring bearing/articulation ticks accelerating with ACC0 -> PEAK
    t = 3.2;
    var ringFreqs = [740, 480, 290];
    while (t < B - 0.28) {
      var rr = 1.1 + 8.5 * sm(C.ACC0, B - 0.4, t);
      t += (0.45 + r() * 0.85) / rr;
      if (t >= B - 0.28) break;
      var ri = (r() * 3) | 0;
      add(t, 'ping', {
        f: ringFreqs[ri] * (0.9 + r() * 0.3) * (1 + 0.25 * sm(C.ACC0, B, t)),
        d: 0.16 + r() * 0.25,
        k: 0.55 + 0.85 * sm(C.ACC0, B, t),
        p: ri === 0 ? -0.58 : (ri === 1 ? 0.58 : (r() - 0.5) * 0.4)
      });
    }

    // 4. Pre-bang vacuum
    add(B - 0.24, 'duck');

    // 5. Big Bang & three shock fronts
    add(B, 'impact');
    [[0, 0], [0.08, 1], [0.3, 2]].forEach(function (s, n) {
      add(B + (C.SHK ? C.SHK[n][4] : s[0]), 'shock', { n: n });
    });

    // 6. Ring destruction: tearing, heavy structural breaks, armour plates, chips, and stereo pass-bys
    add(B + 0.01, 'tear', { d: 0.52, p: -0.55 });
    add(B + 0.14, 'tear', { d: 0.65, p: 0.58 });
    add(B + 0.34, 'tear', { d: 0.55, p: -0.15 });

    [[0.03, 460, -0.55], [0.13, 330, 0.55], [0.24, 210, 0]].forEach(function (c) {
      add(B + c[0], 'clank', { f: c[1] * 0.58, d: 1.8, k: 0.32, p: c[2] });
    });
    for (i = 0; i < 11; i++) {
      add(B + 0.08 + i * 0.1 + r() * 0.08, 'clank', {
        f: 240 + r() * 440, d: 0.45 + r() * 0.5, k: 0.11 + r() * 0.08, p: (r() - 0.5) * 1.8
      });
    }
    for (i = 0; i < 24; i++) {
      add(B + 0.18 + Math.pow(r(), 1.3) * 2.2, 'tick', {
        f: 950 + r() * 2800, d: 0.10 + r() * 0.18, k: 0.03 + r() * 0.035, p: (r() - 0.5) * 1.9
      });
    }
    [[0.48, 0.85, -0.9], [0.95, -0.9, 0.9], [1.45, 0.9, -0.85], [1.95, -0.75, 0.7]].forEach(function (c, k) {
      add(B + c[0], 'pass', { f0: 1100 + k * 420, f1: 360 + k * 90, d: 0.68, p0: c[1], p1: c[2], k: 0.14 });
    });

    // 7. Six energy streams on their exact staggered starts
    for (i = 0; i < 6; i++) add(10.2 + D + 0.4 * i, 'stream', { i: i, p: -0.85 + i * 0.34 });

    // 8. S-logo trace, materialisation, locking impact, and natural settle
    add(10.1 + D, 'trace');
    add(11.0 + D, 'build');
    add(13.2 + D, 'final');
    add(14.55 + D, 'settle');

    L.sort(function (a, b) { return a.t - b.t; });
    return L;
  }

  /* ───────────── lifecycle & single-clock sync ───────────── */
  function kill(g, fade) {
    if (!g || g.dead) return;
    g.dead = true;
    var now = ctx.currentTime, p = g.out.gain;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(0, now + fade);
    setTimeout(function () {
      g.cont.forEach(function (n) { try { n.stop(); } catch (e) {} });
      try { g.out.disconnect(); } catch (e) {}
    }, fade * 1000 + 80);
  }

  function seekCues(t) {
    idx = 0;
    while (idx < cues.length && cues[idx].t < t - 0.05) idx++;
  }

  function fallbackOmega(t) {
    if (t < C.ACC0) return 1.0;
    if (t < C.PEAK) return 1.0 + 13.4 * Math.pow((t - C.ACC0) / (C.PEAK - C.ACC0), 1.8);
    return 14.4;
  }

  function start(t) {
    kill(G, 0.12);
    G = build();
    seekCues(t);
    omega = fallbackOmega(t);
    prevSpin = NaN; prevSpinT = NaN;
    var now = ctx.currentTime;
    G.out.gain.setValueAtTime(0, now);
    G.out.gain.linearRampToValueAtTime(held ? 0 : 0.85, now + 0.45);
  }

  var api = {
    supported: true,
    graph: function () { return G; },
    debug: function () {
      return {
        state: ctx && ctx.state, g: !!G, idx: idx, cues: cues.length,
        lastT: lastT, omega: +omega.toFixed(2), voices: G ? G.voices : 0,
        enabled: enabled, gain: G ? +G.out.gain.value.toFixed(3) : null
      };
    },
    config: function (c) { C = c; small = !!c.small; cues = buildCues(); },
    get enabled() { return enabled; },
    enable: function () {
      if (!C) return false;
      try {
        if (!ctx) { ctx = new AC({ latencyHint: 'interactive' }); resources(); }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { return false; }
      enabled = true; lastT = NaN;
      return true;
    },
    disable: function () {
      enabled = false;
      if (G) { kill(G, 0.25); G = null; }
      prevSpin = NaN; prevSpinT = NaN;
    },
    stop: function (fade) {
      if (G) { kill(G, fade || 0.4); G = null; }
      lastT = NaN; prevSpin = NaN; prevSpinT = NaN;
    },
    hold: function (on) {
      held = on;
      if (!ctx || !enabled) return;
      if (on) {
        if (G) {
          var n = ctx.currentTime;
          G.out.gain.cancelScheduledValues(n);
          G.out.gain.setValueAtTime(G.out.gain.value, n);
          G.out.gain.linearRampToValueAtTime(0, n + 0.15);
        }
        setTimeout(function () { if (held && ctx.state === 'running') ctx.suspend(); }, 200);
      } else {
        ctx.resume();
        if (G) {
          var m = ctx.currentTime;
          G.out.gain.cancelScheduledValues(m);
          G.out.gain.setValueAtTime(G.out.gain.value, m);
          G.out.gain.linearRampToValueAtTime(0.85, m + 0.3);
        }
      }
    },
    sync: function (t, playing, rate, spin) {
      if (!enabled || !ctx) return;
      if (!playing || t >= C.END) {
        if (G) { kill(G, t >= C.END ? 2.2 : 0.4); G = null; }
        lastT = NaN; prevSpin = NaN; prevSpinT = NaN;
        return;
      }
      if (ctx.state === 'suspended' && !held) ctx.resume();
      if (ctx.state !== 'running') { lastT = NaN; return; }
      rate = rate || 1;
      if (!G || isNaN(lastT) || t < lastT - 0.001 || t - lastT > 1.0) start(t);
      lastT = t;

      // Compute true instantaneous rotational speed omega from real spin
      if (typeof spin === 'number' && !isNaN(prevSpin) && t > prevSpinT && (t - prevSpinT) < 0.25 && spin >= prevSpin) {
        var rawW = clamp((spin - prevSpin) / (t - prevSpinT), 0.5, 16.0);
        omega += (rawW - omega) * 0.25;
      } else if (isNaN(prevSpin)) {
        omega = fallbackOmega(t);
      }
      prevSpin = spin; prevSpinT = t;

      levels(G, t, omega);

      var hz = t + LOOK * rate, now = ctx.currentTime;
      while (idx < cues.length && cues[idx].t <= hz) {
        var c = cues[idx++], w = now + Math.max(0, (c.t - t) / rate) + 0.005;
        if (c.t < t - 0.25) continue;
        try { V[c.type](G, w, c.a); } catch (e) {}
      }
    }
  };
  window.S7Audio = api;
})();
