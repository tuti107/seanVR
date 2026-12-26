import { AudioSource, AudioUtils, createSystem, type Entity } from '@iwsdk/core';

const SOUNDS = [
  'grab', 'drop', 'start', 'found', 'record', 'close', 'hint',
  'press', 'clunk', 'prize',
] as const;
export type Sound = (typeof SOUNDS)[number];
/** 鳴らしている間、くり返す音 */
const LOOPS = ['motor', 'winch'] as const;
export type Loop = (typeof LOOPS)[number];

/** 効果音。どのゲームからも使う。 */
export class SoundSystem extends createSystem({}) {
  private readonly sounds = new Map<Sound | Loop, Entity>();
  private playing: Loop | null = null;

  init(): void {
    for (const name of [...SOUNDS, ...LOOPS]) {
      const loop = (LOOPS as readonly string[]).includes(name);
      const entity = this.world.createTransformEntity();
      entity.addComponent(AudioSource, {
        src: `${import.meta.env.BASE_URL}audio/${name}.wav`,
        positional: false,
        maxInstances: loop ? 1 : 3,
        loop,
        volume: loop ? 0.32 : 0.7,
      });
      this.sounds.set(name, entity);
    }
  }

  once(name: Sound): void {
    const entity = this.sounds.get(name);
    if (entity) AudioUtils.play(entity);
  }

  /** くり返す音を切り替える。null で止める。 */
  loop(name: Loop | null): void {
    if (this.playing === name) return;
    if (this.playing) AudioUtils.stop(this.sounds.get(this.playing)!);
    this.playing = name;
    if (name) AudioUtils.play(this.sounds.get(name)!);
  }
}
