/** 部屋の寸法と、動かない物の当たり判定。見た目(room.scene-asset.ts)と共有する。 */

export const ROOM = { halfX: 2.6, back: -2.75, front: 2.3, height: 2.5 } as const;

/** コタツ。天板の上に見本のショーンぬいぐるみを座らせる。 */
export const KOTATSU = {
  x: 0,
  z: -1.35,
  half: 0.44,
  top: 0.4,
  /** 布団が床に広がる幅 */
  skirt: 0.3,
} as const;

export const TREE = { x: 1.95, z: -2.1, radius: 0.5 } as const;
export const TV_STAND = { x: 0, z: -2.52, halfX: 0.85, halfZ: 0.23, top: 0.46 } as const;

/** 動かない球(大きなぬいぐるみ、見本、みかんのかご)。[x, y, z, 半径] */
export const STATIC_BALLS: readonly (readonly [number, number, number, number])[] = [
  // 大きなぬいぐるみ。場所は main.iwsdk.scene.json の giant-* と合わせる。
  [-1.8, 0.92, -2.2, 0.32],
  [-1.8, 1.44, -2.2, 0.32],
  [2.15, 0.85, 0.35, 0.26],
  [2.15, 1.27, 0.35, 0.26],
  [-2.2, 0.85, 0.7, 0.26],
  [-2.2, 1.2, 0.7, 0.22],
  [-0.02, 0.5, -1.4, 0.13],
  [-0.02, 0.68, -1.4, 0.12],
  [0.28, 0.44, -1.24, 0.13],
];

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** クッションと毛布でできた土台の高さ。この上にぬいぐるみが積もる。 */
export function moundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const angle = Math.abs(Math.atan2(x, -z));
  const sides = smooth(0.42, 0.95, angle) * (1 - smooth(2.0, 2.45, angle));
  const rise = smooth(0.8, 2.15, r);
  const lumps = 0.05 * Math.sin(x * 3.1 + 1.3) * Math.sin(z * 2.7 + 0.4);
  // テレビの前は低く、左右は高く。
  return Math.max(0, rise * (0.66 * sides + 0.1) + lumps * rise * sides);
}

/** コタツ(天板と布団)の高さ。外側は 0。 */
export function kotatsuHeight(x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x - KOTATSU.x) - KOTATSU.half);
  const dz = Math.max(0, Math.abs(z - KOTATSU.z) - KOTATSU.half);
  const d = Math.hypot(dx, dz) / KOTATSU.skirt;
  if (d >= 1) return 0;
  return KOTATSU.top * (1 - d) ** 0.75;
}

export function groundHeight(x: number, z: number): number {
  return Math.max(moundHeight(x, z), kotatsuHeight(x, z));
}
