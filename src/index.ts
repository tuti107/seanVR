import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { CraneSystem } from './crane-system.js';
import { FlatViewSystem } from './flat-view.js';
import { GameSystem } from './game-system.js';
import { MenuSystem } from './menu-system.js';
import { ParticleSystem } from './particles.js';
import { PileSystem } from './pile-system.js';
import { SoundSystem } from './sounds.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(SoundSystem);
  world.registerSystem(PileSystem);
  world.registerSystem(ParticleSystem);
  world.registerSystem(GameSystem);
  world.registerSystem(CraneSystem);
  world.registerSystem(MenuSystem);
  world.registerSystem(FlatViewSystem);
});
