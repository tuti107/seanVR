import {
  AudioSource,
  AudioUtils,
  createSystem,
  type Entity,
  Pressed,
  type UIKit,
  type UIKitMLAsset,
  Vector3,
  VisibilityState,
} from '@iwsdk/core';
import { GameState, Phase, Sample } from './game-components.js';
import { applyJapaneseFont } from './japanese-font.js';
import { ParticleSystem } from './particles.js';
import { type GrabEvent, PileSystem } from './pile-system.js';
import { TEXT } from './text.js';

const BEST_KEY = 'seanvr.best-time';
const READY_TIME = 1.6;
/** ヒントを出す時間(秒)。方向 → 場所のキラキラ の順。 */
const HINT_DIRECTION = 30;
const HINT_SPARKLE = 60;
const NOTE_TIME = 2.6;
/** 結果のカードと、手に持ったショーンぬいぐるみを離す角度(ラジアン) */
const CARD_APART = 0.56;

const SOUNDS = ['grab', 'drop', 'start', 'found', 'record', 'close', 'hint'] as const;
type Sound = (typeof SOUNDS)[number];

/** 進行(タイトル → よーい → さがす → みつけた)、タイム、画面の文字を受け持つ。 */
export class GameSystem extends createSystem({
  state: { required: [GameState] },
  sampleTouched: { required: [Sample, Pressed] },
}) {
  private game!: Entity;
  private pile!: PileSystem;
  private particles!: ParticleSystem;
  private board!: UIKitMLAsset;
  private result!: UIKitMLAsset;
  private readonly labels = new Map<string, UIKit.Text>();
  private readonly shown = new Map<string, string>();
  private readonly sounds = new Map<Sound, Entity>();
  private readyTimer = 0;
  private noteTimer = 0;
  private sparkleTimer = 0;
  private hintText = '';
  /** 日本語の文字の用意ができたか */
  private fontReady = false;
  /** VR に入れる機器か。スマホなどでは、この画面で遊ぶ。 */
  private vrSupported = false;
  private readonly point = new Vector3();
  private readonly head = new Vector3();
  private readonly forward = new Vector3();

  init(): void {
    this.game = this.world.requireSceneEntity('game');
    this.pile = this.world.getSystem(PileSystem)!;
    this.particles = this.world.getSystem(ParticleSystem)!;
    this.board = this.world.requireSceneObject<UIKitMLAsset>('board');
    this.result = this.world.requireSceneObject<UIKitMLAsset>('result');
    const tag = this.world.requireSceneObject<UIKitMLAsset>('sample-tag');

    this.bind(this.board, 'board', ['headline', 'timer', 'lead', 'note', 'best', 'main-label', 'second-label']);
    this.bind(this.result, 'result', ['found', 'time', 'record', 'best', 'again-label']);
    this.bind(tag, 'tag', ['label']);
    this.onClick(this.board, 'main-button', 'Main Button', () => this.pressMain());
    this.onClick(this.board, 'second-button', 'Second Button', () => this.pressSecond());
    this.onClick(this.result, 'again-button', 'Again Button', () => this.startRound());
    this.result.visible = false;

    for (const name of SOUNDS) {
      const entity = this.world.createTransformEntity();
      entity.addComponent(AudioSource, {
        src: `${import.meta.env.BASE_URL}audio/${name}.wav`,
        positional: false,
        maxInstances: 3,
        volume: 0.7,
      });
      this.sounds.set(name, entity);
    }

    this.game.setValue(GameState, 'best', loadBest());
    this.pile.onGrab = (event) => this.grabbed(event);
    this.pile.onRelease = () => {
      if (this.phase !== Phase.Ready) this.playSound('drop');
    };
    this.cleanupFuncs.push(
      this.queries.sampleTouched.subscribe('qualify', () => this.note(TEXT.sampleTouched)),
      this.visibilityState.subscribe(() => this.refresh()),
    );
    this.planNext();
    void navigator.xr
      ?.isSessionSupported('immersive-vr')
      .then((supported) => {
        this.vrSupported = supported;
        this.refresh();
      })
      .catch(() => {});

    void applyJapaneseFont([this.board, this.result, tag])
      .then(() => {
        this.fontReady = true;
        this.set('tag:label', TEXT.sample);
        this.set('result:found', TEXT.found);
        this.set('result:again-label', TEXT.again);
        this.refresh();
      })
      .catch((error: unknown) => console.error('日本語フォントを読み込めませんでした', error));
  }

  private get phase(): string {
    return this.game.getValue(GameState, 'phase') as string;
  }

  private get elapsed(): number {
    return this.game.getValue(GameState, 'elapsed') ?? 0;
  }

  private get best(): number {
    return this.game.getValue(GameState, 'best') ?? 0;
  }

  // ---- 進行 ----

  private pressMain(): void {
    if (this.phase === Phase.Title && this.canEnterVr()) {
      this.world.launchXR();
      return;
    }
    this.startRound();
  }

  private pressSecond(): void {
    if (this.phase === Phase.Title && this.canEnterVr()) this.startRound();
    else if (this.phase === Phase.Title) this.world.exitXR();
    else this.startRound();
  }

  private canEnterVr(): boolean {
    return this.vrSupported && this.world.xrEnabled && this.visibilityState.peek() === VisibilityState.NonImmersive;
  }

  private planNext(): void {
    const wanted = this.game.getValue(GameState, 'nextSeed') ?? 0;
    this.game.setValue(GameState, 'nextSeed', 0);
    this.pile.plan(wanted || 1 + Math.floor(Math.random() * 1_000_000));
  }

  private startRound(): void {
    if (this.phase === Phase.Ready) return;
    if ((this.game.getValue(GameState, 'nextSeed') ?? 0) > 0) this.planNext();
    const layout = this.pile.showPlanned();
    this.planNext();
    this.game.setValue(GameState, 'seed', layout.seed);
    this.game.setValue(GameState, 'round', (this.game.getValue(GameState, 'round') ?? 0) + 1);
    this.game.setValue(GameState, 'elapsed', 0);
    this.game.setValue(GameState, 'moved', 0);
    this.game.setValue(GameState, 'hint', 0);
    this.game.setValue(GameState, 'phase', Phase.Ready);
    this.readyTimer = READY_TIME;
    this.noteTimer = 0;
    this.hintText = '';
    this.result.visible = false;
    this.playSound('start');
    this.refresh();
  }

  private grabbed({ index, hand, restsAt }: GrabEvent): void {
    this.playSound('grab');
    if (index === this.pile.sean) {
      if (this.phase === Phase.Playing) this.found(hand, restsAt);
      return;
    }
    if (this.phase === Phase.Playing) {
      this.game.setValue(GameState, 'moved', (this.game.getValue(GameState, 'moved') ?? 0) + 1);
    }
    if (this.phase === Phase.Found) return;
    const kind = this.pile.sim.info(index);
    if (kind.favorite) {
      this.note(`${kind.name} ♪ ${TEXT.favorite}`);
    } else if (kind.decoy && this.phase === Phase.Playing) {
      this.note(`${TEXT.close}の「${kind.name}」`);
      this.playSound('close');
    } else {
      this.note(`${kind.name} ♪`);
    }
  }

  private found(hand: GrabEvent['hand'], restsAt: Vector3): void {
    const time = this.elapsed;
    const before = this.best;
    const record = before === 0 || time < before;
    if (record) {
      this.game.setValue(GameState, 'best', time);
      saveBest(time);
    }
    this.game.setValue(GameState, 'phase', Phase.Found);
    this.noteTimer = 0;
    this.pile.setSeanSmile(true);
    this.pile.celebrate();
    this.playSound('found');
    if (record && before > 0) this.playSound('record');
    if (hand !== 'screen') this.pile.pulse(hand, 1, 250);
    this.pile.positionOf(this.pile.sean, this.point);
    this.point.y += 0.25;
    this.particles.confetti(this.point);

    this.set('result:time', `${format(time)} ${TEXT.second}`);
    this.set(
      'result:record',
      before === 0
        ? TEXT.first
        : record
          ? TEXT.newRecord
          : `${TEXT.behind} ${format(time - before)} ${TEXT.behindUnit}`,
    );
    this.set('result:best', `${TEXT.best} ${format(this.best)} ${TEXT.second}`);
    this.placeResult(restsAt);
    this.result.visible = true;
    this.refresh();
  }

  /** 結果のカードを正面に出す。手に持ったぬいぐるみと重なるときは、横へずらす。 */
  private placeResult(restsAt: Vector3): void {
    this.player.head.getWorldPosition(this.head);
    if (this.visibilityState.peek() === VisibilityState.NonImmersive) {
      this.camera.getWorldPosition(this.head);
      this.camera.getWorldDirection(this.forward);
    } else {
      this.player.head.getWorldDirection(this.forward).negate();
    }
    let angle = Math.atan2(this.forward.x, -this.forward.z);
    const plush = Math.atan2(restsAt.x - this.head.x, this.head.z - restsAt.z);
    const apart = Math.atan2(Math.sin(angle - plush), Math.cos(angle - plush));
    if (Math.abs(apart) < CARD_APART) angle = plush + (apart > 0 ? CARD_APART : -CARD_APART);
    this.forward.set(Math.sin(angle), 0, -Math.cos(angle));
    this.result.position.copy(this.head).addScaledVector(this.forward, 1.05);
    this.result.position.y = this.head.y + 0.02;
    this.result.rotation.set(0, Math.atan2(-this.forward.x, -this.forward.z), 0);
  }

  update(delta: number): void {
    const phase = this.phase;
    if (phase === Phase.Ready) {
      this.readyTimer -= delta;
      if (this.readyTimer <= 0) {
        this.game.setValue(GameState, 'phase', Phase.Playing);
        this.refresh();
      }
    } else if (phase === Phase.Playing && this.running()) {
      this.game.setValue(GameState, 'elapsed', this.elapsed + delta);
      this.updateHints(delta);
      this.set('board:timer', format(this.elapsed));
    }
    if (this.noteTimer > 0) {
      this.noteTimer -= delta;
      if (this.noteTimer <= 0) this.set('board:note', this.hintText);
    }
  }

  /** ヘッドセットを外したときやメニューを開いたときは、時計を止める。 */
  private running(): boolean {
    return this.visibilityState.peek() !== VisibilityState.VisibleBlurred &&
      this.visibilityState.peek() !== VisibilityState.Hidden;
  }

  private updateHints(delta: number): void {
    const hint = this.game.getValue(GameState, 'hint') ?? 0;
    if (hint === 0 && this.elapsed > HINT_DIRECTION) {
      this.game.setValue(GameState, 'hint', 1);
      this.pile.positionOf(this.pile.sean, this.point);
      const angle = Math.atan2(this.point.x, -this.point.z);
      this.hintText = angle < -0.35 ? TEXT.hintLeft : angle > 0.35 ? TEXT.hintRight : TEXT.hintFront;
      this.noteTimer = 0;
      this.set('board:note', this.hintText);
      this.playSound('hint');
    } else if (hint === 1 && this.elapsed > HINT_SPARKLE) {
      this.game.setValue(GameState, 'hint', 2);
      this.hintText = TEXT.hintSparkle;
      this.noteTimer = 0;
      this.set('board:note', this.hintText);
      this.playSound('hint');
    } else if (hint === 2) {
      this.sparkleTimer -= delta;
      if (this.sparkleTimer <= 0) {
        this.sparkleTimer = 0.12;
        this.particles.sparkle(this.pile.positionOf(this.pile.sean, this.point));
      }
    }
  }

  // ---- 画面 ----

  private bind(panel: UIKitMLAsset, key: string, ids: readonly string[]): void {
    for (const id of ids) {
      const text = panel.requireElementById<UIKit.Text>(id);
      text.name = `${key}:${id}`;
      this.labels.set(`${key}:${id}`, text);
      // 日本語の文字の用意ができるまで、仮の文字を隠す。
      this.set(`${key}:${id}`, '');
    }
  }

  private onClick(panel: UIKitMLAsset, id: string, name: string, run: () => void): void {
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
    this.cleanupFuncs.push(() => {
      button.removeEventListener('pointerdown', down);
      button.removeEventListener('pointerleave', leave);
      button.removeEventListener('pointerup', up);
    });
  }

  private set(key: string, text: string): void {
    if (!this.fontReady && text !== '') return;
    if (this.shown.get(key) === text) return;
    this.shown.set(key, text);
    this.labels.get(key)?.setProperties({ text, display: text === '' ? 'none' : 'flex' });
  }

  private note(text: string): void {
    this.noteTimer = NOTE_TIME;
    this.set('board:note', text);
  }

  private refresh(): void {
    if (!this.fontReady) return;
    const phase = this.phase;
    const best = `${TEXT.best} ${this.best > 0 ? `${format(this.best)} ${TEXT.second}` : TEXT.noBest}`;
    const title = phase === Phase.Title;
    const flat = this.canEnterVr();
    const onScreen = this.visibilityState.peek() === VisibilityState.NonImmersive;
    const help = onScreen && !flat ? TEXT.titleHelpScreen : TEXT.titleHelp;
    this.set('board:headline', phase === Phase.Found ? TEXT.found : TEXT.title);
    this.set('board:timer', title ? '' : phase === Phase.Ready ? TEXT.getReady : format(this.elapsed));
    this.set('board:lead', title ? TEXT.titleLead : phase === Phase.Found ? '' : TEXT.playing);
    this.set('board:note', title ? help : phase === Phase.Found ? '' : this.hintText);
    this.set('board:best', best);
    this.set('board:main-label', title ? (flat ? TEXT.enterVr : TEXT.start) : TEXT.again);
    this.set(
      'board:second-label',
      title ? (flat ? TEXT.playHere : TEXT.exitVr) : TEXT.restart,
    );
    // 遊んでいる間は「やり直す」だけ、見つけた後は「もう一回」だけを出す。
    this.showButton('main-button', title || phase === Phase.Found);
    this.showButton(
      'second-button',
      phase === Phase.Playing || (title && (flat || !onScreen)),
    );
  }

  private showButton(id: string, on: boolean): void {
    this.board.requireElementById(id).setProperties({ display: on ? 'flex' : 'none' });
  }

  private playSound(name: Sound): void {
    const entity = this.sounds.get(name);
    if (entity) AudioUtils.play(entity);
  }
}

function format(seconds: number): string {
  return seconds.toFixed(1);
}

function loadBest(): number {
  try {
    const value = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function saveBest(seconds: number): void {
  try {
    localStorage.setItem(BEST_KEY, seconds.toFixed(2));
  } catch {
    // 保存できない設定のブラウザでは、この回だけの記録にする。
  }
}
