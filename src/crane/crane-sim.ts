import { PileSim, STEP } from '../pile/sim.js';
import {
  armPoint, CHUTE, FINGER, FORK, HALF, HOME, HUB_LOW, HUB_TOP, OPEN_ANGLE, REACH, type Side, widest,
} from './machine.js';

export const Arm = {
  /** 横のボタンを待っている */
  WaitX: 'wait-x',
  MoveX: 'move-x',
  /** 奥のボタンを待っている */
  WaitZ: 'wait-z',
  MoveZ: 'move-z',
  /** 降りる前に、上で爪を開く */
  Spread: 'spread',
  Down: 'down',
  Close: 'close',
  Up: 'up',
  Carry: 'carry',
  Open: 'open',
  /** 次のプレイまで動かない */
  Rest: 'rest',
} as const;
export type ArmPhase = (typeof Arm)[keyof typeof Arm];

const MOVE_SPEED = 0.2;
const CARRY_SPEED = 0.2;
const DOWN_SPEED = 0.26;
const UP_SPEED = 0.2;
const CLOSE_SPEED = 0.7;
/** ぬいぐるみに負けて戻る速さ */
const YIELD_SPEED = 0.9;
/** 何もつかまずに開く・閉じる速さ(rad/s) */
const SPREAD_SPEED = 1.1;
const RELEASE_SPEED = 1.5;
/** 爪がこれより深く食いこんだら、力負けして止まる。 */
const STALL = 0.004;
/** 左右の開きの差 1 rad ごとに足す力(食いこみの深さ m) */
const LAG_PULL = 0.05;
/** 上がりきった後にゆるむ角度 */
const LOOSE = 0.2;
const WAKE_GAP = 0.012;
const FINGER_FRICTION = 1.2;
/** 景品口のふちで、1 回の計算ごとに内側へ寄せる量(m) */
const EDGE_SLIDE = 0.00025;
const HUB_RADIUS = 0.05;
/** 指 1 本の線分。[x1,y1,z1, x2,y2,z2] */
const SEGMENTS = 10;

/**
 * 筐体の中の計算。アームの爪は力で押すだけで、つかめたかどうかは
 * 爪とぬいぐるみの当たり方で決まる。座標は筐体と一緒に回るので、
 * 筐体を回してもぬいぐるみには力がかからない。
 */
export class CraneSim extends PileSim {
  phase: ArmPhase = Arm.Rest;
  x: number = HOME.x;
  y = HUB_TOP;
  z: number = HOME.z;
  /** 左右の腕の開き */
  readonly angle: [number, number] = [0, 0];
  /** 押している間だけ動く */
  holdX = false;
  holdZ = false;
  /** 景品口に落ちたときの通知 */
  onPrize: (index: number) => void = () => {};
  onPhase: (phase: ArmPhase) => void = () => {};

  /** 景品を並べる間だけ、ガラスから少し離す */
  inset = 0;

  private speed = 0;
  private timer = 0;
  private blocked = 0;
  private readonly load: [number, number] = [0, 0];
  private pressing = 0;
  private readonly seg = new Float64Array(SEGMENTS * 6);
  private readonly before = new Float64Array(SEGMENTS * 6);
  private readonly point: [number, number] = [0, 0];

  get busy(): boolean {
    return this.phase !== Arm.Rest;
  }

  begin(): void {
    if (this.phase === Arm.Rest) this.enter(Arm.WaitX);
  }

  resetArm(): void {
    this.x = HOME.x;
    this.y = HUB_TOP;
    this.z = HOME.z;
    this.angle[0] = this.angle[1] = 0;
    this.phase = Arm.Rest;
    this.speed = 0;
    this.holdX = this.holdZ = false;
    this.writeSegments(this.seg);
  }

  private get letGo(): boolean {
    return this.phase === Arm.Open && this.timer > 0.8;
  }

  /** 景品口の壁より低い所に、体のどこかがはみ出している */
  overChute(i: number): boolean {
    const { p } = this;
    for (let o = i * 6; o < i * 6 + 6; o += 3) {
      if (p[o] < CHUTE.x && p[o + 2] > CHUTE.z && p[o + 1] < CHUTE.wall) return true;
    }
    return false;
  }

  /** 爪とぬいぐるみの動きを 1 回進める。 */
  advance(): void {
    this.before.set(this.seg);
    this.moveArm();
    this.writeSegments(this.seg);
    this.wakeTouched();
    this.load[0] = this.load[1] = 0;
    this.pressing = 0;
    this.step();
    for (let i = 0; i < this.count; i += 1) {
      if (!this.hidden[i] && this.p[i * 6 + 1] < CHUTE.bottom && this.p[i * 6 + 4] < CHUTE.bottom + 0.1) {
        this.hidden[i] = 1;
        this.onPrize(i);
      } else if (this.letGo && !this.hidden[i] && !this.isAwake(i) && this.overChute(i)) {
        // 景品口で止まっている物は、上から来た物に押されて落ちるようにする。
        this.wake(i);
      }
    }
  }

  private enter(phase: ArmPhase): void {
    this.phase = phase;
    this.timer = 0;
    this.speed = 0;
    this.blocked = 0;
    this.onPhase(phase);
  }

  private moveArm(): void {
    this.timer += STEP;
    switch (this.phase) {
      case Arm.WaitX:
        if (this.holdX) this.enter(Arm.MoveX);
        break;
      case Arm.MoveX:
        this.x = Math.min(REACH.x, this.x + this.ramp(this.holdX, MOVE_SPEED) * STEP);
        if ((!this.holdX && this.speed <= 0) || this.x >= REACH.x) this.enter(Arm.WaitZ);
        break;
      case Arm.WaitZ:
        if (this.holdZ) this.enter(Arm.MoveZ);
        break;
      case Arm.MoveZ:
        this.z = Math.max(REACH.z, this.z - this.ramp(this.holdZ, MOVE_SPEED) * STEP);
        if ((!this.holdZ && this.speed <= 0) || this.z <= REACH.z) this.enter(Arm.Spread);
        break;
      case Arm.Spread:
        if (this.timer < 0.2) break;
        this.spread(SPREAD_SPEED);
        if (this.timer > 0.95) this.enter(Arm.Down);
        break;
      case Arm.Down:
        this.y -= this.ramp(true, DOWN_SPEED) * STEP;
        // 爪や本体がぬいぐるみに当たって進めなくなったら、そこで止まる。
        this.blocked = this.pressing > 0.014 ? this.blocked + STEP : 0;
        if (this.y <= HUB_LOW || this.blocked > 0.1) {
          this.y = Math.max(HUB_LOW, this.y);
          this.enter(Arm.Close);
        }
        break;
      case Arm.Close:
        if (this.timer > 0.15) this.squeeze();
        if (this.timer > 1.25) this.enter(Arm.Up);
        break;
      case Arm.Up:
        this.squeeze();
        if (this.timer < 0.2) break;
        this.y = Math.min(HUB_TOP, this.y + this.ramp(true, UP_SPEED, 0.5) * STEP);
        if (this.y >= HUB_TOP) this.enter(Arm.Carry);
        break;
      case Arm.Carry: {
        this.squeeze();
        if (this.timer < 0.35) break;
        const dx = HOME.x - this.x;
        const dz = HOME.z - this.z;
        const left = Math.hypot(dx, dz);
        const go = this.ramp(left > (this.speed * this.speed) / (2 * 0.4), CARRY_SPEED, 0.4) * STEP;
        if (left <= Math.max(go, 0.0015)) {
          this.x = HOME.x;
          this.z = HOME.z;
          this.enter(Arm.Open);
        } else {
          const move = Math.max(go, 0.0002);
          this.x += (dx / left) * move;
          this.z += (dz / left) * move;
        }
        break;
      }
      case Arm.Open:
        if (this.timer < 0.45) break;
        if (this.timer < 1.45) this.spread(RELEASE_SPEED);
        // 落とし終えたら、爪を閉じて次を待つ。
        else for (let a = 0; a < 2; a += 1) this.angle[a] = Math.max(0, this.angle[a] - SPREAD_SPEED * STEP);
        if (this.timer > 2.05) this.enter(Arm.Rest);
        break;
    }
  }

  /** なめらかに速くなり、止まるときも少しだけすべる。 */
  private ramp(on: boolean, top: number, rate = 1.6): number {
    this.speed = on ? Math.min(top, this.speed + rate * STEP) : Math.max(0, this.speed - rate * STEP);
    return this.speed;
  }

  /** 左右の爪を、ガラスに当たらない所まで開く。 */
  private spread(speed: number): void {
    for (let a = 0; a < 2; a += 1) {
      this.angle[a] = Math.min(widest(a === 0 ? -1 : 1, this.x), this.angle[a] + speed * STEP);
    }
  }

  /** 左右の爪を閉じる。ぬいぐるみに負けたら、その分だけ戻る。 */
  private squeeze(): void {
    // 上がりきると、握る力が少しゆるむ。浅くつかんだ物は、ここで落ちる。
    const least = this.phase === Arm.Carry ? Math.min(LOOSE, this.timer * 0.4) : 0;
    for (let a = 0; a < 2; a += 1) {
      // 左右は同じ力で引かれる。遅れている側は、その分だけ強く閉じる。
      const lag = Math.max(0, this.angle[a] - this.angle[1 - a]);
      const over = this.load[a] - STALL - LAG_PULL * lag;
      const step = over > 0 ? Math.min(YIELD_SPEED, over * 120) : -CLOSE_SPEED;
      this.angle[a] = Math.max(least, Math.min(OPEN_ANGLE, this.angle[a] + step * STEP));
    }
  }

  // ---- 爪の形 ----

  private writeSegments(out: Float64Array): void {
    let k = 0;
    for (let a = 0; a < 2; a += 1) {
      const side = (a === 0 ? -1 : 1) as Side;
      // 根もとの太い腕 1 本と、先の 2 本ずつ
      k = this.segment(out, k, side, 0, a, 0);
      for (const z of [-FORK, FORK]) {
        k = this.segment(out, k, side, 1, a, z);
        k = this.segment(out, k, side, 2, a, z);
      }
    }
  }

  private segment(out: Float64Array, k: number, side: Side, index: number, a: number, z: number): number {
    for (let e = 0; e < 2; e += 1) {
      const p = armPoint(side, index + e, this.angle[a], this.point);
      out[k] = this.x + p[0];
      out[k + 1] = this.y + p[1];
      out[k + 2] = this.z + z;
      k += 3;
    }
    return k;
  }

  private wakeTouched(): void {
    if (this.phase === Arm.Rest || this.phase === Arm.WaitX || this.phase === Arm.WaitZ) return;
    const { p, radius } = this;
    for (let i = 0; i < this.count; i += 1) {
      if (this.hidden[i] || this.isAwake(i)) continue;
      for (let s = i * 2; s < i * 2 + 2; s += 1) {
        if (Math.abs(p[s * 3] - this.x) > 0.35 || Math.abs(p[s * 3 + 2] - this.z) > 0.25) continue;
        for (let k = 0; k < SEGMENTS; k += 1) {
          if (this.closest(k, s * 3) - radius[s] - FINGER < (this.phase === Arm.Open ? 0.04 : WAKE_GAP)) {
            this.wake(i);
            break;
          }
        }
      }
    }
  }

  private t = 0;
  private nx = 0;
  private ny = 0;
  private nz = 0;

  /** 指 k と点の距離。向きを nx, ny, nz に、指の上の位置を t に入れる。 */
  private closest(k: number, o: number): number {
    const { p, seg } = this;
    const j = k * 6;
    const ax = seg[j];
    const ay = seg[j + 1];
    const az = seg[j + 2];
    const dx = seg[j + 3] - ax;
    const dy = seg[j + 4] - ay;
    const dz = seg[j + 5] - az;
    const px = p[o] - ax;
    const py = p[o + 1] - ay;
    const pz = p[o + 2] - az;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
    const x = px - dx * t;
    const y = py - dy * t;
    const z = pz - dz * t;
    const d = Math.hypot(x, y, z) || 1e-6;
    this.t = t;
    this.nx = x / d;
    this.ny = y / d;
    this.nz = z / d;
    return d;
  }

  // ---- 当たり判定(PileSim の部屋の代わり) ----

  protected override solveRoom(): void {
    const { p, state, hidden, radius } = this;
    for (let i = 0; i < this.count; i += 1) {
      if (hidden[i] || state[i] !== 0) continue;
      for (let s = i * 2; s < i * 2 + 2; s += 1) {
        const o = s * 3;
        const r = radius[s];
        this.solveClaw(o, r);
        for (let c = 0; c < 3; c += 2) {
          const over = Math.abs(p[o + c]) + r - HALF + this.inset;
          if (over > 0) {
            const n = p[o + c] > 0 ? -1 : 1;
            this.pushOut(o, c === 0 ? n : 0, 0, c === 2 ? n : 0, over);
          }
        }
        // 景品口のまわりの低い壁
        this.solveWall(o, r, CHUTE.x, CHUTE.x, CHUTE.z, HALF);
        this.solveWall(o, r, -HALF, CHUTE.x, CHUTE.z, CHUTE.z);
        const inChute = p[o] < CHUTE.x && p[o + 2] > CHUTE.z;
        if (!inChute && p[o + 1] < r) this.pushOut(o, 0, 1, 0, Math.min(0.05, r - p[o + 1]));
      }
    }
  }

  private solveWall(o: number, r: number, x1: number, x2: number, z1: number, z2: number): void {
    const { p } = this;
    const x = p[o] - Math.max(x1, Math.min(x2, p[o]));
    const y = p[o + 1] - Math.min(CHUTE.wall, p[o + 1]);
    const z = p[o + 2] - Math.max(z1, Math.min(z2, p[o + 2]));
    const d = Math.hypot(x, y, z);
    const depth = r + CHUTE.thick - d;
    if (depth <= 0 || d < 1e-6) return;
    if (y / d > 0.5) {
      // ふちに乗ったら、景品口のほうへすべる。
      p[o] += (x / d) * depth - EDGE_SLIDE * (x1 === x2 ? 1 : 0);
      p[o + 1] += (y / d) * depth;
      p[o + 2] += (z / d) * depth + EDGE_SLIDE * (z1 === z2 ? 1 : 0);
    } else {
      this.pushOut(o, x / d, y / d, z / d, Math.min(depth, 0.03));
    }
  }

  private solveClaw(o: number, r: number): void {
    const { p, prev, seg, before } = this;
    if (Math.abs(p[o] - this.x) > 0.35 || Math.abs(p[o + 2] - this.z) > 0.25) return;
    // アームの本体の丸い底
    const hx = p[o] - this.x;
    const hy = p[o + 1] - (this.y + 0.02);
    const hz = p[o + 2] - this.z;
    const hd = Math.hypot(hx, hy, hz);
    const hub = r + HUB_RADIUS - hd;
    if (hub > 0 && hd > 1e-6) {
      this.pressing = Math.max(this.pressing, hub);
      this.pushOut(o, hx / hd, hy / hd, hz / hd, Math.min(hub, 0.02));
    }
    // 開ききった後は、爪に引っかからずに落ちる。
    if (this.letGo) return;
    for (let k = 0; k < SEGMENTS; k += 1) {
      const depth = r + FINGER - this.closest(k, o);
      if (depth <= 0) continue;
      const { nx, ny, nz, t } = this;
      const a = k < SEGMENTS / 2 ? 0 : 1;
      this.load[a] = Math.max(this.load[a], depth);
      if (ny < -0.45) this.pressing = Math.max(this.pressing, depth);
      p[o] += nx * depth;
      p[o + 1] += ny * depth;
      p[o + 2] += nz * depth;
      // 爪の動きに、摩擦でついていく。
      const j = k * 6;
      const mx = lerp(seg[j] - before[j], seg[j + 3] - before[j + 3], t);
      const my = lerp(seg[j + 1] - before[j + 1], seg[j + 4] - before[j + 4], t);
      const mz = lerp(seg[j + 2] - before[j + 2], seg[j + 5] - before[j + 5], t);
      let tx = p[o] - prev[o] - mx;
      let ty = p[o + 1] - prev[o + 1] - my;
      let tz = p[o + 2] - prev[o + 2] - mz;
      const along = tx * nx + ty * ny + tz * nz;
      tx -= along * nx;
      ty -= along * ny;
      tz -= along * nz;
      const slip = Math.hypot(tx, ty, tz);
      if (slip < 1e-9) continue;
      const f = Math.min(1, ((this.phase === Arm.Open ? 0 : FINGER_FRICTION) * depth) / slip);
      p[o] -= tx * f;
      p[o + 1] -= ty * f;
      p[o + 2] -= tz * f;
    }
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
