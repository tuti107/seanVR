import { createSystem, Euler, MathUtils, type PerspectiveCamera, VisibilityState } from '@iwsdk/core';
import { CraneSystem } from './crane-system.js';
import { PileSystem } from './pile-system.js';

const LOOK_SPEED = 2.4;
/** 縦長のスマホ画面でも、テレビが横に収まる広さ */
const MIN_WIDTH = Math.tan(MathUtils.degToRad(42) / 2);

/** VR を使わないブラウザの画面で、指やマウスで引っぱって見回す。 */
export class FlatViewSystem extends createSystem({}) {
  private yaw = 0;
  private baseFov = 0;
  private aspect = 0;
  private pitch = -0.32;
  private readonly look = new Euler(0, 0, 0, 'YXZ');
  private last: { id: number; x: number; y: number } | null = null;

  init(): void {
    const canvas = this.renderer.domElement;
    canvas.style.touchAction = 'none';
    const down = (e: PointerEvent) => {
      this.last ??= { id: e.pointerId, x: e.clientX, y: e.clientY };
    };
    const move = (e: PointerEvent) => {
      if (!this.last || e.pointerId !== this.last.id) return;
      const height = canvas.clientHeight || 1;
      // 物をつかんでいる間や、ボタンを押している間は見回さない。
      const busy =
        this.world.getSystem(PileSystem)?.holdingOnScreen || this.world.getSystem(CraneSystem)?.holdingOnScreen;
      if (!busy) {
        this.yaw += ((e.clientX - this.last.x) / height) * LOOK_SPEED * 0.6;
        this.pitch += ((e.clientY - this.last.y) / height) * LOOK_SPEED * 0.6;
        this.yaw = Math.max(-2.2, Math.min(2.2, this.yaw));
        this.pitch = Math.max(-1.1, Math.min(0.5, this.pitch));
      }
      this.last.x = e.clientX;
      this.last.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (this.last?.id === e.pointerId) this.last = null;
    };
    canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.cleanupFuncs.push(() => {
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    });
  }

  update(): void {
    if (this.visibilityState.peek() !== VisibilityState.NonImmersive) return;
    this.fit(this.camera as PerspectiveCamera);
    this.look.set(this.pitch, this.yaw, 0);
    this.camera.quaternion.setFromEuler(this.look);
  }

  /** 画面が細長いときは、縦の画角を広げて横幅を確保する。 */
  private fit(camera: PerspectiveCamera): void {
    if (this.aspect === camera.aspect) return;
    this.baseFov ||= camera.fov;
    this.aspect = camera.aspect;
    const needed = MathUtils.radToDeg(2 * Math.atan(MIN_WIDTH / camera.aspect));
    camera.fov = Math.max(this.baseFov, Math.min(85, needed));
    camera.updateProjectionMatrix();
  }
}
