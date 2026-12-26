import {
  type BufferGeometry,
  DataTexture,
  FrontSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  type Side,
  UnsignedByteType,
  Vector2,
} from '@iwsdk/core';
import { PLUSH_BUILDERS } from './plush-models.js';

/** 起毛した布の凹凸を表す、くり返し可能な法線マップ */
function createFabricNormalMap(size = 128): DataTexture {
  const height = new Float32Array(size * size);
  let state = 20251226;
  const random = () => {
    state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
    return state / 4294967296;
  };
  // 短い毛を、少しずつ向きを変えて並べる。
  for (let k = 0; k < 2600; k += 1) {
    let x = random() * size;
    let y = random() * size;
    const a = Math.PI / 2 + (random() - 0.5) * 1.5;
    const tall = 0.4 + random() * 0.6;
    for (let s = 0; s < 7; s += 1) {
      const i = ((y | 0) & (size - 1)) * size + ((x | 0) & (size - 1));
      height[i] = Math.max(height[i], tall * (1 - s / 9));
      x += Math.cos(a) + size;
      y += Math.sin(a) + size;
      x %= size;
      y %= size;
    }
  }
  const pixels = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * 0.9;
      const dy = (at(x, y - 1) - at(x, y + 1)) * 0.9;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      pixels[i] = ((dx / l) * 0.5 + 0.5) * 255;
      pixels[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      pixels[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      pixels[i + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, size, size, RGBAFormat, UnsignedByteType);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

let fabricNormalMap: DataTexture | undefined;

/** すべてのぬいぐるみで共有する布の材質。縁がふんわり明るくなる。 */
export const plushMaterial = createPlushMaterial();

export function createPlushMaterial(side: Side = FrontSide): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    side,
    normalMap: (fabricNormalMap ??= createFabricNormalMap()),
    normalScale: new Vector2(0.45, 0.45),
  });
  material.name = 'plush-fabric';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float fuzz = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += (diffuseColor.rgb * 0.8 + 0.05) * (totalDiffuse / max(diffuseColor.rgb, vec3(0.02))) * pow(fuzz, 3.0) * 0.35;
      #include <opaque_fragment>`,
    );
  };
  return material;
}

const geometries = new Map<string, BufferGeometry>();

export function plushGeometry(id: string): BufferGeometry {
  let geometry = geometries.get(id);
  if (!geometry) {
    const build = PLUSH_BUILDERS[id];
    if (!build) throw new Error(`Unknown plush: ${id}`);
    geometry = build();
    geometry.name = `plush-${id}`;
    geometries.set(id, geometry);
  }
  return geometry;
}

export function createPlush(id: string): Mesh {
  const mesh = new Mesh(plushGeometry(id), plushMaterial);
  mesh.name = `Plush ${id}`;
  return mesh;
}
