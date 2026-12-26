import { type BufferGeometry } from '@iwsdk/core';
import { both, type BlobSpec, SoftBuilder, type V3 } from './soft-kit.js';

const EYE = '#17130f';
const SHINE = '#ffffff';
const HEAD_P: V3 = [0, 0.165, 0.005];

interface EyeOptions {
  at: [number, number];
  size?: [number, number];
  color?: string;
}

/** 刺しゅうの目と小さなハイライト */
function eyes(b: SoftBuilder, head: BlobSpec, o: EyeOptions): void {
  const [w, h] = o.size ?? [0.085, 0.1];
  both((s) => {
    b.patch(head, { at: [o.at[0] * s, o.at[1]], size: [w, h], color: o.color ?? EYE, lift: 0.003, seg: 12 });
    b.patch(head, { at: [o.at[0] * s + 0.028, o.at[1] + 0.04], size: [0.024, 0.024], color: SHINE, lift: 0.0045, seg: 6 });
  });
}

interface SitterColors {
  main: string;
  belly?: string;
  paw?: string;
  head?: V3;
}

/** 座ったぬいぐるみの共通の体。頭の形を返す。 */
function sitter(b: SoftBuilder, c: SitterColors): { body: BlobSpec; head: BlobSpec } {
  const body: BlobSpec = { p: [0, 0, 0], r: [0.086, 0.1, 0.08], taper: -0.16, color: c.main, seam: true, seg: [16, 10] };
  const head: BlobSpec = { p: HEAD_P, r: c.head ?? [0.108, 0.093, 0.092], color: c.main, seam: true, seg: [20, 12], pow: 0.94 };
  b.blob(body).blob(head);
  if (c.belly) b.patch(body, { at: [0, -0.15], size: [0.62, 0.62], color: c.belly, lift: 0.003, seg: 20 });
  both((s) => {
    b.blob({ p: [0.098 * s, 0.03, 0.02], r: [0.029, 0.06, 0.031], rot: [-0.45, 0, 0.55 * s], color: c.main, seg: [10, 7] });
    const leg: BlobSpec = { p: [0.056 * s, -0.073, 0.062], r: [0.038, 0.036, 0.062], rot: [0, 0.22 * s, 0], color: c.main, seg: [12, 8] };
    b.blob(leg);
    b.patch(leg, { at: [0, 0], size: [0.55, 0.6], color: c.paw ?? c.belly ?? c.main, lift: 0.002, seg: 12 });
  });
  return { body, head };
}

function roundEars(b: SoftBuilder, main: string, inner: string, r = 0.036, x = 0.078, y = 0.243): void {
  both((s) => {
    const ear: BlobSpec = { p: [x * s, y, -0.002], r: [r, r, r * 0.55], rot: [0, 0, -0.5 * s], color: main, seg: [12, 7] };
    b.blob(ear).patch(ear, { at: [0, 0], size: [0.85, 0.85], color: inner, lift: 0.001, seg: 12 });
  });
}

/** はちみつ色のクマ。ねむそうな半目と、ハートのおなかが目印のオリジナル。 */
function honeyBear(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const main = '#dda44e';
  const { body, head } = sitter(b, { main, paw: '#fbe9c8' });
  roundEars(b, main, '#fbe9c8', 0.034);
  const heart = (a: number) => {
    const t = a - Math.PI / 2;
    return 0.72 + 0.3 * Math.abs(Math.sin(t)) - 0.2 * Math.exp(-((Math.atan2(Math.sin(t), Math.cos(t)) / 0.35) ** 2)) + (Math.sin(a) < 0 ? 0.22 * Math.sin(a) ** 4 : 0);
  };
  b.patch(body, { at: [0, 0.02], size: [0.55, 0.52], color: '#fff3dc', lift: 0.003, seg: 28, shape: heart });
  const muzzle: BlobSpec = { p: [0, 0.142, 0.085], r: [0.038, 0.027, 0.022], color: '#fff3dc', seg: [12, 8] };
  b.blob(muzzle).blob({ p: [0, 0.155, 0.105], r: [0.013, 0.009, 0.007], color: '#5b3216', seg: [8, 6] });
  b.line(muzzle, { pts: [[-0.3, -0.42], [-0.12, -0.6], [0, -0.42], [0.12, -0.6], [0.3, -0.42]], width: 0.0014, color: '#5b3216' });
  // 半目: 下に開いた半円
  both((s) => {
    b.patch(head, { at: [0.44 * s, 0.05], size: [0.08, 0.08], color: '#5b3216', lift: 0.003, seg: 14, shape: (a) => (Math.sin(a) > 0 ? 0.35 + 0.65 * Math.abs(Math.cos(a)) ** 3 : 1) });
    b.line(head, { pts: [[0.33 * s, 0.09], [0.44 * s, 0.1], [0.56 * s, 0.075]], width: 0.0022, color: '#5b3216' });
    b.patch(head, { at: [0.72 * s, -0.16], size: [0.1, 0.07], color: '#f0997a', lift: 0.0012, seg: 12 });
  });
  b.blob({ p: [0, -0.05, -0.085], r: [0.026, 0.026, 0.022], color: '#fbe9c8', seg: [8, 6] });
  return b.build();
}

/** 紺と白のペンギン */
function navyPenguin(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const navy = '#27355f';
  const body: BlobSpec = { p: [0, 0.035, 0], r: [0.088, 0.145, 0.083], taper: -0.22, color: navy, seg: [20, 14] };
  b.blob(body);
  // 白いおなかは、少し前に出した白い綿。顔の下から足もとまで。
  const white: BlobSpec = { p: [0, 0.016, 0.034], r: [0.073, 0.113, 0.069], taper: -0.2, color: '#f7f5ee', seam: true, seg: [22, 14] };
  b.blob(white);
  both((s) => {
    b.patch(body, { at: [0.36 * s, 0.75], size: [0.12, 0.13], color: '#6f8fc4', lift: 0.002, seg: 10 });
    b.patch(body, { at: [0.37 * s, 0.76], size: [0.055, 0.07], color: EYE, lift: 0.0045, seg: 10 });
    b.blob({ p: [0.102 * s, 0.045, -0.006], r: [0.011, 0.068, 0.034], rot: [0, 0, 0.5 * s], color: navy, seg: [10, 8] });
    b.blob({ p: [0.1 * s, 0.043, 0.002], r: [0.01, 0.06, 0.029], rot: [0, 0, 0.5 * s], color: '#f7f5ee', seg: [10, 7] });
    const foot: BlobSpec = { p: [0.042 * s, -0.113, 0.055], r: [0.034, 0.014, 0.042], rot: [0, 0.35 * s, 0], color: '#eab3b0', seg: [10, 6], ripple: { count: 3, depth: 0.18 } };
    b.blob(foot);
  });
  b.blob({ p: [0, 0.128, 0.088], r: [0.019, 0.012, 0.024], color: '#1b2445', seg: [10, 6] });
  b.blob({ p: [0, -0.09, -0.08], r: [0.028, 0.02, 0.03], color: navy, seg: [8, 6] });
  return b.build();
}

/** グレーと白のウサギ。長い耳はたれて、にっこり笑う。 */
function greyRabbit(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const grey = '#8f949b';
  const white = '#f8f4ea';
  const { body, head } = sitter(b, { main: grey, paw: grey });
  b.patch(body, { at: [0, 0.0], size: [0.78, 0.95], color: white, lift: 0.004, seg: 22 });
  // 顔の真ん中は白、目のまわりはグレー
  b.blob({ p: [0, 0.142, 0.021], r: [0.092, 0.07, 0.087], color: white, seam: true, seg: [16, 10] });
  b.patch(head, { at: [0, 0.55], size: [0.17, 0.42], color: white, lift: 0.003, seg: 14 });
  const muzzle: BlobSpec = { p: [0, 0.14, 0.08], r: [0.036, 0.026, 0.03], color: white, seg: [12, 8] };
  b.blob(muzzle).blob({ p: [0, 0.161, 0.105], r: [0.014, 0.01, 0.009], color: '#ef8296', seg: [8, 6] });
  b.patch(muzzle, { at: [0, -0.42], size: [0.36, 0.3], color: '#e8758c', lift: 0.0018, seg: 12, shape: (a) => (Math.sin(a) > 0 ? 0.55 : 1) });
  both((s) => {
    b.patch(head, { at: [0.5 * s, 0.17], size: [0.1, 0.11], color: '#b9742c', lift: 0.004, seg: 12 });
    b.patch(head, { at: [0.5 * s, 0.17], size: [0.06, 0.07], color: EYE, lift: 0.006, seg: 10 });
    b.patch(head, { at: [0.5 * s + 0.03, 0.21], size: [0.02, 0.02], color: SHINE, lift: 0.0075, seg: 6 });
    // 耳: 上に立ち上がってから外へたれる
    const lower: BlobSpec = { p: [0.052 * s, 0.278, -0.01], r: [0.027, 0.052, 0.017], rot: [0, 0, -0.3 * s], color: grey, seg: [10, 7] };
    const upper: BlobSpec = { p: [0.1 * s, 0.298, 0.004], r: [0.026, 0.06, 0.016], rot: [0.15, 0, -1.75 * s], color: grey, seg: [10, 7] };
    b.blob(lower).blob(upper);
    b.patch(lower, { at: [0, 0], size: [0.6, 1.0], color: '#f2a3b3', lift: 0.0012, seg: 12 });
    b.patch(upper, { at: [0, 0], size: [0.6, 1.05], color: '#f2a3b3', lift: 0.0012, seg: 12 });
  });
  b.blob({ p: [0, -0.045, -0.088], r: [0.03, 0.03, 0.028], color: white, seg: [10, 7] });
  return b.build();
}

interface BearOptions {
  main: string;
  belly: string;
  inner: string;
  muzzle: string;
  nose: string;
  accent: string;
  style: 'scarf' | 'star';
}

function bear(o: BearOptions): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const { body, head } = sitter(b, { main: o.main, belly: o.belly, paw: o.inner });
  roundEars(b, o.main, o.inner, 0.038, 0.082, 0.238);
  const muzzle: BlobSpec = { p: [0, 0.14, 0.08], r: [0.04, 0.03, 0.026], color: o.muzzle, seg: [12, 8] };
  b.blob(muzzle).blob({ p: [0, 0.155, 0.104], r: [0.012, 0.009, 0.007], color: o.nose, seg: [8, 6] });
  b.line(muzzle, { pts: [[-0.35, -0.3], [-0.18, -0.48], [0, -0.52], [0.18, -0.48], [0.35, -0.3]], width: 0.0014, color: o.nose });
  if (o.style === 'scarf') {
    // ぐるっと巻いたマフラー
    b.blob({ p: [0, 0.082, 0.004], r: [0.075, 0.02, 0.07], color: o.accent, seg: [16, 6] });
    b.blob({ p: [0.036, 0.045, 0.075], r: [0.017, 0.038, 0.009], rot: [-0.2, 0, 0.15], color: o.accent, seg: [8, 6] });
    eyes(b, head, { at: [0.42, 0.08], size: [0.055, 0.065], color: o.nose });
  } else {
    b.patch(body, { at: [0, 0.0], size: [0.34, 0.34], color: o.accent, lift: 0.0055, seg: 30, shape: (a) => 0.72 + 0.28 * Math.cos(5 * (a - Math.PI / 2)) });
    eyes(b, head, { at: [0.4, 0.06], size: [0.07, 0.085], color: '#1d2b47' });
  }
  b.blob({ p: [0, -0.05, -0.085], r: [0.024, 0.024, 0.02], color: o.main, seg: [8, 6] });
  return b.build();
}

function orca(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const black = '#1f2127';
  const white = '#f6f4ee';
  const body: BlobSpec = { p: [0, 0, 0.0], r: [0.088, 0.175, 0.09], taper: -0.32, rot: [-Math.PI / 2, 0, 0], color: black, seg: [18, 14] };
  b.blob(body);
  const belly: BlobSpec = { p: [0, -0.032, 0.016], r: [0.068, 0.148, 0.074], taper: -0.3, rot: [-Math.PI / 2, 0, 0], color: white, seg: [16, 11] };
  b.blob(belly);
  const face: BlobSpec = { p: [0, 0.004, 0.09], r: [0.1, 0.092, 0.092], color: black, seg: [18, 11] };
  b.blob(face);
  b.blob({ p: [0, -0.038, 0.106], r: [0.079, 0.066, 0.086], color: white, seg: [18, 10] });
  both((s) => {
    b.patch(face, { at: [0.95 * s, 0.33], size: [0.27, 0.17], tilt: -0.35 * s, color: white, lift: 0.002, seg: 14 });
    b.patch(face, { at: [0.6 * s, 0.13], size: [0.055, 0.06], color: '#4a4e5c', lift: 0.004, seg: 8 });
    b.patch(face, { at: [0.6 * s, 0.13], size: [0.034, 0.038], color: SHINE, lift: 0.0055, seg: 8 });
    b.blob({ p: [0.108 * s, -0.035, 0.03], r: [0.055, 0.013, 0.034], rot: [0, 0.45 * s, -0.45 * s], color: black, seg: [10, 7] });
    b.blob({ p: [0.046 * s, 0.012, -0.185], r: [0.05, 0.012, 0.028], rot: [0, 0.5 * s, 0.15 * s], color: black, seg: [10, 6] });
  });
  b.blob({ p: [0, 0.105, -0.015], r: [0.012, 0.05, 0.03], rot: [-0.45, 0, 0], color: black, seg: [8, 7] });
  return b.build();
}

function octopus(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const red = '#d2362f';
  const head: BlobSpec = { p: [0, 0.055, 0], r: [0.107, 0.1, 0.1], color: red, seam: true, seg: [20, 12] };
  b.blob(head);
  for (let i = 0; i < 8; i += 1) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const x = Math.sin(a);
    const z = Math.cos(a);
    const leg: BlobSpec = { p: [x * 0.085, -0.062, z * 0.085], r: [0.03, 0.028, 0.047], rot: [0.35, a, 0], color: red, seg: [9, 7] };
    b.blob(leg);
    b.blob({ p: [x * 0.121, -0.055, z * 0.121], r: [0.017, 0.017, 0.012], rot: [0, a, 0], color: '#f5b8a6', seg: [8, 5] });
  }
  eyes(b, head, { at: [0.36, 0.02], size: [0.075, 0.09] });
  b.blob({ p: [0, 0.03, 0.1], r: [0.022, 0.019, 0.02], color: '#e8604f', seg: [10, 6] });
  b.blob({ p: [0, 0.03, 0.119], r: [0.011, 0.009, 0.004], color: '#7c1a18', seg: [8, 5] });
  both((s) => {
    b.patch(head, { at: [0.72 * s, -0.17], size: [0.11, 0.08], color: '#f58f7c', lift: 0.0014, seg: 12 });
  });
  // ねじりはちまき
  b.blob({ p: [0, 0.112, 0], r: [0.103, 0.014, 0.097], color: '#fbf7ec', seg: [24, 6], ripple: { count: 12, depth: 0.05 } });
  return b.build();
}

function dino(): BufferGeometry {
  // 四つ足で首の長い恐竜。背中にファスナーの刺しゅう。
  const b = new SoftBuilder(0.74);
  const green = '#8ed63f';
  const cream = '#eef0d2';
  const body: BlobSpec = { p: [0, 0, -0.05], r: [0.088, 0.082, 0.125], color: green, seam: true, seg: [16, 11] };
  b.blob(body);
  b.blob({ p: [0, -0.022, -0.045], r: [0.078, 0.07, 0.115], color: cream, seg: [14, 9] });
  b.blob({ p: [0, 0.085, 0.066], r: [0.046, 0.105, 0.05], rot: [0.3, 0, 0], taper: -0.22, color: green, seg: [14, 10] });
  b.blob({ p: [0, 0.07, 0.083], r: [0.036, 0.092, 0.042], rot: [0.3, 0, 0], taper: -0.2, color: cream, seg: [12, 9] });
  const head: BlobSpec = { p: [0, 0.192, 0.112], r: [0.06, 0.053, 0.073], color: green, seam: true, seg: [18, 11] };
  b.blob(head);
  b.blob({ p: [0, 0.002, -0.19], r: [0.036, 0.034, 0.07], rot: [0.35, 0, 0], color: green, seg: [10, 8] });
  both((s) => {
    for (const z of [0.03, -0.12]) b.blob({ p: [0.057 * s, -0.08, z], r: [0.034, 0.042, 0.036], color: green, seg: [10, 7] });
    b.patch(head, { at: [0.16 * s, 0.08], size: [0.03, 0.026], color: '#5c8a28', lift: 0.002, seg: 8 });
    b.patch(head, { at: [0.95 * s, -0.12], size: [0.14, 0.1], color: '#f6c06b', lift: 0.0014, seg: 10 });
  });
  eyes(b, head, { at: [0.72, 0.24], size: [0.095, 0.12] });
  b.line(head, { pts: [[-0.62, -0.18], [-0.3, -0.32], [0, -0.35], [0.3, -0.32], [0.62, -0.18]], width: 0.0018, color: '#3e6318' });
  const zip: BlobSpec = { ...body, seam: false, rot: [-Math.PI / 2, 0, 0], r: [0.088, 0.125, 0.082] };
  b.line(zip, { pts: [[0, 0.55], [0, 0.2], [0, -0.2], [0, -0.55]], width: 0.0034, color: '#7a5a30' });
  return b.build();
}

function pointedEars(b: SoftBuilder, main: string, inner: string, tall = 0.045): void {
  both((s) => {
    const ear: BlobSpec = { p: [0.067 * s, 0.25, -0.002], r: [0.034, tall, 0.018], taper: -0.72, rot: [0, 0, -0.28 * s], color: main, seg: [10, 7] };
    b.blob(ear).patch(ear, { at: [0, -0.15], size: [0.6, 0.75], color: inner, lift: 0.001, seg: 10 });
  });
}

function whiteTiger(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const main = '#f3f2ee';
  const ink = '#34363d';
  const { body, head } = sitter(b, { main, paw: '#f4b9bd' });
  roundEars(b, main, '#f4b9bd', 0.03, 0.076, 0.24);
  const stripe = (on: BlobSpec, pts: [number, number][], w = 0.0032) => b.line(on, { pts, width: w, color: ink, steps: 4 });
  both((s) => {
    stripe(head, [[0.95 * s, 0.35], [1.35 * s, 0.4]]);
    stripe(head, [[0.98 * s, 0.1], [1.42 * s, 0.1]]);
    stripe(head, [[0.95 * s, -0.15], [1.35 * s, -0.2]]);
    stripe(body, [[0.8 * s, 0.35], [1.5 * s, 0.45]]);
    stripe(body, [[0.85 * s, 0.0], [1.55 * s, 0.05]]);
  });
  stripe(head, [[-0.16, 0.86], [0, 0.82], [0.16, 0.86]]);
  stripe(head, [[-0.12, 0.7], [0, 0.66], [0.12, 0.7]]);
  stripe(head, [[Math.PI - 0.5, 0.3], [Math.PI, 0.26], [Math.PI + 0.5, 0.3]]);
  eyes(b, head, { at: [0.42, 0.06], size: [0.07, 0.085], color: '#23405f' });
  const muzzle: BlobSpec = { p: [0, 0.138, 0.082], r: [0.036, 0.024, 0.022], color: '#ffffff', seg: [12, 8] };
  b.blob(muzzle).blob({ p: [0, 0.153, 0.102], r: [0.011, 0.008, 0.007], color: '#ee8c98', seg: [8, 6] });
  b.line(muzzle, { pts: [[-0.4, -0.3], [-0.2, -0.5], [0, -0.3], [0.2, -0.5], [0.4, -0.3]], width: 0.0013, color: ink });
  return b.build();
}

function chick(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const yellow = '#f8d043';
  const body: BlobSpec = { p: [0, 0.022, 0], r: [0.094, 0.098, 0.09], taper: -0.12, color: yellow, seam: true, seg: [18, 12] };
  b.blob(body);
  both((s) => {
    b.blob({ p: [0.094 * s, 0.01, -0.005], r: [0.016, 0.04, 0.034], rot: [0.3, 0, 0.35 * s], color: '#f2bd22', seg: [8, 6] });
    b.blob({ p: [0.036 * s, -0.077, 0.045], r: [0.026, 0.012, 0.032], rot: [0, 0.3 * s, 0], color: '#f08a2c', seg: [9, 5], ripple: { count: 3, depth: 0.15 } });
    b.patch(body, { at: [0.62 * s, 0.2], size: [0.1, 0.075], color: '#f7a35c', lift: 0.0014, seg: 10 });
  });
  eyes(b, body, { at: [0.36, 0.4], size: [0.055, 0.068] });
  b.blob({ p: [0, 0.047, 0.091], r: [0.021, 0.012, 0.018], color: '#f08a2c', seg: [10, 6] });
  b.blob({ p: [0, 0.128, 0], r: [0.009, 0.022, 0.009], rot: [0, 0, 0.35], color: yellow, seg: [6, 5] });
  b.blob({ p: [0.013, 0.123, 0], r: [0.008, 0.018, 0.008], rot: [0, 0, -0.6], color: yellow, seg: [6, 5] });
  return b.build();
}

function capybara(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const main = '#a9713f';
  b.blob({ p: [0, 0, -0.04], r: [0.098, 0.094, 0.135], pow: 0.9, color: main, seam: true, seg: [18, 11] });
  const head: BlobSpec = { p: [0, 0.052, 0.105], r: [0.074, 0.068, 0.076], pow: 0.86, color: main, seg: [16, 10] };
  b.blob(head);
  b.blob({ p: [0, 0.04, 0.158], r: [0.055, 0.047, 0.036], pow: 0.86, color: '#8a5a31', seg: [14, 8] });
  b.blob({ p: [0, 0.064, 0.189], r: [0.02, 0.011, 0.008], color: '#3c2413', seg: [8, 5] });
  both((s) => {
    b.blob({ p: [0.053 * s, 0.117, 0.078], r: [0.017, 0.019, 0.012], color: '#8a5a31', seg: [8, 5] });
    b.patch(head, { at: [0.72 * s, 0.34], size: [0.085, 0.06], color: EYE, lift: 0.003, seg: 10 });
    for (const z of [0.045, -0.12]) b.blob({ p: [0.062 * s, -0.085, z], r: [0.03, 0.03, 0.038], color: '#8a5a31', seg: [9, 6] });
  });
  // 頭の上のみかん
  b.blob({ p: [0, 0.138, 0.1], r: [0.028, 0.023, 0.028], color: '#f3922b', seg: [12, 7] });
  b.blob({ p: [0, 0.16, 0.1], r: [0.009, 0.003, 0.006], color: '#4f8b3a', seg: [6, 4] });
  return b.build();
}

function axolotl(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const pink = '#f5b5c4';
  b.blob({ p: [0, -0.01, -0.035], r: [0.066, 0.06, 0.1], color: pink, seam: true, seg: [14, 9] });
  const head: BlobSpec = { p: [0, 0.042, 0.085], r: [0.104, 0.08, 0.08], color: pink, seg: [20, 11], pow: 0.95 };
  b.blob(head);
  b.blob({ p: [0, -0.005, -0.155], r: [0.018, 0.045, 0.062], rot: [0.15, 0, 0], color: '#f08fa8', seg: [9, 7] });
  both((s) => {
    for (const [k, len] of [[0.95, 0.042], [0.35, 0.05], [-0.25, 0.042]]) {
      b.blob({ p: [(0.092 + 0.03 * Math.cos(k)) * s, 0.05 + 0.055 * Math.sin(k) + 0.012, 0.055], r: [len, 0.014, 0.014], rot: [0, 0.35 * s, k * s], color: '#e5607f', seg: [8, 6], ripple: { count: 5, depth: 0.25 } });
    }
    for (const z of [0.02, -0.08]) b.blob({ p: [0.065 * s, -0.052, z], r: [0.022, 0.018, 0.034], rot: [0, 0.7 * s, 0], color: pink, seg: [8, 6] });
    b.patch(head, { at: [0.78 * s, -0.12], size: [0.12, 0.08], color: '#f08fa8', lift: 0.0014, seg: 10 });
  });
  eyes(b, head, { at: [0.62, 0.12], size: [0.06, 0.08] });
  b.line(head, { pts: [[-0.32, -0.08], [-0.16, -0.18], [0, -0.21], [0.16, -0.18], [0.32, -0.08]], width: 0.0018, color: '#a3405a' });
  return b.build();
}

function husky(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const grey = '#6c717c';
  const white = '#f5f3ee';
  const { body, head } = sitter(b, { main: grey, paw: white });
  b.patch(body, { at: [0, 0.05], size: [0.6, 0.85], color: white, lift: 0.004, seg: 18 });
  pointedEars(b, grey, '#e9c9c4', 0.046);
  // 顔の白い模様: 目の上から口まで
  both((s) => b.patch(head, { at: [0.36 * s, 0.02], size: [0.36, 0.46], tilt: -0.25 * s, color: white, lift: 0.003, seg: 18 }));
  const muzzle: BlobSpec = { p: [0, 0.137, 0.09], r: [0.036, 0.029, 0.034], color: white, seg: [12, 8] };
  b.blob(muzzle).blob({ p: [0, 0.155, 0.12], r: [0.014, 0.01, 0.008], color: '#1f1f24', seg: [8, 6] });
  b.line(muzzle, { pts: [[-0.4, -0.25], [-0.2, -0.45], [0, -0.25], [0.2, -0.45], [0.4, -0.25]], width: 0.0014, color: '#1f1f24' });
  b.patch(muzzle, { at: [0, -0.66], size: [0.2, 0.24], color: '#ef8296', lift: 0.002, seg: 10 });
  eyes(b, head, { at: [0.4, 0.12], size: [0.062, 0.072], color: '#2f6fa8' });
  b.blob({ p: [0.02, -0.02, -0.1], r: [0.026, 0.055, 0.026], rot: [0.5, 0, -0.3], color: grey, seg: [9, 7] });
  return b.build();
}

function blackCat(): BufferGeometry {
  const b = new SoftBuilder(0.74);
  const black = '#26262c';
  const { head } = sitter(b, { main: black, belly: '#3a3a43', paw: '#e79aa7' });
  pointedEars(b, black, '#e79aa7');
  both((s) => {
    b.patch(head, { at: [0.42 * s, 0.08], size: [0.115, 0.125], color: '#f1cb45', lift: 0.003, seg: 14 });
    b.patch(head, { at: [0.42 * s, 0.08], size: [0.045, 0.105], color: EYE, lift: 0.0048, seg: 10 });
  });
  b.patch(head, { at: [0, -0.1], size: [0.05, 0.036], color: '#e79aa7', lift: 0.003, seg: 8 });
  b.line(head, { pts: [[-0.17, -0.2], [-0.08, -0.27], [0, -0.18], [0.08, -0.27], [0.17, -0.2]], width: 0.0016, color: '#e79aa7' });
  b.blob({ p: [0.085, -0.03, -0.075], r: [0.018, 0.07, 0.018], rot: [0.4, 0, -0.7], color: black, seg: [8, 7] });
  // 赤い首輪と鈴
  b.blob({ p: [0, 0.084, 0.004], r: [0.07, 0.011, 0.065], color: '#c93a3a', seg: [16, 5] });
  b.blob({ p: [0, 0.074, 0.072], r: [0.012, 0.012, 0.012], color: '#efc14a', seg: [8, 6] });
  return b.build();
}

interface DollOptions {
  hair: string;
  style: 'shoulder' | 'buns' | 'short';
  top: string;
  trim: string;
  sleeve: string;
  pants: string;
  shoes: string;
  /** 困り顔 / ほほえみ / 満面の笑み */
  mood: 'troubled' | 'smile' | 'happy';
}

const SKIN = '#f2cda9';

/** 人の形のぬいぐるみ。髪型・服・表情を変えて、ショーンと仲間を作る。 */
function doll(o: DollOptions): BufferGeometry {
  const b = new SoftBuilder(o.style === 'shoulder' ? 1 : 0.8);
  const head: BlobSpec = { p: [0, 0.17, 0.006], r: [0.1, 0.09, 0.09], color: SKIN, seg: [22, 14], pow: 0.96 };
  b.blob(head);
  // 胴。上は服、下はズボン。
  const body: BlobSpec = { p: [0, 0.012, 0], r: [0.078, 0.088, 0.07], taper: -0.14, color: o.top, seam: true, seg: [18, 11] };
  b.blob(body);
  b.blob({ p: [0, -0.052, 0.002], r: [0.086, 0.046, 0.077], color: o.pants, seg: [16, 8] });
  if (o.style === 'shoulder') {
    // タンクトップのえりぐり
    b.patch(body, { at: [0, 0.98], size: [0.5, 0.5], color: o.trim, lift: 0.0022, seg: 18 });
    b.patch(body, { at: [0, 1.02], size: [0.44, 0.44], color: SKIN, lift: 0.0042, seg: 18 });
  } else {
    b.blob({ p: [0, 0.082, 0.002], r: [0.052, 0.012, 0.05], color: o.trim, seg: [14, 5] });
  }
  both((s) => {
    b.blob({ p: [0.09 * s, 0.026, 0.022], r: [0.0255, 0.06, 0.027], rot: [-0.5, 0, 0.5 * s], color: o.sleeve, seg: [10, 8] });
    if (o.sleeve !== SKIN) b.blob({ p: [0.112 * s, -0.022, 0.048], r: [0.02, 0.02, 0.02], color: SKIN, seg: [8, 6] });
    b.blob({ p: [0.052 * s, -0.076, 0.062], r: [0.036, 0.035, 0.072], rot: [0, 0.2 * s, 0], color: o.pants, seg: [12, 8] });
    b.blob({ p: [0.066 * s, -0.07, 0.127], r: [0.03, 0.034, 0.025], rot: [0, 0.2 * s, 0], color: o.shoes, seg: [10, 7] });
  });

  // 髪: 後ろ頭 → 前髪 → 横の房
  const strands = { count: 22, depth: 0.045 };
  b.blob({ p: [0, 0.187, -0.018], r: [0.112, 0.096, 0.095], color: o.hair, seg: [26, 12], ripple: strands });
  if (o.style === 'shoulder') {
    b.blob({ p: [0, 0.137, -0.034], r: [0.106, 0.077, 0.064], taper: -0.05, color: o.hair, seg: [30, 10], ripple: strands, pow: 0.72 });
    both((s) => {
      // 肩までの横髪。毛先は少し内巻き。
      b.blob({ p: [0.092 * s, 0.143, 0.016], r: [0.023, 0.08, 0.047], rot: [0, 0.15 * s, 0.05 * s], taper: -0.06, color: o.hair, seg: [16, 9], ripple: { count: 8, depth: 0.08 }, pow: 0.76 });
      // 真ん中で分けた前髪
      b.blob({ p: [0.049 * s, 0.232, 0.052], r: [0.064, 0.026, 0.042], rot: [0.5, 0.35 * s, -0.62 * s], color: o.hair, seg: [16, 8], ripple: { count: 9, depth: 0.07 } });
      b.blob({ p: [0.083 * s, 0.187, 0.056], r: [0.019, 0.055, 0.026], rot: [-0.1, 0.4 * s, 0.16 * s], color: o.hair, seg: [10, 8], ripple: { count: 6, depth: 0.08 } });
    });
  } else {
    // 切りそろえた前髪
    b.blob({ p: [0, 0.226, 0.04], r: [0.097, 0.036, 0.06], rot: [0.35, 0, 0], color: o.hair, seg: [24, 8], ripple: { count: 20, depth: 0.06 } });
    if (o.style === 'buns') {
      both((s) => b.blob({ p: [0.076 * s, 0.268, -0.01], r: [0.04, 0.038, 0.038], color: o.hair, seg: [14, 9], ripple: { count: 9, depth: 0.07 } }));
    } else {
      both((s) => b.blob({ p: [0.099 * s, 0.165, 0.004], r: [0.02, 0.056, 0.052], color: o.hair, seg: [12, 8], ripple: { count: 7, depth: 0.08 } }));
    }
  }

  // 顔
  const ink = '#2a1d1a';
  both((s) => {
    b.patch(head, { at: [0.62 * s, -0.2], size: [0.13, 0.085], color: '#f0a48e', lift: 0.0014, seg: 14 });
    if (o.mood === 'happy') {
      // にっこり閉じた目
      b.line(head, { pts: [[0.24 * s, -0.045], [0.3 * s, 0.03], [0.37 * s, 0.05], [0.44 * s, 0.025], [0.5 * s, -0.055]], width: 0.0034, color: ink, steps: 12 });
      b.line(head, { pts: [[0.26 * s, 0.2], [0.37 * s, 0.245], [0.49 * s, 0.205]], width: 0.0026, color: ink });
      return;
    }
    b.patch(head, { at: [0.36 * s, -0.02], size: [0.068, 0.092], color: EYE, lift: 0.003, seg: 14 });
    b.patch(head, { at: [0.36 * s + 0.024, 0.022], size: [0.024, 0.028], color: SHINE, lift: 0.0045, seg: 8 });
    if (o.mood === 'troubled') {
      // 八の字のまゆと、少し下がった目じり
      b.line(head, { pts: [[0.24 * s, 0.25], [0.36 * s, 0.215], [0.52 * s, 0.125]], width: 0.0031, color: ink });
      b.line(head, { pts: [[0.27 * s, 0.085], [0.37 * s, 0.078], [0.47 * s, 0.0]], width: 0.0021, color: ink });
    } else {
      b.line(head, { pts: [[0.25 * s, 0.15], [0.36 * s, 0.185], [0.48 * s, 0.15]], width: 0.0022, color: ink });
    }
  });
  if (o.mood === 'troubled') {
    b.line(head, { pts: [[-0.205, -0.385], [-0.12, -0.315], [0, -0.285], [0.12, -0.315], [0.205, -0.385]], width: 0.0031, color: '#8c3b34', steps: 14 });
    b.line(head, { pts: [[-0.06, -0.43], [0, -0.415], [0.06, -0.43]], width: 0.0016, color: '#dc9d82' });
  } else if (o.mood === 'happy') {
    // 大きく開いた笑い口
    const smile = (a: number) => (Math.sin(a) > 0 ? 1 / (1 + 5 * Math.sin(a)) : 1);
    b.patch(head, { at: [0, -0.27], size: [0.17, 0.155], color: '#9c332e', lift: 0.0026, seg: 26, shape: smile });
    b.patch(head, { at: [0, -0.365], size: [0.085, 0.045], color: '#f08a86', lift: 0.0042, seg: 14 });
  } else {
    b.line(head, { pts: [[-0.17, -0.27], [-0.09, -0.345], [0, -0.37], [0.09, -0.345], [0.17, -0.27]], width: 0.0028, color: '#a8463e', steps: 12 });
  }
  b.patch(head, { at: [0, -0.13], size: [0.034, 0.022], color: '#e2a585', lift: 0.0022, seg: 8 });
  // 横に縫い付けた白いタグ
  b.box([0.083, -0.012, -0.03], [0.026, 0.017, 0.0016], '#fbfaf5', [0, 0.35, -0.1]);
  return b.build();
}

/** ショーンぬいぐるみ: 肩までの黒髪、グレーのタンクトップ、黒いズボン。見つけると笑う。 */
function sean(mood: DollOptions['mood']): BufferGeometry {
  return doll({
    hair: '#1b191d', style: 'shoulder', top: '#a3a6ad', trim: '#c3c6cc', sleeve: SKIN,
    pants: '#232328', shoes: '#f2efe8', mood,
  });
}

export const PLUSH_BUILDERS: Readonly<Record<string, () => BufferGeometry>> = {
  'honey-bear': honeyBear,
  'navy-penguin': navyPenguin,
  'grey-rabbit': greyRabbit,
  'cream-bear': () => bear({ main: '#f0e2c4', belly: '#fffaf0', inner: '#f0a9b4', muzzle: '#fffaf0', nose: '#4a2f22', accent: '#c94f4a', style: 'scarf' }),
  'sky-bear': () => bear({ main: '#5aa7de', belly: '#e6f3fb', inner: '#cfe8f7', muzzle: '#e6f3fb', nose: '#1d2b47', accent: '#f6cf4e', style: 'star' }),
  orca,
  octopus,
  dino,
  'white-tiger': whiteTiger,
  chick,
  capybara,
  axolotl,
  husky,
  'black-cat': blackCat,
  'doll-navy': () => doll({ hair: '#1b191d', style: 'buns', top: '#34508c', trim: '#f4f1e8', sleeve: '#34508c', pants: '#e4d7bd', shoes: '#b5493f', mood: 'smile' }),
  'doll-brown': () => doll({ hair: '#7a4a2a', style: 'short', top: '#a3a6ad', trim: '#f0c24d', sleeve: '#a3a6ad', pants: '#4a6a8f', shoes: '#f2efe8', mood: 'smile' }),
  sean: () => sean('troubled'),
  'sean-happy': () => sean('happy'),
};
