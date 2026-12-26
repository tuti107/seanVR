/** ぬいぐるみの種類。山の計算(配置・物理)で使う数値だけを持つ。 */

export type Vec3 = readonly [number, number, number];

export interface Species {
  id: string;
  /** つかんだときに表示する名前 */
  name: string;
  /** 山に入れる数 */
  count: number;
  /** 特にお気に入りの 3 種類 */
  favorite?: boolean;
  /** ショーンぬいぐるみと少し似ている */
  decoy?: boolean;
  /** 物理計算で使う 2 つの球。中心と半径(m)。a が胴、b が頭。 */
  a: Vec3;
  ra: number;
  b: Vec3;
  rb: number;
  /** 大きさのばらつき */
  scale: readonly [number, number];
}

const SITTING = {
  a: [0, -0.005, 0.015] as Vec3,
  ra: 0.1,
  b: [0, 0.165, 0.005] as Vec3,
  rb: 0.1,
};

export const SEAN_ID = 'sean';

export const SPECIES: readonly Species[] = [
  { id: 'honey-bear', name: 'はちみつクマ', count: 9, favorite: true, ...SITTING, scale: [1.18, 1.53] },
  { id: 'navy-penguin', name: 'ペンギン', count: 9, favorite: true, a: [0, -0.03, 0], ra: 0.1, b: [0, 0.12, 0.01], rb: 0.082, scale: [1.18, 1.53] },
  { id: 'grey-rabbit', name: 'グレーのウサギ', count: 9, favorite: true, decoy: true, ...SITTING, scale: [1.18, 1.47] },
  { id: 'cream-bear', name: 'クリームクマ', count: 7, ...SITTING, scale: [1.18, 1.53] },
  { id: 'sky-bear', name: '水色クマ', count: 5, ...SITTING, scale: [0.89, 1.12] },
  { id: 'orca', name: 'シャチ', count: 6, a: [0, 0, -0.07], ra: 0.085, b: [0, 0.005, 0.1], rb: 0.095, scale: [1.18, 1.53] },
  { id: 'octopus', name: 'タコ', count: 6, a: [0, -0.02, 0], ra: 0.1, b: [0, 0.05, 0], rb: 0.105, scale: [1.06, 1.47] },
  { id: 'dino', name: '恐竜', count: 6, a: [0, -0.01, -0.06], ra: 0.1, b: [0, 0.13, 0.095], rb: 0.075, scale: [1.18, 1.53] },
  { id: 'white-tiger', name: '白トラ', count: 5, ...SITTING, scale: [1.06, 1.30] },
  { id: 'chick', name: 'ヒヨコ', count: 7, a: [0, -0.01, 0], ra: 0.088, b: [0, 0.055, 0.01], rb: 0.082, scale: [0.89, 1.30] },
  { id: 'capybara', name: 'もこもこカピバラ', count: 5, a: [0, 0, -0.06], ra: 0.1, b: [0, 0.04, 0.09], rb: 0.085, scale: [1.18, 1.42] },
  { id: 'axolotl', name: 'ウーパールーパー', count: 5, a: [0, -0.01, -0.04], ra: 0.08, b: [0, 0.045, 0.085], rb: 0.095, scale: [1.06, 1.36] },
  { id: 'husky', name: 'ハスキー', count: 5, decoy: true, ...SITTING, scale: [1.12, 1.36] },
  { id: 'black-cat', name: '黒ネコ', count: 6, decoy: true, ...SITTING, scale: [1.06, 1.36] },
  { id: 'doll-navy', name: 'おだんご頭の子', count: 3, decoy: true, ...SITTING, scale: [1.18, 1.27] },
  { id: 'doll-brown', name: '茶色い髪の子', count: 3, decoy: true, ...SITTING, scale: [1.18, 1.27] },
  { id: SEAN_ID, name: 'ショーンぬいぐるみ', count: 1, ...SITTING, scale: [1.24, 1.24] },
];

export const SEAN_SPECIES = SPECIES.findIndex((s) => s.id === SEAN_ID);
