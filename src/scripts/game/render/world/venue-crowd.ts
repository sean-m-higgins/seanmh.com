// The crowd. A few knots of people stand hands-in-pockets on a cold night; by
// the time the chain is burning they are packed along the fence, clapping,
// filming, shouting, arms round each other. Each person is one instance with
// their own nerve, rhythm, clothes, and way of cheering, posed on the GPU.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, cameraProjectionMatrix, cameraViewMatrix, exp, float, fract, max, mix, normalLocal, normalView, normalWorld,
  positionGeometry, positionViewDirection, positionWorld, sin, smoothstep, step, uniform, varying, vec2, vec3, vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type { PartContext, QualityTier } from "../part";
import { FLOOD_COLOR, floodLevel } from "../shared";
import { FENCE_X } from "./venue-course";
import { HILL_SPAN, addPlaced, hillZ, instancedFrom, placeAttribute, presence } from "./venue-hill";
import { CLOTH, CLOTHS, KIT, personGeometry } from "./venue-person";
import { FILMING, HUGGING, HUG_SHARE, armOf, randomPose } from "./venue-poses";
import { crestDrop } from "./snow-profile";
import { HillWindow, inDetail } from "./venue-window";

const COUNT: Record<QualityTier, number> = { low: 850, medium: 1150, high: 1500 };
/** World z beyond which people are too small for sculpted ones to pay their way. */
const DETAIL_Z = -30;
/** Share of the crowd that comes out for a cold start. */
const EARLY = 0.1;
/** Metres a latecomer jogs in from the trees. */
const APPROACH = 5;
/** How strongly the pylons catch the edge of a shoulder or a hat. */
const LAMP_RIM = 0.16;

// --- How they stand: shoulder to shoulder in clumps, thinning fast behind ---
const FRONT_ROW = FENCE_X + 0.5;
const ROW_GAP = 0.56;
const SHOULDER_ROOM = 0.58;
const ROW_FILL = [0.96, 0.82, 0.5, 0.22, 0.08];
const CLUMP = [2.5, 11] as const;
const CLUMP_GAP = [1.2, 5.5] as const;

const CHEER_RELEASE = 1.5; // seconds
export const LAUNCH_CHEER = 0.45;

/** Winter wardrobe at night: nearly all dark, with the odd bright one. */
const JACKETS = [0x262b38, 0x2a3450, 0x343b47, 0x3d464d, 0x33415a, 0x4c2f36, 0x34473b, 0x4d4438, 0x565d6a, 0x2a3560];
const ACCENTS = [0x8f2f28, 0x9c6a26, 0x3d4390, 0x9aa1b0, 0x2a6a63];
const ACCENT_SHARE = 0.17;
const HATS = [0x20242e, 0x2b3454, 0x777c8a, 0x5c262b, 0x31386e, 0x7a5524];

interface Person {
  x: number;
  localZ: number;
  pose: number;
  shyness: number;
  rhythm: number;
}

/** Whole clumps in random order, so a smaller crowd is fewer clumps, not thinner ones. */
function gather(rand: () => number, blocked: (x: number, localZ: number) => boolean): Person[] {
  const between = ([a, b]: readonly [number, number]) => a + (b - a) * rand();
  const clumps: Person[][] = [];
  for (const side of [-1, 1]) {
    for (let start = 0; start < HILL_SPAN; ) {
      const length = Math.min(between(CLUMP), HILL_SPAN - start);
      const nerve = rand();
      const clump: Person[] = [];
      ROW_FILL.forEach((fill, row) => {
        let huddle = 0;
        let bond = 0;
        for (let along = rand() * 0.3; along < length; along += SHOULDER_ROOM * (0.92 + rand() * 0.2)) {
          // The ends of a clump are ragged
          const edge = Math.min(along, length - along) / (0.5 + row * 0.7);
          if (huddle === 0 && rand() > fill * Math.min(edge + 0.35, 1)) continue;
          if (huddle > 0) huddle--;
          else if (rand() < HUG_SHARE / 2.5) [huddle, bond] = [1 + Math.floor(rand() * 2), rand()];
          const together = huddle > 0 || bond > 0;
          const localZ = start + along;
          const x = side * (FRONT_ROW + row * ROW_GAP + (rand() - 0.5) * 0.2);
          const own = together ? bond : rand();
          if (!blocked(x, localZ)) {
            clump.push({
              x, localZ, pose: together ? HUGGING : randomPose(rand),
              shyness: Math.min(nerve * 0.78 + row * 0.05 + own * 0.1, 1),
              rhythm: together ? Math.min(bond + rand() * 0.004, 1) : rand(),
            });
          }
          if (huddle === 0) bond = 0;
        }
      });
      clumps.push(clump);
      start += length + between(CLUMP_GAP);
    }
  }
  for (let i = clumps.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [clumps[i], clumps[j]] = [clumps[j]!, clumps[i]!];
  }
  return clumps.flat().slice(0, COUNT.high);
}

export interface Crowd {
  cheer(strength: number): void;
  update(dist: number, dt: number): void;
  setQuality(tier: QualityTier): void;
}

/** `blocked` keeps people out of the scaffolding. */
export function createCrowd(
  { scene, rand, quality, reducedMotion, u }: PartContext, blocked: (x: number, localZ: number) => boolean,
): Crowd {
  const excitement = uniform(0);

  const crowd = gather(rand, blocked);
  const nature = new Float32Array(crowd.length * 4); // shyness, rhythm, wear, size
  const jackets = new Float32Array(crowd.length * 3);
  const hats = new Float32Array(crowd.length * 3);
  const colour = new THREE.Color();
  const any = (list: readonly number[]) => list[Math.floor(rand() * list.length)]!;
  crowd.forEach(({ shyness, rhythm }, i) => {
    nature.set([shyness, rhythm, 0.7 + rand() * 0.6, 0.91 + rand() * 0.16], i * 4);
    colour.set(any(rand() < ACCENT_SHARE ? ACCENTS : JACKETS)).toArray(jackets, i * 3);
    colour.set(any(HATS)).toArray(hats, i * 3);
  });
  const people = {
    // `turn` is free, because everyone turns to watch the rider: it carries the pose
    place: placeAttribute(crowd.map(({ x, localZ, pose }) => ({ x, localZ, turn: pose }))),
    nature: new THREE.InstancedBufferAttribute(nature, 4),
    jacket: new THREE.InstancedBufferAttribute(jackets, 3),
    hat: new THREE.InstancedBufferAttribute(hats, 3),
  };
  const near = new HillWindow(people, DETAIL_Z);
  const enlist = (source: THREE.BufferGeometry, data: Record<string, THREE.InstancedBufferAttribute>) => {
    const geometry = instancedFrom(source, 0);
    for (const [name, values] of Object.entries(data)) geometry.setAttribute(name, values);
    return geometry;
  };

  const place = attribute<"vec4">("place", "vec4");
  const character = attribute<"vec4">("nature", "vec4");
  const pose = place.w;
  const shyness = character.x;
  const rhythm = character.y;
  /** Independent 0..1 numbers for the same person. */
  const chance = (k: number) => fract(rhythm.mul(k).add(character.z.mul(7.31)));
  const z = hillZ(u, place.z);

  // --- What this person is doing right now ---
  const turnout = mix(float(EARLY), 1.14, smoothstep(0, 0.95, u.heat));
  // They jog in from the tree line as it warms up, rather than fading in on the spot
  const arrived = smoothstep(shyness, shyness.add(0.14), turnout);
  const here = smoothstep(0, 0.1, arrived).mul(presence(z));
  const x = place.x.add(place.x.sign().mul(arrived.oneMinus()).mul(APPROACH));
  const energy = max(u.heat.mul(u.heat), excitement).mul(smoothstep(0, 0.3, u.heat).mul(0.7).add(0.3));
  const beat = u.time.mul(rhythm.mul(1.6).add(11.5)).add(rhythm.mul(43));
  // Nobody jumps while filming, or with an arm round someone
  const free = pose.equal(float(FILMING)).select(float(0.25), pose.equal(float(HUGGING)).select(float(0.25), float(1)));
  const bounce = max(sin(beat), 0).mul(energy).mul(mix(0.03, 0.24, chance(7.3))).mul(free);
  const nerve = chance(3.7).mul(0.62);
  const excited = smoothstep(nerve.add(0.08), nerve.add(0.3), energy);
  const time = sin(beat.mul(mix(0.5, 1, step(0.5, chance(9.1)))));
  const lean = sin(beat.mul(0.5)).mul(energy).mul(0.06).add(sin(u.time.mul(0.7).add(rhythm.mul(60))).mul(0.014));
  // Everyone watches the rider
  const toRider = vec2(u.rider.x.sub(x), z.negate());
  const facing = vec2(place.x.sign().negate().mul(5), 0).add(toRider.normalize().mul(4)).normalize();

  const turned = (v: Node<"vec3">) => vec3(v.x.mul(facing.y).add(v.z.mul(facing.x)), v.y, v.z.mul(facing.y).sub(v.x.mul(facing.x)));
  const stand = (local: Node<"vec3">) => {
    const stoop = local.y.sub(0.8).max(0).mul(0.09); // weight forward, over the fence
    const leant = vec3(local.x.add(local.y.mul(lean)), local.y.add(bounce), local.z.add(stoop));
    return turned(leant).mul(here.mul(character.w)).add(vec3(x, place.y.add(crestDrop(z)), z));
  };

  // --- Bodies: sculpted ones close by, plain ones further off ---
  const anatomy = attribute<"vec4">("anatomy", "vec4");
  const kit = anatomy.z.div(CLOTHS).floor();
  const cloth = anatomy.z.sub(kit.mul(CLOTHS));
  const over = chance(5.3); // one thing at most at the neck or on the back
  const worn = [
    [KIT.none, float(1)],
    [KIT.hood, step(over, 0.36)],
    [KIT.pack, step(0.36, over).mul(step(over, 0.58))],
    [KIT.scarf, step(0.72, over)],
    [KIT.goggles, step(chance(17.9), 0.4)],
    [KIT.pom, step(chance(23.3), 0.45)],
    [KIT.phone, pose.equal(float(FILMING)).select(step(0.6, excited), float(0))],
  ] as const;
  /** 1 for every part this person has on. */
  const dressed = worn.reduce<Node<"float">>((node, [item, on]) => kit.equal(float(item)).select(on, node), float(0));

  const wear = character.z;
  const jacket = attribute<"vec3">("jacket", "vec3").mul(wear);
  const trousers = vec3(0.022, 0.026, 0.04).mul(wear.add(0.4));
  const skin = mix(vec3(0.075, 0.036, 0.022), vec3(0.36, 0.2, 0.14), chance(5.1));
  const wardrobe = [
    [CLOTH.trousers, trousers], [CLOTH.skin, skin], [CLOTH.hat, attribute<"vec3">("hat", "vec3")],
    [CLOTH.dark, vec3(0.018, 0.02, 0.028)], [CLOTH.lens, vec3(0.012, 0.014, 0.05)],
  ] as const;
  const dyed = wardrobe.reduce<Node<"vec3">>((node, [id, dye]) => cloth.equal(float(id)).select(dye, node), jacket);

  const glow = new THREE.Color(FLOOD_COLOR).multiplyScalar(LAMP_RIM);
  const lamp = vec3(glow.r, glow.g, glow.b);
  const dress = (detailed: boolean) => {
    const material = new THREE.MeshLambertNodeMaterial();
    const shown = detailed ? inDetail(z, DETAIL_Z) : inDetail(z, DETAIL_Z).oneMinus();
    material.positionNode = Fn(() => {
      const side = anatomy.x.toVar();
      const arm = armOf(side, pose, excited, time);
      const onArm = side.abs().greaterThan(0.5);
      const p = onArm.select(arm.bend(positionGeometry, anatomy.y), positionGeometry).toVar();
      normalLocal.assign(turned(onArm.select(arm.turn(normalLocal, anatomy.y), normalLocal)));
      return stand(mix(vec3(0, 1.2, 0), p, dressed).mul(shown));
    })();
    const shade = varying(anatomy.w);
    material.colorNode = varying(dyed).mul(shade);
    // The night behind them catches every edge: moon, snow, and whatever the sky is doing
    const edge = normalView.dot(positionViewDirection).max(0).oneMinus().pow(2);
    const night = mix(vec3(0.022, 0.032, 0.06), vec3(0.03, 0.055, 0.1), u.heat);
    // and the pylons over the fence put a warm one on every shoulder and hat
    const lit = normalWorld.y.mul(0.8).sub(normalWorld.x.mul(positionWorld.x.sign()).mul(0.6)).max(0);
    material.emissiveNode = night.add(lamp.mul(lit.mul(floodLevel(u)))).mul(edge).mul(shade.mul(shade));
    return material;
  };
  const sculpted = personGeometry(true);
  const plain = personGeometry(false);
  const nearBodies = enlist(sculpted, near.attributes);
  const farBodies = enlist(plain, people);
  const nearCloth = dress(true);
  const farCloth = dress(false);

  // --- Contact: trodden, shaded snow under every pair of boots ---
  const patch = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const shadows = enlist(patch, people);
  const trodden = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  trodden.positionNode = positionGeometry.mul(vec3(1.25, 0, 0.85)).mul(here.mul(character.w))
    .add(vec3(x.add(place.x.sign().mul(0.3)), place.y.add(crestDrop(z)).add(0.08), z));
  trodden.colorNode = Fn(() => {
    const at = varying(positionGeometry.xz.mul(vec2(place.x.sign(), 1))).toVar();
    const feet = smoothstep(0.1, 0.45, at.add(vec2(0.24, 0)).length()).oneMinus().mul(0.84);
    const soft = smoothstep(0.15, 1, at.length()).oneMinus().mul(0.72);
    // Floodlit snow is many times brighter than white, so it takes this much to look shaded
    const lightLeft = max(feet, soft).oneMinus().pow2();
    return vec4(vec3(0.012, 0.018, 0.045), lightLeft.oneMinus().mul(varying(arrived.mul(bounce.mul(-1.6).add(1)))));
  })();

  // --- Phones and camera flashes: one small light at each right hand ---
  const light = new THREE.PlaneGeometry(2, 2);
  const lights = enlist(light, people);
  const sparkle = new THREE.MeshLambertNodeMaterial({
    lights: false, fog: false, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const filming = pose.equal(float(FILMING)).select(float(1), float(0)).mul(excited).mul(here);
  const tick = u.time.mul(1.7).add(rhythm.mul(17));
  const draw = fract(sin(tick.floor().mul(12.9898).add(rhythm.mul(7823.3))).mul(43758.5453));
  const shutter = reducedMotion ? float(0) : excitement.mul(0.3).add(u.heat.mul(u.heat).mul(0.035));
  const flash = step(draw, shutter).mul(exp(fract(tick).mul(-13))).mul(here);
  sparkle.vertexNode = Fn(() => {
    const hand = stand(armOf(float(1), pose, excited, time).hand.add(vec3(0, 0.08, 0.05)));
    const centre = cameraViewMatrix.mul(vec4(hand, 1));
    const reach = filming.mul(0.13).add(flash.mul(1.1));
    return cameraProjectionMatrix.mul(centre.add(vec4(positionGeometry.xy.mul(reach), 0.1, 0)));
  })();
  sparkle.emissiveNode = Fn(() => {
    const r = varying(positionGeometry.xy).length();
    const core = exp(r.mul(r).mul(-9)).mul(smoothstep(0.5, 1, r).oneMinus());
    return vec3(0.72, 0.83, 1).mul(core).mul(varying(filming.mul(0.6).add(flash.mul(4))));
  })();

  const meshes = [
    addPlaced(scene, nearBodies, nearCloth), addPlaced(scene, farBodies, farCloth),
    addPlaced(scene, shadows, trodden), addPlaced(scene, lights, sparkle),
  ];
  meshes[2]!.renderOrder = 1;
  meshes[3]!.renderOrder = 4;

  const setQuality = (tier: QualityTier) => {
    const count = Math.min(COUNT[tier], crowd.length);
    farBodies.instanceCount = shadows.instanceCount = lights.instanceCount = count;
    near.limit(count);
  };
  setQuality(quality);

  return {
    cheer(strength) {
      if (!reducedMotion) excitement.value = Math.max(excitement.value, strength);
    },
    update(dist, dt) {
      excitement.value *= Math.exp(-dt / CHEER_RELEASE);
      near.update(dist);
      nearBodies.instanceCount = near.count;
    },
    setQuality,
  };
}
