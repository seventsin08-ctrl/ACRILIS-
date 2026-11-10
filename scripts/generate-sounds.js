/**
 * Generates ACRILIS's 20 original notification sounds as 16-bit mono WAV files.
 * Every sound is synthesized from scratch here (additive sine synthesis with
 * envelopes), so the audio is original and owned by the project — no third-party
 * samples, no licensing obligations. Released under the project license.
 *
 * Run: node scripts/generate-sounds.js
 * Output: assets/sounds/<id>.wav (kept < 2s so they satisfy iOS's 30s limit and
 * Android channel-sound expectations).
 */
const fs = require('fs');
const path = require('path');

const SR = 44100;
const OUT = path.join(__dirname, '..', 'assets', 'sounds');

/** note name helpers */
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/**
 * A "voice" = one tone event.
 * { f: frequency, t: start seconds, d: duration, a: amplitude, attack, decay (exp time const),
 *   harm: [[ratio, amp], ...], vib: [rateHz, depth], sweep: endFreq }
 */
function render(voices, totalSec) {
  const n = Math.ceil(totalSec * SR);
  const buf = new Float64Array(n);
  for (const v of voices) {
    const start = Math.floor(v.t * SR);
    const len = Math.floor(v.d * SR);
    const harm = v.harm || [[1, 1]];
    const attack = v.attack ?? 0.005;
    const decay = v.decay ?? v.d / 4;
    let phase = harm.map(() => 0);
    for (let i = 0; i < len && start + i < n; i++) {
      const time = i / SR;
      let env = time < attack ? time / attack : Math.exp(-(time - attack) / decay);
      // release fade to avoid clicks
      const rel = Math.min(1, (len - i) / (SR * 0.01));
      env *= rel;
      let f = v.f;
      if (v.sweep) f = v.f + (v.sweep - v.f) * (i / len);
      if (v.vib) f *= 1 + v.vib[1] * Math.sin(2 * Math.PI * v.vib[0] * time);
      let s = 0;
      harm.forEach(([ratio, amp], k) => {
        phase[k] += (2 * Math.PI * f * ratio) / SR;
        s += amp * Math.sin(phase[k]);
      });
      buf[start + i] += (v.a ?? 0.5) * env * s;
    }
  }
  // simple feedback echo if requested at buffer level handled by caller
  return buf;
}

function echo(buf, delaySec, feedback, mix) {
  const d = Math.floor(delaySec * SR);
  const out = Float64Array.from(buf);
  for (let i = d; i < out.length; i++) out[i] += out[i - d] * feedback * mix;
  return out;
}

function normalize(buf, peak = 0.85) {
  let m = 0;
  for (const x of buf) m = Math.max(m, Math.abs(x));
  if (m === 0) return buf;
  return buf.map((x) => (x / m) * peak);
}

function toWav(buf) {
  const data = Buffer.alloc(buf.length * 2);
  buf.forEach((x, i) => data.writeInt16LE(Math.max(-1, Math.min(1, x)) * 32767 | 0, i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const bell = [[1, 1], [2.01, 0.45], [3.02, 0.2], [4.17, 0.12]];
const glass = [[1, 1], [2.76, 0.4], [5.4, 0.15]];
const warm = [[1, 1], [2, 0.3], [3, 0.12]];
const piano = [[1, 1], [2, 0.5], [3, 0.25], [4, 0.12], [5, 0.06]];

const SOUNDS = {
  soft_bell: () => render([{ f: hz(76), t: 0, d: 1.6, a: 0.6, decay: 0.45, harm: bell }], 1.7),
  crystal: () => render([
    { f: hz(88), t: 0, d: 0.9, a: 0.5, decay: 0.25, harm: glass },
    { f: hz(93), t: 0.12, d: 1.0, a: 0.45, decay: 0.3, harm: glass },
  ], 1.2),
  gentle_chime: () => render([
    { f: hz(72), t: 0, d: 1.2, decay: 0.4, harm: bell },
    { f: hz(76), t: 0.18, d: 1.2, decay: 0.4, harm: bell },
    { f: hz(79), t: 0.36, d: 1.3, decay: 0.45, harm: bell },
  ], 1.7),
  digital_pulse: () => render([0, 0.14, 0.28].map((t) => ({ f: 1320, t, d: 0.09, a: 0.5, decay: 0.05, harm: [[1, 1], [3, 0.2]] })), 0.5),
  minimal_ping: () => render([{ f: hz(84), t: 0, d: 0.5, a: 0.6, decay: 0.12 }], 0.55),
  warm_tone: () => render([
    { f: hz(60), t: 0, d: 1.2, a: 0.5, attack: 0.08, decay: 0.5, harm: warm },
    { f: hz(64), t: 0, d: 1.2, a: 0.35, attack: 0.08, decay: 0.5, harm: warm },
  ], 1.3),
  double_tap: () => render([
    { f: hz(81), t: 0, d: 0.18, a: 0.6, decay: 0.05, harm: warm },
    { f: hz(81), t: 0.16, d: 0.25, a: 0.6, decay: 0.06, harm: warm },
  ], 0.5),
  glass: () => render([{ f: hz(91), t: 0, d: 1.4, a: 0.55, decay: 0.5, harm: glass, vib: [5, 0.002] }], 1.5),
  ambient: () => echo(render([
    { f: hz(67), t: 0, d: 1.6, a: 0.4, attack: 0.3, decay: 0.8, harm: warm },
    { f: hz(74), t: 0.2, d: 1.4, a: 0.3, attack: 0.3, decay: 0.7, harm: warm },
  ], 1.9), 0.21, 0.5, 0.6),
  classic_alert: () => render([0, 0.25].flatMap((t) => [
    { f: hz(79), t, d: 0.12, a: 0.5, decay: 0.1, harm: [[1, 1], [2, 0.3]] },
    { f: hz(74), t: t + 0.12, d: 0.12, a: 0.5, decay: 0.1, harm: [[1, 1], [2, 0.3]] },
  ]), 0.6),
  soft_piano: () => render([
    { f: hz(67), t: 0, d: 1.2, a: 0.45, decay: 0.35, harm: piano },
    { f: hz(71), t: 0.15, d: 1.2, a: 0.4, decay: 0.35, harm: piano },
    { f: hz(74), t: 0.3, d: 1.3, a: 0.4, decay: 0.4, harm: piano },
  ], 1.7),
  calm: () => render([{ f: hz(65), t: 0, d: 1.8, a: 0.5, attack: 0.4, decay: 0.7, harm: warm, vib: [4, 0.003] }], 1.9),
  echo: () => echo(render([{ f: hz(79), t: 0, d: 0.3, a: 0.6, decay: 0.08, harm: bell }], 1.4), 0.18, 0.55, 0.9),
  drop: () => render([{ f: 1400, sweep: 500, t: 0, d: 0.22, a: 0.6, decay: 0.08 }], 0.3),
  ripple: () => render([0, 0.07, 0.14, 0.21].map((t, i) => ({ f: hz(84 - i * 3), t, d: 0.3, a: 0.4, decay: 0.08, harm: glass })), 0.6),
  focus: () => render([
    { f: hz(69), t: 0, d: 0.9, a: 0.5, decay: 0.3, harm: bell },
    { f: hz(76), t: 0.22, d: 1.0, a: 0.5, decay: 0.35, harm: bell },
  ], 1.3),
  reminder: () => render([0, 0.2, 0.4].map((t, i) => ({ f: hz([72, 76, 72][i]), t, d: 0.35, a: 0.5, decay: 0.12, harm: warm })), 0.8),
  bright: () => render([
    { f: hz(84), t: 0, d: 0.4, a: 0.45, decay: 0.12, harm: glass },
    { f: hz(88), t: 0.09, d: 0.4, a: 0.45, decay: 0.12, harm: glass },
    { f: hz(91), t: 0.18, d: 0.6, a: 0.5, decay: 0.2, harm: glass },
  ], 0.85),
  deep: () => render([{ f: hz(48), t: 0, d: 1.3, a: 0.7, attack: 0.02, decay: 0.45, harm: [[1, 1], [2, 0.5], [3, 0.3], [4, 0.15]] }], 1.4),
  urgent: () => render([0, 0.15, 0.3, 0.45, 0.6].map((t, i) => ({ f: i % 2 ? hz(86) : hz(81), t, d: 0.12, a: 0.55, decay: 0.2, harm: [[1, 1], [3, 0.25]] })), 0.8),
};

fs.mkdirSync(OUT, { recursive: true });
for (const [id, fn] of Object.entries(SOUNDS)) {
  const wav = toWav(normalize(fn()));
  fs.writeFileSync(path.join(OUT, `${id}.wav`), wav);
  console.log(`${id}.wav ${(wav.length / 1024).toFixed(0)} KB`);
}
console.log(`Generated ${Object.keys(SOUNDS).length} sounds in ${OUT}`);
