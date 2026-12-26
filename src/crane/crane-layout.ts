import type { Quat } from '../pile/sim.js';
import { CraneSim } from './crane-sim.js';
import { CHUTE } from './machine.js';
import { PRIZE_SPECIES, PRIZES, ROSTER } from './prizes.js';

const SETTLE_STEPS = 420;

export function createCraneSim(): CraneSim {
  const sim = new CraneSim(
    ROSTER.map((k) => PRIZE_SPECIES[k]),
    ROSTER.map((k) => PRIZES[k].scale),
  );
  sim.resetArm();
  return sim;
}

/** 景品をばらっと落として、落ち着くまで計算する。同じ番号なら同じ並びになる。 */
export function* createCraneLayout(seed: number): Generator<void, CraneSim> {
  const random = mulberry(seed * 7919 + 13);
  const sim = createCraneSim();
  sim.inset = 0.05;
  const spots = slots(random);
  // どの種類がどこに来るかは毎回変える。
  const order = shuffle(ROSTER.map((_, i) => i), random);
  order.forEach((i, k) => {
    const [x, z] = spots[k % spots.length];
    const layer = Math.floor(k / spots.length);
    sim.place(i, x, 0.12 + layer * 0.24, z, pose(random));
  });
  for (let n = 0; n < SETTLE_STEPS; n += 1) {
    sim.step();
    if (n % 6 === 5) yield;
    if (n > 120 && sim.awakeCount === 0) break;
  }
  for (let i = 0; i < sim.count; i += 1) {
    // 景品口に落ちた物や、はみ出して栓になる物は、奥に置き直す。
    if (sim.p[i * 6 + 1] < 0 || sim.overChute(i)) sim.place(i, 0.1 + random() * 0.2, 0.42, -0.2 + random() * 0.2, pose(random));
  }
  for (let n = 0; n < 240 && sim.awakeCount > 0; n += 1) {
    sim.step();
    if (n % 6 === 5) yield;
  }
  sim.inset = 0;
  return sim;
}

/** アームが届く範囲に、だいたい等間隔で並べる。 */
function slots(random: () => number): [number, number][] {
  const list: [number, number][] = [];
  for (const x of [-0.27, -0.06, 0.14, 0.33]) {
    for (const z of [-0.36, -0.14, 0.07, 0.27]) {
      if (x < CHUTE.x + 0.1 && z > CHUTE.z - 0.1) continue;
      list.push([x + (random() - 0.5) * 0.06, z + (random() - 0.5) * 0.06]);
    }
  }
  return shuffle(list, random);
}

/** たいてい座るか、あおむけ。顔が見えるように、手前を向きやすくする。 */
function pose(random: () => number): Quat {
  const yaw = (random() - 0.5) * 2.4;
  const tilt = random() < 0.55 ? (random() - 0.5) * 0.5 : -0.9 - random() * 0.6;
  const cy = Math.cos(yaw / 2);
  const sy = Math.sin(yaw / 2);
  const cx = Math.cos(tilt / 2);
  const sx = Math.sin(tilt / 2);
  return [cy * sx, sy * cx, -sy * sx, cy * cx];
}

function shuffle<T>(list: T[], random: () => number): T[] {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
