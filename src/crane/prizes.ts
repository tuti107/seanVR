import { SEAN_ID, SPECIES } from '../pile/species.js';

export interface Prize {
  id: string;
  points: number;
  count: number;
  /** ぬいぐるみの大きさ(山のゲームの等倍に対して) */
  scale: number;
}

/** 景品の種類・数・得点。めずらしい子、お気に入りの子ほど高い。 */
export const PRIZES: readonly Prize[] = [
  { id: SEAN_ID, points: 100, count: 1, scale: 0.66 },
  { id: 'honey-bear', points: 50, count: 2, scale: 0.68 },
  { id: 'navy-penguin', points: 50, count: 2, scale: 0.68 },
  { id: 'grey-rabbit', points: 50, count: 2, scale: 0.66 },
  { id: 'orca', points: 30, count: 2, scale: 0.7 },
  { id: 'dino', points: 30, count: 2, scale: 0.68 },
  { id: 'husky', points: 30, count: 2, scale: 0.66 },
  { id: 'chick', points: 10, count: 3, scale: 0.7 },
  { id: 'octopus', points: 10, count: 2, scale: 0.62 },
  { id: 'black-cat', points: 10, count: 2, scale: 0.62 },
];

export const PRIZE_SPECIES = PRIZES.map((p) => SPECIES.findIndex((s) => s.id === p.id));

/** 1 体ずつに並べた一覧。値は PRIZES の番号。 */
export const ROSTER: readonly number[] = PRIZES.flatMap((p, k) => Array<number>(p.count).fill(k));
