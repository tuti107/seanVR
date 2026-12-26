import { type UIKit, type UIKitMLAsset } from '@iwsdk/core';

/** 画面のパネルの文字とボタンを扱う道具。日本語の文字の用意ができるまでは、文字を出さない。 */
export class PanelKit {
  readonly panels: UIKitMLAsset[] = [];
  ready = false;
  private readonly labels = new Map<string, UIKit.Text>();
  private readonly shown = new Map<string, string>();

  constructor(private readonly cleanup: (() => void)[]) {}

  bind(panel: UIKitMLAsset, key: string, ids: readonly string[]): void {
    this.panels.push(panel);
    for (const id of ids) {
      const text = panel.requireElementById<UIKit.Text>(id);
      text.name = `${key}:${id}`;
      this.labels.set(`${key}:${id}`, text);
      // 日本語の文字の用意ができるまで、仮の文字を隠す。
      text.setProperties({ text: '', display: 'none' });
      this.shown.set(`${key}:${id}`, '');
    }
  }

  set(key: string, text: string): void {
    if (!this.ready || this.shown.get(key) === text) return;
    this.shown.set(key, text);
    this.labels.get(key)?.setProperties({ text, display: text === '' ? 'none' : 'flex' });
  }

  show(panel: UIKitMLAsset, id: string, on: boolean): void {
    panel.requireElementById(id).setProperties({ display: on ? 'flex' : 'none' });
  }

  onClick(panel: UIKitMLAsset, id: string, name: string, run: () => void): void {
    const button = panel.requireElementById(id);
    button.name = name;
    // 標準の click は 0.3 秒より長く押すと無視されるので、押す・放すで判定する。
    let pressed = false;
    const down = () => {
      pressed = true;
    };
    const leave = () => {
      pressed = false;
    };
    const up = () => {
      if (!pressed) return;
      pressed = false;
      run();
    };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerleave', leave);
    button.addEventListener('pointerup', up);
    this.cleanup.push(() => {
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('pointerleave', leave);
      button.removeEventListener('pointerup', up);
    });
  }
}
