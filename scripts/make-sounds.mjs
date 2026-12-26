// 効果音を計算で作る(素材の権利を気にしなくてよい)。使い方: node scripts/make-sounds.mjs
import { writeFileSync } from 'node:fs';

const RATE = 22050;
const note = (n) => 440 * 2 ** ((n - 69) / 12);

function render(seconds, voices) {
  const data = new Float32Array(Math.floor(seconds * RATE));
  for (const v of voices) {
    const start = Math.floor(v.at * RATE);
    const length = Math.floor(v.length * RATE);
    let phase = 0;
    let low = 0;
    for (let i = 0; i < length && start + i < data.length; i += 1) {
      const t = i / RATE;
      const u = i / length;
      const f = v.from + ((v.to ?? v.from) - v.from) * u;
      phase += (2 * Math.PI * f) / RATE;
      let s;
      if (v.kind === 'noise') {
        low += ((Math.random() * 2 - 1) - low) * (v.soft ?? 0.2);
        s = low * 2;
      } else if (v.kind === 'bell') {
        s = Math.sin(phase) + 0.4 * Math.sin(phase * 2.01) * Math.exp(-t * 9) + 0.2 * Math.sin(phase * 3.98) * Math.exp(-t * 16);
      } else {
        s = Math.sin(phase) + 0.18 * Math.sin(phase * 3);
      }
      const attack = Math.min(1, t / (v.attack ?? 0.005));
      const release = Math.min(1, (length - i) / (0.012 * RATE));
      data[start + i] += s * attack * release * Math.exp(-t * (v.decay ?? 6)) * (v.gain ?? 0.4);
    }
  }
  return data;
}

function save(name, data) {
  const bytes = Buffer.alloc(44 + data.length * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(36 + data.length * 2, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(RATE, 24);
  bytes.writeUInt32LE(RATE * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(data.length * 2, 40);
  data.forEach((s, i) => bytes.writeInt16LE(Math.round(Math.tanh(s) * 30000), 44 + i * 2));
  writeFileSync(new URL(`../public/audio/${name}.wav`, import.meta.url), bytes);
}

const bell = (at, n, length = 0.7, gain = 0.3, decay = 5) => ({ kind: 'bell', at, length, from: note(n), gain, decay });

// つかむ: ぽふっ
save('grab', render(0.16, [
  { at: 0, length: 0.13, from: 260, to: 520, gain: 0.35, decay: 18 },
  { kind: 'noise', at: 0, length: 0.12, from: 1, gain: 0.35, decay: 26 },
]));
// 放す: ぼふっ
save('drop', render(0.18, [
  { at: 0, length: 0.15, from: 230, to: 120, gain: 0.3, decay: 20 },
  { kind: 'noise', at: 0, length: 0.16, from: 1, soft: 0.1, gain: 0.45, decay: 22 },
]));
// 開始
save('start', render(0.95, [bell(0, 72, 0.3), bell(0.14, 76, 0.3), bell(0.28, 79, 0.6, 0.34)]));
// 見つけた!
save('found', render(2.6, [
  ...[67, 72, 76, 79].map((n, i) => bell(i * 0.11, n, 0.5, 0.26)),
  ...[72, 76, 79, 84].map((n) => bell(0.5, n, 1.9, 0.2, 2.2)),
  ...[88, 91, 96, 100, 103].map((n, i) => bell(0.75 + i * 0.09, n, 0.9, 0.1, 5)),
]));
// 新記録
save('record', render(1.5, [84, 88, 91, 96, 91, 96].map((n, i) => bell(i * 0.12, n, 0.8, 0.2, 5))));
// おしい
save('close', render(0.6, [bell(0, 76, 0.3, 0.24, 8), bell(0.16, 72, 0.4, 0.24, 8)]));
// ヒント
save('hint', render(1.1, [91, 98, 103].map((n, i) => bell(i * 0.13, n, 0.8, 0.16, 5))));

// ---- UFOキャッチャー ----
// ボタン: カチッ
save('press', render(0.09, [
  { at: 0, length: 0.05, from: 900, to: 700, gain: 0.22, decay: 60 },
  { kind: 'noise', at: 0, length: 0.03, from: 1, soft: 0.6, gain: 0.25, decay: 90 },
]));
// アームが開く・止まる: ガチャ
save('clunk', render(0.24, [
  { at: 0, length: 0.12, from: 190, to: 120, gain: 0.4, decay: 26 },
  { kind: 'noise', at: 0, length: 0.07, from: 1, soft: 0.45, gain: 0.35, decay: 45 },
  { at: 0.09, length: 0.12, from: 150, to: 95, gain: 0.35, decay: 28 },
  { kind: 'noise', at: 0.09, length: 0.07, from: 1, soft: 0.4, gain: 0.3, decay: 45 },
]));
// 景品が取れた
save('prize', render(1.7, [
  ...[72, 76, 79, 84, 88].map((n, i) => bell(i * 0.08, n, 0.6, 0.22)),
  ...[84, 88, 91].map((n) => bell(0.45, n, 1.2, 0.16, 3)),
]));

/** くり返しても切れ目が出ないように、長さにぴったり合う高さの音だけを重ねる。 */
function loop(seconds, tones, wobble) {
  const data = new Float32Array(Math.floor(seconds * RATE));
  for (let i = 0; i < data.length; i += 1) {
    const u = i / data.length;
    let s = 0;
    for (const [cycles, gain] of tones) s += Math.sin(2 * Math.PI * Math.round(cycles * seconds) * u) * gain;
    data[i] = s * (1 + 0.25 * Math.sin(2 * Math.PI * Math.round(wobble * seconds) * u));
  }
  return data;
}
// 横と奥に動く音
save('motor', loop(1, [[110, 0.2], [220, 0.12], [331, 0.07], [662, 0.03]], 14));
// 上がり下がりする音
save('winch', loop(1, [[164, 0.16], [328, 0.12], [494, 0.06], [988, 0.03]], 22));
