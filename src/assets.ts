import { AssetType, defineAssets } from '@iwsdk/core';
import {
  createArcade,
  createConsole,
  createCrane,
  createPrizeTable,
} from './scene-assets/crane.scene-asset.js';
import { PLUSH_BUILDERS } from './scene-assets/plush-models.js';
import { createPlush } from './scene-assets/plush.scene-asset.js';
import {
  createKotatsu,
  createMound,
  createRoom,
  createTree,
  createTv,
} from './scene-assets/room.scene-asset.js';

const uikitml = (fileName: string, name: string) => ({
  url: `${import.meta.env.BASE_URL}ui/${fileName}`,
  type: AssetType.UIKitML,
  name,
});

const plushAssets = Object.fromEntries(
  Object.keys(PLUSH_BUILDERS).map((id) => [`plush-${id}`, createPlush(id)]),
);

export default defineAssets({
  ...plushAssets,
  room: createRoom(),
  mound: createMound(),
  kotatsu: createKotatsu(),
  tv: createTv(),
  tree: createTree(),
  arcade: createArcade(),
  crane: createCrane(),
  'crane-console': createConsole(),
  'prize-table': createPrizeTable(),
  select: uikitml('select.uikitml', 'Game Select'),
  'crane-display': uikitml('crane-display.uikitml', 'Crane Display'),
  'crane-board': uikitml('crane-board.uikitml', 'Crane Board'),
  'crane-pop': uikitml('crane-pop.uikitml', 'Crane Pop'),
  'crane-result': uikitml('result.uikitml', 'Crane Result Card'),
  board: uikitml('board.uikitml', 'TV Board'),
  result: uikitml('result.uikitml', 'Result Card'),
  'sample-tag': uikitml('sample.uikitml', 'Sample Tag'),
});
