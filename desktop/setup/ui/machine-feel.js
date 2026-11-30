// machine-feel.js: workshop sound and lamp blinking, synthesised in the browser (WebAudio), no sample files.
// Used by the setup window now; written so the app can import it later unchanged (see docs/INSTALLER.md,
// "Machine feel in the app"). Plain ES module, no dependencies.
//
//   const feel = createMachineFeel({ sound: theme.sound, muted: false });
//   feel.startAmbient();          // industrial background: rumble, mains hum, a spindle that comes and goes, thumps
//   feel.crank();                 // a ratchet crank and a clunk: for a main button
//   feel.relay();                 // one relay clack: for a small toggle
//   feel.setMuted(true);          // everything silent at once (the ambient keeps its place, so un-muting resumes)
//   feel.bindButtons(document);   // crank on every <button data-feel="crank">, relay on data-feel="relay"
//   applyMotion(document.documentElement);   // data-blink="on|off" from prefers-reduced-motion (lamps in CSS)
//
// Off switches: `muted` (a mute button), `readFeelSetting()` for the app's stored setting, and reduced motion
// (blinking stops; sound is not motion and follows `muted`).

/** Defaults used when a caller passes no sound settings (same shape as theme.json "sound"). */
export const DEFAULT_SOUND = {
  startMuted: false,
  volume: 0.6,
  ambient: { rumble: 0.22, rumbleCutHz: 380, humHz: 50, hum: 0.035, whineHz: 420, whine: 0.018, whineCycleS: 14, thumpEveryS: [1.8, 4.2], thump: 0.16, fadeInS: 1.5 },
  crank: { gain: 0.5, clicks: 6, spanMs: 260, clickHz: 2600, clunkHz: 95 },
  relay: { gain: 0.35 },
};

/**
 * The app's setting (not wired yet): key "feel" inside localStorage "tnc.settings.v1", next to the existing
 * "sound" and "motion" keys. { sound: boolean, ambient: boolean, blink: boolean }. Missing = all on, except that
 * the existing "sound": false turns every sound off.
 */
export function readFeelSetting(store = globalThis.localStorage) {
  const out = { sound: true, ambient: true, blink: true };
  try {
    const s = JSON.parse(store?.getItem('tnc.settings.v1') ?? 'null');
    if (s && typeof s === 'object') {
      if (s.sound === false) out.sound = false;
      const f = s.feel;
      if (f && typeof f === 'object') for (const k of Object.keys(out)) if (typeof f[k] === 'boolean') out[k] = f[k] && (k === 'sound' ? out.sound : true);
      if (s.motion === 'reduced') out.blink = false;
    }
  } catch {
    /* a bad value keeps the defaults */
  }
  return out;
}

export function prefersReducedMotion() {
  return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Lamps blink only when the system allows motion; CSS reads html[data-blink]. Follows later changes too. */
export function applyMotion(root = document.documentElement, allow = true) {
  const set = () => root.setAttribute('data-blink', allow && !prefersReducedMotion() ? 'on' : 'off');
  set();
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', set);
}

const merge = (a, b) => {
  const o = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) o[k] = v && typeof v === 'object' && !Array.isArray(v) ? merge(a[k] ?? {}, v) : v;
  return o;
};

export function createMachineFeel({ sound = {}, muted } = {}) {
  const S = merge(DEFAULT_SOUND, sound);
  let isMuted = muted ?? !!S.startMuted;
  let ctx = null;
  let master = null;
  let ambient = null; // { nodes, timer }
  let wantAmbient = false;

  function audio() {
    if (ctx) return ctx;
    const AC = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = isMuted ? 0 : S.volume;
    master.connect(ctx.destination);
    return ctx;
  }

  function noiseBuffer(seconds, brown) {
    const c = audio();
    const n = Math.floor(c.sampleRate * seconds);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  function buildAmbient() {
    const c = audio();
    if (!c) return null;
    const A = S.ambient;
    const bus = c.createGain();
    bus.gain.value = 0;
    bus.connect(master);
    const nodes = [bus];
    // floor rumble: looped brown noise under a low-pass
    const rumble = c.createBufferSource();
    rumble.buffer = noiseBuffer(4, true);
    rumble.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = A.rumbleCutHz;
    const rg = c.createGain();
    rg.gain.value = A.rumble;
    rumble.connect(lp).connect(rg).connect(bus);
    rumble.start();
    nodes.push(rumble);
    // mains hum and two harmonics
    for (const [mul, g] of [[1, 1], [2, 0.5], [3, 0.25]]) {
      const o = c.createOscillator();
      o.frequency.value = A.humHz * mul;
      const og = c.createGain();
      og.gain.value = A.hum * g;
      o.connect(og).connect(bus);
      o.start();
      nodes.push(o);
    }
    // a spindle somewhere in the hall: a filtered saw whose level and pitch drift slowly
    const sp = c.createOscillator();
    sp.type = 'sawtooth';
    sp.frequency.value = A.whineHz;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = A.whineHz * 2;
    bp.Q.value = 6;
    const sg = c.createGain();
    sg.gain.value = A.whine / 2;
    const lfo = c.createOscillator();
    lfo.frequency.value = 1 / A.whineCycleS;
    const lg = c.createGain();
    lg.gain.value = A.whine / 2;
    lfo.connect(lg).connect(sg.gain);
    const pf = c.createGain();
    pf.gain.value = A.whineHz * 0.08;
    lfo.connect(pf).connect(sp.frequency);
    sp.connect(bp).connect(sg).connect(bus);
    sp.start();
    lfo.start();
    nodes.push(sp, lfo);
    bus.gain.setTargetAtTime(1, c.currentTime, A.fadeInS / 3);
    // a press or a dropped part now and then
    let timer = 0;
    const thump = () => {
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(0.4, true);
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 180;
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(A.thump * (0.6 + Math.random() * 0.4), t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      src.connect(f).connect(g).connect(bus);
      src.start(t);
      src.stop(t + 0.4);
      const [lo, hi] = A.thumpEveryS;
      timer = setTimeout(thump, (lo + Math.random() * (hi - lo)) * 1000);
    };
    timer = setTimeout(thump, 1200);
    return { nodes, bus, stop: () => clearTimeout(timer) };
  }

  function click(t, freq, gain, len = 0.012) {
    const c = ctx;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer(len + 0.01, false);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 2.5;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(bp).connect(g).connect(master);
    src.start(t);
    src.stop(t + len + 0.01);
  }

  function clunk(t, freq, gain) {
    const c = ctx;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.14);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.2);
    click(t, 900, gain * 0.8, 0.03);
  }

  const ready = () => {
    if (isMuted) return null;
    const c = audio();
    if (!c) return null;
    if (c.state === 'suspended') c.resume();
    return c;
  };

  return {
    get muted() {
      return isMuted;
    },
    /** 'none' before the first sound, then the AudioContext's state ('running' when sound can be heard). */
    get audioState() {
      return ctx?.state ?? 'none';
    },
    get ambientOn() {
      return !!ambient;
    },
    startAmbient() {
      wantAmbient = true;
      if (isMuted || ambient) return;
      const c = audio();
      if (!c) return;
      if (c.state === 'suspended') c.resume();
      ambient = buildAmbient();
    },
    stopAmbient() {
      wantAmbient = false;
      if (!ambient) return;
      const a = ambient;
      ambient = null;
      a.stop();
      a.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      setTimeout(() => {
        for (const n of a.nodes) n.disconnect?.();
      }, 900);
    },
    /** A ratchet crank (clicks closing up) and a clunk at the end. */
    crank() {
      const c = ready();
      if (!c) return;
      const C = S.crank;
      const t0 = c.currentTime + 0.005;
      for (let i = 0; i < C.clicks; i++) {
        const p = i / Math.max(1, C.clicks - 1);
        const t = t0 + (C.spanMs / 1000) * Math.pow(p, 0.8);
        click(t, C.clickHz * (1 - 0.2 * p), C.gain * (0.55 + 0.45 * p));
      }
      clunk(t0 + C.spanMs / 1000 + 0.03, C.clunkHz, C.gain);
    },
    /** One relay clack. */
    relay() {
      const c = ready();
      if (!c) return;
      const t = c.currentTime + 0.005;
      click(t, 3200, S.relay.gain, 0.008);
      click(t + 0.018, 1800, S.relay.gain * 0.6, 0.012);
    },
    setMuted(m) {
      isMuted = !!m;
      if (master) master.gain.setTargetAtTime(isMuted ? 0 : S.volume, ctx.currentTime, 0.05);
      if (!isMuted && wantAmbient && !ambient) this.startAmbient();
    },
    /** Crank / relay on pointer press or keyboard activation of [data-feel] buttons. */
    bindButtons(root = document) {
      const play = (el) => {
        const kind = el?.closest?.('[data-feel]')?.getAttribute('data-feel');
        if (kind === 'crank') this.crank();
        else if (kind === 'relay') this.relay();
      };
      root.addEventListener('pointerdown', (e) => play(e.target));
      root.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) play(e.target);
      });
    },
    close() {
      this.stopAmbient();
      ctx?.close();
      ctx = null;
    },
  };
}
