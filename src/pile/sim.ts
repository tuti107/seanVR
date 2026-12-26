import { type Species, SPECIES } from './species.js';
import { groundHeight, ROOM, STATIC_BALLS, TREE, TV_STAND } from './room.js';

/**
 * ぬいぐるみの山の軽い物理計算。
 *
 * 1 体を「胴」と「頭」の 2 つの球でつなぎ、位置ベースの計算で動かす。
 * 乱数の種が同じなら必ず同じ山になるので、「必ず見つけられる配置」を
 * あらかじめ計算で確かめられる。動きが止まった物は休ませて計算を省く。
 */

export const STEP = 1 / 120;
const GRAVITY = -9.8;
const ITERATIONS = 4;
const FRICTION = 0.75;
const SLEEP_SPEED = 0.035;
const SLEEP_TIME = 0.35;
const WAKE_SPEED = 0.12;
const MAX_SPEED = 5;
const CELL = 0.3;
/** 空けておく場所 [x, z, 半径]: プレイヤーの足もと、見本の前 */
const CLEARINGS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0.42],
  [-0.02, -1.1, 0.27],
];

const AWAKE = 0;
const ASLEEP = 1;
const HELD = 2;

export type Quat = [number, number, number, number];

export class PileSim {
  readonly count: number;
  readonly species: Int16Array;
  readonly scale: Float32Array;
  /** 球の中心。1 体につき胴・頭の順に 2 つ。 */
  readonly p: Float64Array;
  readonly v: Float64Array;
  readonly radius: Float64Array;
  /** 姿勢 */
  readonly q: Float64Array;
  readonly state: Uint8Array;
  /** 山から外した(表示も計算もしない) */
  readonly hidden: Uint8Array;

  /** 配置を作る間だけ、足もとと見本の前を空ける */
  clearing = false;

  protected readonly prev: Float64Array;
  private readonly rest: Float64Array;
  private readonly still: Float64Array;
  private readonly pairs: Int32Array;
  private pairCount = 0;
  private readonly cells = new Map<number, number[]>();
  private readonly usedCells: number[][] = [];

  constructor(speciesList: readonly number[], scales: readonly number[]) {
    const n = speciesList.length;
    this.count = n;
    this.species = Int16Array.from(speciesList);
    this.scale = Float32Array.from(scales);
    this.p = new Float64Array(n * 6);
    this.v = new Float64Array(n * 6);
    this.prev = new Float64Array(n * 6);
    this.radius = new Float64Array(n * 2);
    this.q = new Float64Array(n * 4);
    this.state = new Uint8Array(n);
    this.hidden = new Uint8Array(n);
    this.rest = new Float64Array(n);
    this.still = new Float64Array(n);
    this.pairs = new Int32Array(n * 2 * 24 * 2);
    for (let i = 0; i < n; i += 1) {
      const s = this.info(i);
      const k = scales[i];
      this.radius[i * 2] = s.ra * k;
      this.radius[i * 2 + 1] = s.rb * k;
      this.rest[i] = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1], s.b[2] - s.a[2]) * k;
      this.q[i * 4 + 3] = 1;
    }
  }

  info(i: number): Species {
    return SPECIES[this.species[i]];
  }

  /** 中身をそのまま写す(計算済みの配置を遊ぶ山に入れるときに使う)。 */
  copyFrom(other: PileSim): void {
    this.p.set(other.p);
    this.v.fill(0);
    this.prev.set(other.p);
    this.q.set(other.q);
    this.hidden.set(other.hidden);
    this.state.fill(ASLEEP);
    this.still.fill(0);
  }

  /** ぬいぐるみの原点の位置と姿勢を決めて置く。 */
  place(i: number, x: number, y: number, z: number, q: Quat): void {
    const s = this.info(i);
    const k = this.scale[i];
    this.q.set(q, i * 4);
    for (let e = 0; e < 2; e += 1) {
      const local = e === 0 ? s.a : s.b;
      const w = rotate(q, local[0] * k, local[1] * k, local[2] * k);
      const o = (i * 2 + e) * 3;
      this.p[o] = this.prev[o] = x + w[0];
      this.p[o + 1] = this.prev[o + 1] = y + w[1];
      this.p[o + 2] = this.prev[o + 2] = z + w[2];
      this.v[o] = this.v[o + 1] = this.v[o + 2] = 0;
    }
    this.state[i] = AWAKE;
    this.still[i] = 0;
  }

  /** 原点の位置(見た目を合わせる場所) */
  origin(i: number, out: { x: number; y: number; z: number }): void {
    const s = this.info(i);
    const k = this.scale[i];
    const j = i * 4;
    const w = rotateInto(this.q, j, s.a[0] * k, s.a[1] * k, s.a[2] * k);
    const o = i * 6;
    out.x = this.p[o] - w[0];
    out.y = this.p[o + 1] - w[1];
    out.z = this.p[o + 2] - w[2];
  }

  isAwake(i: number): boolean {
    return this.state[i] !== ASLEEP;
  }

  isHeld(i: number): boolean {
    return this.state[i] === HELD;
  }

  hold(i: number): void {
    if (this.state[i] === HELD) return;
    this.wakeNeighbours(i);
    this.state[i] = HELD;
  }

  /** 手に持った物の位置を決める。速度も覚えておき、放したときに使う。 */
  moveHeld(i: number, x: number, y: number, z: number, q: Quat, dt: number): void {
    const s = this.info(i);
    const k = this.scale[i];
    this.q.set(q, i * 4);
    for (let e = 0; e < 2; e += 1) {
      const local = e === 0 ? s.a : s.b;
      const w = rotate(q, local[0] * k, local[1] * k, local[2] * k);
      const o = (i * 2 + e) * 3;
      const next = [x + w[0], y + w[1], z + w[2]];
      for (let c = 0; c < 3; c += 1) {
        const speed = (next[c] - this.p[o + c]) / Math.max(dt, 1e-3);
        this.v[o + c] += (speed - this.v[o + c]) * 0.35;
        this.p[o + c] = next[c];
        this.prev[o + c] = next[c];
      }
    }
  }

  release(i: number): void {
    if (this.state[i] !== HELD) return;
    this.state[i] = AWAKE;
    this.still[i] = 0;
    for (let e = 0; e < 2; e += 1) this.limitSpeed((i * 2 + e) * 3, 3.5);
  }

  wake(i: number): void {
    if (this.state[i] === ASLEEP) this.state[i] = AWAKE;
    this.still[i] = 0;
  }

  /** 触れている物を起こす。支えを失った物が落ちるようになる。 */
  wakeNeighbours(i: number, margin = 0.035): void {
    for (let j = 0; j < this.count; j += 1) {
      if (j !== i && this.state[j] === ASLEEP && this.gap(i, j) < margin) this.wake(j);
    }
  }

  /** 2 体のすき間(m)。めり込んでいると負。 */
  gap(i: number, j: number): number {
    let best = Infinity;
    for (let a = i * 2; a < i * 2 + 2; a += 1) {
      for (let b = j * 2; b < j * 2 + 2; b += 1) {
        const d = Math.hypot(
          this.p[a * 3] - this.p[b * 3],
          this.p[a * 3 + 1] - this.p[b * 3 + 1],
          this.p[a * 3 + 2] - this.p[b * 3 + 2],
        );
        best = Math.min(best, d - this.radius[a] - this.radius[b]);
      }
    }
    return best;
  }

  /** 点から表面までの距離 */
  distanceTo(i: number, x: number, y: number, z: number): number {
    let best = Infinity;
    for (let a = i * 2; a < i * 2 + 2; a += 1) {
      const d = Math.hypot(this.p[a * 3] - x, this.p[a * 3 + 1] - y, this.p[a * 3 + 2] - z);
      best = Math.min(best, d - this.radius[a]);
    }
    return best;
  }

  /** 全員をぴょんと跳ねさせる。 */
  hop(speed: (i: number) => number): void {
    for (let i = 0; i < this.count; i += 1) {
      if (this.hidden[i] || this.state[i] === HELD) continue;
      this.wake(i);
      const s = speed(i);
      this.v[i * 6 + 1] += s;
      this.v[i * 6 + 4] += s * 1.05;
    }
  }

  get awakeCount(): number {
    let n = 0;
    for (let i = 0; i < this.count; i += 1) if (!this.hidden[i] && this.state[i] === AWAKE) n += 1;
    return n;
  }

  step(): void {
    const { p, v, prev, state, hidden, count } = this;
    const dt = STEP;
    let active = false;
    for (let i = 0; i < count; i += 1) {
      if (hidden[i] || state[i] !== AWAKE) continue;
      active = true;
      for (let o = i * 6; o < i * 6 + 6; o += 3) {
        v[o + 1] += GRAVITY * dt;
        this.limitSpeed(o, MAX_SPEED);
        for (let c = 0; c < 3; c += 1) {
          prev[o + c] = p[o + c];
          p[o + c] += v[o + c] * dt;
        }
      }
    }
    if (!active) return;
    this.findPairs();
    for (let k = 0; k < ITERATIONS; k += 1) {
      this.solvePairs();
      this.solveLinks();
      this.solveRoom();
    }
    for (let i = 0; i < count; i += 1) {
      if (hidden[i] || state[i] !== AWAKE) continue;
      let speed = 0;
      for (let o = i * 6; o < i * 6 + 6; o += 1) {
        v[o] = ((p[o] - prev[o]) / dt) * 0.992;
        speed = Math.max(speed, Math.abs(v[o]));
      }
      this.turn(i);
      if (speed < SLEEP_SPEED) {
        this.still[i] += dt;
        if (this.still[i] > SLEEP_TIME) {
          state[i] = ASLEEP;
          v.fill(0, i * 6, i * 6 + 6);
        }
      } else {
        this.still[i] = Math.max(0, this.still[i] - dt * 0.5);
      }
    }
  }

  private limitSpeed(o: number, limit: number): void {
    const { v } = this;
    const speed = Math.hypot(v[o], v[o + 1], v[o + 2]);
    if (speed > limit) {
      const k = limit / speed;
      v[o] *= k;
      v[o + 1] *= k;
      v[o + 2] *= k;
    }
  }

  private findPairs(): void {
    const { p, radius, state, hidden, cells, usedCells } = this;
    for (const list of usedCells) list.length = 0;
    usedCells.length = 0;
    this.pairCount = 0;
    const limit = this.pairs.length / 2;
    const spheres = this.count * 2;
    for (let a = 0; a < spheres; a += 1) {
      const ia = a >> 1;
      if (hidden[ia]) continue;
      const cx = Math.floor(p[a * 3] / CELL);
      const cy = Math.floor(p[a * 3 + 1] / CELL);
      const cz = Math.floor(p[a * 3 + 2] / CELL);
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dz = -1; dz <= 1; dz += 1) {
            const list = cells.get(key(cx + dx, cy + dy, cz + dz));
            if (!list) continue;
            for (const b of list) {
              const ib = b >> 1;
              if (ib === ia || (state[ia] !== AWAKE && state[ib] !== AWAKE)) continue;
              const reach = radius[a] + radius[b] + 0.02;
              const x = p[a * 3] - p[b * 3];
              const y = p[a * 3 + 1] - p[b * 3 + 1];
              const z = p[a * 3 + 2] - p[b * 3 + 2];
              if (x * x + y * y + z * z > reach * reach || this.pairCount >= limit) continue;
              this.pairs[this.pairCount * 2] = a;
              this.pairs[this.pairCount * 2 + 1] = b;
              this.pairCount += 1;
              // 動いている物がぶつかったら、休んでいる物も起きる。
              if (state[ia] === ASLEEP && this.fast(ib)) this.wake(ia);
              else if (state[ib] === ASLEEP && this.fast(ia)) this.wake(ib);
            }
          }
        }
      }
      const home = key(cx, cy, cz);
      let list = cells.get(home);
      if (!list) {
        list = [];
        cells.set(home, list);
      }
      if (list.length === 0) usedCells.push(list);
      list.push(a);
    }
  }

  private fast(i: number): boolean {
    const o = i * 6;
    const { v } = this;
    return (
      Math.hypot(v[o], v[o + 1], v[o + 2]) > WAKE_SPEED ||
      Math.hypot(v[o + 3], v[o + 4], v[o + 5]) > WAKE_SPEED
    );
  }

  private solvePairs(): void {
    const { p, prev, radius, state, pairs } = this;
    for (let k = 0; k < this.pairCount; k += 1) {
      const a = pairs[k * 2];
      const b = pairs[k * 2 + 1];
      const wa = state[a >> 1] === AWAKE ? 1 / radius[a] ** 3 : 0;
      const wb = state[b >> 1] === AWAKE ? 1 / radius[b] ** 3 : 0;
      const w = wa + wb;
      if (w === 0) continue;
      const oa = a * 3;
      const ob = b * 3;
      let x = p[oa] - p[ob];
      let y = p[oa + 1] - p[ob + 1];
      let z = p[oa + 2] - p[ob + 2];
      const d = Math.hypot(x, y, z);
      const depth = radius[a] + radius[b] - d;
      if (depth <= 0) continue;
      if (d < 1e-6) {
        x = 0; y = 1; z = 0;
      } else {
        x /= d; y /= d; z /= d;
      }
      // 綿なので、少しへこんでから押し返す。
      const push = (depth * 0.55) / w;
      p[oa] += x * push * wa; p[oa + 1] += y * push * wa; p[oa + 2] += z * push * wa;
      p[ob] -= x * push * wb; p[ob + 1] -= y * push * wb; p[ob + 2] -= z * push * wb;
      // 摩擦: 面に沿ったずれを、押す力に応じて打ち消す。
      let tx = p[oa] - prev[oa] - (p[ob] - prev[ob]);
      let ty = p[oa + 1] - prev[oa + 1] - (p[ob + 1] - prev[ob + 1]);
      let tz = p[oa + 2] - prev[oa + 2] - (p[ob + 2] - prev[ob + 2]);
      const along = tx * x + ty * y + tz * z;
      tx -= along * x; ty -= along * y; tz -= along * z;
      const slip = Math.hypot(tx, ty, tz);
      if (slip < 1e-9) continue;
      const f = Math.min(1, (FRICTION * depth) / slip) / w;
      p[oa] -= tx * f * wa; p[oa + 1] -= ty * f * wa; p[oa + 2] -= tz * f * wa;
      p[ob] += tx * f * wb; p[ob + 1] += ty * f * wb; p[ob + 2] += tz * f * wb;
    }
  }

  private solveLinks(): void {
    const { p, state, hidden, radius, rest } = this;
    for (let i = 0; i < this.count; i += 1) {
      if (hidden[i] || state[i] !== AWAKE) continue;
      const a = i * 6;
      const b = a + 3;
      const x = p[b] - p[a];
      const y = p[b + 1] - p[a + 1];
      const z = p[b + 2] - p[a + 2];
      const d = Math.hypot(x, y, z) || 1e-6;
      const wa = 1 / radius[i * 2] ** 3;
      const wb = 1 / radius[i * 2 + 1] ** 3;
      const k = (d - rest[i]) / d / (wa + wb);
      p[a] += x * k * wa; p[a + 1] += y * k * wa; p[a + 2] += z * k * wa;
      p[b] -= x * k * wb; p[b + 1] -= y * k * wb; p[b + 2] -= z * k * wb;
    }
  }

  protected solveRoom(): void {
    const { p, state, hidden, radius } = this;
    for (let i = 0; i < this.count; i += 1) {
      if (hidden[i] || state[i] !== AWAKE) continue;
      for (let s = i * 2; s < i * 2 + 2; s += 1) {
        const o = s * 3;
        const r = radius[s];
        // 壁
        p[o] = Math.min(ROOM.halfX - r, Math.max(-ROOM.halfX + r, p[o]));
        p[o + 2] = Math.min(ROOM.front - r, Math.max(ROOM.back + r, p[o + 2]));
        if (this.clearing) {
          for (const [cx, cz, open] of CLEARINGS) {
            const x = p[o] - cx;
            const z = p[o + 2] - cz;
            const d = Math.hypot(x, z);
            const gap = open + r - d;
            if (gap > 0 && d > 1e-6) {
              p[o] += (x / d) * gap;
              p[o + 2] += (z / d) * gap;
            }
          }
        }
        // ツリー
        const tx = p[o] - TREE.x;
        const tz = p[o + 2] - TREE.z;
        const td = Math.hypot(tx, tz);
        const reach = TREE.radius * Math.max(0.15, 1 - p[o + 1] / 1.9) + r;
        if (td < reach && td > 1e-6) {
          p[o] = TREE.x + (tx / td) * reach;
          p[o + 2] = TREE.z + (tz / td) * reach;
        }
        this.standCollision(o, r);
        for (const ball of STATIC_BALLS) {
          const x = p[o] - ball[0];
          const y = p[o + 1] - ball[1];
          const z = p[o + 2] - ball[2];
          const d = Math.hypot(x, y, z);
          const depth = ball[3] + r - d;
          if (depth > 0 && d > 1e-6) this.pushOut(o, x / d, y / d, z / d, depth);
        }
        // 床・土台・コタツ
        const x = p[o];
        const z = p[o + 2];
        const h = groundHeight(x, z);
        if (p[o + 1] - r * 1.8 < h) {
          const e = 0.03;
          let nx = groundHeight(x - e, z) - groundHeight(x + e, z);
          let nz = groundHeight(x, z - e) - groundHeight(x, z + e);
          let ny = 2 * e;
          const l = Math.hypot(nx, ny, nz);
          nx /= l; ny /= l; nz /= l;
          const depth = r - (p[o + 1] - h) * ny;
          if (depth > 0) this.pushOut(o, nx, ny, nz, Math.min(depth, 0.05));
        }
        if (p[o + 1] < r * 0.8) p[o + 1] = r * 0.8;
      }
    }
  }

  private standCollision(o: number, r: number): void {
    const { p } = this;
    const qx = Math.max(-TV_STAND.halfX, Math.min(TV_STAND.halfX, p[o] - TV_STAND.x));
    const qz = Math.max(-TV_STAND.halfZ, Math.min(TV_STAND.halfZ, p[o + 2] - TV_STAND.z));
    const qy = Math.max(0, Math.min(TV_STAND.top, p[o + 1]));
    const x = p[o] - TV_STAND.x - qx;
    const y = p[o + 1] - qy;
    const z = p[o + 2] - TV_STAND.z - qz;
    const d = Math.hypot(x, y, z);
    if (d < 1e-6) {
      p[o + 2] += 0.03;
    } else if (d < r) {
      this.pushOut(o, x / d, y / d, z / d, r - d);
    }
  }

  protected pushOut(o: number, nx: number, ny: number, nz: number, depth: number): void {
    const { p, prev } = this;
    p[o] += nx * depth;
    p[o + 1] += ny * depth;
    p[o + 2] += nz * depth;
    let tx = p[o] - prev[o];
    let ty = p[o + 1] - prev[o + 1];
    let tz = p[o + 2] - prev[o + 2];
    const along = tx * nx + ty * ny + tz * nz;
    tx -= along * nx; ty -= along * ny; tz -= along * nz;
    const slip = Math.hypot(tx, ty, tz);
    if (slip < 1e-9) return;
    const f = Math.min(1, (1.1 * depth) / slip);
    p[o] -= tx * f;
    p[o + 1] -= ty * f;
    p[o + 2] -= tz * f;
  }

  /** 胴から頭への向きに合わせて、姿勢を最小限だけ回す。 */
  private turn(i: number): void {
    const s = this.info(i);
    const o = i * 6;
    const j = i * 4;
    const { p, q } = this;
    const lx = s.b[0] - s.a[0];
    const ly = s.b[1] - s.a[1];
    const lz = s.b[2] - s.a[2];
    const ll = Math.hypot(lx, ly, lz);
    const from = rotateInto(q, j, lx / ll, ly / ll, lz / ll);
    let x = p[o + 3] - p[o];
    let y = p[o + 4] - p[o + 1];
    let z = p[o + 5] - p[o + 2];
    const d = Math.hypot(x, y, z) || 1;
    x /= d; y /= d; z /= d;
    const dot = from[0] * x + from[1] * y + from[2] * z;
    if (dot > 0.999999 || dot < -0.9999) return;
    // from → 新しい向き の最小回転を左から掛ける。
    let rx = from[1] * z - from[2] * y;
    let ry = from[2] * x - from[0] * z;
    let rz = from[0] * y - from[1] * x;
    let rw = 1 + dot;
    const l = Math.hypot(rx, ry, rz, rw);
    rx /= l; ry /= l; rz /= l; rw /= l;
    const qx = q[j];
    const qy = q[j + 1];
    const qz = q[j + 2];
    const qw = q[j + 3];
    const nx = rw * qx + rx * qw + ry * qz - rz * qy;
    const ny = rw * qy - rx * qz + ry * qw + rz * qx;
    const nz = rw * qz + rx * qy - ry * qx + rz * qw;
    const nw = rw * qw - rx * qx - ry * qy - rz * qz;
    const n = Math.hypot(nx, ny, nz, nw);
    q[j] = nx / n;
    q[j + 1] = ny / n;
    q[j + 2] = nz / n;
    q[j + 3] = nw / n;
  }
}

function key(x: number, y: number, z: number): number {
  return (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
}

const rotated: [number, number, number] = [0, 0, 0];

/** 使い回す配列に書き込むので、次に呼ぶ前に使うこと。 */
function rotateInto(q: ArrayLike<number>, j: number, x: number, y: number, z: number): [number, number, number] {
  const qx = q[j];
  const qy = q[j + 1];
  const qz = q[j + 2];
  const qw = q[j + 3];
  const tx = 2 * (qy * z - qz * y);
  const ty = 2 * (qz * x - qx * z);
  const tz = 2 * (qx * y - qy * x);
  rotated[0] = x + qw * tx + qy * tz - qz * ty;
  rotated[1] = y + qw * ty + qz * tx - qx * tz;
  rotated[2] = z + qw * tz + qx * ty - qy * tx;
  return rotated;
}

export function rotate(q: ArrayLike<number>, x: number, y: number, z: number): [number, number, number] {
  return rotateInto(q, 0, x, y, z);
}
