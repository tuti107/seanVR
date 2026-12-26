import { createComponent, Types } from '@iwsdk/core';

export const Phase = {
  /** タイトル。ぬいぐるみで自由に遊べる(ショーンはいない)。 */
  Title: 'title',
  /** 山を作り直して「よーい」 */
  Ready: 'ready',
  Playing: 'playing',
  Found: 'found',
} as const;

/** ゲーム全体の状態。CLI の ecs query / set-component で読み書きできる。 */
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
