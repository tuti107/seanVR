import {
  Color,
  createSystem,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from '@iwsdk/core';

const COUNT = 260;
const PAPER = ['#ff7b5c', '#ffd35c', '#7fd18a', '#6fb6f2', '#f49ac1', '#ffffff'];
const STAR = ['#ffb400', '#ffd53d', '#fff2a0'];

/** 紙ふぶき(見つけたとき)と、キラキラ(ヒント)。1 回の描画でまとめて出す。 */
export class ParticleSystem extends createSystem({}) {
  private mesh!: InstancedMesh;
  private readonly position = new Float32Array(COUNT * 3);
  private readonly velocity = new Float32Array(COUNT * 3);
  private readonly spin = new Float32Array(COUNT * 3);
  private readonly life = new Float32Array(COUNT);
  private readonly size = new Float32Array(COUNT);
  private readonly fall = new Float32Array(COUNT);
  private next = 0;
  private alive = 0;
  private readonly matrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly axis = new Vector3();
  private readonly at = new Vector3();
  private readonly scaleVector = new Vector3();
  private readonly color = new Color();

  init(): void {
    this.mesh = new InstancedMesh(
      new PlaneGeometry(1, 0.62),
      new MeshBasicMaterial({ side: DoubleSide }),
      COUNT,
    );
    this.mesh.name = 'Particles';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.scaleVector.setScalar(0);
    this.matrix.compose(this.at, this.quaternion, this.scaleVector);
    for (let i = 0; i < COUNT; i += 1) {
      this.mesh.setMatrixAt(i, this.matrix);
      this.mesh.setColorAt(i, this.color.set('#ffffff'));
    }
    this.world.createTransformEntity(this.mesh);
  }

  /** 紙ふぶきを、点のまわりに打ち上げる。 */
  confetti(center: Vector3): void {
    for (let k = 0; k < 170; k += 1) {
      const a = Math.random() * Math.PI * 2;
      const out = 0.4 + Math.random() * 1.5;
      this.emit(center.x, center.y, center.z, Math.cos(a) * out, 1.6 + Math.random() * 2.2, Math.sin(a) * out, {
        size: 0.018 + Math.random() * 0.016,
        life: 2.4 + Math.random() * 1.8,
        fall: 1,
        color: PAPER[k % PAPER.length],
      });
    }
  }

  /** ヒントの場所から、光の粒を立ちのぼらせる。 */
  sparkle(center: Vector3): void {
    for (let k = 0; k < 3; k += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.12;
      this.emit(center.x + Math.cos(a) * r, center.y + 0.08, center.z + Math.sin(a) * r, 0, 0.35 + Math.random() * 0.4, 0, {
        size: 0.016 + Math.random() * 0.02,
        life: 1.2 + Math.random() * 0.6,
        fall: 0,
        color: STAR[k % STAR.length],
      });
    }
  }

  private emit(
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    o: { size: number; life: number; fall: number; color: string },
  ): void {
    const i = this.next;
    this.next = (i + 1) % COUNT;
    this.position.set([x, y, z], i * 3);
    this.velocity.set([vx, vy, vz], i * 3);
    this.spin.set([Math.random() * 6, Math.random() * 6, 4 + Math.random() * 8], i * 3);
    this.life[i] = o.life;
    this.size[i] = o.size;
    this.fall[i] = o.fall;
    this.mesh.setColorAt(i, this.color.set(o.color));
    this.mesh.instanceColor!.needsUpdate = true;
    this.alive = 1;
  }

  update(delta: number, time: number): void {
    if (this.alive === 0) return;
    const dt = Math.min(delta, 0.05);
    this.alive = 0;
    for (let i = 0; i < COUNT; i += 1) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const o = i * 3;
      if (this.fall[i] > 0) {
        // 紙は空気でゆっくり落ちる。
        const drag = Math.exp(-dt * 1.8);
        this.velocity[o] *= drag;
        this.velocity[o + 1] = this.velocity[o + 1] * drag - 1.6 * dt;
        this.velocity[o + 2] *= drag;
      }
      this.position[o] += this.velocity[o] * dt;
      this.position[o + 1] = Math.max(0.01, this.position[o + 1] + this.velocity[o + 1] * dt);
      this.position[o + 2] += this.velocity[o + 2] * dt;
      this.at.fromArray(this.position, o);
      this.axis.set(Math.sin(this.spin[o]), Math.cos(this.spin[o]), Math.sin(this.spin[o + 1])).normalize();
      this.quaternion.setFromAxisAngle(this.axis, this.spin[o + 1] + time * this.spin[o + 2]);
      this.scaleVector.setScalar(this.life[i] <= 0 ? 0 : this.size[i] * Math.min(1, this.life[i] * 3));
      this.matrix.compose(this.at, this.quaternion, this.scaleVector);
      this.mesh.setMatrixAt(i, this.matrix);
      if (this.life[i] > 0) this.alive += 1;
    }
    this.mesh.visible = this.alive > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
