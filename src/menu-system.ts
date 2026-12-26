import {
  BackSide,
  createSystem,
  type Entity,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  SphereGeometry,
  type UIKitMLAsset,
  Vector3,
  VisibilityState,
} from '@iwsdk/core';
import { CraneSystem } from './crane-system.js';
import { AppState, Game, type GameName } from './game-components.js';
import { format, GameSystem } from './game-system.js';
import { applyJapaneseFont } from './japanese-font.js';
import { PanelKit } from './panel-kit.js';
import { PileSystem } from './pile-system.js';
import { SoundSystem } from './sounds.js';
import { TEXT } from './text.js';

/** ぬいぐるみの部屋の物。UFOキャッチャーの間はしまう。 */
const HOME = [
  'room', 'mound', 'kotatsu', 'tv', 'tree', 'sample', 'sample-tag',
  'giant-cream-bear', 'giant-honey-bear', 'giant-penguin',
] as const;
const FADE_TIME = 0.28;

/** ゲームを選ぶ画面と、ゲームの切り替え。 */
export class MenuSystem extends createSystem({}) {
  private app!: Entity;
  private pile!: PileSystem;
  private search!: GameSystem;
  private crane!: CraneSystem;
  private select!: UIKitMLAsset;
  private board!: UIKitMLAsset;
  private home: Object3D[] = [];
  private readonly kit = new PanelKit(this.cleanupFuncs);
  /** VR に入れる機器か。スマホなどでは、この画面で遊ぶ。 */
  private vrSupported = false;
  /** VR に入ってから始めるゲーム */
  private pending: GameName | null = null;
  /** VR に入れるが、この画面で遊ぶことにした */
  private stayFlat = false;
  private veil!: Mesh<SphereGeometry, MeshBasicMaterial>;
  private fade = 0;
  private next: GameName | null = null;
  private readonly at = new Vector3();

  init(): void {
    this.app = this.world.requireSceneEntity('game');
    this.pile = this.world.getSystem(PileSystem)!;
    this.search = this.world.getSystem(GameSystem)!;
    this.crane = this.world.getSystem(CraneSystem)!;
    this.select = this.world.requireSceneObject<UIKitMLAsset>('select');
    this.board = this.world.requireSceneObject<UIKitMLAsset>('board');
    this.home = HOME.map((id) => this.world.requireSceneObject(id));

    this.kit.bind(this.select, 'select', [
      'headline', 'lead', 'search-name', 'search-about', 'search-best',
      'crane-name', 'crane-about', 'crane-best', 'mode-label',
    ]);
    this.kit.onClick(this.select, 'search-button', 'Search Game Button', () => this.choose(Game.Search));
    this.kit.onClick(this.select, 'crane-button', 'Crane Game Button', () => this.choose(Game.Crane));
    this.kit.onClick(this.select, 'mode-button', 'Mode Button', () => this.pressMode());
    this.search.onMenu = () => this.open(Game.Select);
    this.crane.onMenu = () => this.open(Game.Select);

    this.veil = new Mesh(
      new SphereGeometry(0.4, 16, 10),
      new MeshBasicMaterial({ color: '#0c0a1c', side: BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }),
    );
    this.veil.name = 'Fade';
    this.veil.renderOrder = 10000;
    this.veil.visible = false;
    this.world.createTransformEntity(this.veil);

    this.cleanupFuncs.push(
      this.visibilityState.subscribe((state) => {
        if (state === VisibilityState.Visible && this.pending) {
          const game = this.pending;
          this.pending = null;
          this.open(game);
        }
        this.refresh();
      }),
    );
    void navigator.xr
      ?.isSessionSupported('immersive-vr')
      .then((supported) => {
        this.vrSupported = supported;
        this.refresh();
      })
      .catch(() => {});

    this.show(Game.Select);
    void applyJapaneseFont([...this.kit.panels, ...this.search.kit.panels, ...this.crane.kit.panels])
      .then(() => {
        this.kit.ready = true;
        this.search.fontReady();
        this.crane.fontReady();
        this.refresh();
      })
      .catch((error: unknown) => console.error('日本語フォントを読み込めませんでした', error));
  }

  private get current(): GameName {
    return this.app.getValue(AppState, 'game') as GameName;
  }

  private canEnterVr(): boolean {
    return this.vrSupported && this.world.xrEnabled && this.visibilityState.peek() === VisibilityState.NonImmersive;
  }

  private choose(game: GameName): void {
    if (this.canEnterVr() && !this.stayFlat) {
      // VR に入れたら、選んだゲームをそのまま始める。
      this.pending = game;
      this.world.launchXR();
      return;
    }
    this.open(game);
  }

  private pressMode(): void {
    if (this.canEnterVr()) {
      this.stayFlat = !this.stayFlat;
      this.pending = null;
      this.refresh();
    } else {
      this.world.exitXR();
    }
  }

  /** 部屋が変わるときは、暗くしてから入れ替える。 */
  private open(game: GameName): void {
    if (this.next) return;
    if (game === Game.Crane || this.current === Game.Crane) {
      this.next = game;
      return;
    }
    this.show(game);
  }

  private show(game: GameName): void {
    const crane = game === Game.Crane;
    this.app.setValue(AppState, 'game', game);
    for (const object of this.home) object.visible = !crane;
    this.select.visible = game === Game.Select;
    this.board.visible = game === Game.Search;
    this.search.quit();
    this.pile.setActive(!crane);
    this.crane.setActive(crane);
    if (game === Game.Search) this.search.startRound();
    else if (crane) this.crane.startRound();
    this.refresh();
  }

  update(delta: number): void {
    const dt = Math.min(delta, 0.05);
    if (this.next) {
      this.fade = Math.min(1, this.fade + dt / FADE_TIME);
      if (this.fade >= 1) {
        const game = this.next;
        this.next = null;
        this.show(game);
      }
    } else if (this.fade > 0) {
      this.fade = Math.max(0, this.fade - dt / FADE_TIME);
    }
    this.veil.visible = this.fade > 0;
    if (this.veil.visible) {
      this.veil.material.opacity = this.fade;
      if (this.visibilityState.peek() === VisibilityState.NonImmersive) this.camera.getWorldPosition(this.at);
      else this.player.head.getWorldPosition(this.at);
      this.veil.position.copy(this.at);
    }
  }

  private refresh(): void {
    const flat = this.canEnterVr();
    const onScreen = this.visibilityState.peek() === VisibilityState.NonImmersive;
    const { best } = this.search;
    this.kit.set('select:headline', TEXT.menuTitle);
    this.kit.set('select:lead', flat && !this.stayFlat ? TEXT.menuLeadVr : TEXT.menuLead);
    this.kit.set('select:search-name', TEXT.searchName);
    this.kit.set('select:search-about', TEXT.searchAbout);
    this.kit.set('select:search-best', `${TEXT.best} ${best > 0 ? `${format(best)} ${TEXT.second}` : TEXT.noBest}`);
    this.kit.set('select:crane-name', TEXT.craneTitle);
    this.kit.set('select:crane-about', TEXT.craneAbout);
    this.kit.set('select:crane-best', `${TEXT.best} ${this.crane.best > 0 ? `${this.crane.best} ${TEXT.points}` : TEXT.noBest}`);
    this.kit.set('select:mode-label', !flat ? TEXT.exitVr : this.stayFlat ? TEXT.enterVr : TEXT.playHere);
    this.kit.show(this.select, 'mode-button', flat || !onScreen);
  }
}
