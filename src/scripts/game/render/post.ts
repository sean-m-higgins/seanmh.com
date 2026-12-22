// Everything between the lit scene and the screen: bloom, lens, tone mapping,
// grain. Kept subtle enough that turning it off should only look a bit
// flatter, never different.

import * as THREE from "three/webgpu";
import {
  emissive, float, int, interleavedGradientNoise, mix, mrt, output, pass, perspectiveDepthToViewZ, renderOutput, rtt, saturation,
  screenCoordinate, smoothstep, textureSize, uniform, uv, vec2, vec3, vec4, vogelDiskSample,
} from "three/tsl";
import { hazeAmountIfFogged } from "./lighting";
import type { QualityTier } from "./part";
import type { SharedUniforms } from "./shared";

/**
 * Emissive is stored in 8 bits to halve its share of the MSAA bandwidth, so
 * it is scaled down going in and back up coming out: 4 is the brightest a glow can be.
 */
const EMISSIVE_RANGE = 4;
const SMALL = { resolutionScale: 0.25, depthBuffer: false } as const;
const MIPPED = { ...SMALL, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter } as const;
/** Emissive below this is only fill (rim light, dyed cloth) and does not bloom. */
const GLOW_FLOOR = 0.6;
/** How much of each successively wider blur the glow is made of. */
const GLOW_WEIGHTS = [0.5, 0.4, 0.3, 0.22, 0.14, 0.08];
const CONTRAST = 0.55;
const SATURATION = 1.12;
const VIGNETTE = 0.38;
const GRAIN = 3.2 / 255;
const DITHER = 1 / 255;
const FRINGE = 0.0022; // red/blue split at the frame's corner at full speed, in screen widths

/** Metres from the rider where focus starts to go, and where it is fully gone. */
const SHARP_WITHIN = 2.5;
const SOFT_BEYOND = 26;
const BOKEH = 0.017; // radius of the largest blur disc, in frame heights
const BOKEH_TAPS = 24;

/** The part of a surface's own light bright enough to spread, after the haze has had its share. */
function blooming(): THREE.Node<"vec3"> {
  const peak = emissive.r.max(emissive.g).max(emissive.b).max(1e-4);
  return emissive.mul(float(GLOW_FLOOR).div(peak).oneMinus().max(0)).mul(hazeAmountIfFogged().oneMinus());
}

/**
 * One instance for the life of the page: three.js keeps the render objects of
 * every MRT it has ever seen, so a new one per chain would leak a scene's worth
 * of uniform buffers on each tier change, and recompile everything besides.
 */
const SCENE_TARGETS = mrt({ output, emissive: vec4(blooming().div(EMISSIVE_RANGE), output.a) });
SCENE_TARGETS.setBlendMode("emissive", new THREE.BlendMode(THREE.MaterialBlending));

/**
 * Bloom in two passes: shrink the emissive image to a mip chain, then add the
 * levels back up.
 */
function createGlow(source: THREE.TextureNode) {
  const small = rtt(box(texelsOf(source, 0), (offset) => vec4(source.sample(uv().add(offset)))), null, null, MIPPED);
  let sum: THREE.Node<"vec4"> = vec4(0);
  GLOW_WEIGHTS.forEach((weight, level) => (sum = sum.add(smoothLevel(small, float(level)).mul(weight))));
  const wide = rtt(sum.mul(EMISSIVE_RANGE), null, null, SMALL);
  return {
    light: wide.rgb,
    dispose() {
      small.dispose();
      wide.dispose();
    },
  };
}

/**
 * Shallow depth of field: a round blur over a small copy of the frame, where
 * every pixel is weighted by how far out of focus it is, so the sharp rider never smears
 * into the background behind them.
 */
function createShallowFocus(beauty: THREE.TextureNode, depth: THREE.TextureNode, camera: THREE.PerspectiveCamera, focus: THREE.Node<"float">) {
  const blurAt = (at: THREE.Node<"vec2">) => {
    const away = perspectiveDepthToViewZ(depth.sample(at).r, float(camera.near), float(camera.far)).negate().sub(focus).abs();
    return smoothstep(SHARP_WITHIN, SOFT_BEYOND, away);
  };
  const small = rtt(box(texelsOf(beauty, 0), (offset) => {
    const at = uv().add(offset);
    return vec4(beauty.sample(at).rgb, 1).mul(blurAt(at).add(1e-3));
  }), null, null, MIPPED);
  // Averaged with its neighbours, or a sharp edge against a soft background loses its antialiasing
  const blur = box(texelsOf(beauty, 0).mul(0.75), (offset) => vec4(blurAt(uv().add(offset)))).x.toVar();
  const texel = texelsOf(small, 0);
  const reach = blurAt(uv()).mul(BOKEH).mul(vec2(texel.x.div(texel.y), 1));
  let sum: THREE.Node<"vec4"> = vec4(0);
  for (let i = 0; i < BOKEH_TAPS; i++) {
    // One mip down, so that the gaps between taps are already filled in
    sum = sum.add(small.sample(uv().add(vogelDiskSample(i, BOKEH_TAPS, 0).mul(reach))).level(float(1)));
  }
  const disc = rtt(sum.div(BOKEH_TAPS), null, null, SMALL);
  const soft = vec4(disc);
  return {
    light: mix(beauty.rgb, soft.rgb.div(soft.a), smoothstep(0, 0.25, blur)),
    dispose() {
      small.dispose();
      disc.dispose();
    },
  };
}

const texelsOf = (image: THREE.TextureNode, level: number) => vec2(1).div(vec2(textureSize(image, int(level))));

/** A mip level read through four taps half a texel out, which turns bilinear steps into a smooth falloff. */
function smoothLevel(image: THREE.TextureNode, level: THREE.Node<"float">): THREE.Node<"vec4"> {
  const halfTexel = texelsOf(image, 0).mul(level.exp2()).mul(0.5);
  return box(halfTexel, (offset) => vec4(image.sample(uv().add(offset)).level(level)));
}

/** Average of four samples at the corners of a box `reach` out from the centre. */
function box(reach: THREE.Node<"vec2">, sample: (offset: THREE.Node<"vec2">) => THREE.Node<"vec4">): THREE.Node<"vec4"> {
  const at = (x: number, y: number) => sample(reach.mul(vec2(x, y)));
  return at(-1, -1).add(at(1, -1)).add(at(-1, 1)).add(at(1, 1)).div(4);
}

export interface Post {
  /** Metres from the lens to what is sharp, while `shallow`. */
  render(shallow: boolean, focus: number): void;
  /** Compiles the scene for this chain in the background, then draws once each way so that no later cut to a replay stalls. */
  compile(): Promise<void>;
  dispose(): void;
}

export function createPost(
  renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera,
  u: SharedUniforms, tier: QualityTier, reducedMotion: boolean
): Post {
  const scenePass = pass(scene, camera);
  const frameSeed = uniform(0);
  const focusDistance = uniform(12);

  const beauty = scenePass.getTextureNode("output");
  let glow: ReturnType<typeof createGlow> | null = null;
  if (tier !== "low") {
    scenePass.setMRT(SCENE_TARGETS);
    scenePass.getTexture("emissive").type = THREE.UnsignedByteType;
    glow = createGlow(scenePass.getTextureNode("emissive"));
  }

  const fromCentre = uv().sub(0.5);
  const edge = fromCentre.dot(fromCentre).mul(2); // 0 centre, 1 corner

  /** A whisper of colour fringing toward the corners as the rider picks up speed. */
  function rushing(): THREE.Node<"vec3"> {
    const split = fromCentre.mul(edge.mul(u.speed.mul(u.speed)).mul(FRINGE));
    return vec3(beauty.sample(uv().add(split)).r, beauty.g, beauty.sample(uv().sub(split)).b);
  }

  /** Lens and film, from scene light to finished pixels. */
  function develop(light: THREE.Node<"vec3">): THREE.RenderPipeline {
    let colour = light;
    if (glow) colour = colour.add(glow.light);
    colour = colour.mul(smoothstep(0, 1.2, edge).mul(VIGNETTE).oneMinus());

    // AgX keeps the snow's highlights from clipping but prints flat; the grade puts the night back in
    const flat = renderOutput(vec4(colour, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb;
    const developed = saturation(mix(flat, smoothstep(0, 1, flat), CONTRAST), SATURATION);
    // Grain hides sky banding; with it off, a still pattern one step deep does the same job
    const noise = interleavedGradientNoise(screenCoordinate.add(vec2(frameSeed, frameSeed.mul(1.7)))).sub(0.5);
    const amount = tier === "low" || reducedMotion ? float(DITHER) : float(GRAIN);
    const pipeline = new THREE.RenderPipeline(renderer, vec4(developed.add(noise.mul(amount)), 1));
    pipeline.outputColorTransform = false;
    return pipeline;
  }

  const sharp = develop(tier === "high" && !reducedMotion ? rushing() : beauty.rgb);
  const lens = tier === "high" ? createShallowFocus(beauty, scenePass.getTextureNode("depth"), camera, focusDistance) : null;
  const shallowFocus = lens && develop(lens.light);

  return {
    render(shallow, focus) {
      if (!reducedMotion) frameSeed.value = (frameSeed.value + 5.588238) % 512;
      focusDistance.value = focus;
      (shallow && shallowFocus ? shallowFocus : sharp).render();
    },
    async compile() {
      await scenePass.compileAsync(renderer);
      shallowFocus?.render();
      sharp.render();
    },
    dispose() {
      sharp.dispose();
      shallowFocus?.dispose();
      lens?.dispose();
      glow?.dispose();
      scenePass.dispose();
    },
  };
}
