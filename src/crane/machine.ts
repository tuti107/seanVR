/** UFOキャッチャーの寸法。見た目と動きの計算で共有する。座標は筐体の中心の床(景品がのる面)が原点。 */

/** ガラスの内側の半分の幅(m)。+z がプレイヤー側。 */
export const HALF = 0.48;
/** 部屋の床から、景品がのる面までの高さ */
export const FIELD_Y = 0.74;
/** ガラスの上の端(景品がのる面から) */
export const GLASS_TOP = 0.86;
/** 景品口。手前の左すみ。 */
export const CHUTE = { x: -0.12, z: 0.14, wall: 0.12, thick: 0.008, bottom: -0.42 } as const;
/** 景品口の真ん中。アームはここから出発し、ここへ戻る。 */
export const HOME = { x: -0.29, z: 0.3 } as const;
/** アームが動ける範囲の端 */
export const REACH = { x: 0.36, z: -0.4 } as const;
/** アームの根もとの高さ: 上がりきったとき、下がりきったとき */
export const HUB_TOP = 0.66;
export const HUB_LOW = 0.268;
/** 景品が出てくる所(筐体の前面の下) */
export const OUTLET = { x: -0.29, y: -0.47, z: 0.5 } as const;

/** 爪の形。[x, y] を根もとから先へ並べた、右側・閉じた状態。 */
export const ARM: readonly (readonly [number, number])[] = [
  [0.05, 0],
  [0.128, -0.085],
  [0.108, -0.205],
  [0.012, -0.252],
];
/** 爪は 1 本の腕の先で 2 本に分かれている。中心からの距離。 */
export const FORK = 0.042;
export const FINGER = 0.008;
export const OPEN_ANGLE = 0.42;

/** 壁ぎわでは、ガラスに当たらない所までしか開かない。x はアームの位置。 */
export function widest(side: Side, x: number): number {
  const room = HALF - 0.012 - side * x;
  const [px, py] = ARM[0];
  const [wx, wy] = ARM[2];
  const long = Math.hypot(wx - px, wy - py);
  const at = Math.atan2(wx - px, py - wy);
  return Math.max(0, Math.min(OPEN_ANGLE, Math.asin(Math.min(1, (room - px) / long)) - at));
}

export type Side = 1 | -1;

/** 腕を angle だけ開いたときの点。アームの根もとからの位置。 */
export function armPoint(side: Side, index: number, angle: number, out: [number, number]): [number, number] {
  const [px, py] = ARM[0];
  const [x, y] = ARM[index];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  out[0] = side * (px + (x - px) * c - (y - py) * s);
  out[1] = py + (x - px) * s + (y - py) * c;
  return out;
}
