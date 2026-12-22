// The range around the resort. A heightfield is eroded out of noise, then
// ray-marched once into a panorama that is sharpest straight down the pipe.
// The panorama stores light, not colour, so the snow can pick up whatever the
// aurora is doing for the price of one texture read.

import * as THREE from "three/webgpu";
import {
  Break, Fn, If, Loop, attribute, exp, float, max, min, mix, normalize, saturate, smoothstep, texture, uv, varying, vec2,
  vec3, vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type { PartContext, QualityTier } from "../part";
import { hazeColor } from "../shared";
import { COVERS, SKY_ORDER, bake, dither, noiseWithSlope, skyMaterial, skyPosition } from "./sky-space";

// --- The land, in kilometres, with the pipe at the origin looking down -z ---
const MAP_SIZE = 30;
const MAP_CENTRE = vec2(0, -5);
const EYE_HEIGHT = 0.12;
const FARTHEST = 19;
const HAZE_DISTANCE = 10.5;
/** Lit from the moon's side, but swung round so the faces we see catch it. */
const LIGHT = new THREE.Vector3(0.86, 0.42, 0.3).normalize();

/** Hand-placed high ground [x, z, height, radius]: composition is not left to noise. */
const MASSIFS = [
  [-1.8, -7.2, 0.75, 1.4],
  [-6, -8.4, 0.8, 1.5],
  [3.9, -9.6, 0.8, 1.5],
  [5.2, -6.2, 0.45, 1.2],
  [9, -6.4, 0.7, 1.7],
  [-9, -4, 0.7, 2],
  [-6, 5, 0.7, 1.6],
  [1, 7.5, 0.8, 1.6],
  [7, 5, 0.7, 1.8],
] as const;

/** Summits standing on it [x, z, height, radius, turn]: four aretes and concave faces, like a horn a glacier left. */
const HORNS = [
  [-1.3, -6.9, 1.3, 1.25, 0.5], // the hero, just left of the vanishing point
  [-3.4, -8.2, 0.75, 1.1, 1.1],
  [-6, -8, 0.8, 1.2, 0.2],
  [3.1, -9.2, 0.95, 1.2, 0.9],
  [5.4, -9.9, 0.7, 1.1, 0.3],
  [8.4, -6.6, 0.65, 1.2, 0.7],
  [-8.6, -4.6, 0.6, 1.2, 1.2],
  [0.6, 7.2, 0.8, 1.3, 0.4],
] as const;

// --- The panorama ---
/** How strongly texels crowd toward the vanishing point. */
const FOCUS = 0.9;
const ELEVATION_LOW = -2.5;
const ELEVATION_HIGH = 17;
const RAD = Math.PI / 180;

const PANORAMA: Record<QualityTier, { map: number; width: number; height: number; steps: number }> = {
  low: { map: 1024, width: 2048, height: 288, steps: 190 },
  medium: { map: 2048, width: 4096, height: 512, steps: 200 },
  high: { map: 2048, width: 4096, height: 640, steps: 220 },
};

/** Ridged noise whose detail slides down its own slopes, which carves gullies like water does. */
const erodedRidges = Fn(([p]: [Node<"vec2">]) => {
  const sum = float(0).toVar();
  const drift = vec2(0).toVar();
  const frequency = float(1).toVar();
  const amplitude = float(1).toVar();
  Loop(11, () => {
    const n = noiseWithSlope(p.add(drift.mul(0.16)).mul(frequency)).toVar();
    sum.addAssign(amplitude.mul(n.x.abs().oneMinus()));
    drift.addAssign(n.yz.mul(n.x).mul(amplitude).negate());
    frequency.mulAssign(2.03);
    amplitude.mulAssign(saturate(sum.mul(0.78)).mul(0.47));
  });
  return sum;
});

const landHeight = Fn(([p]: [Node<"vec2">]) => {
  const rough = erodedRidges(p.mul(0.31).add(vec2(44.6, 41.2))).sub(0.95).max(0).toVar();
  const lift = smoothstep(2, 9, p.length()).mul(0.5).toVar();
  for (const [x, z, height, radius] of MASSIFS) {
    const d = p.sub(vec2(x, z)).div(radius);
    lift.addAssign(exp(d.dot(d).mul(-0.5)).mul(height));
  }
  const height = rough.mul(lift).toVar();
  const crooked = p.add(noiseWithSlope(p.mul(1.7)).yz.mul(0.1)).add(noiseWithSlope(p.mul(5.3)).yz.mul(0.035)).toVar();
  for (const [x, z, tall, radius, turn] of HORNS) {
    const d = crooked.sub(vec2(x, z)).div(radius);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const reach = d.x.mul(c).add(d.y.mul(s)).abs().add(d.y.mul(c).sub(d.x.mul(s)).abs());
    height.addAssign(exp(reach.mul(-1.15)).mul(tall).mul(rough.mul(0.95).add(0.36)));
  }
  return height;
});

function bakePanorama(renderer: THREE.WebGPURenderer, tier: QualityTier): THREE.RenderTarget {
  const { map, width, height, steps } = PANORAMA[tier];
  const land = bake(renderer, map, map, vec4(landHeight(uv().sub(0.5).mul(MAP_SIZE).add(MAP_CENTRE)), 0, 0, 1), {
    format: THREE.RedFormat,
    minFilter: THREE.LinearFilter,
  });
  const texel = MAP_SIZE / map;
  const heightAt = (p: Node<"vec2">) => texture(land.texture, p.sub(MAP_CENTRE).div(MAP_SIZE).add(0.5)).level(float(0)).r;

  const shade = Fn(() => {
    const azimuth = uv().x.mul(2).sub(1).mul(Math.atan(Math.PI * FOCUS)).tan().div(FOCUS);
    const elevation = mix(ELEVATION_LOW * RAD, ELEVATION_HIGH * RAD, uv().y);
    const ray = vec3(azimuth.sin().mul(elevation.cos()), elevation.sin(), azimuth.cos().mul(elevation.cos()).negate()).toVar();
    const at = (t: Node<"float">) => vec3(0, EYE_HEIGHT, 0).add(ray.mul(t));

    const t = float(1.6).toVar();
    const before = float(1.6).toVar();
    const hit = float(0).toVar();
    Loop(steps, () => {
      const p = at(t).toVar();
      const gap = p.y.sub(heightAt(p.xz)).toVar();
      If(gap.lessThan(0), () => {
        hit.assign(1);
        Break();
      });
      before.assign(t);
      t.addAssign(max(gap.mul(0.45), t.mul(0.0055)));
      If(t.greaterThan(FARTHEST), () => Break());
    });
    // Halve the last stride until the silhouette is sharper than a texel
    Loop(7, () => {
      const middle = before.add(t).mul(0.5).toVar();
      const p = at(middle).toVar();
      If(p.y.lessThan(heightAt(p.xz)), () => {
        t.assign(middle);
      }).Else(() => {
        before.assign(middle);
      });
    });

    const p = at(t).toVar();
    const slopeOver = (e: number) =>
      vec2(
        heightAt(p.xz.sub(vec2(e, 0))).sub(heightAt(p.xz.add(vec2(e, 0)))),
        heightAt(p.xz.sub(vec2(0, e))).sub(heightAt(p.xz.add(vec2(0, e)))),
      ).div(2 * e);
    const broad = slopeOver(texel * 5).toVar();
    const grain = noiseWithSlope(p.xz.mul(26)).yz.mul(0.16).add(noiseWithSlope(p.xz.mul(61)).yz.mul(0.13)).toVar();
    const slope = slopeOver(texel).add(grain).toVar();
    const normal = normalize(vec3(slope.x, 1, slope.y)).toVar();

    // Snow lies on ledges and gullies; steep faces shed it and show rock
    const steep = broad.length().mul(0.55).add(slope.length().mul(0.6)).toVar();
    const patchy = noiseWithSlope(p.xz.mul(9)).x.mul(0.34).add(noiseWithSlope(p.xz.mul(34)).x.mul(0.3));
    const snow = smoothstep(1.24, 0.84, steep.add(patchy)).toVar();
    const forest = smoothstep(0.34, 0.16, p.y.add(noiseWithSlope(p.xz.mul(3)).x.mul(0.16))).mul(0.82);
    const albedo = mix(mix(0.1, 0.92, snow), 0.045, forest).toVar();

    const lit = float(1).toVar();
    const reach = float(0.05).toVar();
    Loop(36, () => {
      const q = p.add(vec3(LIGHT.x, LIGHT.y, LIGHT.z).mul(reach)).toVar();
      lit.assign(min(lit, q.y.sub(heightAt(q.xz)).mul(11).div(reach).add(0.35)));
      reach.addAssign(reach.mul(0.12).add(0.012));
    });
    const direct = max(normal.dot(vec3(LIGHT.x, LIGHT.y, LIGHT.z)), 0).mul(saturate(lit));
    const surroundings = heightAt(p.xz.add(vec2(0.22, 0)))
      .add(heightAt(p.xz.sub(vec2(0.22, 0))))
      .add(heightAt(p.xz.add(vec2(0, 0.22))))
      .add(heightAt(p.xz.sub(vec2(0, 0.22))))
      .mul(0.25);
    const open = smoothstep(0.16, -0.1, surroundings.sub(p.y)).mul(0.7).add(0.3);
    const ambient = normal.y.mul(0.6).add(0.4).mul(open);
    const clear = exp(t.div(HAZE_DISTANCE).pow(1.4).negate());
    return vec4(albedo.mul(direct), albedo.mul(ambient), clear, 1).mul(hit);
  })();

  const panorama = bake(renderer, width, height, shade, {
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
    anisotropy: 4,
  });
  land.dispose();
  return panorama;
}

/** A belt of sky around the horizon, carrying its own panorama coordinates. */
function beltGeometry(): THREE.BufferGeometry {
  const COLUMNS = 160;
  const ROWS = 4;
  const direction: number[] = [];
  const coords: number[] = [];
  const index: number[] = [];
  for (let row = 0; row <= ROWS; row++) {
    const elevation = RAD * (ELEVATION_LOW + ((ELEVATION_HIGH - ELEVATION_LOW) * row) / ROWS);
    for (let column = 0; column <= COLUMNS; column++) {
      const u = column / COLUMNS;
      const azimuth = Math.tan((u * 2 - 1) * Math.atan(Math.PI * FOCUS)) / FOCUS;
      direction.push(
        Math.sin(azimuth) * Math.cos(elevation), Math.sin(elevation), -Math.cos(azimuth) * Math.cos(elevation),
      );
      coords.push(u, row / ROWS);
      if (row < ROWS && column < COLUMNS) {
        const a = row * (COLUMNS + 1) + column;
        const b = a + COLUMNS + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(direction, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(coords, 2));
  geometry.setIndex(index);
  return geometry;
}

/** `glow` is the aurora's light on the land this frame. */
export function createMountains({ scene, renderer, quality, u }: PartContext, glow: Node<"vec3">): void {
  const panorama = bakePanorama(renderer, quality);
  const material = skyMaterial(COVERS);
  const direction = attribute<"vec3">("position", "vec3");
  material.vertexNode = skyPosition(direction);
  material.colorNode = Fn(() => {
    const land = texture(panorama.texture, uv()).toVar();
    const up = varying(direction).y;
    // At the horizon the air is exactly the colour the hill fades into
    const air = hazeColor(u).add(glow.mul(0.13).mul(smoothstep(0, 0.07, up))).toVar();
    const moonlight = vec3(0.36, 0.45, 0.68).mul(land.r);
    const skylight = vec3(0.035, 0.05, 0.11).add(glow.mul(0.5)).mul(land.g);
    // Cold air pools in the valley: the land stands on it, and it hides the end of the pipe
    const pooled = smoothstep(0.05, -0.012, up).pow(1.5).toVar();
    const clear = land.b.mul(pooled.oneMinus());
    const lit = moonlight.add(skylight).mul(clear).add(air.mul(land.a.sub(clear).max(0)));
    const cover = max(land.a, pooled);
    return vec4(lit.add(air.mul(cover.sub(land.a))).add(dither().mul(cover)), cover);
  })();

  const mesh = new THREE.Mesh(beltGeometry(), material);
  mesh.renderOrder = SKY_ORDER.mountains;
  mesh.frustumCulled = false;
  scene.add(mesh);
}
