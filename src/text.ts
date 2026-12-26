/** ゲームに出る日本語。ここに書いた文字だけが、VR 用の文字として用意される。 */
export const TEXT = {
  title: 'ショーンぬいぐるみを探せ！',
  titleHelp: '指して、人差し指のトリガーでつかむ',
  titleHelpScreen: '指やマウスでつかんで、引っぱって動かす',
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

  // ゲームを選ぶ画面
  menuTitle: 'ショーンのミニゲーム',
  menuLead: '遊ぶゲームをえらんでね',
  menuLeadVr: 'えらぶと、VRで始まります',
  searchName: 'ショーンを探せ！',
  searchAbout: '山の中から、早く見つけよう',
  craneTitle: 'UFOキャッチャー',
  craneAbout: 'アームで取って、得点を競おう',
  toMenu: 'ゲームをえらぶ',

  // UFOキャッチャー
  craneX: '赤いボタンを押している間、横に動く',
  craneXGo: '放すと、止まるよ',
  craneZ: '青いボタンを押している間、奥に動く',
  craneZGo: '放すと、アームが下がるよ',
  craneTurn: '台は、つかんで回せるよ',
  craneDown: 'それっ！',
  craneUp: 'つかめたかな？',
  craneCarry: '落とさないで…！',
  craneMiss: 'ざんねん！',
  craneGot: 'やったー！',
  craneLeft: 'あと',
  craneTimes: '回',
  score: '得点',
  points: '点',
  prizeList: '景品の得点',
  craneOver: 'おつかれさま！',
  cranePrizes: '取れた数',
  craneUnit: '体',
  craneNoPrize: '次は、きっと取れるよ',
} as const;

const EXTRA =
  ' +0123456789.:ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz！？…。、「」（）・ー♪';

/** 表示に使う文字の一覧(重複なし) */
export function charset(names: readonly string[]): string {
  return [...new Set([...Object.values(TEXT), ...names, EXTRA].join(''))].join('');
}
