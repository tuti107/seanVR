import {
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from '@iwsdk/core';
import {
  ARM, CHUTE, FIELD_Y, FINGER, FORK, GLASS_TOP, HALF, HUB_TOP, OUTLET,
} from '../crane/machine.js';
import { both, SoftBuilder } from './soft-kit.js';

const bodyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.05 });
const metalMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 });
const clothMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
const glowMaterial = new MeshBasicMaterial({ vertexColors: true });
const glassMaterial = new MeshStandardMaterial({
  color: '#dff4ff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.09, depthWrite: false,
});
const acrylicMaterial = new MeshStandardMaterial({
  color: '#ff9ac4', roughness: 0.15, metalness: 0, transparent: true, opacity: 0.38, depthWrite: false, side: DoubleSide,
});

function part(name: string, geometry: BufferGeometry, material: Mesh['material'], parent?: Object3D): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  parent?.add(mesh);
  return mesh;
}

/** 影を落とすのは、本体の台とアームだけ。ガラスや屋根が落とすと中が暗くなる。 */
function shadows(mesh: Mesh, cast: boolean): Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = !(mesh.material as MeshStandardMaterial).transparent;
  return mesh;
}

const PINK = '#ef5f93';
const CREAM = '#fff3e2';
const TEAL = '#43bfc0';
const YELLOW = '#ffcf4d';

/**
 * クレーンゲームの筐体。原点は床の中心、+z が正面。
 * 動く部品は名前で取り出す: Rail(z へ動く)、Carriage(x へ動く)、Cable、Hub、
 * Arm Left / Arm Right(腕の根もとで回る)、Flap(景品のとびら)、Guide(次に動く向きの矢印)。
 */
export function createCrane(): Object3D {
  const root = new Group();
  root.name = 'Crane';
  const w = HALF * 2;
  const outer = HALF + 0.02;
  const top = FIELD_Y + GLASS_TOP;

  // ---- 台 ----
  const base = new SoftBuilder();
  const depth = CHUTE.x + HALF;
  // 景品口の穴を残して、床を 2 枚に分ける。
  base.box([(CHUTE.x + HALF) / 2, FIELD_Y - 0.015, 0], [HALF - CHUTE.x, 0.03, w], TEAL);
  base.box([-HALF + depth / 2, FIELD_Y - 0.015, (CHUTE.z - HALF) / 2], [depth, 0.03, HALF + CHUTE.z], TEAL);
  root.add(shadows(part('Field', base.build(), clothMaterial), false));

  const shell = new SoftBuilder();
  const height = FIELD_Y - 0.03;
  // 正面は、景品のとびらを残して張る。
  const door = { x: OUTLET.x, y: FIELD_Y + OUTLET.y, w: 0.3, h: 0.27 };
  const left = -outer;
  const front = outer;
  const dl = door.x - door.w / 2;
  const dr = door.x + door.w / 2;
  const db = door.y - door.h / 2;
  const dt = door.y + door.h / 2;
  shell.box([(left + dl) / 2, height / 2 + 0.03, front], [dl - left, height, 0.02], PINK);
  shell.box([(dr + outer) / 2, height / 2 + 0.03, front], [outer - dr, height, 0.02], PINK);
  shell.box([door.x, (db + 0.03) / 2, front], [door.w, db - 0.03, 0.02], PINK);
  shell.box([door.x, (dt + height + 0.03) / 2, front], [door.w, height + 0.03 - dt, 0.02], PINK);
  shell.box([0, height / 2 + 0.03, -outer], [outer * 2, height, 0.02], PINK);
  both((s) => shell.box([outer * s, height / 2 + 0.03, 0], [0.02, height, outer * 2], PINK));
  // 足もとと上の帯
  shell.box([0, 0.03, 0], [outer * 2 + 0.03, 0.06, outer * 2 + 0.03], '#5b3350');
  // 帯は本体の面(outer + 0.01)より外へ出す。同じ面に重ねると、回したときにちらつく。
  for (const [x, z, sx, sz] of frame(outer + 0.005, 0.022)) shell.box([x, FIELD_Y - 0.035, z], [sx, 0.075, sz], CREAM);
  // とびらの枠
  shell.box([door.x, dt + 0.012, front + 0.008], [door.w + 0.05, 0.026, 0.03], YELLOW);
  shell.box([door.x, db - 0.012, front + 0.02], [door.w + 0.05, 0.026, 0.055], YELLOW);
  both((s) => shell.box([door.x + (door.w / 2 + 0.012) * s, door.y, front + 0.008], [0.026, door.h, 0.03], YELLOW));
  // 正面の飾り: 星と丸
  for (let i = 0; i < 4; i += 1) {
    const x = 0.04 + i * 0.115;
    shell.blob({ p: [x, 0.46 - (i % 2) * 0.12, front + 0.012], r: [0.042, 0.006, 0.042], rot: [Math.PI / 2, 0, 0], color: i % 2 ? CREAM : YELLOW, seg: [30, 5], ripple: i % 2 ? undefined : { count: 5, depth: 0.42 } });
  }
  root.add(shadows(part('Body', shell.build(), bodyMaterial), true));

  // 景品口の内側
  const duct = new SoftBuilder();
  const dark = '#7a4467';
  const deep = FIELD_Y - 0.03 - 0.1;
  const ductY = 0.1 + deep / 2;
  duct.box([CHUTE.x + 0.006, ductY, (CHUTE.z + HALF) / 2], [0.012, deep, HALF - CHUTE.z], dark);
  duct.box([-HALF + depth / 2, ductY, CHUTE.z - 0.006], [depth, deep, 0.012], dark);
  duct.box([-HALF + 0.004, ductY, (CHUTE.z + HALF) / 2], [0.012, deep, HALF - CHUTE.z], dark);
  duct.box([-HALF + depth / 2, 0.112, (CHUTE.z + HALF) / 2], [depth - 0.004, 0.02, HALF - CHUTE.z - 0.004], '#5b3350');
  root.add(shadows(part('Duct', duct.build(), clothMaterial), false));

  // 景品口の低い壁(透明なピンク)
  const guard = new SoftBuilder();
  const gy = FIELD_Y + CHUTE.wall / 2;
  guard.box([CHUTE.x, gy, (CHUTE.z + HALF) / 2], [CHUTE.thick, CHUTE.wall, HALF - CHUTE.z], '#ffffff');
  guard.box([-HALF + depth / 2, gy, CHUTE.z], [depth, CHUTE.wall, CHUTE.thick], '#ffffff');
  part('Guard', guard.build(), acrylicMaterial, root).renderOrder = -2;
  const lip = new SoftBuilder();
  lip.box([CHUTE.x, FIELD_Y + CHUTE.wall, (CHUTE.z + HALF) / 2], [0.014, 0.01, HALF - CHUTE.z], '#ff6fa6');
  lip.box([-HALF + depth / 2, FIELD_Y + CHUTE.wall, CHUTE.z], [depth, 0.01, 0.014], '#ff6fa6');

  // ---- ガラスと柱と屋根 ----
  const glass = new SoftBuilder();
  const gh = GLASS_TOP;
  glass.box([0, FIELD_Y + gh / 2, HALF + 0.006], [w, gh, 0.006], '#ffffff');
  glass.box([0, FIELD_Y + gh / 2, -HALF - 0.006], [w, gh, 0.006], '#ffffff');
  both((s) => glass.box([(HALF + 0.006) * s, FIELD_Y + gh / 2, 0], [0.006, gh, w], '#ffffff'));
  const pane = part('Glass', glass.build(), glassMaterial);
  // 画面のパネルより先に描く。後だと、手前のパネルにガラスが重なって見える。
  pane.renderOrder = -1;
  root.add(pane);

  const posts = new SoftBuilder();
  both((sx) => both((sz) => posts.box([outer * sx, FIELD_Y + gh / 2, outer * sz], [0.03, gh, 0.03], CREAM)));
  root.add(shadows(part('Posts', posts.build(), bodyMaterial), false));

  const roof = new SoftBuilder();
  roof.box([0, top + 0.07, 0], [outer * 2 + 0.02, 0.14, outer * 2 + 0.02], PINK);
  roof.box([0, top + 0.15, 0], [outer * 2 - 0.1, 0.03, outer * 2 - 0.1], CREAM);
  root.add(shadows(part('Roof', roof.build(), bodyMaterial), false));

  // 光る飾り
  const glow = lip;
  for (const [x, z, sx, sz] of frame(outer + 0.014)) {
    glow.box([x, top + 0.012, z], [sx, 0.012, sz], '#fff0a8');
    glow.box([x, top + 0.128, z], [sx, 0.012, sz], '#8ff0ff');
  }
  const bulbs = ['#ffe07a', '#ffffff', '#8ff0ff', '#ffb0d0'];
  for (let side = 0; side < 4; side += 1) {
    for (let i = 0; i < 9; i += 1) {
      const u = -outer + 0.07 + (i / 8) * (outer * 2 - 0.14);
      const d = outer + 0.014;
      const [x, z] = side === 0 ? [u, d] : side === 1 ? [u, -d] : side === 2 ? [d, u] : [-d, u];
      glow.blob({ p: [x, top + 0.07, z], r: [0.017, 0.017, 0.017], color: bulbs[(i + side) % 4], seg: [8, 6] });
    }
  }
  both((sx) => both((sz) => glow.box([(outer - 0.02) * sx, FIELD_Y + gh / 2, (outer - 0.02) * sz], [0.006, gh - 0.04, 0.006], '#fff6d8')));
  root.add(part('Glow', glow.build(), glowMaterial));

  // ---- とびら ----
  const flap = new Group();
  flap.name = 'Flap';
  flap.position.set(door.x, dt, front + 0.004);
  const flapPlate = new SoftBuilder();
  flapPlate.box([0, -door.h / 2, 0], [door.w - 0.01, door.h - 0.01, 0.006], '#ffffff');
  part('Flap Plate', flapPlate.build(), acrylicMaterial, flap).renderOrder = -2;
  root.add(flap);

  // ---- 動く部品 ----
  const rails = new SoftBuilder();
  both((s) => rails.box([(HALF - 0.02) * s, top - 0.03, 0], [0.02, 0.024, w - 0.01], '#b9c0cb'));
  root.add(shadows(part('Side Rails', rails.build(), metalMaterial), false));
  const railBar = new SoftBuilder();
  railBar.box([0, 0, 0.03], [w - 0.03, 0.016, 0.014], '#c9d0da');
  railBar.box([0, 0, -0.03], [w - 0.03, 0.016, 0.014], '#c9d0da');
  const rail = shadows(part('Rail', railBar.build(), metalMaterial), false);
  rail.position.y = top - 0.045;
  root.add(rail);

  const box = new SoftBuilder();
  box.box([0, 0, 0], [0.13, 0.04, 0.11], YELLOW);
  box.box([0, -0.026, 0], [0.07, 0.014, 0.07], '#8b93a1');
  const carriage = shadows(part('Carriage', box.build(), bodyMaterial), false);
  carriage.position.y = top - 0.06;
  root.add(carriage);

  const cable = part('Cable', new CylinderGeometry(0.009, 0.009, 1, 8), metalMaterial);
  // 色は頂点カラーの材質に合わせて、別の材質にする。
  cable.material = new MeshStandardMaterial({ color: '#aab1bd', roughness: 0.35, metalness: 0.5 });
  root.add(cable);
  root.add(createHub());

  const arrow = new SoftBuilder();
  arrow.sweep([new Vector3(-0.05, 0, 0), new Vector3(0.02, 0, 0)], () => 0.009, '#fff27a', 8);
  arrow.sweep([new Vector3(0.015, 0, 0), new Vector3(0.062, 0, 0)], (t) => 0.026 * (1 - t) + 0.001, '#fff27a', 10);
  const guide = part('Guide', arrow.build(), glowMaterial);
  root.add(guide);
  return root;
}

/** まわりを囲む 4 本の帯。角もふさぐ。[x, z, 幅, 奥行き] */
function frame(half: number, thick = 0.012): [number, number, number, number][] {
  const long = half * 2 + thick;
  const short = half * 2 - thick;
  return [
    [0, half, long, thick],
    [0, -half, long, thick],
    [half, 0, thick, short],
    [-half, 0, thick, short],
  ];
}

/** UFO の形のアーム。原点は腕の根もとの高さ。 */
function createHub(): Object3D {
  const hub = new Group();
  hub.name = 'Hub';
  hub.position.y = FIELD_Y + HUB_TOP;
  const disc = new SoftBuilder();
  disc.blob({ p: [0, 0.036, 0], r: [0.112, 0.03, 0.09], color: CREAM, seg: [28, 10], pow: 0.9 });
  disc.blob({ p: [0, 0.018, 0], r: [0.07, 0.028, 0.06], color: PINK, seg: [22, 8] });
  disc.blob({ p: [0, 0.058, 0], r: [0.052, 0.04, 0.048], color: TEAL, seg: [20, 10] });
  shadows(part('Saucer', disc.build(), bodyMaterial, hub), true);
  const lamps = new SoftBuilder();
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    lamps.blob({ p: [Math.cos(a) * 0.108, 0.036, Math.sin(a) * 0.087], r: [0.009, 0.009, 0.009], color: i % 2 ? '#fff27a' : '#8ff0ff', seg: [8, 6] });
  }
  part('Lamps', lamps.build(), glowMaterial, hub);

  for (const side of [-1, 1]) {
    const b = new SoftBuilder();
    // 根もとを原点にした、閉じた形
    const at = (i: number, z: number) => new Vector3(side * (ARM[i][0] - ARM[0][0]), ARM[i][1] - ARM[0][1], z);
    const steel = '#dfe5ee';
    b.sweep([at(0, 0), at(0, 0).lerp(at(1, 0), 0.5), at(1, 0)], () => 0.012, steel, 8);
    b.sweep([at(1, -FORK), at(1, 0), at(1, FORK)], () => 0.0105, steel, 8);
    both((s) => {
      const z = FORK * s;
      const wrist = at(2, z);
      b.sweep(
        [at(1, z), at(1, z).lerp(wrist, 0.85), wrist.clone().lerp(at(3, z), 0.12), at(3, z)],
        () => FINGER, steel, 8,
      );
      // 先のゴム
      b.sweep([wrist.clone().lerp(at(3, z), 0.72), at(3, z)], () => FINGER * 1.35, YELLOW, 8);
    });
    b.sweep([at(2, -FORK), at(2, FORK)], () => FINGER * 0.9, steel, 7);
    b.blob({ p: [0, 0, 0], r: [0.019, 0.019, 0.022], color: PINK, seg: [12, 8] });
    const arm = shadows(part(side < 0 ? 'Arm Left' : 'Arm Right', b.build(), metalMaterial, hub), true);
    arm.position.set(side * ARM[0][0], ARM[0][1], 0);
  }
  return hub;
}

/** 操作台のボタンの場所。原点は台の中心の上の面、+z がプレイヤー側。 */
export const BUTTON_X = -0.072;
export const BUTTON_Z = 0.072;
export const BUTTON_RADIUS = 0.034;
export const BUTTON_TOP = 0.026;

/** 体の前に浮かぶ操作台。光るふたは Cap X / Cap Z、まわりの光は Ring X / Ring Z。 */
export function createConsole(): Object3D {
  const root = new Group();
  root.name = 'Console';
  const b = new SoftBuilder();
  b.box([0, -0.016, 0], [0.31, 0.028, 0.125], CREAM);
  b.box([0, -0.034, 0], [0.29, 0.012, 0.11], PINK);
  both((s) => b.sweep([new Vector3(0.155 * s, -0.016, -0.058), new Vector3(0.155 * s, -0.016, 0.058)], () => 0.0165, PINK, 10));
  for (const x of [BUTTON_X, BUTTON_Z]) {
    b.blob({ p: [x, 0.001, 0.004], r: [0.046, 0.007, 0.046], color: '#5b3350', seg: [26, 6] });
  }
  root.add(part('Deck', b.build(), bodyMaterial));

  for (const [name, x, color] of [['X', BUTTON_X, '#e8202f'], ['Z', BUTTON_Z, '#1f74e8']] as const) {
    const cap = new Group();
    cap.name = `Cap ${name}`;
    cap.position.set(x, 0, 0.004);
    const dome = new SoftBuilder();
    dome.blob({ p: [0, 0.008, 0], r: [BUTTON_RADIUS * 1.08, BUTTON_TOP - 0.008, BUTTON_RADIUS * 1.08], color: '#ffffff', seg: [28, 12] });
    const material = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.2, roughness: 0.25 });
    const lamp = part(`Lamp ${name}`, dome.build(), material, cap);
    lamp.castShadow = false;
    // 向きの矢印。横は右、奥は前。
    const mark = new SoftBuilder();
    const dir = name === 'X' ? new Vector3(1, 0, 0) : new Vector3(0, 0, -1);
    const y = BUTTON_TOP + 0.0005;
    const point = (d: number, side = 0) => new Vector3(dir.x * d + dir.z * side, y - 0.004 * Math.abs(d) / 0.02, dir.z * d - dir.x * side);
    mark.sweep([point(-0.016), point(-0.008), point(0), point(0.008), point(0.015)], () => 0.0026, '#ffffff', 6);
    mark.sweep([point(0.004, 0.012), point(0.017)], () => 0.0026, '#ffffff', 6);
    mark.sweep([point(0.004, -0.012), point(0.017)], () => 0.0026, '#ffffff', 6);
    part(`Mark ${name}`, mark.build(), glowMaterial, cap);
    root.add(cap);
  }
  return root;
}

/** 上が平らな丸い板 */
function disc(b: SoftBuilder, y0: number, y1: number, r: number, color: string): void {
  const profile = [[0, y1], [r - 0.006, y1], [r, y1 - 0.006], [r, y0 + 0.004], [r - 0.004, y0], [0, y0]];
  for (let k = 0; k < profile.length - 1; k += 1) {
    b.sheet(36, 1, (u, v, p) => {
      const a = -u * Math.PI * 2;
      const rr = profile[k][0] + (profile[k + 1][0] - profile[k][0]) * v;
      p.set(Math.sin(a) * rr, profile[k][1] + (profile[k + 1][1] - profile[k][1]) * v, Math.cos(a) * rr);
    }, color);
  }
}

/** とれたぬいぐるみを並べる丸いテーブル。 */
export const TABLE_TOP = 0.66;
export function createPrizeTable(): Object3D {
  const root = new Group();
  root.name = 'Prize Table';
  const b = new SoftBuilder();
  disc(b, TABLE_TOP - 0.022, TABLE_TOP, 0.3, CREAM);
  disc(b, TABLE_TOP - 0.044, TABLE_TOP - 0.022, 0.31, PINK);
  b.sweep([new Vector3(0, 0.01, 0), new Vector3(0, TABLE_TOP - 0.075, 0)], () => 0.035, TEAL, 14);
  disc(b, 0, 0.03, 0.19, PINK);
  root.add(shadows(part('Table', b.build(), bodyMaterial), true));
  return root;
}

export const ARCADE = { halfX: 3.1, back: -4.0, front: 2.8, height: 2.9 } as const;

/** ゲームセンターの部屋。まわりに別の筐体が光っている。 */
export function createArcade(): Object3D {
  const { halfX, back, front, height } = ARCADE;
  const depth = front - back;
  const midZ = (front + back) / 2;
  const root = new Group();
  root.name = 'Arcade';
  let state = 11;
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const floor = new SoftBuilder();
  const tones = ['#2b2f63', '#2b2f63', '#262a5a', '#30356d'];
  // 面ごとに 1 色にするため、1 枚ずつ置く。
  const nx = 14;
  const nz = 15;
  for (let i = 0; i < nx; i += 1) {
    for (let j = 0; j < nz; j += 1) {
      floor.box(
        [-halfX + ((i + 0.5) / nx) * halfX * 2, -0.01, back + ((j + 0.5) / nz) * depth],
        [(halfX * 2) / nx, 0.02, depth / nz],
        tones[Math.floor(rand() * 4)],
      );
    }
  }
  const confetti = ['#ff7fb0', '#ffd45e', '#63d6d8', '#9a8cff'];
  for (let i = 0; i < 90; i += 1) {
    const x = (rand() - 0.5) * halfX * 1.95;
    const z = back + rand() * depth;
    const s = 0.03 + rand() * 0.05;
    floor.box([x, 0.0006, z], [s * 1.8, 0.001, s * 0.7], confetti[i % 4], [0, rand() * 3, 0]);
  }
  root.add(shadows(part('Floor', floor.build(), clothMaterial), false));

  const shell = new SoftBuilder();
  const t = 0.06;
  const wall = '#4a3a78';
  shell.box([0, height / 2, back - t / 2], [halfX * 2, height, t], wall);
  shell.box([0, height / 2, front + t / 2], [halfX * 2, height, t], wall);
  both((s) => shell.box([(halfX + t / 2) * s, height / 2, midZ], [t, height, depth], wall));
  shell.box([0, height + t / 2, midZ], [halfX * 2, t, depth], '#2c2650');
  const glow = new SoftBuilder();
  const neon = (y: number, color: string) => {
    glow.box([0, y, back + 0.02], [halfX * 2 - 0.1, 0.025, 0.02], color);
    glow.box([0, y, front - 0.02], [halfX * 2 - 0.1, 0.025, 0.02], color);
    both((s) => glow.box([(halfX - 0.02) * s, y, midZ], [0.02, 0.025, depth - 0.1], color));
  };
  neon(2.42, '#ff79b8');
  neon(2.34, '#6fe3ff');
  neon(0.1, '#7a6cff');
  for (const x of [-1.7, 0, 1.7]) {
    for (const z of [-2.8, -0.9, 1.2]) glow.blob({ p: [x, height - 0.02, z], r: [0.24, 0.03, 0.24], color: '#fff1cf', seg: [22, 6] });
  }
  // 奥の壁の大きな星と月
  const star = (x: number, y: number, r: number, color: string) =>
    glow.blob({ p: [x, y, back + 0.03], r: [r, 0.015, r], rot: [Math.PI / 2, 0, 0], color, seg: [40, 5], ripple: { count: 5, depth: 0.45 } });
  star(-1.0, 2.1, 0.13, '#ffe07a');
  star(1.0, 2.1, 0.13, '#ffe07a');
  star(0, 2.14, 0.18, '#ffb0d0');

  // 壁ぎわの筐体(遠くの飾りなので、簡単な形)
  const colors = [['#3fb6c4', '#fff3e2'], ['#ffb13d', '#fff3e2'], ['#8a6cf0', '#ffe0ef'], ['#ef5f93', '#e9fbff'], ['#58b86c', '#fff3e2']];
  const toys = ['#f0c27a', '#f7f5ee', '#8f949b', '#ff9ac4', '#5aa7de', '#d2362f', '#7fd18a'];
  const cabinet = (x: number, z: number, turn: number, k: number) => {
    const [main, light] = colors[k % colors.length];
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const put = (px: number, py: number, pz: number): [number, number, number] => [x + px * c + pz * s, py, z - px * s + pz * c];
    const rot: [number, number, number] = [0, turn, 0];
    shell.box(put(0, 0.38, 0), [0.8, 0.76, 0.7], main, rot);
    shell.box(put(0, 1.78, 0), [0.82, 0.24, 0.72], main, rot);
    shell.box(put(0, 0.79, 0.02), [0.82, 0.05, 0.72], '#fff3e2', rot);
    both((e) => shell.box(put(0.389 * e, 1.24, 0.33), [0.03, 0.86, 0.03], '#fff3e2', rot));
    both((e) => shell.box(put(0.39 * e, 1.24, 0), [0.02, 0.86, 0.68], main, rot));
    glow.box(put(0, 1.24, -0.3), [0.76, 0.84, 0.02], light, rot);
    glow.box(put(0, 1.78, 0.366), [0.7, 0.13, 0.01], light, rot);
    for (let i = 0; i < 9; i += 1) {
      const r = 0.075 + rand() * 0.03;
      const px = -0.27 + (i % 5) * 0.135;
      const py = 0.81 + r * (i < 5 ? 0.9 : 2.3);
      const color = toys[Math.floor(rand() * toys.length)];
      shell.blob({ p: put(px + (i < 5 ? 0 : 0.07), py, 0.06 + rand() * 0.12), r: [r, r, r], color, seg: [10, 7] });
      shell.blob({ p: put(px + (i < 5 ? 0 : 0.07), py + r * 1.15, 0.1), r: [r * 0.75, r * 0.7, r * 0.7], color, seg: [9, 6] });
    }
    shell.box(put(0.1, 1.5, 0), [0.16, 0.04, 0.12], '#d5dbe4', rot);
    both((e) => shell.box(put(0.1 + 0.07 * e, 1.42, 0), [0.015, 0.16, 0.03], '#d5dbe4', rot));
  };
  [-2.1, -1.05, 0, 1.05, 2.1].forEach((x, i) => cabinet(x, back + 0.42, 0, i));
  [-2.6, -1.5, -0.4, 0.7, 1.8].forEach((z, i) => {
    cabinet(-halfX + 0.42, z, Math.PI / 2, i + 2);
    cabinet(halfX - 0.42, z, -Math.PI / 2, i + 1);
  });
  [-1.6, -0.4, 0.8].forEach((x, i) => cabinet(x, front - 0.42, Math.PI, i + 3));
  root.add(shadows(part('Walls And Machines', shell.build(), bodyMaterial), false));
  root.add(part('Neon', glow.build(), glowMaterial));
  return root;
}
