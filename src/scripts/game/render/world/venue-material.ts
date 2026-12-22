import * as THREE from "three/webgpu";
import { attribute, float, positionGeometry, varying } from "three/tsl";
import type { Node } from "three/webgpu";
import type { SharedUniforms } from "../shared";
import { standOnHill } from "./venue-hill";

/** For geometry from venue-build standing at `place`: matt surfaces, and lamps at `level` of their glow. */
export function venueMaterial(u: SharedUniforms, level: Node<"float"> = float(1)): THREE.MeshLambertNodeMaterial {
  const material = new THREE.MeshLambertNodeMaterial();
  const look = varying(attribute<"vec4">("finish", "vec4"));
  material.positionNode = standOnHill(u, attribute<"vec4">("place", "vec4"), positionGeometry);
  material.colorNode = look.rgb;
  material.emissiveNode = look.rgb.mul(look.a).mul(level);
  return material;
}
