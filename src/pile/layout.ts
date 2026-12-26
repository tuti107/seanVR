import { groundHeight } from './room.js';
import { PileSim, type Quat } from './sim.js';
import { SEAN_SPECIES, SPECIES } from './species.js';

/** ショーンぬいぐるみの見え方の条件(見本の形で計算した、見えている割合)。 */
const VISIBLE_MIN = 0.08;
const VISIBLE_MAX = 0.38;
/** 立つ・いす・床に座る、の目の高さ */
const EYES: readonly number[] = [1.6, 1.3, 1.0];
/** 隠す範囲。正面から左右それぞれ 80 度まで。 */
const HIDE_ANGLE = (80 * Math.PI) / 180;
const HIDE_NEAR = 0.85;
const HIDE_FAR = 1.85;

export interface Layout {
  seed: number;
  sim: PileSim;
  sean: number;
  /** 目の高さごとの見えている割合 */
  visible: number[];
  tries: number;
}

export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** どの山でも同じ顔ぶれ。並び順は固定なので、表示側の番号と一致する。 */
export function createRoster(): { species: number[]; scales: number[]; sean: number } {
  const random = createRandom(1225);
  const species: number[] = [];
  const scales: number[] = [];
  SPECIES.forEach((s, k) => {
    for (let i = 0; i < s.count; i += 1) {
      species.push(k);
      scales.push(s.scale[0] + (s.scale[1] - s.scale[0]) * random());
    }
  });
  return { species, scales, sean: species.indexOf(SEAN_SPECIES) };
}

/**
 * 配置を作る。少しずつ進むので、遊んでいる間に次の配置を用意できる。
 *
 * まず全員で山を作り、ちょうどよく隠れている 1 体を選んで、ショーン
 * ぬいぐるみと入れ替える。入れ替えて落ち着いた後に、見え方をもう一度
 * 確かめるので、「完全に埋まって手がかりがない」配置にはならない。
 */
export function* createLayout(seed: number, withSean = true): Generator<void, Layout> {
  const roster = createRoster();
  const { sean } = roster;
  let best: { sim: PileSim; visible: number[] } | undefined;
  let bestError = Infinity;
  let tries = 0;
  for (let round = 0; round < 3; round += 1) {
    const random = createRandom(seed * 7919 + round * 104729);
    const sim = new PileSim(roster.species, roster.scales);
    sim.clearing = true;
    yield* drop(sim, random);
    if (!withSean) {
      sim.hidden[sean] = 1;
      return { seed, sim, sean, visible: [], tries: 0 };
    }
    const errors = new Map<number, number>();
    for (let i = 0; i < sim.count; i += 1) {
      // 同じ大きさの体(座った形)なら、入れ替えても山がほとんど崩れない。
      if (sim.info(i).a === SPECIES[SEAN_SPECIES].a) errors.set(i, shareError(sim, i, shares(sim, i)));
      yield;
    }
    const candidates = [...errors.keys()];
    shuffle(candidates, random);
    candidates.sort((i, j) => errors.get(i)! - errors.get(j)!);
    for (const i of candidates.slice(0, 8)) {
      tries += 1;
      if (i !== sean) swap(sim, i, sean);
      yield* settle(sim, 90);
      const visible = shares(sim, sean);
      const error = shareError(sim, sean, visible);
      if (error === 0) return { seed, sim, sean, visible, tries };
      if (error < bestError) {
        const copy = new PileSim(roster.species, roster.scales);
        copy.copyFrom(sim);
        best = { sim: copy, visible };
        bestError = error;
      }
      yield;
    }
  }
  if (!best) throw new Error(`No layout for seed ${seed}`);
  // 条件に少し届かなくても、いちばん近い山を使う。
  return { seed, sim: best.sim, sean, visible: best.visible, tries };
}

/** 2 体の場所と姿勢を入れ替える。 */
function swap(sim: PileSim, i: number, j: number): void {
  const a = { x: 0, y: 0, z: 0 };
  const b = { x: 0, y: 0, z: 0 };
  sim.origin(i, a);
  sim.origin(j, b);
  const qa = Array.from(sim.q.subarray(i * 4, i * 4 + 4)) as Quat;
  const qb = Array.from(sim.q.subarray(j * 4, j * 4 + 4)) as Quat;
  sim.place(i, b.x, b.y, b.z, qb);
  sim.place(j, a.x, a.y, a.z, qa);
  sim.wakeNeighbours(i, 0.01);
  sim.wakeNeighbours(j, 0.01);
}

function shuffle(list: number[], random: () => number): void {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}

const shares = (sim: PileSim, i: number): number[] => EYES.map((y) => visibleShare(sim, i, y));

/** 0 なら条件どおり。大きいほど外れている。 */
export function layoutError({ sim, sean, visible }: Layout): number {
  return shareError(sim, sean, visible);
}

function shareError(sim: PileSim, target: number, visible: number[]): number {
  const o = target * 6;
  const x = (sim.p[o] + sim.p[o + 3]) / 2;
  const z = (sim.p[o + 2] + sim.p[o + 5]) / 2;
  const r = Math.hypot(x, z);
  const angle = Math.abs(Math.atan2(x, -z));
  let error = 0;
  // まったく見えないのがいちばん困るので、重く数える。
  for (const v of visible) error += Math.max(0, VISIBLE_MIN - v) * 20 + Math.max(0, v - VISIBLE_MAX);
  error += Math.max(0, HIDE_NEAR - 0.15 - r) + Math.max(0, r - HIDE_FAR - 0.1) * 5;
  error += Math.max(0, angle - HIDE_ANGLE - 0.1) * 5;
  return error;
}

function* drop(sim: PileSim, random: () => number): Generator<void> {
  const order = Array.from({ length: sim.count }, (_, i) => i);
  sim.hidden.fill(1);
  shuffle(order, random);
  const scatter = (i: number, lift: number) => {
    let x = 0;
    let z = 0;
    for (let t = 0; t < 40; t += 1) {
      const a = (random() * 2 - 1) * 1.85;
      const d = Math.sqrt(0.85 ** 2 + random() * (2.0 ** 2 - 0.85 ** 2));
      x = Math.sin(a) * d;
      z = -Math.cos(a) * d;
      // 正面の手前はコタツなので、減らす。
      if (Math.abs(x) < 2.35 && (Math.abs(a) > 0.45 || random() > 0.72)) break;
    }
    sim.hidden[i] = 0;
    sim.place(i, x, groundHeight(x, z) + lift, z, pose(x, z, random));
  };
  const half = Math.floor(order.length * 0.52);
  order.slice(0, half).forEach((i, k) => scatter(i, 0.2 + (k % 3) * 0.22));
  for (let k = 0; k < 90; k += 1) {
    sim.step();
    yield;
  }
  order.slice(half).forEach((i, k) => scatter(i, 0.65 + (k % 4) * 0.25));
  yield* settle(sim, 330);
}

function* settle(sim: PileSim, steps: number): Generator<void> {
  for (let k = 0; k < steps && sim.awakeCount > 0; k += 1) {
    sim.step();
    yield;
  }
  sim.v.fill(0);
  sim.state.fill(1);
}

/** だいたいこちらを向き、いろいろに傾いた姿勢 */
function pose(x: number, z: number, random: () => number): Quat {
  const yaw = Math.atan2(-x, -z) + (random() - 0.5) * 2.6;
  const tilt = random() ** 1.3 * 1.7;
  const around = random() * Math.PI * 2;
  const s = Math.sin(tilt / 2);
  const t: Quat = [Math.cos(around) * s, 0, Math.sin(around) * s, Math.cos(tilt / 2)];
  const y: Quat = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  return [
    t[3] * y[0] + t[0] * y[3] + t[1] * y[2] - t[2] * y[1],
    t[3] * y[1] - t[0] * y[2] + t[1] * y[3] + t[2] * y[0],
    t[3] * y[2] + t[0] * y[1] - t[1] * y[0] + t[2] * y[3],
    t[3] * y[3] - t[0] * y[0] - t[1] * y[1] - t[2] * y[2],
  ];
}

const POINTS = (() => {
  // 球面にほぼ均等に並ぶ点
  const list: [number, number, number][] = [];
  for (let i = 0; i < 60; i += 1) {
    const y = 1 - (2 * i + 1) / 60;
    const s = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    list.push([Math.cos(a) * s, y, Math.sin(a) * s]);
  }
  return list;
})();

/** 目から見て、隠れずに見えている表面の割合 */
export function visibleShare(sim: PileSim, target: number, eyeY: number): number {
  const { p, radius } = sim;
  let seen = 0;
  let total = 0;
  for (let e = target * 2; e < target * 2 + 2; e += 1) {
    const cx = p[e * 3];
    const cy = p[e * 3 + 1];
    const cz = p[e * 3 + 2];
    for (const n of POINTS) {
      const x = cx + n[0] * radius[e];
      const y = cy + n[1] * radius[e];
      const z = cz + n[2] * radius[e];
      // 目に向いた面だけを数える。
      if (-x * n[0] + (eyeY - y) * n[1] - z * n[2] <= 0) continue;
      total += 1;
      if (!blocked(sim, target, e, x, y, z, eyeY)) seen += 1;
    }
  }
  return total === 0 ? 0 : seen / total;
}

function blocked(sim: PileSim, target: number, own: number, x: number, y: number, z: number, eyeY: number): boolean {
  const { p, radius, hidden } = sim;
  let dx = -x;
  let dy = eyeY - y;
  let dz = -z;
  const far = Math.hypot(dx, dy, dz);
  dx /= far;
  dy /= far;
  dz /= far;
  for (let s = 0; s < sim.count * 2; s += 1) {
    if (hidden[s >> 1] || s === own) continue;
    const ox = p[s * 3] - x;
    const oy = p[s * 3 + 1] - y;
    const oz = p[s * 3 + 2] - z;
    const t = ox * dx + oy * dy + oz * dz;
    if (t <= 0 || t > far) continue;
    const r = radius[s] * ((s >> 1) === target ? 0.98 : 1);
    if (ox * ox + oy * oy + oz * oz - t * t < r * r) return true;
  }
  for (let t = 0.12; t < far - 0.3; t += 0.12) {
    const gx = x + dx * t;
    const gz = z + dz * t;
    if (y + dy * t < groundHeight(gx, gz)) return true;
  }
  return false;
}
