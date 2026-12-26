import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { FlatViewSystem } from './flat-view.js';
import { GameSystem } from './game-system.js';
import { ParticleSystem } from './particles.js';
import { PileSystem } from './pile-system.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(PileSystem);
  world.registerSystem(ParticleSystem);
  world.registerSystem(GameSystem);
  world.registerSystem(FlatViewSystem);
});
