import {
  type BufferGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from '@iwsdk/core';
import { KOTATSU, kotatsuHeight, moundHeight, ROOM, TREE, TV_STAND } from '../pile/room.js';
import { createPlushMaterial, plushMaterial } from './plush.scene-asset.js';
import { both, type BlobSpec, SoftBuilder } from './soft-kit.js';

/** 壁や家具で共有する材質。色は頂点カラーで付ける。 */
const solidMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
const shinyMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.15 });
/** 枝は薄いので、裏側も描く。 */
const branchMaterial = createPlushMaterial(DoubleSide);
/** 電球など、自分で光って見える物 */
const glowMaterial = new MeshBasicMaterial({ vertexColors: true });

function part(name: string, geometry: BufferGeometry, material: Mesh['material']): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.name = name;
  return mesh;
}

function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** 白い壁、木の床見切り、夜の窓、天井。床はじゅうたん。 */
export function createRoom(): Object3D {
  const { halfX, back, front, height } = ROOM;
  const depth = front - back;
  const midZ = (front + back) / 2;
  const root = new Group();
  root.name = 'Room';

  const rand = random(7);
  const carpet = new SoftBuilder();
  carpet.sheet(
    24, 24,
    (u, v, t) => t.set((u - 0.5) * halfX * 2, 0, front - v * depth),
    () => (rand() < 0.5 ? '#8b7f77' : '#83776f'),
    [70, 70],
  );
  root.add(part('Carpet', carpet.build(), plushMaterial));

  const shell = new SoftBuilder();
  const wall = '#efe8dc';
  const t = 0.06;
  shell.box([0, height / 2, back - t / 2], [halfX * 2, height, t], wall);
  shell.box([0, height / 2, front + t / 2], [halfX * 2, height, t], wall);
  both((s) => shell.box([(halfX + t / 2) * s, height / 2, midZ], [t, height, depth], wall));
  // 幅木
  const trim = '#a77f55';
  shell.box([0, 0.04, back + 0.008], [halfX * 2, 0.08, 0.016], trim);
  shell.box([0, 0.04, front - 0.008], [halfX * 2, 0.08, 0.016], trim);
  both((s) => shell.box([(halfX - 0.008) * s, 0.04, midZ], [0.016, 0.08, depth], trim));
  // 後ろのドア
  shell.box([-1.2, 1, front - 0.015], [0.84, 2, 0.03], '#c69a68');
  shell.box([-1.2, 1, front - 0.03], [0.7, 1.84, 0.02], '#d3aa79');
  // 左の窓枠とカーテン
  const wx = -halfX + 0.02;
  shell.box([wx, 1.62, -0.6], [0.05, 1.02, 1.42], '#c69a68');
  shell.box([wx + 0.026, 1.62, -0.6], [0.02, 0.92, 0.03], '#c69a68');
  shell.box([wx + 0.05, 2.2, -0.6], [0.03, 0.03, 2.1], '#7c5836');
  root.add(part('Walls', shell.build(), solidMaterial));

  const curtains = new SoftBuilder();
  for (const side of [-1, 1]) {
    curtains.sheet(
      28, 4,
      (u, v, p) => {
        const flare = 0.13 + 0.05 * v;
        p.set(wx + 0.07 + 0.022 * Math.sin(u * 40), 2.19 - v * 1.35, -0.6 + side * 0.84 + (u - 0.5) * 2 * flare);
      },
      '#b8604f',
      [8, 24],
    );
  }
  root.add(part('Curtains', curtains.build(), plushMaterial));

  const ceiling = new SoftBuilder();
  ceiling.box([0, height + 0.03, midZ], [halfX * 2, 0.06, depth], '#e9e2d5');
  root.add(part('Ceiling', ceiling.build(), solidMaterial));

  // 窓の外の夜空と月、天井の丸い明かり、壁の電球かざり
  const glow = new SoftBuilder();
  glow.box([wx + 0.018, 1.62, -0.6], [0.02, 0.9, 1.3], '#1c2f57');
  glow.blob({ p: [wx + 0.03, 1.84, -0.27], r: [0.003, 0.085, 0.085], color: '#fff2c0', seg: [18, 10] });
  for (let i = 0; i < 26; i += 1) {
    const r = 0.004 + rand() * 0.005;
    glow.blob({ p: [wx + 0.03, 1.24 + rand() * 0.76, -1.2 + rand() * 1.2], r: [0.002, r, r], color: '#e8f0ff', seg: [6, 4] });
  }
  glow.blob({ p: [0.2, height - 0.2, -0.3], r: [0.2, 0.13, 0.2], color: '#ffeccb', seg: [22, 12] });
  const bulbs = ['#ffcf66', '#ff7b6b', '#8fd18a', '#7fb4f0'];
  const wire = new SoftBuilder();
  const line: Vector3[] = [];
  for (let i = 0; i <= 44; i += 1) {
    const u = i / 44;
    const sag = 0.13 * Math.sin(((u * 4) % 1) * Math.PI);
    line.push(new Vector3(-halfX + 0.05 + u * (halfX * 2 - 0.1), 2.36 - sag, back + 0.03));
    if (i % 2 === 1) glow.blob({ p: [line[i].x, line[i].y - 0.025, line[i].z + 0.012], r: [0.015, 0.021, 0.015], color: bulbs[(i >> 1) % 4], seg: [8, 6] });
  }
  wire.sweep(line, () => 0.0035, '#3d4a3a', 4);
  root.add(part('Glow', glow.build(), glowMaterial), part('Wire', wire.build(), solidMaterial));
  return root;
}

/** ぬいぐるみの下のクッションと毛布の土台 */
export function createMound(): Object3D {
  const b = new SoftBuilder();
  const cloth = ['#6d7480', '#7b8390', '#c9bda6', '#8a5a52', '#d8cdb8', '#5c6b7c'];
  const start = -2.5;
  b.sheet(
    126, 32,
    (u, v, p) => {
      const a = start + u * 5;
      const r = 0.78 + v * 2.6;
      const x = Math.max(-ROOM.halfX, Math.min(ROOM.halfX, Math.sin(a) * r));
      const z = Math.max(ROOM.back, Math.min(ROOM.front, -Math.cos(a) * r));
      p.set(x, Math.max(0.001, moundHeight(x, z) - 0.012), z);
    },
    (u, v) => cloth[(Math.floor(u * 18) * 5 + Math.floor(v * 5) * 3) % cloth.length],
    [90, 30],
  );
  const mesh = part('Blankets', b.build(), plushMaterial);
  const root = new Group();
  root.name = 'Mound';
  root.add(mesh);
  return root;
}

/** 木の天板とグレーの布団のコタツ。上にみかんのかご。 */
export function createKotatsu(): Object3D {
  const { half, top, skirt } = KOTATSU;
  const root = new Group();
  root.name = 'Kotatsu';
  const quilt = new SoftBuilder();
  const span = half + skirt + 0.04;
  quilt.sheet(
    44, 44,
    (u, v, p) => {
      const x = (u - 0.5) * 2 * span;
      const z = (0.5 - v) * 2 * span;
      const edge = Math.max(Math.abs(x), Math.abs(z));
      const along = Math.abs(x) > Math.abs(z) ? z : x;
      const out = Math.max(0, edge - half) / skirt;
      // 外側ほど、ゆったりしたひだを付ける。
      const fold = 0.022 * Math.sin(along * 17) * Math.min(1, out * 1.4);
      const h = kotatsuHeight(KOTATSU.x + x, KOTATSU.z + z);
      p.set(x, Math.max(0.012, h + fold - 0.03), z);
    },
    (u, v) => {
      const a = Math.floor(u * 11);
      const c = Math.floor(v * 11);
      return (a + c) % 2 === 0 ? '#6f7078' : a % 2 === 0 ? '#7c7d86' : '#63646c';
    },
    [28, 28],
  );
  root.add(part('Quilt', quilt.build(), plushMaterial));

  const wood = new SoftBuilder();
  wood.box([0, top - 0.004, 0], [half * 2 + 0.06, 0.03, half * 2 + 0.06], '#7c4f30');
  wood.box([0, top + 0.012, 0], [half * 2 + 0.03, 0.006, half * 2 + 0.03], '#8a5a38');
  for (let i = -4; i <= 4; i += 1) wood.box([0, top + 0.0155, i * 0.099], [half * 2 + 0.02, 0.001, 0.003], '#6d4428');
  root.add(part('Table', wood.build(), shinyMaterial));

  // かごとみかん
  const fruit = new SoftBuilder();
  const cx = 0.28;
  const cz = 0.11;
  const y = top + 0.016;
  fruit.sheet(
    26, 5,
    (u, v, p) => {
      const a = -u * Math.PI * 2;
      const r = 0.075 + 0.035 * v;
      p.set(cx + Math.cos(a) * r, y + v * 0.05, cz + Math.sin(a) * r);
    },
    (u, v) => ((Math.floor(u * 26) + Math.floor(v * 5)) % 2 === 0 ? '#c99a5b' : '#a8783e'),
  );
  fruit.sheet(
    26, 5,
    (u, v, p) => {
      const a = u * Math.PI * 2;
      const r = 0.071 + 0.035 * v;
      p.set(cx + Math.cos(a) * r, y + 0.003 + v * 0.047, cz + Math.sin(a) * r);
    },
    '#a8783e',
  );
  for (const [x, up, z] of [[-0.04, 0.038, -0.025], [0.042, 0.038, -0.02], [0, 0.038, 0.045], [0.002, 0.082, 0]]) {
    const orange: BlobSpec = { p: [cx + x, y + up, cz + z], r: [0.038, 0.031, 0.038], color: '#f3922b', seg: [14, 9] };
    fruit.blob(orange);
    fruit.blob({ p: [cx + x, y + up + 0.03, cz + z], r: [0.006, 0.003, 0.006], color: '#4f8b3a', seg: [6, 4] });
  }
  root.add(part('Mikan', fruit.build(), shinyMaterial));
  return root;
}

/** テレビと台。画面には UI のパネルを重ねる。 */
export function createTv(): Object3D {
  const root = new Group();
  root.name = 'TV';
  const b = new SoftBuilder();
  const { halfX, halfZ, top } = TV_STAND;
  b.box([0, top / 2 + 0.02, 0], [halfX * 2, top - 0.04, halfZ * 2], '#8d6442');
  b.box([0, top, 0], [halfX * 2 + 0.04, 0.03, halfZ * 2 + 0.03], '#7a5334');
  both((s) => b.box([halfX * 0.5 * s, top / 2, halfZ + 0.006], [halfX * 0.94, top - 0.13, 0.014], '#9c7450'));
  root.add(part('Stand', b.build(), solidMaterial));
  const tv = new SoftBuilder();
  tv.box([0, top + 0.03, 0], [0.5, 0.025, 0.24], '#1b1c20');
  tv.box([0, top + 0.16, -0.03], [0.1, 0.28, 0.05], '#1b1c20');
  tv.box([0, top + 0.74, 0], [1.62, 0.96, 0.05], '#1b1c20');
  root.add(part('Screen', tv.build(), shinyMaterial));
  return root;
}

/** えんじ色と金の玉を飾ったクリスマスツリー */
export function createTree(): Object3D {
  const root = new Group();
  root.name = 'Christmas Tree';
  const rand = random(24);
  const green = new SoftBuilder();
  const shades = ['#2f5f3c', '#3b7148', '#28523a'];
  const tiers = 13;
  const points: { p: Vector3; a: number }[] = [];
  for (let k = 0; k < tiers; k += 1) {
    const f = k / (tiers - 1);
    const y = 0.42 + f * 1.36;
    const r = (TREE.radius + 0.06) * (1 - f * 0.86);
    const drop = 0.17 - f * 0.05;
    const spikes = Math.round(30 - f * 16);
    const turn = rand() * 6;
    // 枝の束: 先のとがった星形のかさ
    green.sheet(
      spikes * 4, 3,
      (u, v, p) => {
        const a = turn + u * Math.PI * 2;
        const jag = 0.5 + 0.5 * Math.cos(u * spikes * Math.PI * 2);
        // 1 本おきに長さを変えて、もみの葉らしくばらけさせる。
        const long = 0.9 + 0.1 * Math.sin(Math.floor(u * spikes) * 2.4 + k);
        const reach = r * (0.05 + v * (0.6 + 0.46 * jag) * long);
        p.set(Math.cos(a) * reach, y + 0.13 * (1 - v) - drop * v * v * (1.15 - 0.5 * jag), Math.sin(a) * reach);
      },
      (u, v) => (v > 0.9 ? '#5c9464' : shades[Math.floor(u * spikes * 2) % 3]),
      [spikes, 3],
    );
    const count = Math.max(1, Math.round(7 * (1 - f)));
    for (let i = 0; i < count; i += 1) {
      const a = turn + ((i + (k % 2) * 0.5) / count) * Math.PI * 2;
      points.push({ p: new Vector3(Math.cos(a) * r * 0.98, y - drop * 0.95, Math.sin(a) * r * 0.98), a });
    }
  }
  root.add(part('Branches', green.build(), branchMaterial));

  const wood = new SoftBuilder();
  wood.sweep([new Vector3(0, 0.12, 0), new Vector3(0, 0.9, 0), new Vector3(0, 1.75, 0)], (t) => 0.045 * (1 - 0.6 * t), '#6a4a2e', 8);
  wood.blob({ p: [0, 0.13, 0], r: [0.17, 0.14, 0.17], color: '#8c3b37', pow: 0.6, taper: 0.15, seg: [18, 8] });
  root.add(part('Trunk', wood.build(), solidMaterial));

  const balls = new SoftBuilder();
  const glow = new SoftBuilder();
  const colors = ['#8c2636', '#d8bf87', '#a63444', '#c7c9cf'];
  points.forEach(({ p }, i) => {
    if (i % 3 === 2) {
      glow.blob({ p: [p.x * 0.94, p.y + 0.03, p.z * 0.94], r: [0.012, 0.016, 0.012], color: ['#ffd873', '#ff8a78', '#9be0a0'][i % 9 === 2 ? 0 : i % 9 === 5 ? 1 : 2], seg: [7, 5] });
    } else {
      const r = 0.03 + (i % 4) * 0.004;
      balls.blob({ p: [p.x, p.y - r * 0.7, p.z], r: [r, r, r], color: colors[i % 4], seg: [10, 7] });
      balls.blob({ p: [p.x, p.y + r * 0.35, p.z], r: [0.007, 0.007, 0.007], color: '#b89a55', seg: [6, 4] });
    }
  });
  root.add(part('Ornaments', balls.build(), shinyMaterial));
  // てっぺんの星
  const star: BlobSpec = { p: [0, 1.98, 0], r: [0.1, 0.1, 0.028], color: '#ffd45e', seg: [40, 8], rot: [Math.PI / 2, 0, 0] };
  glow.blob({ ...star, r: [0.1, 0.028, 0.1], ripple: { count: 5, depth: 0.52 } });
  root.add(part('Lights', glow.build(), glowMaterial));
  return root;
}
