/** ゲームに出る日本語。ここに書いた文字だけが、VR 用の文字として用意される。 */
export const TEXT = {
  title: 'ショーンぬいぐるみを探せ！',
  titleLead: 'ぬいぐるみの山に、1体だけかくれています',
  titleHelp: '指して、人差し指のトリガーでつかむ',
  titleHelpScreen: '指やマウスでつかんで、引っぱって動かす',
  start: 'スタート',
  enterVr: 'VRで遊ぶ',
  playHere: 'この画面で遊ぶ',
  exitVr: 'VRを終わる',
  again: 'もう一回',
  restart: 'やり直す',
  sample: '見本',
  sampleTouched: 'その子は見本だよ。同じ子を探してね',
  getReady: 'よーい…',
  playing: '見本と同じ子は、どこ？',
  best: 'ベスト',
  noBest: 'まだなし',
  time: 'タイム',
  second: '秒',
  found: 'みつけた！',
  newRecord: '新記録！',
  first: 'はじめての記録！',
  behind: 'あと',
  behindUnit: '秒でベスト',
  favorite: 'ショーンのお気に入り！',
  close: 'おしい！ そっくりさん',
  hintLeft: 'ヒント：左のほうが、あやしい',
  hintRight: 'ヒント：右のほうが、あやしい',
  hintFront: 'ヒント：正面のほうが、あやしい',
  hintSparkle: 'ヒント：キラキラしている所だよ',
} as const;

const EXTRA =
  ' 0123456789.:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz！？…。、「」（）・ー♪';

/** 表示に使う文字の一覧(重複なし) */
export function charset(names: readonly string[]): string {
  return [...new Set([...Object.values(TEXT), ...names, EXTRA].join(''))].join('');
}
