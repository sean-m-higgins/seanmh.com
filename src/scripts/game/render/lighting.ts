// The light every part shares: a key that keeps one crisp shadow under the
// rider, the floodlights sliding past, sky fill, and a moon behind it all that
// takes on the aurora's colour as the chain grows. Parts own their materials;
// this file owns what falls on them, and the haze in between.

import * as THREE from "three/webgpu";
import {
  Fn, exp, float, fog, interleavedGradientNoise, mix, normalWorld, positionView, positionWorld, reference,
  screenCoordinate, shadow, smoothstep, texture, vec3, vogelDiskSample,
} from "three/tsl";
import type { Frame } from "../sim/frame";
import { surfaceYAtX } from "../sim/pipe";
import { COLORS, KEY_DIR, MOON_DIR, floodLight, hazeColor, type SharedUniforms } from "./shared";

/** Half the width of the shadow's window. Rider and shadow share one light ray, so it can be this tight at any height. */
const SHADOW_REACH = 2.6;
const SHADOW_DISTANCE = 30;
const SHADOW_SIZE = 1024;
const SHADOW_TAPS = 10; // only paid for inside the window, so every tier can afford them
/** Penumbra radius in metres, and how much it opens per metre between board and snow. */
const PENUMBRA = 0.025;
const PENUMBRA_PER_METRE = 0.006;

/** How much of the floodlight the rider's shadow also blocks, 0..1. */
const FLOOD_SHADE = 0.75;

/** Metres of air that leave 1/e of a surface's own colour. */
const HAZE_REACH = 95;

const SKY_COLD = new THREE.Color(0x8fa6e6);
const SKY_HOT = new THREE.Color(0x8e9cff);
const BOUNCE_COLD = new THREE.Color(0x2b3355);
const BOUNCE_HOT = new THREE.Color(0x3b3a7c);
const MOONLIGHT = new THREE.Color(0xaec4ff);
const AURORA_LIGHT = new THREE.Color(0x74d8d0);

/** Carries the pylons' light into every lit material without a light object per lamp. */
class FloodLight extends THREE.Light {
  constructor(readonly u: SharedUniforms, readonly shade: THREE.Node<"float">) {
    super();
  }
}

class FloodLightNode extends THREE.AnalyticLightNode<FloodLight> {
  override setup(builder: THREE.NodeBuilder): undefined {
    const { irradiance } = builder.context as { irradiance: ReturnType<typeof vec3> };
    const { u, shade } = this.light!;
    let light = floodLight(u, positionWorld, normalWorld);
    // A cheat: lamps on every side would wash the rider's shadow out, and it is
    // how the player reads their height, so it takes some of this light as well
    const { receiveShadow, castShadow } = builder.object;
    if (receiveShadow && !castShadow) light = light.mul(mix(1, shade, FLOOD_SHADE));
    irradiance.addAssign(light);
  }
}

FloodLight.registerNode(FloodLightNode);

/** Fraction of a surface's colour lost to the air between it and the camera. */
export const hazeAmount = Fn(() => exp(positionView.length().div(HAZE_REACH).pow(1.35).negate()).oneMinus());

/** Everything behind the camera's haze (the sky) opts out through `material.fog`. */
export const hazeAmountIfFogged = Fn((_inputs: [], { material }: THREE.NodeBuilder) => (material && "fog" in material && material.fog ? hazeAmount() : float(0)));

export interface Lighting {
  update(f: Readonly<Frame>): void;
}

/** Only the rider should set `castShadow`: the shadow window follows them and is a few metres wide. */
export function createLighting(scene: THREE.Scene, u: SharedUniforms): Lighting {
  scene.background = new THREE.Color(COLORS.sky); // seen only if the sky part leaves a gap
  scene.fogNode = fog(hazeColor(u), hazeAmount());

  const sky = new THREE.HemisphereLight(SKY_COLD, BOUNCE_COLD, 1);
  const moon = new THREE.DirectionalLight();
  moon.position.copy(MOON_DIR);

  const key = new THREE.DirectionalLight(0xc4d4ff);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(SHADOW_SIZE);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  key.shadow.filterNode = softShadow;
  const { camera } = key.shadow;
  camera.left = camera.bottom = -SHADOW_REACH;
  camera.right = camera.top = SHADOW_REACH;
  camera.near = SHADOW_DISTANCE - 4;
  camera.far = SHADOW_DISTANCE + 24;

  const shade = shadow(key);
  key.shadow.shadowNode = shade;
  const flood = new FloodLight(u, shade as unknown as THREE.Node<"float">);

  const lights = [sky, flood, moon, key, key.target];
  scene.add(...lights);

  return {
    update(f) {
      key.target.position.set(f.x, f.y + 0.8, 0);
      key.position.copy(KEY_DIR).multiplyScalar(SHADOW_DISTANCE).add(key.target.position);
      const drop = Math.max(f.y - surfaceYAtX(f.x), 0);
      key.shadow.radius = (PENUMBRA + PENUMBRA_PER_METRE * drop) / (2 * SHADOW_REACH);

      sky.color.lerpColors(SKY_COLD, SKY_HOT, f.heat);
      sky.groundColor.lerpColors(BOUNCE_COLD, BOUNCE_HOT, f.heat);
      sky.intensity = 0.22 + 0.4 * f.heat;
      key.intensity = 1.35 + 1.05 * f.heat;
      moon.color.lerpColors(MOONLIGHT, AURORA_LIGHT, f.heat);
      moon.intensity = 0.45 + 0.9 * f.heat;
    },
  };
}

/** PCF whose blur grows with the rider's height, fading out before the edge of the shadow window. */
const softShadow: THREE.DirectionalLightShadow["filterNode"] = ({ depthTexture, shadowCoord, shadow: settings }) => {
  const radius = reference("radius", "float", settings);
  const spin = interleavedGradientNoise(screenCoordinate).mul(Math.PI * 2);
  let lit: THREE.Node<"float"> = float(0);
  for (let i = 0; i < SHADOW_TAPS; i++) {
    const uv = shadowCoord.xy.add(vogelDiskSample(i, SHADOW_TAPS, spin).mul(radius));
    lit = lit.add(texture(depthTexture, uv).compare(shadowCoord.z).x);
  }
  const edge = smoothstep(0.42, 0.5, shadowCoord.xy.sub(0.5).length());
  return lit.div(SHADOW_TAPS).max(edge);
};
