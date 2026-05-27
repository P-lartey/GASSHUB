/**
 * Optional: synthesize short WAV drips (not used by the app by default).
 * Bundled chat UI uses `assets/sounds/mixkit_message_pop_preview.mp3` instead — see `src/utils/chatSounds.js`.
 * Run: node scripts/generate-chat-ui-sounds.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_RATE = 44100;

function writeWav16Mono(filepath, samples) {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) >> 3;
  const byteRate = SAMPLE_RATE * blockAlign;
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  let o = 0;
  buf.write('RIFF', o);
  o += 4;
  buf.writeUInt32LE(36 + dataSize, o);
  o += 4;
  buf.write('WAVE', o);
  o += 4;
  buf.write('fmt ', o);
  o += 4;
  buf.writeUInt32LE(16, o);
  o += 4;
  buf.writeUInt16LE(1, o);
  o += 2;
  buf.writeUInt16LE(numChannels, o);
  o += 2;
  buf.writeUInt32LE(SAMPLE_RATE, o);
  o += 4;
  buf.writeUInt32LE(byteRate, o);
  o += 4;
  buf.writeUInt16LE(blockAlign, o);
  o += 2;
  buf.writeUInt16LE(bitsPerSample, o);
  o += 2;
  buf.write('data', o);
  o += 4;
  buf.writeUInt32LE(dataSize, o);
  o += 4;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32760), o);
    o += 2;
  }
  fs.mkdirSync(path.dirname(filepath), { recursive: true });
  fs.writeFileSync(filepath, buf);
}

function normalizePeak(samples, peak = 0.9) {
  let m = 0;
  for (const x of samples) m = Math.max(m, Math.abs(x));
  if (m < 1e-8) return samples;
  const g = peak / m;
  return samples.map((x) => x * g);
}

const TAU = 2 * Math.PI;

/** Phase for a linear down-chirp f(u)=fHi+(fLo-fHi)*u/dur over u in [0,dur]. */
function dripPhase(u, fHi, fLo, dur) {
  if (u <= 0) return 0;
  const clamped = Math.min(Math.max(u, 0), dur);
  const k = fLo - fHi;
  return TAU * (fHi * clamped + (k * clamped * clamped) / (2 * dur));
}

/** Deterministic “splash” grain (reproducible WAV). */
function grain(i) {
  const x = Math.sin(i * 12.9898 + 1.234) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * One water-drop hit: downward pitch glide + fast decay + tiny wet sparkle.
 */
function addDripToBuffer(out, t0Sec, durSec, fHi, fLo, overallGain) {
  const i0 = Math.floor(t0Sec * SAMPLE_RATE);
  const len = Math.floor(durSec * SAMPLE_RATE);
  for (let j = 0; j < len; j++) {
    const i = i0 + j;
    if (i < 0 || i >= out.length) continue;
    const t = j / SAMPLE_RATE;
    const attack = 1 - Math.exp(-t * 620);
    const decay = Math.exp(-t * (26 + 90 * (t / durSec))); // a bit “wetter” at start
    const env = attack * decay;
    const ph = dripPhase(t, fHi, fLo, durSec);
    const fNow = fHi + ((fLo - fHi) * t) / durSec;
    const body = Math.sin(ph);
    const sparkle = 0.22 * Math.sin(ph * 2 + 0.4);
    const wet = j < 14 ? grain(i + j) * Math.exp(-j * 0.38) * 0.11 : 0;
    const s = (body + sparkle + wet) * env * overallGain;
    out[i] += s;
  }
}

/** Short single drip — send. */
function buildSendSamples() {
  const durSec = 0.058;
  const n = Math.floor(SAMPLE_RATE * durSec);
  const out = new Array(n).fill(0);
  addDripToBuffer(out, 0, durSec, 3150, 880, 0.34);
  return out;
}

/** Two staggered drips — incoming (light “plip … plop”). */
function buildReceiveSamples() {
  const durSec = 0.22;
  const n = Math.floor(SAMPLE_RATE * durSec);
  const out = new Array(n).fill(0);
  addDripToBuffer(out, 0, 0.056, 3020, 900, 0.3);
  addDripToBuffer(out, 0.085, 0.068, 2380, 720, 0.27);
  return out;
}

const outDir = path.join(__dirname, '..', 'assets', 'sounds');
writeWav16Mono(path.join(outDir, 'chat_send.wav'), normalizePeak(buildSendSamples()));
writeWav16Mono(path.join(outDir, 'chat_receive.wav'), normalizePeak(buildReceiveSamples()));
console.log('Wrote chat_send.wav and chat_receive.wav →', outDir);
