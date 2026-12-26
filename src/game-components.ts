import { createComponent, Types } from '@iwsdk/core';

export const Game = {
  /** ゲームを選ぶ画面 */
  Select: 'select',
  /** ショーンぬいぐるみを探せ！ */
  Search: 'search',
  /** UFOキャッチャー */
  Crane: 'crane',
} as const;
export type GameName = (typeof Game)[keyof typeof Game];

/** いま開いているゲーム */
export const AppState = createComponent('AppState', {
  game: { type: Types.Enum, default: Game.Select, enum: Game },
});

export const Phase = {
  /** 始める前。ぬいぐるみで自由に遊べる(ショーンはいない)。 */
  Title: 'title',
  /** 山を作り直して「よーい」 */
  Ready: 'ready',
  Playing: 'playing',
  Found: 'found',
} as const;

/** 「ショーンぬいぐるみを探せ！」の状態。CLI の ecs query / set-component で読み書きできる。 */
export const GameState = createComponent('GameState', {
  phase: { type: Types.Enum, default: Phase.Title, enum: Phase },
  /** 今の回のタイム(秒) */
  elapsed: { type: Types.Float32, default: 0 },
  /** ベストタイム(秒)。0 は記録なし。 */
  best: { type: Types.Float32, default: 0 },
  round: { type: Types.Int32, default: 0 },
  /** 今の配置の番号。同じ番号なら同じ配置になる。 */
  seed: { type: Types.Int32, default: 0 },
  /** 0 以外にすると、次の回をこの番号の配置にする(確認用)。 */
  nextSeed: { type: Types.Int32, default: 0 },
  /** この回でどかした数 */
  moved: { type: Types.Int32, default: 0 },
  /** 出したヒントの段階(0〜2) */
  hint: { type: Types.Int8, default: 0 },
});

/** 山の中のぬいぐるみ 1 体 */
export const Plush = createComponent('Plush', {
  index: { type: Types.Int16, default: 0 },
  species: { type: Types.String, default: '' },
  held: { type: Types.Boolean, default: false },
});

/** コタツの上の見本 */
export const Sample = createComponent('Sample', {});

/** UFOキャッチャーの状態。アームの段階は src/crane/crane-sim.ts の Arm。 */
export const CraneState = createComponent('CraneState', {
  phase: { type: Types.String, default: 'rest' },
  /** 残りのプレイ回数 */
  left: { type: Types.Int8, default: 0 },
  score: { type: Types.Int32, default: 0 },
  /** 取れた数 */
  won: { type: Types.Int16, default: 0 },
  /** 最高得点。0 は記録なし。 */
  best: { type: Types.Int32, default: 0 },
  round: { type: Types.Int32, default: 0 },
  finished: { type: Types.Boolean, default: false },
  seed: { type: Types.Int32, default: 0 },
  /** 0 以外にすると、次の回をこの番号の並びにする(確認用)。 */
  nextSeed: { type: Types.Int32, default: 0 },
  /** アームの位置(筐体の座標) */
  armX: { type: Types.Float32, default: 0 },
  armZ: { type: Types.Float32, default: 0 },
  /** 筐体の向き(度) */
  yaw: { type: Types.Float32, default: 0 },
});
