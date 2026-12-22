// The hill: pipe, decks, coping, and the rider's own track.

import * as THREE from "three/webgpu";
import type { PartFactory } from "../part";
import { createCoping } from "./snow-coping";
import { bakeSnowMaps } from "./snow-maps";
import { createMist } from "./snow-mist";
import { createSnowMaterial } from "./snow-material";
import { PERIOD, createHillGeometry } from "./snow-profile";
import { createTrack } from "./snow-track";

export const createSnow: PartFactory = (ctx) => {
  const maps = bakeSnowMaps(ctx.renderer, ctx.quality);
  const track = createTrack(ctx, maps.grain);
  const { material, setQuality } = createSnowMaterial(ctx, maps, track);
  const hill = new THREE.Mesh(createHillGeometry(), material);
  hill.frustumCulled = false;
  hill.receiveShadow = true;
  const coping = createCoping(ctx);
  const mist = createMist(ctx.u);
  ctx.scene.add(hill, coping, mist);

  return {
    update(f, dt) {
      hill.position.z = f.dist % PERIOD;
      track.update(f, dt);
    },
    event: (e) => track.event(e),
    setQuality,
  };
};
