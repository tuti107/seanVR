import {
  createSystem,
  CylinderGeometry,
  type Entity,
  BoxGeometry,
  Group,
  InputComponent,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type Object3D,
  Quaternion,
  RayInteractable,
  type UIKitMLAsset,
  Vector3,
  VisibilityState,
} from '@iwsdk/core';
import { createCraneLayout, createCraneSim } from './crane/crane-layout.js';
import { Arm, type ArmPhase, type CraneSim } from './crane/crane-sim.js';
import { FIELD_Y, GLASS_TOP, HALF, OUTLET } from './crane/machine.js';
import { PRIZE_SPECIES, PRIZES, ROSTER } from './crane/prizes.js';
import { CraneState } from './game-components.js';
import { pulse } from './haptics.js';
import { PanelKit } from './panel-kit.js';
import { ParticleSystem } from './particles.js';
import { STEP } from './pile/sim.js';
import { SPECIES } from './pile/species.js';
import {
  BUTTON_RADIUS, BUTTON_TOP, BUTTON_X, BUTTON_Z, TABLE_TOP,
} from './scene-assets/crane.scene-asset.js';
import { plushGeometry, plushMaterial } from './scene-assets/plush.scene-asset.js';
import { SoundSystem } from './sounds.js';
import { TEXT } from './text.js';

type Hand = 'left' | 'right';
type ButtonName = 'x' | 'z';
const HANDS: readonly Hand[] = ['left', 'right'];
const BUTTONS: readonly ButtonName[] = ['x', 'z'];

const PLAYS = 3;
const BEST_KEY = 'seanvr.crane-best';
/** 一瞬さわっただけでは動かさない(秒) */
const PRESS_DELAY = 0.05;
/** 首の付け根から見た操作台の場所(m)。おなかの約 20cm 前。 */
const CONSOLE_AHEAD = 0.32;
const CONSOLE_BELOW = 0.4;
const CONSOLE_TILT = 0.42;
/** 目から首の付け根まで。うつむいても、体の位置を正しく見積もるために使う。 */
const NECK = new Vector3(0, -0.12, 0.09);
/** 筐体を回すとき、つかんだ所を円筒の表面とみなす半径 */
const TURN_RADIUS = 0.6;
const PLAN_BUDGET = 2;

const PRIZE_OUT = 0.45;
const PRIZE_FLY = 1.0;
const PRIZE_SHOW = 1.65;
const PRIZE_KEEP = 2.9;
const PRIZE_END = 3.5;
/** 続けて取れたとき、次の子が出てくるまでの間 */
const PRIZE_GAP = 1.35;

interface Turn {
  near: boolean;
  button: InputComponent | 'pinch';
  last: number;
}

interface Won {
  index: number;
  time: number;
  slot: number;
  counted: boolean;
  from: Vector3;
  fromQ: Quaternion;
}

/** クレーンゲーム。ボタン、筐体回し、アームと景品の表示、3 回の得点を受け持つ。 */
export class CraneSystem extends createSystem({}) {
  readonly kit = new PanelKit(this.cleanupFuncs);
  onMenu: () => void = () => {};

  private state!: Entity;
  private sim!: CraneSim;
  private sounds!: SoundSystem;
  private particles!: ParticleSystem;
  private active = false;

  private machine!: Object3D;
  private cabinet!: Mesh;
  private field!: Group;
  private readonly plush: Mesh[] = [];
  private rail!: Object3D;
  private carriage!: Object3D;
  private cable!: Object3D;
  private hub!: Object3D;
  private armLeft!: Object3D;
  private armRight!: Object3D;
  private flap!: Object3D;
  private guide!: Object3D;
  private console!: Object3D;
  private readonly caps = {} as Record<ButtonName, Object3D>;
  private readonly lamps = {} as Record<ButtonName, MeshStandardMaterial>;
  private readonly hits = {} as Record<ButtonName, Mesh>;
  private display!: UIKitMLAsset;
  private board!: UIKitMLAsset;
  private pop!: UIKitMLAsset;
  private result!: UIKitMLAsset;
  private table!: Object3D;
  private legend!: Group;
  private prizes!: Group;
  private readonly scenery: Object3D[] = [];

  private readonly pressTime: Record<ButtonName, number> = { x: 0, z: 0 };
  private readonly depth: Record<ButtonName, number> = { x: 0, z: 0 };
  private readonly rayHold: Record<Hand, { button: ButtonName; by: InputComponent | 'pinch' } | null> = { left: null, right: null };
  private readonly poking: Record<Hand, ButtonName | null> = { left: null, right: null };
  private readonly turns: Record<Hand, Turn | null> = { left: null, right: null };
  private screenButton: ButtonName | null = null;
  private screenTurn: { id: number; x: number } | null = null;
  private yaw = 0;
  private yawGoal = 0;
  private consolePlaced = false;

  private accumulator = 0;
  private shadowTimer = 0;
  private messageTimer = 0;
  private restTimer = 0;
  private appear = 1;
  private wonThisPlay = 0;
  private flapOpen = 0;
  private readonly won: Won[] = [];
  private planning: Generator<void, CraneSim> | null = null;
  private planned: CraneSim | null = null;
  private plannedSeed = 0;

  private readonly head = new Vector3();
  private readonly headQ = new Quaternion();
  private readonly neck = new Vector3();
  private readonly toMachine = new Vector3();
  private readonly goal = new Vector3();
  private readonly tip = new Vector3();
  private readonly a = new Vector3();
  private readonly b = new Vector3();
  private readonly q = new Quaternion();
  private readonly up = new Vector3(0, 1, 0);
  private readonly right = new Vector3(1, 0, 0);
  private readonly inverse = new Matrix4();

  init(): void {
    this.state = this.world.requireSceneEntity('game');
    this.sounds = this.world.getSystem(SoundSystem)!;
    this.particles = this.world.getSystem(ParticleSystem)!;
    this.sim = createCraneSim();
    this.sim.onPhase = (phase) => this.armChanged(phase);
    this.sim.onPrize = (index) => this.prizeFell(index);

    this.findParts();
    this.createPlush();
    this.createTargets();
    this.bindPanels();
    this.listenToScreen();
    this.state.setValue(CraneState, 'best', loadBest());
    this.planNext();
    this.setActive(false);
  }

  get best(): number {
    return this.state.getValue(CraneState, 'best') ?? 0;
  }

  /** 画面を引っぱって見回す操作と重ならないように、何かを押しているかを返す。 */
  get holdingOnScreen(): boolean {
    return this.active && (this.screenButton !== null || this.screenTurn !== null);
  }

  setActive(active: boolean): void {
    this.active = active;
    for (const object of this.scenery) object.visible = active;
    this.pop.visible = false;
    this.result.visible = false;
    this.consolePlaced = false;
    this.letGoAll();
    if (!active) {
      this.sounds.loop(null);
      this.sim.resetArm();
      this.state.setValue(CraneState, 'phase', this.sim.phase);
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  // ---- 準備 ----

  private findParts(): void {
    this.machine = this.world.requireSceneObject('crane');
    const part = (name: string) => {
      const found = this.machine.getObjectByName(name);
      if (!found) throw new Error(`筐体の部品がありません: ${name}`);
      return found;
    };
    this.rail = part('Rail');
    this.carriage = part('Carriage');
    this.cable = part('Cable');
    this.hub = part('Hub');
    this.armLeft = part('Arm Left');
    this.armRight = part('Arm Right');
    this.flap = part('Flap');
    this.guide = part('Guide');
    this.console = this.world.requireSceneObject('crane-console');
    this.table = this.world.requireSceneObject('prize-table');
    for (const name of BUTTONS) {
      const key = name.toUpperCase();
      this.caps[name] = this.console.getObjectByName(`Cap ${key}`)!;
      this.lamps[name] = (this.console.getObjectByName(`Lamp ${key}`) as Mesh).material as MeshStandardMaterial;
    }
  }

  private createPlush(): void {
    this.field = new Group();
    this.field.name = 'Crane Field';
    this.field.position.y = FIELD_Y;
    this.world.createTransformEntity(this.field, this.world.requireSceneEntity('crane'));
    this.prizes = new Group();
    this.prizes.name = 'Won Prizes';
    this.world.createTransformEntity(this.prizes);
    this.legend = new Group();
    this.legend.name = 'Prize Samples';
    this.world.createTransformEntity(this.legend);
    ROSTER.forEach((k, i) => {
      const mesh = new Mesh(plushGeometry(PRIZES[k].id), plushMaterial);
      mesh.name = `Prize ${i} ${PRIZES[k].id}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.plush.push(mesh);
      this.field.add(mesh);
    });
  }

  /** 指すときの当たり判定だけに使う、見えない形 */
  private createTargets(): void {
    const hidden = new MeshBasicMaterial({ visible: false });
    const height = FIELD_Y + GLASS_TOP + 0.16;
    this.cabinet = new Mesh(new BoxGeometry(HALF * 2 + 0.06, height, HALF * 2 + 0.06), hidden);
    this.cabinet.name = 'Crane Cabinet';
    this.cabinet.position.y = height / 2;
    this.world
      .createTransformEntity(this.cabinet, this.world.requireSceneEntity('crane'))
      .addComponent(RayInteractable);
    for (const name of BUTTONS) {
      const hit = new Mesh(new CylinderGeometry(BUTTON_RADIUS * 1.5, BUTTON_RADIUS * 1.5, BUTTON_TOP + 0.01, 18), hidden);
      hit.name = name === 'x' ? 'Side Button' : 'Depth Button';
      hit.position.set(name === 'x' ? BUTTON_X : BUTTON_Z, BUTTON_TOP / 2, 0.004);
      this.hits[name] = hit;
      this.world
        .createTransformEntity(hit, this.world.requireSceneEntity('crane-console'))
        .addComponent(RayInteractable);
    }
  }

  private bindPanels(): void {
    const panel = (id: string) => this.world.requireSceneObject<UIKitMLAsset>(id);
    this.display = panel('crane-display');
    this.board = panel('crane-board');
    this.pop = panel('crane-pop');
    this.result = panel('crane-result');
    this.kit.bind(this.display, 'display', ['message', 'left', 'score']);
    this.kit.bind(this.board, 'board', ['heading', 'points-0', 'points-1', 'points-2', 'points-3', 'best', 'restart-label', 'menu-label']);
    this.kit.bind(this.pop, 'pop', ['name', 'points']);
    this.kit.bind(this.result, 'result', ['found', 'time', 'record', 'best', 'again-label', 'menu-label']);
    this.kit.onClick(this.board, 'restart-button', 'Crane Restart Button', () => this.startRound());
    this.kit.onClick(this.board, 'menu-button', 'Crane Menu Button', () => this.onMenu());
    this.kit.onClick(this.result, 'again-button', 'Crane Again Button', () => this.startRound());
    this.kit.onClick(this.result, 'menu-button', 'Crane Result Menu Button', () => this.onMenu());

    // 看板に、景品の小さな見本を得点ごとに並べる。
    this.legend.position.copy(this.board.position);
    this.legend.quaternion.copy(this.board.quaternion);
    this.tiers().forEach((points, row) => {
      PRIZES.filter((p) => p.points === points).forEach((prize, k) => {
        const mesh = new Mesh(plushGeometry(prize.id), plushMaterial);
        mesh.scale.setScalar(0.235);
        mesh.position.set(-0.03 + k * 0.115, 0.263 - row * 0.132, 0.034);
        mesh.rotation.y = prize.id === 'orca' ? 0.9 : 0.15;
        this.legend.add(mesh);
      });
    });
    this.scenery.push(
      this.machine, this.console, this.display, this.board, this.table, this.legend, this.prizes,
      this.world.requireSceneObject('arcade'),
    );
  }

  private tiers(): number[] {
    return [...new Set(PRIZES.map((p) => p.points))];
  }

  fontReady(): void {
    this.kit.ready = true;
    this.kit.set('board:heading', TEXT.prizeList);
    this.tiers().forEach((points, row) => this.kit.set(`board:points-${row}`, `${points}${TEXT.points}`));
    this.kit.set('board:restart-label', TEXT.restart);
    this.kit.set('board:menu-label', TEXT.toMenu);
    this.kit.set('result:found', TEXT.craneOver);
    this.kit.set('result:again-label', TEXT.again);
    this.kit.set('result:menu-label', TEXT.toMenu);
    this.refresh();
  }

  // ---- 進行 ----

  private planNext(): void {
    const wanted = this.state.getValue(CraneState, 'nextSeed') ?? 0;
    this.state.setValue(CraneState, 'nextSeed', 0);
    this.plannedSeed = wanted || 1 + Math.floor(Math.random() * 1_000_000);
    this.planned = null;
    this.planning = createCraneLayout(this.plannedSeed);
  }

  private continuePlan(): void {
    if (!this.planning) return;
    const end = performance.now() + PLAN_BUDGET;
    do {
      const step = this.planning.next();
      if (step.done) {
        this.planned = step.value;
        this.planning = null;
        return;
      }
    } while (performance.now() < end);
  }

  startRound(): void {
    if ((this.state.getValue(CraneState, 'nextSeed') ?? 0) > 0) this.planNext();
    while (!this.planned) this.continuePlan();
    this.sim.copyFrom(this.planned);
    this.sim.resetArm();
    this.state.setValue(CraneState, 'seed', this.plannedSeed);
    this.planNext();

    this.won.length = 0;
    this.plush.forEach((mesh, i) => {
      this.field.add(mesh);
      mesh.visible = !this.sim.hidden[i];
    });
    this.letGoAll();
    this.yaw = this.yawGoal = 0;
    this.appear = 0;
    this.accumulator = 0;
    this.flapOpen = 0;
    this.pop.visible = false;
    this.result.visible = false;
    this.state.setValue(CraneState, 'left', PLAYS);
    this.state.setValue(CraneState, 'score', 0);
    this.state.setValue(CraneState, 'won', 0);
    this.state.setValue(CraneState, 'finished', false);
    this.state.setValue(CraneState, 'round', (this.state.getValue(CraneState, 'round') ?? 0) + 1);
    this.sounds.once('start');
    this.nextPlay();
  }

  private nextPlay(): void {
    this.wonThisPlay = 0;
    this.restTimer = 0;
    this.sim.begin();
  }

  private get left(): number {
    return this.state.getValue(CraneState, 'left') ?? 0;
  }

  private get score(): number {
    return this.state.getValue(CraneState, 'score') ?? 0;
  }

  private armChanged(phase: ArmPhase): void {
    this.state.setValue(CraneState, 'phase', phase);
    this.messageTimer = 0;
    if (phase === Arm.Down) this.state.setValue(CraneState, 'left', this.left - 1);
    if (phase === Arm.WaitZ || phase === Arm.Spread || phase === Arm.Close || phase === Arm.Carry || phase === Arm.Open) this.sounds.once('clunk');
    this.sounds.loop(
      phase === Arm.MoveX || phase === Arm.MoveZ || phase === Arm.Carry
        ? 'motor'
        : phase === Arm.Down || phase === Arm.Up
          ? 'winch'
          : null,
    );
    this.refresh();
  }

  private prizeFell(index: number): void {
    this.wonThisPlay += 1;
    this.plush[index].visible = false;
    this.refresh();
    const last = this.won[this.won.length - 1];
    // 前の子を見せ終わってから出てくる。
    const wait = last ? Math.min(0, last.time - PRIZE_GAP) : 0;
    this.won.push({ index, time: wait, slot: this.won.length, counted: false, from: new Vector3(), fromQ: new Quaternion() });
  }

  private finish(): void {
    const score = this.score;
    const before = this.best;
    const record = score > before;
    if (record) {
      this.state.setValue(CraneState, 'best', score);
      saveBest(score);
    }
    this.state.setValue(CraneState, 'finished', true);
    const count = `${TEXT.cranePrizes} ${this.state.getValue(CraneState, 'won')} ${TEXT.craneUnit}`;
    this.kit.set('result:time', `${score} ${TEXT.points}`);
    this.kit.set(
      'result:record',
      score === 0 ? TEXT.craneNoPrize : record ? (before === 0 ? TEXT.first : TEXT.newRecord) : count,
    );
    this.kit.set('result:best', `${TEXT.best} ${this.best} ${TEXT.points}`);
    this.a.copy(this.toMachine).multiplyScalar(0.7).add(this.neck);
    this.result.position.set(this.a.x, this.head.y - 0.1, this.a.z);
    this.result.scale.setScalar(0.62);
    this.result.rotation.set(0, Math.atan2(-this.toMachine.x, -this.toMachine.z), 0);
    this.result.visible = true;
    this.pop.visible = false;
    this.sounds.once(score > 0 ? 'found' : 'close');
    if (record && before > 0) this.sounds.once('record');
    if (score > 0) this.particles.confetti(this.b.copy(this.result.position).addScaledVector(this.toMachine, 0.3));
    this.refresh();
  }

  update(delta: number): void {
    this.continuePlan();
    if (!this.active) return;
    const dt = Math.min(delta, 0.05);
    const mode = this.visibilityState.peek();
    if (mode === VisibilityState.VisibleBlurred || mode === VisibilityState.Hidden) {
      this.letGoAll();
      return;
    }
    this.readBody(mode === VisibilityState.NonImmersive);
    this.placeConsole(mode === VisibilityState.NonImmersive, dt);
    this.readButtons(mode === VisibilityState.Visible, dt);
    this.turnMachine(dt);

    this.accumulator = Math.min(this.accumulator + dt, STEP * 6);
    while (this.accumulator >= STEP) {
      this.accumulator -= STEP;
      this.sim.advance();
    }
    this.advanceRound(dt);
    this.drawMachine(dt);
    this.drawPrizes(dt);
    this.updateMessage(dt);
    this.updateShadow();
  }

  private advanceRound(dt: number): void {
    if (this.sim.phase !== Arm.Rest || this.state.getValue(CraneState, 'finished') || this.plush.length === 0) return;
    if ((this.state.getValue(CraneState, 'round') ?? 0) === 0) return;
    this.restTimer += dt;
    if (this.left > 0) {
      if (this.restTimer > 1.3) this.nextPlay();
    } else if (this.restTimer > 1.5 && this.won.every((w) => w.time >= PRIZE_END)) {
      this.finish();
    }
  }

  // ---- 体と操作台 ----

  private readBody(flat: boolean): void {
    if (flat) {
      this.camera.getWorldPosition(this.head);
      this.camera.getWorldQuaternion(this.headQ);
    } else {
      this.player.head.getWorldPosition(this.head);
      this.player.head.getWorldQuaternion(this.headQ);
    }
    this.neck.copy(NECK).applyQuaternion(this.headQ).add(this.head);
    this.toMachine.copy(this.machine.position).sub(this.neck).setY(0);
    if (this.toMachine.lengthSq() < 0.01) this.toMachine.set(0, 0, -1);
    this.toMachine.normalize();
  }

  /** 操作台を、いつも体の前に置く。押している間と、手が近い間は動かさない。 */
  private placeConsole(flat: boolean, dt: number): void {
    const { console } = this;
    if (flat) {
      // 画面で遊ぶときは、画面の下にいつも見えるように置く。
      this.goal.set(0, -0.3, -0.62).applyQuaternion(this.headQ).add(this.head);
      console.position.copy(this.goal);
      console.quaternion.copy(this.headQ).multiply(this.q.setFromAxisAngle(this.right, 0.95));
    } else {
      this.goal.copy(this.toMachine).multiplyScalar(CONSOLE_AHEAD).add(this.neck);
      this.goal.y = Math.max(0.45, this.neck.y - CONSOLE_BELOW);
      const away = this.goal.distanceTo(console.position);
      if (!this.consolePlaced) {
        console.position.copy(this.goal);
      } else if (!this.anyPressed() && (away > 0.25 || (away > 0.015 && !this.handsNearConsole()))) {
        console.position.lerp(this.goal, 1 - Math.exp(-dt * 5));
      }
      this.q.setFromAxisAngle(this.up, Math.atan2(-this.toMachine.x, -this.toMachine.z));
      this.q.multiply(this.b0.setFromAxisAngle(this.right, CONSOLE_TILT));
      if (!this.consolePlaced) console.quaternion.copy(this.q);
      else if (!this.anyPressed()) console.quaternion.slerp(this.q, 1 - Math.exp(-dt * 5));
    }
    this.consolePlaced = true;
    console.updateMatrixWorld();
    this.inverse.copy(console.matrixWorld).invert();
    this.display.position.set(0, 0.036, -0.098).applyMatrix4(console.matrixWorld);
    this.display.quaternion.copy(console.quaternion).multiply(this.q.setFromAxisAngle(this.right, flat ? -0.95 : -0.85));
  }

  private readonly b0 = new Quaternion();

  private handsNearConsole(): boolean {
    for (const hand of HANDS) {
      if (this.poking[hand] || this.rayHold[hand]) return true;
      this.player.indexTipSpaces[hand].getWorldPosition(this.tip);
      if (this.tip.distanceTo(this.console.position) < 0.2) return true;
    }
    return false;
  }

  // ---- ボタン ----

  private readButtons(xr: boolean, dt: number): void {
    const down: Record<ButtonName, number> = this.down;
    down.x = down.z = 0;
    if (xr) for (const hand of HANDS) this.readHand(hand, down);
    if (this.screenButton) down[this.screenButton] = 1;
    for (const name of BUTTONS) {
      this.depth[name] += (down[name] - this.depth[name]) * Math.min(1, dt * 30);
      const before = this.pressTime[name];
      this.pressTime[name] = down[name] > 0 ? before + dt : 0;
      const live = this.accepts(name);
      if (before <= PRESS_DELAY && this.pressTime[name] > PRESS_DELAY) {
        this.sounds.once('press');
        for (const hand of HANDS) {
          if (this.poking[hand] === name || this.rayHold[hand]?.button === name) this.buzz(hand, live ? 0.6 : 0.2, 40);
        }
      }
      this.caps[name].position.y = -0.0125 * this.depth[name];
      const pulseLight = live ? 0.45 + 0.3 * Math.sin(this.blink * 6) : 0.03;
      this.lamps[name].emissiveIntensity = live && down[name] > 0 ? 1.1 : pulseLight;
    }
    this.blink += dt;
    this.sim.holdX = this.pressTime.x > PRESS_DELAY;
    this.sim.holdZ = this.pressTime.z > PRESS_DELAY;
  }

  private readonly down: Record<ButtonName, number> = { x: 0, z: 0 };
  private blink = 0;

  private accepts(name: ButtonName): boolean {
    const { phase } = this.sim;
    return name === 'x' ? phase === Arm.WaitX || phase === Arm.MoveX : phase === Arm.WaitZ || phase === Arm.MoveZ;
  }

  private readHand(hand: Hand, down: Record<ButtonName, number>): void {
    const pad = this.input.xr.gamepads[hand];
    const isHand = this.input.xr.isPrimary('hand', hand);
    const pinch = isHand ? this.input.xr.getSelectState(hand) : undefined;

    // 指先やコントローラーの先で、じかに押す。
    const before = this.poking[hand];
    this.poking[hand] = null;
    if (!this.turns[hand] && this.input.xr.getPrimaryInputSource(hand)) {
      this.player.indexTipSpaces[hand].getWorldPosition(this.tip).applyMatrix4(this.inverse);
      for (const name of BUTTONS) {
        const { x, z } = this.hits[name].position;
        // 押している間は、指が少しゆれても放したことにしない。
        const slack = before === name ? 0.014 : 0;
        const near = Math.hypot(this.tip.x - x, this.tip.z - z) < BUTTON_RADIUS + 0.01 + slack;
        if (near && this.tip.y < BUTTON_TOP + 0.004 + slack && this.tip.y > -0.06 - slack) {
          this.poking[hand] = name;
          down[name] = 1;
        }
      }
    }

    // 指して、トリガーを押し続ける。
    const hold = this.rayHold[hand];
    if (hold) {
      const released = hold.by === 'pinch' ? !isHand || pinch!.end : isHand || !pad?.getButtonPressed(hold.by);
      if (released) this.rayHold[hand] = null;
      else down[hold.button] = 1;
      return;
    }
    if (this.turns[hand]) return;

    let by: InputComponent | 'pinch' | undefined;
    if (isHand) {
      if (pinch!.start) by = 'pinch';
    } else if (pad?.getButtonDown(InputComponent.Trigger)) {
      by = InputComponent.Trigger;
    } else if (pad?.getButtonDown(InputComponent.Squeeze)) {
      by = InputComponent.Squeeze;
    }
    if (!by || this.poking[hand]) return;
    const target = this.input.xr.multiPointers[hand].getPointer('ray').getIntersection()?.object;
    for (const name of BUTTONS) {
      if (target === this.hits[name]) {
        this.rayHold[hand] = { button: name, by };
        down[name] = 1;
        return;
      }
    }
    // 筐体を直接つかむか、指してつかむ。
    this.player.gripSpaces[hand].getWorldPosition(this.a);
    const near = this.insideCabinet(this.a);
    if ((near || target === this.cabinet) && !this.anyPressed()) {
      this.turns[hand] = { near, button: by, last: this.handAngle(hand, near) };
      this.buzz(hand, 0.3, 30);
    }
  }

  private anyPressed(): boolean {
    return this.pressTime.x > 0 || this.pressTime.z > 0;
  }

  private buzz(hand: Hand, strength: number, ms: number): void {
    pulse(this.input.xr.getPrimaryInputSource(hand), strength, ms);
  }

  private letGoAll(): void {
    for (const hand of HANDS) {
      this.rayHold[hand] = null;
      this.poking[hand] = null;
      this.turns[hand] = null;
    }
    this.screenButton = null;
    this.screenTurn = null;
    this.pressTime.x = this.pressTime.z = 0;
    this.sim.holdX = this.sim.holdZ = false;
  }

  // ---- 筐体を回す ----

  private insideCabinet(point: Vector3): boolean {
    this.b.copy(point);
    this.machine.worldToLocal(this.b);
    const reach = HALF + 0.09;
    return Math.abs(this.b.x) < reach && Math.abs(this.b.z) < reach && this.b.y > 0 && this.b.y < FIELD_Y + GLASS_TOP + 0.2;
  }

  /** 手(またはレーザー)が、筐体の軸のまわりのどの角度を指しているか。 */
  private handAngle(hand: Hand, near: boolean): number {
    const c = this.machine.position;
    if (near) {
      this.player.gripSpaces[hand].getWorldPosition(this.a);
      return Math.atan2(this.a.x - c.x, this.a.z - c.z);
    }
    const space = this.player.raySpaces[hand];
    space.getWorldPosition(this.a);
    space.getWorldQuaternion(this.q);
    this.b.set(0, 0, -1).applyQuaternion(this.q).setY(0).normalize();
    const side = ((this.a.x - c.x) * -this.b.z + (this.a.z - c.z) * this.b.x) / TURN_RADIUS;
    const facing = Math.atan2(-this.b.x, -this.b.z);
    // 円筒の端を越えたら、そのまま同じ割合で回し続ける。
    const over = Math.abs(side) > 1 ? Math.sign(side) * (Math.abs(side) - 1) : 0;
    return Math.asin(Math.max(-1, Math.min(1, side))) + over + facing;
  }

  private turnMachine(dt: number): void {
    const blocked = this.anyPressed();
    for (const hand of HANDS) {
      const turn = this.turns[hand];
      if (!turn) continue;
      const isHand = this.input.xr.isPrimary('hand', hand);
      const released =
        turn.button === 'pinch'
          ? !isHand || this.input.xr.getSelectState(hand).end
          : isHand || !this.input.xr.gamepads[hand]?.getButtonPressed(turn.button);
      // ボタンを押したら、筐体は放す。
      if (released || blocked) {
        this.turns[hand] = null;
        continue;
      }
      const now = this.handAngle(hand, turn.near);
      this.yawGoal += Math.atan2(Math.sin(now - turn.last), Math.cos(now - turn.last));
      turn.last = now;
    }
    if (blocked) this.screenTurn = null;
    this.yaw += (this.yawGoal - this.yaw) * (1 - Math.exp(-dt * 22));
    if (Math.abs(this.yawGoal - this.yaw) < 1e-4) this.yaw = this.yawGoal;
    // 物の計算は筐体の座標で行うので、ここで回しても中の物には力がかからない。
    this.machine.rotation.set(0, this.yaw, 0);
    this.state.setValue(CraneState, 'yaw', (this.yaw * 180) / Math.PI);
  }

  // ---- ブラウザの画面(VR なし)----

  private listenToScreen(): void {
    const on = (mesh: Mesh, run: (event: PointerEvent) => void) => {
      const listener = (event: { nativeEvent?: unknown }) => {
        if (!this.active || this.visibilityState.peek() !== VisibilityState.NonImmersive) return;
        if (event.nativeEvent instanceof PointerEvent) run(event.nativeEvent);
      };
      (mesh as unknown as EventTarget).addEventListener('pointerdown', listener as unknown as EventListener);
    };
    for (const name of BUTTONS) {
      on(this.hits[name], () => {
        this.screenButton = name;
      });
    }
    on(this.cabinet, (event) => {
      if (!this.anyPressed()) this.screenTurn = { id: event.pointerId, x: event.clientX };
    });
    const move = (event: PointerEvent) => {
      if (this.screenTurn?.id !== event.pointerId) return;
      const height = this.renderer.domElement.clientHeight || 1;
      this.yawGoal += ((event.clientX - this.screenTurn.x) / height) * 4;
      this.screenTurn.x = event.clientX;
    };
    const up = () => {
      this.screenButton = null;
      this.screenTurn = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.cleanupFuncs.push(() => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    });
  }

  // ---- 描く ----

  private drawMachine(dt: number): void {
    const { sim } = this;
    this.appear = Math.min(1.4, this.appear + dt * 2.4);
    for (let i = 0; i < sim.count; i += 1) {
      if (sim.hidden[i]) continue;
      const mesh = this.plush[i];
      sim.origin(i, mesh.position);
      mesh.quaternion.fromArray(sim.q, i * 4);
      const t = Math.max(0.01, Math.min(1, this.appear - (i / sim.count) * 0.4));
      mesh.scale.setScalar(sim.scale[i] * (t >= 1 ? 1 : t * (1 + 0.5 * Math.sin(t * Math.PI))));
    }
    const top = FIELD_Y + GLASS_TOP - 0.07;
    const y = FIELD_Y + sim.y;
    this.rail.position.z = sim.z;
    this.carriage.position.x = sim.x;
    this.carriage.position.z = sim.z;
    this.hub.position.set(sim.x, y, sim.z);
    this.cable.position.set(sim.x, (top + y + 0.085) / 2, sim.z);
    this.cable.scale.y = Math.max(0.001, top - y - 0.085);
    this.armLeft.rotation.z = -sim.angle[0];
    this.armRight.rotation.z = sim.angle[1];
    this.state.setValue(CraneState, 'armX', sim.x);
    this.state.setValue(CraneState, 'armZ', sim.z);

    const side = this.accepts('x');
    const deep = this.accepts('z');
    this.guide.visible = side || deep;
    if (this.guide.visible) {
      const slide = 0.012 * Math.sin(this.blink * 6);
      this.guide.rotation.y = side ? 0 : Math.PI / 2;
      this.guide.position.set(sim.x + (side ? 0.2 + slide : 0), y + 0.03, sim.z - (side ? 0 : 0.18 + slide));
    }
  }

  private drawPrizes(dt: number): void {
    let open = 0;
    let shown = false;
    for (const w of this.won) {
      if (w.time >= PRIZE_END) continue;
      const before = w.time;
      w.time += dt;
      const t = w.time;
      if (t < PRIZE_OUT) continue;
      const mesh = this.plush[w.index];
      if (before < PRIZE_OUT) {
        this.prizes.add(mesh);
        mesh.visible = true;
        mesh.scale.setScalar(this.sim.scale[w.index]);
        this.sounds.once('prize');
      }
      if (t < PRIZE_FLY) {
        // とびらを押して、ころんと出てくる。筐体が回っていても、とびらから出る。
        const u = (t - PRIZE_OUT) / (PRIZE_FLY - PRIZE_OUT);
        this.a.set(OUTLET.x, FIELD_Y + OUTLET.y - 0.02, OUTLET.z - 0.12 + 0.26 * u);
        mesh.position.copy(this.a).applyQuaternion(this.machine.quaternion).add(this.machine.position);
        mesh.quaternion.setFromAxisAngle(this.right, -1.4 + u * 1.4).premultiply(this.machine.quaternion);
        w.from.copy(mesh.position);
        w.fromQ.copy(mesh.quaternion);
        open = Math.max(open, Math.sin(Math.min(1, u * 1.15) * Math.PI));
        continue;
      }
      if (t < PRIZE_KEEP) {
        this.showSpot(this.a);
        this.faceHead(this.a, this.q);
        const u = Math.min(1, (t - PRIZE_FLY) / (PRIZE_SHOW - PRIZE_FLY));
        const k = u * u * (3 - 2 * u);
        mesh.position.lerpVectors(w.from, this.a, k);
        mesh.position.y += Math.sin(k * Math.PI) * 0.12;
        mesh.quaternion.slerpQuaternions(w.fromQ, this.q, k);
        if (u >= 1) {
          if (!w.counted) this.count(w);
          mesh.position.y += 0.018 * Math.abs(Math.sin((t - PRIZE_SHOW) * 7)) ;
          shown = true;
          this.pop.position.copy(this.a);
          this.pop.position.y += 0.275;
          this.pop.quaternion.copy(this.q);
        }
        if (t + dt >= PRIZE_KEEP) {
          w.from.copy(mesh.position);
          w.fromQ.copy(mesh.quaternion);
        }
        continue;
      }
      this.tableSpot(w, this.a);
      this.faceHead(this.a, this.q);
      const u = Math.min(1, (t - PRIZE_KEEP) / (PRIZE_END - PRIZE_KEEP));
      const k = u * u * (3 - 2 * u);
      mesh.position.lerpVectors(w.from, this.a, k);
      mesh.position.y += Math.sin(k * Math.PI) * 0.18;
      mesh.quaternion.slerpQuaternions(w.fromQ, this.q, k);
      if (u >= 1) this.sounds.once('drop');
    }
    this.pop.visible = shown;
    this.flapOpen += (open - this.flapOpen) * Math.min(1, dt * 18);
    this.flap.rotation.x = -1.25 * this.flapOpen;
  }

  private count(w: Won): void {
    w.counted = true;
    const prize = PRIZES[ROSTER[w.index]];
    this.state.setValue(CraneState, 'score', this.score + prize.points);
    this.state.setValue(CraneState, 'won', (this.state.getValue(CraneState, 'won') ?? 0) + 1);
    this.kit.set('pop:name', SPECIES[PRIZE_SPECIES[ROSTER[w.index]]].name);
    this.kit.set('pop:points', `+${prize.points}${TEXT.points}`);
    this.showSpot(this.b);
    for (let k = 0; k < 6; k += 1) this.particles.sparkle(this.b);
    for (const hand of HANDS) this.buzz(hand, 0.7, 120);
    this.refresh();
  }

  /** 取れた子を見せる場所。顔の正面の、少し下。 */
  private showSpot(out: Vector3): void {
    out.copy(this.toMachine).multiplyScalar(0.62).add(this.neck);
    out.y = this.head.y - 0.16;
  }

  private tableSpot(w: Won, out: Vector3): void {
    const layer = Math.floor(w.slot / 6);
    const k = w.slot % 6;
    const angle = k * 1.05 + layer * 0.5 + 0.6;
    const info = SPECIES[PRIZE_SPECIES[ROSTER[w.index]]];
    const low = Math.max(info.ra - info.a[1], info.rb - info.b[1]) * this.sim.scale[w.index];
    out.set(Math.sin(angle) * 0.2, TABLE_TOP + low + layer * 0.17, Math.cos(angle) * 0.2).add(this.table.position);
  }

  private faceHead(at: Vector3, out: Quaternion): void {
    out.setFromAxisAngle(this.up, Math.atan2(this.head.x - at.x, this.head.z - at.z));
  }

  private updateShadow(): void {
    this.renderer.shadowMap.autoUpdate = false;
    this.shadowTimer -= 1;
    if (this.shadowTimer > 0) return;
    const moving = this.appear < 1.4 || this.sim.busy || this.sim.awakeCount > 0 || this.yaw !== this.yawGoal || this.won.some((w) => w.time < PRIZE_END + 0.1);
    if (moving) this.renderer.shadowMap.needsUpdate = true;
    this.shadowTimer = 2;
  }

  // ---- 文字 ----

  private updateMessage(dt: number): void {
    const before = Math.floor(this.messageTimer / 3.5);
    this.messageTimer += dt;
    if (Math.floor(this.messageTimer / 3.5) !== before) this.refresh();
  }

  private message(): string {
    // 待っている間は、操作の説明と、筐体を回せることを交互に出す。
    const alternate = Math.floor(this.messageTimer / 3.5) % 2 === 1;
    switch (this.sim.phase) {
      case Arm.WaitX:
        return alternate ? TEXT.craneTurn : TEXT.craneX;
      case Arm.MoveX:
        return TEXT.craneXGo;
      case Arm.WaitZ:
        return alternate ? TEXT.craneTurn : TEXT.craneZ;
      case Arm.MoveZ:
        return TEXT.craneZGo;
      case Arm.Spread:
      case Arm.Down:
        return TEXT.craneDown;
      case Arm.Close:
      case Arm.Up:
        return TEXT.craneUp;
      case Arm.Carry:
        return TEXT.craneCarry;
      case Arm.Open:
        return this.wonThisPlay > 0 ? TEXT.craneGot : TEXT.craneUp;
      default:
        return this.state.getValue(CraneState, 'finished') ? TEXT.craneOver : this.wonThisPlay > 0 ? TEXT.craneGot : TEXT.craneMiss;
    }
  }

  private refresh(): void {
    this.kit.set('display:message', this.message());
    this.kit.set('display:left', `${TEXT.craneLeft} ${this.left} ${TEXT.craneTimes}`);
    this.kit.set('display:score', `${TEXT.score} ${this.score}`);
    this.kit.set('board:best', `${TEXT.best} ${this.best > 0 ? `${this.best} ${TEXT.points}` : TEXT.noBest}`);
  }
}

function loadBest(): number {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
  } catch {
    return 0;
  }
}

function saveBest(score: number): void {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // 保存できない設定のブラウザでは、この回だけの記録にする。
  }
}
