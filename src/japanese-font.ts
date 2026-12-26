import { type UIKitMLAsset } from '@iwsdk/core';
import { TTFLoader } from '@pmndrs/uikit';
import { SPECIES } from './pile/species.js';
import { charset } from './text.js';

const FONT_URL = `${import.meta.env.BASE_URL}ui/fonts/MPLUSRounded1c-Bold-subset.ttf`;

/**
 * UI の標準フォントには日本語がないので、使う文字だけを VR 用の文字に変換する。
 * 変換は別スレッドで行われ、1 回だけで済む。
 */
export async function applyJapaneseFont(panels: readonly UIKitMLAsset[]): Promise<void> {
  const families = await new TTFLoader().loadAsync([
    {
      url: FONT_URL,
      charset: charset(SPECIES.map((s) => s.name)),
      textureSize: [1024, 1024],
    },
  ]);
  const font = Object.values(Object.values(families)[0])[0];
  for (const panel of panels) {
    panel.document.rootElement.setProperties({
      fontFamilies: { maru: { normal: font, medium: font, bold: font } },
      fontFamily: 'maru',
      fontWeight: 'normal',
    });
  }
  // 新しい文字が行きわたる前に日本語を入れると、標準フォントで探して警告が出る。
  await new Promise((resolve) => setTimeout(resolve, 120));
}
