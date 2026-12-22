// The snow itself. Everything is laid out in (s, localZ): metres around the
// cross-section and metres down the hill, so every mark streams past with it.

import * as THREE from "three/webgpu";
import {
  Fn, If, abs, cameraPosition, cameraViewMatrix, color, cross, exp, float, fract, fwidth, length, max, mix,
  modelWorldMatrix, normalWorldGeometry, normalize, output, positionLocal, positionWorld, smoothstep, texture,
  uniform, uv, vec2, vec3, vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { LIP_X, LIP_Y, S_LIP } from "../../sim/pipe";
import type { PartContext, QualityTier } from "../part";
import { COLORS, FLOOD_COLOR, FLOOD_HEIGHT, FLOOD_SPACING, FLOOD_X, floodLevel, type SharedUniforms } from "../shared";
import { copingGlow } from "./snow-coping";
import { glints } from "./snow-glints";
import { mistAmount, mistColor } from "./snow-mist";
import { COURSE_TILE, GRAIN_TILE, GROOVE_TILE, unpackCourse, unpackGrain, unpackGrooves, type SnowMaps } from "./snow-maps";
import { crestDrop } from "./snow-profile";
import type { Track } from "./snow-track";

const PACKED = 0x9fbce8; // compressed snow and shaded hollows
const ICE = 0x86aede;
const GLARE_TIGHTNESS = 90;
const GLITTER_TIGHTNESS = 10; // crystals face every way, so theirs is a far wider reflection
const STRAY = 0.05; // crystals still lit well away from it
/** Light scattered back out of the snow: what a facet turned from every lamp still shows. */
const SCATTER = vec3(0.012, 0.042, 0.125);
/** The aurora on the snow once the chain is well alight: its two colours, slow bands, and how bright. */
const AURORA_GREEN = 0x86f0cb;
const AURORA_VIOLET = 0x9a7bff;
const AURORA_SHEEN = 0.16;
const SHADOW = new THREE.Color(0.07, 0.11, 0.27); // light that has travelled through the snow

export interface SnowMaterial {
  material: THREE.MeshStandardNodeMaterial;
  setQuality(tier: QualityTier): void;
}

/** How squarely the snow mirrors the next pair of floodlights downhill, which the scene lights diffusely only. */
function lampReflection(u: SharedUniforms, position: Node<"vec3">, normal: Node<"vec3">, tightness: number): Node<"float"> {
  const ahead = fract(position.z.sub(u.dist).div(FLOOD_SPACING)).toVar();
  const toCamera = normalize(cameraPosition.sub(position));
  let sum: Node<"float"> = float(0);
  for (const x of [-FLOOD_X, FLOOD_X]) {
    const toLamp = vec3(float(x).sub(position.x), float(LIP_Y + FLOOD_HEIGHT).sub(position.y), ahead.mul(-FLOOD_SPACING));
    const half = normalize(normalize(toLamp).add(toCamera));
    sum = sum.add(normal.dot(half).max(0).pow(tightness));
  }
  // Fades where one pair hands over to the next
  const handover = smoothstep(0, 0.2, ahead).mul(smoothstep(0.7, 1, ahead).oneMinus());
  return sum.mul(handover);
}

export function createSnowMaterial(ctx: PartContext, maps: SnowMaps, track: Track): SnowMaterial {
  const { u, reducedMotion } = ctx;
  const sparkle = uniform(1);

  const p = uv();
  const s = p.x;
  const wide = abs(s);

  // --- Where we are on the cross-section ---
  const deck = smoothstep(S_LIP + 0.05, S_LIP + 0.6, wide);
  const wall = smoothstep(3.6, 6.2, wide).mul(deck.oneMinus());

  // --- Baked detail ---
  const fine = texture(maps.grain, p.div(GRAIN_TILE));
  const broad = texture(maps.grain, p.yx.div(GRAIN_TILE * 8));
  const cut = texture(maps.grooves, vec2(s.div(GROOVE_TILE.across), p.y.div(GROOVE_TILE.along)));
  const past = texture(maps.course, vec2(p.y.div(COURSE_TILE.along), s.div(COURSE_TILE.across).add(0.5)));
  const inPipe = smoothstep(S_LIP - 0.3, S_LIP, wide).oneMinus();
  const ice = past.a.mul(inPipe);
  const line = track.sample(s, positionWorld.z);
  const pressed = line.w;

  // Corduroy survives on the decks and in patches on the flat
  const combed = max(deck, wall.oneMinus().mul(smoothstep(0.3, 0.55, broad.a)).mul(0.8)).mul(pressed.oneMinus());

  // --- Relief: slopes added together, then tilted into the surface's own frame ---
  const loose = ice.mul(0.75).oneMinus().mul(pressed.mul(0.6).oneMinus());
  const grooves = unpackGrooves(cut);
  const course = unpackCourse(past).mul(inPipe);
  // The lights hang nearly in line with the upper wall, where the same groove
  // that is a soft shade on the flat would turn a facet fully dark
  const n = normalWorldGeometry;
  const gentle = smoothstep(0, 0.75, n.y).mul(0.78).add(0.22);
  // And it is gone before its bands are finer than the pixels
  const cutting = wall.mul(smoothstep(0.008, 0.045, fwidth(s)).oneMinus()).toVar();
  const slope = unpackGrain(fine).mul(loose)
    .add(unpackGrain(broad).yx.mul(0.25))
    .add(course)
    .add(vec2(grooves.x.mul(combed).mul(0.7).add(grooves.y.mul(cutting).mul(0.62)), 0))
    .mul(gentle)
    .add(line.xy);
  const across = normalize(vec3(n.y, n.x.negate(), 0));
  const along = cross(across, n);
  const bumped = normalize(n.sub(across.mul(slope.x)).sub(along.mul(slope.y)));

  // --- Colour ---
  const hollow = float(0.5).sub(fine.b).mul(0.5)
    .add(float(0.5).sub(cut.b).mul(combed).mul(0.5))
    .add(float(0.5).sub(cut.a).mul(cutting).mul(0.22))
    .add(float(0.5).sub(past.b).mul(inPipe).mul(0.9))
    .add(float(0.5).sub(broad.a).mul(0.5))
    .add(line.z.mul(-0.75));
  const grazing = n.dot(normalize(cameraPosition.sub(positionWorld))).clamp().oneMinus().pow(4);
  const albedo = mix(color(COLORS.snow), color(PACKED), hollow.add(0.12).clamp());
  const iced = mix(albedo, color(ICE), ice.mul(0.45));
  const lifted = iced.mul(hollow.negate().clamp(0, 0.4).mul(0.5).add(1));

  const material = new THREE.MeshStandardNodeMaterial();
  // Steep snow is lit mostly through itself, so the lamps' warmth is lost on the way
  const steep = n.y.oneMinus().clamp();
  material.colorNode = lifted.mul(mix(vec3(1), vec3(0.8, 0.95, 1.16), steep)).mul(mix(vec3(1), vec3(0.78, 0.9, 1.12), grazing.mul(0.6)));
  material.positionNode = positionLocal.add(vec3(0, crestDrop(modelWorldMatrix.mul(vec4(positionLocal, 1)).z), 0));
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(bumped, 0)).xyz);
  material.roughnessNode = mix(float(0.86), 0.3, max(ice, pressed.mul(0.45)));
  material.metalnessNode = float(0);
  // The bottom of the pipe sees less sky than the decks do
  material.aoNode = mix(0.72, 1, smoothstep(-1, LIP_Y, positionWorld.y));

  // --- Light the coping throws on the snow beside it ---
  const toLip = length(vec2(abs(positionWorld.x).sub(LIP_X), positionWorld.y.sub(LIP_Y)));
  const spill = exp(toLip.mul(-3.2)).mul(0.5).add(exp(toLip.mul(-0.75)).mul(0.1));
  const caught = hollow.oneMinus().mul(0.8);
  const scattered = SCATTER.mul(steep).mul(floodLevel(u));
  // One soft tile stretched 90 m down the hill, sliding slowly along it (`u.time` stands still for reduced motion)
  const band = texture(maps.grain, vec2(p.y.div(90).add(u.time.mul(0.012)), s.div(40).add(u.time.mul(0.004)))).a;
  const veil = smoothstep(0.42, 0.72, band).mul(max(ice, grazing.mul(0.8)).mul(0.65).add(0.35));
  const sheen = mix(color(AURORA_VIOLET), color(AURORA_GREEN), smoothstep(0.5, 0.66, band))
    .mul(veil).mul(smoothstep(0.35, 1, u.heat)).mul(AURORA_SHEEN);
  material.emissiveNode = scattered.add(sheen).add(color(COLORS.accent).mul(spill).mul(caught).mul(copingGlow(u, positionWorld.z, reducedMotion)));

  // Snow glows blue where light only reaches it through more snow
  const softened = Fn(([shadow]: [Node<"vec3">]) => mix(vec3(SHADOW.r, SHADOW.g, SHADOW.b), vec3(1), shadow));
  // Typed as taking no argument, though three passes the shadow in
  material.receivedShadowNode = softened as unknown as () => Node;

  // Crystals reflect whatever light is already falling here
  material.outputNode = Fn(() => {
    const lit = output.toVar();
    If(sparkle.greaterThan(0), () => {
      const gathered = lampReflection(u, positionWorld, n, GLITTER_TIGHTNESS).add(STRAY).min(1);
      lit.rgb.mulAssign(glints(p, gathered).mul(5).mul(loose).add(1));
      const near = smoothstep(30, 90, positionWorld.distance(cameraPosition)).oneMinus();
      lit.rgb.addAssign(color(FLOOD_COLOR).mul(lampReflection(u, positionWorld, bumped, GLARE_TIGHTNESS)).mul(floodLevel(u)).mul(ice).mul(near).mul(0.5));
    });
    lit.rgb.assign(mix(lit.rgb, mistColor(u), mistAmount()));
    return lit;
  })();

  const setQuality = (tier: QualityTier) => (sparkle.value = tier === "low" ? 0 : 1);
  setQuality(ctx.quality);
  return { material, setQuality };
}
