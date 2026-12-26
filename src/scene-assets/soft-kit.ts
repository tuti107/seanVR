import {
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Quaternion,
  Vector3,
} from '@iwsdk/core';

/**
 * ぬいぐるみや家具を組み立てるための小さな形づくりキット。
 * すべての部品を 1 つのジオメトリ(頂点カラー付き)にまとめるので、
 * 1 種類のぬいぐるみが 1 回の描画で済む。
 */

export type V3 = [number, number, number];
export type Rgb = string;

export interface BlobSpec {
  /** 中心 */
  p: V3;
  /** 半径 */
  r: V3;
  /** 回転(ラジアン、XYZ) */
  rot?: V3;
  color: Rgb;
  /** 経度・緯度の分割数 */
  seg?: [number, number];
  /** 正の値で上が太く、負の値で下が太い */
  taper?: number;
  /** 1 より小さいと角ばる */
  pow?: number;
  /** 前後の中心線に縫い目のくぼみを付ける */
  seam?: boolean;
  /** 縦の筋(髪など) */
  ripple?: { count: number; depth: number };
}

export interface PatchSpec {
  /** 貼る場所。正面からの角度 [横, 縦](ラジアン) */
  at: [number, number];
  /** 角度での半径 [横, 縦] */
  size: [number, number];
  color: Rgb;
  /** 布の厚み(m) */
  lift?: number;
  /** 傾き(ラジアン) */
  tilt?: number;
  seg?: number;
  /** 縁の形。角度ごとの半径の倍率 */
  shape?: (angle: number) => number;
}

export interface LineSpec {
  /** 正面からの角度の列 [横, 縦] */
  pts: [number, number][];
  /** 糸の太さ(半径 m) */
  width: number;
  color: Rgb;
  steps?: number;
}

const UV_TILE = 0.06;
const TAU = Math.PI * 2;

export class SoftBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly index: number[] = [];
  private readonly color = new Color();

  /** detail を下げると、分割数を減らして軽くする。 */
  constructor(private readonly detail = 1) {}

  private seg(n: number, min: number): number {
    return Math.max(min, Math.round(n * this.detail));
  }

  private get count(): number {
    return this.positions.length / 3;
  }

  private vertex(p: Vector3, n: Vector3, u: number, v: number, c: Color, shade = 1) {
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x, n.y, n.z);
    this.uvs.push(u, v);
    this.colors.push(c.r * shade, c.g * shade, c.b * shade);
  }

  /** 丸い綿入りの部品 */
  blob(spec: BlobSpec): this {
    const [wide, tall] = spec.seg ?? [16, 10];
    const w = this.seg(wide, 6);
    const h = this.seg(tall, 4);
    const surface = blobSurface(spec);
    const lons: number[] = [];
    for (let i = 0; i <= w; i += 1) lons.push((i / w) * TAU);
    if (spec.seam) {
      // 正面(経度 0/2π)と背面(π)の縫い目を細かく割る。
      const g = 0.09;
      lons.push(g, TAU - g, Math.PI - g, Math.PI, Math.PI + g);
      lons.sort((a, b) => a - b);
      for (let i = lons.length - 1; i > 0; i -= 1) {
        if (lons[i] - lons[i - 1] < 1e-5) lons.splice(i, 1);
      }
    }
    const base = this.count;
    this.color.set(spec.color);
    const girth = (Math.max(spec.r[0], spec.r[2]) * TAU) / UV_TILE;
    const length = (spec.r[1] * Math.PI) / UV_TILE;
    const p = new Vector3();
    const n = new Vector3();
    for (let j = 0; j <= h; j += 1) {
      const lat = (j / h) * Math.PI;
      for (const lon of lons) {
        surface(lon, lat, p, n);
        const onSeam =
          spec.seam === true &&
          (lon < 1e-4 || TAU - lon < 1e-4 || Math.abs(lon - Math.PI) < 1e-4);
        this.vertex(
          p, n,
          (lon / TAU) * girth,
          (j / h) * length,
          this.color,
          onSeam ? 0.62 : 1,
        );
      }
    }
    this.grid(base, lons.length, h + 1);
    return this;
  }

  private grid(base: number, columns: number, rows: number, flip = false) {
    for (let j = 0; j < rows - 1; j += 1) {
      for (let i = 0; i < columns - 1; i += 1) {
        const a = base + j * columns + i;
        const b = a + columns;
        if (flip) this.index.push(a, a + 1, b, b, a + 1, b + 1);
        else this.index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }

  /** blob の表面に沿って貼る布(目、おなか、肉球など) */
  patch(on: BlobSpec, spec: PatchSpec): this {
    const surface = blobSurface(on);
    // 模様の縁は手に持つと目立つので、分割数を減らさない。
    const seg = Math.max(12, spec.seg ?? 14);
    const rings = [0, 0.55, 0.88, 1];
    const lift = spec.lift ?? 0.0016;
    const tilt = spec.tilt ?? 0;
    const base = this.count;
    this.color.set(spec.color);
    const p = new Vector3();
    const n = new Vector3();
    rings.forEach((ring, k) => {
      const raise = k === rings.length - 1 ? -lift * 0.6 : lift * (1 - 0.25 * ring);
      for (let i = 0; i <= seg; i += 1) {
        const a = (i / seg) * TAU;
        const s = ring * (spec.shape?.(a) ?? 1);
        const x = Math.cos(a) * s * spec.size[0];
        const y = Math.sin(a) * s * spec.size[1];
        const lonLat = place(
          spec.at[0], spec.at[1],
          x * Math.cos(tilt) - y * Math.sin(tilt),
          x * Math.sin(tilt) + y * Math.cos(tilt),
        );
        surface(lonLat[0], lonLat[1], p, n);
        p.addScaledVector(n, raise);
        this.vertex(p, n, x * 2, y * 2, this.color, k === rings.length - 1 ? 0.7 : 1);
      }
    });
    const cols = seg + 1;
    for (let j = 0; j < rings.length - 1; j += 1) {
      for (let i = 0; i < seg; i += 1) {
        const a = base + j * cols + i;
        const b = a + cols;
        this.index.push(a, b, b + 1);
        if (j > 0) this.index.push(a, b + 1, a + 1);
      }
    }
    return this;
  }

  /** blob の表面の刺しゅう(口、眉など) */
  line(on: BlobSpec, spec: LineSpec): this {
    const surface = blobSurface(on);
    const steps = spec.steps ?? Math.max(4, (spec.pts.length - 1) * 4);
    const points: Vector3[] = [];
    const ups: Vector3[] = [];
    const n = new Vector3();
    for (let i = 0; i <= steps; i += 1) {
      const [x, y] = smoothPoint(spec.pts, i / steps);
      const [lon, lat] = place(x, y, 0, 0);
      const p = new Vector3();
      surface(lon, lat, p, n);
      points.push(p.addScaledVector(n, spec.width * 0.35));
      ups.push(n.clone());
    }
    return this.sweep(points, () => spec.width, spec.color, 5, ups);
  }

  /** 曲線に沿った筒。先は丸く閉じる。 */
  sweep(
    points: Vector3[],
    radius: (t: number) => number,
    color: Rgb,
    sides = 7,
    ups?: Vector3[],
  ): this {
    this.color.set(color);
    const base = this.count;
    const tangent = new Vector3();
    const up = new Vector3(0, 1, 0);
    const side = new Vector3();
    const p = new Vector3();
    const n = new Vector3();
    const last = points.length - 1;
    const rows: { c: Vector3; r: number; t: Vector3; push: number }[] = [];
    points.forEach((c, i) => {
      tangent.copy(points[Math.min(i + 1, last)]).sub(points[Math.max(i - 1, 0)]).normalize();
      const r = radius(i / last);
      const t = tangent.clone();
      if (i === 0) {
        rows.push({ c, r: r * 0.02, t, push: -r * 0.85 }, { c, r: r * 0.7, t, push: -r * 0.55 });
      }
      rows.push({ c, r, t, push: 0 });
      if (i === last) {
        rows.push({ c, r: r * 0.7, t, push: r * 0.55 }, { c, r: r * 0.02, t, push: r * 0.85 });
      }
    });
    rows.forEach((row, k) => {
      const at = points.indexOf(row.c);
      up.copy(ups?.[at] ?? up);
      side.crossVectors(row.t, up);
      if (side.lengthSq() < 1e-8) side.set(1, 0, 0).cross(row.t);
      side.normalize();
      const realUp = new Vector3().crossVectors(side, row.t).normalize();
      for (let i = 0; i <= sides; i += 1) {
        const a = (i / sides) * TAU;
        n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(realUp, Math.sin(a));
        p.copy(row.c).addScaledVector(n, row.r).addScaledVector(row.t, row.push);
        n.addScaledVector(row.t, Math.sign(row.push) * (row.r < 0.4 * Math.abs(row.push) ? 4 : 0.7)).normalize();
        this.vertex(p, n, i / sides, k * 0.2, this.color);
      }
    });
    this.grid(base, sides + 1, rows.length);
    return this;
  }

  /** 角ばった板や箱 */
  box(p: V3, size: V3, color: Rgb, rot: V3 = [0, 0, 0]): this {
    this.color.set(color);
    const q = new Quaternion().setFromEuler(new Euler(...rot));
    const half = new Vector3(size[0] / 2, size[1] / 2, size[2] / 2);
    const c = new Vector3(...p);
    const faces: [V3, V3, V3][] = [
      [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
      [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
      [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
      [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
    ];
    for (const [nn, uu, vv] of faces) {
      const base = this.count;
      const n = new Vector3(...nn);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const v = new Vector3(...nn)
          .addScaledVector(new Vector3(...uu), a)
          .addScaledVector(new Vector3(...vv), b)
          .multiply(half)
          .applyQuaternion(q)
          .add(c);
        this.vertex(v, n.clone().applyQuaternion(q), (a + 1) / 2, (b + 1) / 2, this.color);
      }
      this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return this;
  }

  /** 任意の格子面。f は位置を返す。 */
  sheet(
    columns: number,
    rows: number,
    f: (u: number, v: number, target: Vector3) => void,
    color: Rgb | ((u: number, v: number) => Rgb),
    uvScale: [number, number] = [1, 1],
  ): this {
    const base = this.count;
    const e = 1e-3;
    const p = new Vector3();
    const a = new Vector3();
    const b = new Vector3();
    const n = new Vector3();
    for (let j = 0; j <= rows; j += 1) {
      for (let i = 0; i <= columns; i += 1) {
        const u = i / columns;
        const v = j / rows;
        f(u, v, p);
        f(Math.min(1, u + e), v, a);
        f(Math.max(0, u - e), v, n);
        a.sub(n);
        f(u, Math.min(1, v + e), b);
        f(u, Math.max(0, v - e), n);
        b.sub(n);
        n.crossVectors(a, b).normalize();
        if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) n.set(0, 1, 0);
        this.color.set(typeof color === 'string' ? color : color(u, v));
        this.vertex(p, n, u * uvScale[0], v * uvScale[1], this.color);
      }
    }
    this.grid(base, columns + 1, rows + 1, true);
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.index);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** 正面の角度 [横, 縦] を中心に、ずれ dx, dy を足した経度・緯度 */
function place(ax: number, ay: number, dx: number, dy: number): [number, number] {
  // 中心方向を作り、接平面でずらしてから経度・緯度に戻す。
  const cy = Math.cos(ay);
  const cx = Math.sin(ax) * cy;
  const cz = Math.cos(ax) * cy;
  const sy = Math.sin(ay);
  const rx = Math.cos(ax);
  const rz = -Math.sin(ax);
  const ux = -Math.sin(ax) * sy;
  const uy = cy;
  const uz = -Math.cos(ax) * sy;
  let x = cx + rx * dx + ux * dy;
  let y = sy + uy * dy;
  let z = cz + rz * dx + uz * dy;
  const l = Math.hypot(x, y, z);
  x /= l; y /= l; z /= l;
  let lon = Math.atan2(x, z);
  if (lon < 0) lon += TAU;
  return [lon, Math.acos(Math.max(-1, Math.min(1, y)))];
}

/** 経度(+Z から +X へ)・緯度(上から下へ)で表面の点と法線を返す関数 */
function blobSurface(spec: BlobSpec) {
  const q = new Quaternion().setFromEuler(new Euler(...(spec.rot ?? [0, 0, 0])));
  const c = new Vector3(...spec.p);
  const [rx, ry, rz] = spec.r;
  const pow = spec.pow ?? 1;
  const taper = spec.taper ?? 0;
  const soft = (v: number) => (pow === 1 ? v : Math.sign(v) * Math.abs(v) ** pow);
  const at = (lon: number, lat: number, out: Vector3) => {
    const s = Math.sin(lat);
    const dx = Math.sin(lon) * s;
    const dy = Math.cos(lat);
    const dz = Math.cos(lon) * s;
    let k = 1;
    if (spec.ripple) k -= spec.ripple.depth * (0.5 + 0.5 * Math.cos(lon * spec.ripple.count)) * s;
    if (spec.seam) {
      const off = dx / Math.max(s, 0.15);
      k -= 0.022 * Math.exp(-((off / 0.06) ** 2)) * Math.min(1, s * 2);
    }
    const wide = 1 + taper * dy;
    out.set(soft(dx) * rx * wide * k, soft(dy) * ry * k, soft(dz) * rz * wide * k);
  };
  const a = new Vector3();
  const b = new Vector3();
  const e = 0.012;
  return (lon: number, lat: number, p: Vector3, n: Vector3) => {
    const l = Math.min(Math.PI - 0.02, Math.max(0.02, lat));
    at(lon + e, l, a);
    at(lon - e, l, n);
    a.sub(n);
    at(lon, l + e, b);
    at(lon, l - e, n);
    b.sub(n);
    n.crossVectors(b, a).normalize();
    if (lat <= 0.02) n.set(0, 1, 0);
    if (lat >= Math.PI - 0.02) n.set(0, -1, 0);
    at(lon, lat, p);
    p.applyQuaternion(q).add(c);
    n.applyQuaternion(q);
  };
}

function smoothPoint(pts: [number, number][], t: number): [number, number] {
  const f = t * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(f));
  const k = f - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(pts.length - 1, i + 2)];
  const c = (a: number) =>
    0.5 *
    (2 * p1[a] +
      (p2[a] - p0[a]) * k +
      (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * k * k +
      (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * k * k * k);
  return [c(0), c(1)];
}

/** 左右対称に部品を足す */
export function both(fn: (side: 1 | -1) => void): void {
  fn(1);
  fn(-1);
}
