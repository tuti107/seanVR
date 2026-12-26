import {
  Color,
  createSystem,
  type Entity,
  Hovered,
  InputComponent,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  Quaternion,
  RayInteractable,
  Vector2,
  Vector3,
  VisibilityState,
} from '@iwsdk/core';
import { Plush } from './game-components.js';
import { pulse } from './haptics.js';
import { createLayout, createRoster, type Layout } from './pile/layout.js';
import { PileSim, type Quat, STEP } from './pile/sim.js';
import { SEAN_SPECIES, SPECIES } from './pile/species.js';
import { plushGeometry, plushMaterial } from './scene-assets/plush.scene-asset.js';

type Hand = 'left' | 'right';
const HANDS: readonly Hand[] = ['left', 'right'];

/** 手がこの距離(m)まで近づいたら、直接つかむ。 */
const NEAR_REACH = 0.07;
/** 遠くからつかんだ物が来る場所。手の先の距離(m)。 */
const HOLD_AHEAD = 0.3;
/** 遠くの物が手に届くまでの時間(秒) */
const PULL_TIME = 0.32;
const SCREEN_HOLD = 0.8;
/** 次の配置づくりに 1 フレームで使う時間(ミリ秒) */
const PLAN_BUDGET = 2;

interface Hold {
  index: number;
  button: InputComponent | 'pinch' | 'screen';
  /** 手から見た位置と向き */
  position: Vector3;
  quaternion: Quaternion;
  fromPosition: Vector3;
  fromQuaternion: Quaternion;
  time: number;
  pull: number;
}

export interface GrabEvent {
  index: number;
  hand: Hand | 'screen';
  /** 手元に来たときの場所。次の通知で上書きされる。 */
  restsAt: Vector3;
}

/** 山の動き・つかむ操作・まとめ描きを受け持つ。 */
export class PileSystem extends createSystem({
  hovered: { required: [Plush, Hovered] },
}) {
  sim!: PileSim;
  sean = 0;
  /** ぬいぐるみをつかんだ・放したときの通知 */
  onGrab: (event: GrabEvent) => void = () => {};
  onRelease: () => void = () => {};

  private active = true;
  private readonly entities: Entity[] = [];
  private readonly proxies: Mesh[] = [];
  private readonly indexOf = new WeakMap<Object3D, number>();
  private readonly meshes: InstancedMesh[] = [];
  private slot!: Int16Array;
  private pop!: Float32Array;
  private popDelay!: Float32Array;
  private light!: Float32Array;
  private lightTarget!: Float32Array;
  private lightCursor = 0;
  private popping = false;
  private dirtyMeshes = new Set<InstancedMesh>();
  private readonly holds: Record<Hand | 'screen', Hold | null> = { left: null, right: null, screen: null };
  private accumulator = 0;
  private shadowTimer = 0;
  private planning: Generator<void, Layout> | null = null;
  private planned: Layout | null = null;

  private readonly matrix = new Matrix4();
  private readonly scaleVector = new Vector3();
  private readonly origin = new Vector3();
  private readonly color = new Color();
  private readonly gripPosition = new Vector3();
  private readonly gripQuaternion = new Quaternion();
  private readonly rayPosition = new Vector3();
  private readonly rayQuaternion = new Quaternion();
  private readonly headPosition = new Vector3();
  private readonly restPosition = new Vector3();
  private readonly targetPosition = new Vector3();
  private readonly targetQuaternion = new Quaternion();
  private readonly axisY = new Vector3(0, 1, 0);
  private readonly quat: Quat = [0, 0, 0, 1];
  private readonly pointer = new Vector2();

  init(): void {
    const roster = createRoster();
    this.sean = roster.sean;
    this.sim = new PileSim(roster.species, roster.scales);
    const n = this.sim.count;
    this.slot = new Int16Array(n);
    this.pop = new Float32Array(n).fill(1);
    this.popDelay = new Float32Array(n);
    this.light = new Float32Array(n).fill(1);
    this.lightTarget = new Float32Array(n).fill(1);

    SPECIES.forEach((s) => {
      const mesh = new InstancedMesh(plushGeometry(s.id), plushMaterial, s.count);
      mesh.name = `Plush Batch ${s.id}`;
      // 山はプレイヤーを囲むので、種類ごとの範囲で省いても得がない。
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.meshes.push(mesh);
      this.world.createTransformEntity(mesh);
    });

    // 指す・つかむの判定だけに使う、見えない形
    const hidden = new MeshBasicMaterial({ visible: false });
    const used = new Int16Array(SPECIES.length);
    for (let i = 0; i < n; i += 1) {
      const kind = this.sim.species[i];
      this.slot[i] = used[kind];
      used[kind] += 1;
      const proxy = new Mesh(plushGeometry(SPECIES[kind].id), hidden);
      proxy.name = i === this.sean ? 'Hidden Sean' : `Plush ${SPECIES[kind].id} ${this.slot[i] + 1}`;
      proxy.scale.setScalar(this.sim.scale[i]);
      const entity = this.world.createTransformEntity(proxy);
      entity.addComponent(Plush, { index: i, species: SPECIES[kind].id });
      entity.addComponent(RayInteractable);
      this.entities.push(entity);
      this.proxies.push(proxy);
      this.indexOf.set(proxy, i);
    }

    this.show(finish(createLayout(1, false)), false);
    this.listenToScreen();
    this.cleanupFuncs.push(
      this.visibilityState.subscribe((state) => {
        if (state !== VisibilityState.Visible) this.releaseAll();
      }),
    );
  }

  /** 別のゲームの間は、山を片づけて計算も止める。 */
  setActive(active: boolean): void {
    this.active = active;
    if (!active) this.releaseAll();
    for (const mesh of this.meshes) mesh.visible = active;
    this.entities.forEach((entity, i) => {
      entity.object3D!.visible = active && !this.sim.hidden[i];
    });
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** 次の配置を、少しずつ計算し始める。 */
  plan(seed: number): void {
    this.planned = null;
    this.planning = createLayout(seed);
  }

  /** 用意しておいた配置に入れ替える。間に合っていなければ、ここで仕上げる。 */
  showPlanned(): Layout {
    const layout = this.planned ?? finish(this.planning!);
    this.planned = null;
    this.planning = null;
    this.show(layout, true);
    return layout;
  }

  private show(layout: Layout, animate: boolean): void {
    this.releaseAll();
    this.setSeanSmile(false);
    this.sim.copyFrom(layout.sim);
    for (let i = 0; i < this.sim.count; i += 1) {
      this.pop[i] = animate ? 0 : 1;
      this.popDelay[i] = animate ? Math.random() * 0.35 : 0;
      this.entities[i].object3D!.visible = !this.sim.hidden[i];
      this.lightTarget[i] = this.openness(i);
      this.light[i] = this.lightTarget[i];
      this.write(i);
    }
    this.popping = animate;
    this.flush();
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** 見つけたら、ショーンぬいぐるみが笑う。 */
  setSeanSmile(smile: boolean): void {
    this.meshes[SEAN_SPECIES].geometry = plushGeometry(smile ? 'sean-happy' : 'sean');
  }

  /** 見つけたお祝いに、まわりのぬいぐるみが跳ねる。 */
  celebrate(): void {
    this.sim.hop(() => 1.3 + Math.random() * 1.5);
  }

  positionOf(i: number, out: Vector3): Vector3 {
    const { p } = this.sim;
    const o = i * 6;
    return out.set((p[o] + p[o + 3]) / 2, (p[o + 1] + p[o + 4]) / 2, (p[o + 2] + p[o + 5]) / 2);
  }

  update(delta: number): void {
    const dt = Math.min(delta, 0.05);
    this.continuePlan();
    if (!this.active) return;
    this.player.head.getWorldPosition(this.headPosition);
    if (this.visibilityState.peek() === VisibilityState.Visible) {
      for (const hand of HANDS) this.updateHand(hand, dt);
    } else if (this.holds.screen) {
      this.aimScreenHold();
      this.moveHold(this.holds.screen, dt);
    }

    this.accumulator = Math.min(this.accumulator + dt, STEP * 4);
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      this.sim.step();
    }
    this.draw(dt);
  }

  private continuePlan(): void {
    if (!this.planning || this.planned) return;
    const end = performance.now() + PLAN_BUDGET;
    do {
      const step = this.planning.next();
      if (step.done) {
        this.planned = step.value;
        return;
      }
    } while (performance.now() < end);
  }

  // ---- つかむ ----

  private updateHand(hand: Hand, dt: number): void {
    const hold = this.holds[hand];
    const pad = this.input.xr.gamepads[hand];
    const isHand = this.input.xr.isPrimary('hand', hand);
    const pinch = isHand ? this.input.xr.getSelectState(hand) : undefined;
    this.player.gripSpaces[hand].getWorldPosition(this.gripPosition);
    this.player.gripSpaces[hand].getWorldQuaternion(this.gripQuaternion);

    if (hold) {
      const released =
        hold.button === 'pinch'
          ? !isHand || pinch!.end
          : isHand || !pad || !pad.getButtonPressed(hold.button as InputComponent);
      if (released) {
        this.release(hand);
        return;
      }
      this.targetPosition.copy(hold.position).applyQuaternion(this.gripQuaternion).add(this.gripPosition);
      this.targetQuaternion.copy(this.gripQuaternion).multiply(hold.quaternion);
      this.moveHold(hold, dt);
      return;
    }

    let button: Hold['button'] | undefined;
    if (isHand) {
      if (pinch!.start) button = 'pinch';
    } else if (pad?.getButtonDown(InputComponent.Trigger)) {
      button = InputComponent.Trigger;
    } else if (pad?.getButtonDown(InputComponent.Squeeze)) {
      button = InputComponent.Squeeze;
    }
    if (!button) return;

    const near = this.nearest(this.gripPosition);
    if (near >= 0) {
      this.grab(hand, near, button, false);
      return;
    }
    // 指している物。レーザーの判定は IWSDK のポインターを使う。
    const hit = this.input.xr.multiPointers[hand].getPointer('ray').getIntersection();
    const far = hit ? this.indexOf.get(hit.object) : undefined;
    if (far !== undefined) this.grab(hand, far, button, true);
  }

  private nearest(point: Vector3): number {
    let best = -1;
    let distance = NEAR_REACH;
    for (let i = 0; i < this.sim.count; i += 1) {
      if (this.sim.hidden[i] || this.sim.isHeld(i)) continue;
      const d = this.sim.distanceTo(i, point.x, point.y, point.z);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    return best;
  }

  private grab(hand: Hand, i: number, button: Hold['button'], far: boolean): void {
    if (this.sim.isHeld(i) || this.sim.hidden[i] || this.pop[i] < 1) return;
    const proxy = this.proxies[i];
    const hold = this.createHold(i, button, far ? PULL_TIME : 0);
    const inverse = this.gripQuaternion.clone().invert();
    if (far) {
      // 手の少し先に、こちらを向いて立つように引き寄せる。
      this.player.raySpaces[hand].getWorldPosition(this.rayPosition);
      this.player.raySpaces[hand].getWorldQuaternion(this.rayQuaternion);
      hold.position.set(0, 0, -HOLD_AHEAD).applyQuaternion(this.rayQuaternion).add(this.rayPosition);
      hold.quaternion.setFromAxisAngle(
        this.axisY,
        Math.atan2(this.headPosition.x - hold.position.x, this.headPosition.z - hold.position.z),
      );
      hold.position.y -= 0.06;
    } else {
      hold.position.copy(proxy.position);
      hold.quaternion.copy(proxy.quaternion);
    }
    this.restPosition.copy(hold.position);
    hold.position.sub(this.gripPosition).applyQuaternion(inverse);
    hold.quaternion.premultiply(inverse);
    this.begin(hand, hold);
    this.pulse(hand, 0.5, 45);
  }

  private createHold(i: number, button: Hold['button'], pull: number): Hold {
    return {
      index: i,
      button,
      position: new Vector3(),
      quaternion: new Quaternion(),
      fromPosition: this.proxies[i].position.clone(),
      fromQuaternion: this.proxies[i].quaternion.clone(),
      time: 0,
      pull,
    };
  }

  private begin(hand: Hand | 'screen', hold: Hold): void {
    this.holds[hand] = hold;
    this.sim.hold(hold.index);
    this.entities[hold.index].setValue(Plush, 'held', true);
    this.onGrab({ index: hold.index, hand, restsAt: this.restPosition });
  }

  /** targetPosition / targetQuaternion へ動かす。引き寄せ中はなめらかに。 */
  private moveHold(hold: Hold, dt: number): void {
    hold.time += dt;
    const t = hold.pull > 0 ? Math.min(1, hold.time / hold.pull) : 1;
    if (t < 1) {
      const k = t * t * (3 - 2 * t);
      this.targetPosition.lerpVectors(hold.fromPosition, this.targetPosition, k);
      // 山にもぐらないよう、少し持ち上げながら寄せる。
      this.targetPosition.y += Math.sin(k * Math.PI) * 0.12;
      this.targetQuaternion.slerpQuaternions(hold.fromQuaternion, this.targetQuaternion, k);
    }
    const q = this.targetQuaternion;
    this.quat[0] = q.x;
    this.quat[1] = q.y;
    this.quat[2] = q.z;
    this.quat[3] = q.w;
    this.sim.moveHeld(hold.index, this.targetPosition.x, this.targetPosition.y, this.targetPosition.z, this.quat, dt);
  }

  release(hand: Hand | 'screen'): void {
    const hold = this.holds[hand];
    if (!hold) return;
    this.holds[hand] = null;
    this.sim.release(hold.index);
    this.entities[hold.index].setValue(Plush, 'held', false);
    this.onRelease();
  }

  releaseAll(): void {
    this.release('left');
    this.release('right');
    this.release('screen');
  }

  pulse(hand: Hand, strength: number, ms: number): void {
    pulse(this.input.xr.getPrimaryInputSource(hand), strength, ms);
  }

  // ---- ブラウザの画面(VR なし)でつかむ ----

  private listenToScreen(): void {
    const canvas = this.renderer.domElement;
    const track = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      this.pointer.set(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2,
      );
    };
    const up = () => this.release('screen');
    canvas.addEventListener('pointermove', track);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.cleanupFuncs.push(() => {
      canvas.removeEventListener('pointermove', track);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    });
    this.proxies.forEach((proxy, i) => {
      const down = (event: { nativeEvent?: unknown }) => {
        if (this.visibilityState.peek() !== VisibilityState.NonImmersive) return;
        if (this.holds.screen || this.sim.hidden[i] || this.pop[i] < 1) return;
        if (event.nativeEvent instanceof PointerEvent) track(event.nativeEvent);
        this.aimScreenHold();
        this.restPosition.copy(this.targetPosition);
        this.begin('screen', this.createHold(i, 'screen', PULL_TIME));
      };
      (proxy as unknown as EventTarget).addEventListener('pointerdown', down as unknown as EventListener);
    });
  }

  /** 画面を引っぱって見回す操作と重ならないように、つかんでいるかを返す。 */
  get holdingOnScreen(): boolean {
    return this.holds.screen !== null;
  }

  private aimScreenHold(): void {
    this.camera.getWorldPosition(this.origin);
    this.targetPosition.set(this.pointer.x, this.pointer.y, 0.5).unproject(this.camera).sub(this.origin);
    this.targetPosition.normalize().multiplyScalar(SCREEN_HOLD).add(this.origin);
    this.targetQuaternion.setFromAxisAngle(
      this.axisY,
      Math.atan2(this.origin.x - this.targetPosition.x, this.origin.z - this.targetPosition.z),
    );
  }

  // ---- 描く ----

  private draw(dt: number): void {
    const { sim } = this;
    let moving = this.popping;
    this.popping = false;
    // 陰りは 1 フレームに数体ずつ測り直す。
    for (let k = 0; k < 4; k += 1) {
      const i = this.lightCursor;
      this.lightCursor = (i + 1) % sim.count;
      if (!sim.hidden[i]) this.lightTarget[i] = this.openness(i);
    }
    for (let i = 0; i < sim.count; i += 1) {
      if (sim.hidden[i]) continue;
      let changed = sim.isAwake(i);
      if (changed) moving = true;
      if (this.pop[i] < 1) {
        this.popDelay[i] -= dt;
        if (this.popDelay[i] <= 0) this.pop[i] = Math.min(1, this.pop[i] + dt / 0.35);
        this.popping = true;
        changed = true;
      }
      const goal = this.lightTarget[i] * (this.entities[i].hasComponent(Hovered) ? 1.45 : 1);
      if (Math.abs(goal - this.light[i]) > 0.004) {
        this.light[i] += (goal - this.light[i]) * Math.min(1, dt * 12);
        changed = true;
      }
      if (changed) this.write(i);
    }
    this.flush();
    // 影は動いている間だけ、3 回に 1 回描き直す。
    this.renderer.shadowMap.autoUpdate = false;
    this.shadowTimer -= 1;
    if (moving && this.shadowTimer <= 0) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowTimer = 3;
    }
  }

  private write(i: number): void {
    const { sim } = this;
    const proxy = this.proxies[i];
    sim.origin(i, proxy.position);
    proxy.quaternion.fromArray(sim.q, i * 4);
    const mesh = this.meshes[sim.species[i]];
    const t = this.pop[i];
    // ぽんっと少し大きくなってから落ち着く。
    const size = t >= 1 ? 1 : t * (1 + 0.55 * Math.sin(t * Math.PI));
    this.scaleVector.setScalar(Math.max(0.001, sim.hidden[i] ? 0 : size) * sim.scale[i]);
    this.matrix.compose(proxy.position, proxy.quaternion, this.scaleVector);
    mesh.setMatrixAt(this.slot[i], this.matrix);
    mesh.setColorAt(this.slot[i], this.color.setScalar(this.light[i]));
    this.dirtyMeshes.add(mesh);
  }

  private flush(): void {
    for (const mesh of this.dirtyMeshes) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    this.dirtyMeshes.clear();
  }

  /** 上がふさがっているほど暗くする。山の奥行きが出る。 */
  private openness(i: number): number {
    const { p, radius, hidden, count } = this.sim;
    const o = i * 6;
    const x = (p[o] + p[o + 3]) / 2;
    const y = (p[o + 1] + p[o + 4]) / 2;
    const z = (p[o + 2] + p[o + 5]) / 2;
    let open = 0;
    for (const d of SKY) {
      let blocked = false;
      for (let s = 0; s < count * 2 && !blocked; s += 1) {
        if (s >> 1 === i || hidden[s >> 1]) continue;
        const dx = p[s * 3] - x;
        const dy = p[s * 3 + 1] - y;
        const dz = p[s * 3 + 2] - z;
        const t = dx * d[0] + dy * d[1] + dz * d[2];
        if (t <= 0) continue;
        const r = radius[s] * 0.9;
        blocked = dx * dx + dy * dy + dz * dz - t * t < r * r;
      }
      if (!blocked) open += 1;
    }
    return 0.5 + 0.55 * (open / SKY.length);
  }
}

const SKY: readonly (readonly [number, number, number])[] = [
  [0, 1, 0],
  [0.6, 0.8, 0],
  [-0.6, 0.8, 0],
  [0, 0.8, 0.6],
  [0, 0.8, -0.6],
  [0.6, 0.53, 0.6],
  [-0.6, 0.53, 0.6],
];

function finish(plan: Generator<void, Layout>): Layout {
  let step = plan.next();
  while (!step.done) step = plan.next();
  return step.value;
}
