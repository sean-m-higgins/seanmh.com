import { mulberry32 } from "../rng.ts";
import { INK_RGB, STOCK } from "./inks.ts";

/**
 * The press. Takes the plate canvas (one ink density per colour channel) and
 * prints it: a halftone screen per ink, plates that never quite line up, tooth
 * in the paper and wear in the ink. The paper stays still while the plate moves
 * under it, so nothing shimmers and nothing swims.
 */

/** Everything about a pull that changes from frame to frame. Lengths in CSS px. */
export interface Pull {
  /** How far the red and gold plates have slipped off the cream one. */
  slipX: number;
  slipY: number;
  /** 0 is a careful first proof, 1 is the end of a hot run. */
  heat: number;
  /** 0 to 1: how far the light has closed in on the spot. */
  focus: number;
  spotX: number;
  spotY: number;
  spotRadius: number;
}

export interface Press {
  resize(width: number, height: number, ratio: number, pitch: number): void;
  print(plate: HTMLCanvasElement, pull: Pull): void;
  dispose(): void;
}

const NOISE_SIZE = 256;

const VERTEX = `#version 300 es
layout(location = 0) in vec2 corner;
void main() {
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

const rgb = (color: readonly number[]) => `vec3(${color.map((value) => (value / 255).toFixed(4)).join(", ")})`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D uPlate;
uniform sampler2D uNoise;
uniform vec2 uSheet;     // CSS px
uniform float uRatio;    // device px per CSS px
uniform float uPitch;    // CSS px between dots
uniform vec2 uSlip;
uniform float uHeat;
uniform vec4 uSpot;      // x, y, radius, amount

out vec4 color;

const vec3 STOCK = ${rgb(STOCK)};
const vec3 RED = ${rgb(INK_RGB.red)};
const vec3 CREAM = ${rgb(INK_RGB.cream)};
const vec3 GOLD = ${rgb(INK_RGB.gold)};
const float TAU = 6.2831853;

// Spot function of one screen: 1 at a dot's centre, -1 at the gap's centre.
float screen(vec2 paper, vec2 axis) {
  vec2 cell = vec2(dot(paper, axis), dot(paper, vec2(-axis.y, axis.x))) * (TAU / uPitch);
  return 0.5 * (cos(cell.x) + cos(cell.y));
}

// Where to cut the spot function so a dot covers the asked-for share of its cell.
float cutFor(float density) {
  float shade = min(density, 1.0 - density);
  float cut = 1.0 - shade * (3.14159 - 2.2832 * shade);
  return density < 0.5 ? cut : -cut;
}

// Coverage of one ink. Tones become dots; a cut edge stays a cut edge.
float ink(float density, vec2 paper, vec2 axis) {
  float spot = screen(paper, axis);
  float soft = clamp(TAU / (uPitch * uRatio) * 0.62, 0.05, 0.9);
  float dots = smoothstep(-soft, soft, spot - cutFor(density) * (1.0 + soft));
  float slope = fwidth(density);
  // How much the plate is being enlarged, which softens its edges by as much.
  float grown = uSheet.x * uRatio / float(textureSize(uPlate, 0).x);
  // Recut one pixel wide, so a plate drawn at less than full size prints sharp.
  float cut = clamp((density - 0.5) / max(slope, 0.001) + 0.5, 0.0, 1.0);
  return mix(dots, cut, smoothstep(0.18, 0.4, slope * grown));
}

void main() {
  vec2 paper = vec2(gl_FragCoord.x, uSheet.y * uRatio - gl_FragCoord.y) / uRatio;
  vec4 grain = texture(uNoise, paper / 256.0);
  vec4 broad = texture(uNoise, paper / 1130.0 + 0.37);

  // Ink creeps a hair past the cut line, following the paper.
  vec2 creep = (grain.ba - 0.5) * (0.9 + 0.7 * uHeat);
  vec2 at = paper + creep;
  float cream = texture(uPlate, at / uSheet).g;
  float red = texture(uPlate, (at - uSlip) / uSheet).r;
  float gold = texture(uPlate, (at + uSlip * vec2(0.7, -0.8)) / uSheet).b;

  float far = length((paper - uSpot.xy) * vec2(0.82, 1.0)) / uSpot.z;
  float shut = smoothstep(0.62, 1.25, far);
  // Tones go down with the house lights; solid shapes keep their edges.
  float dim = 1.0 - shut * 0.72 * uSpot.w;
  cream *= mix(dim, 1.0, smoothstep(0.8, 0.98, cream));
  red *= mix(dim, 1.0, smoothstep(0.8, 0.98, red));

  cream = ink(cream, paper, vec2(0.70711, 0.70711));
  red = ink(red, paper, vec2(0.25882, 0.96593));
  gold = ink(gold, paper, vec2(0.96593, 0.25882));

  // Dry patches: the paper's high spots refuse ink, more so late in a run.
  float dry = smoothstep(0.8 - 0.05 * uHeat, 0.93, grain.r * 0.72 + broad.g * 0.36);
  float body = 0.93 + 0.12 * broad.g + 0.05 * (grain.g - 0.5);
  float lay = 1.0 - 0.75 * dry;

  color = vec4(STOCK * (0.86 + 0.28 * grain.r), 1.0);
  color.rgb = mix(color.rgb, CREAM * min(body, 1.02), cream * lay);
  // Red over cream sits on a bright ground, so the overprint glows.
  vec3 redInk = mix(RED, vec3(0.93, 0.36, 0.25), cream) * body;
  color.rgb = mix(color.rgb, redInk, red * lay);
  color.rgb = mix(color.rgb, mix(GOLD, vec3(0.95, 0.62, 0.28), red) * min(body, 1.03), gold * lay);
}`;

/** Tileable grain. R paper tooth, G soft blotches, B and A the creep of the ink. */
function paperNoise(): Uint8Array {
  const size = NOISE_SIZE;
  const pixels = new Uint8Array(size * size * 4);
  // Seeded, so every visitor is handed the same sheet of paper.
  const random = mulberry32(1945);
  const octaves = [
    [128, 64, 256],
    [8, 16, 32],
    [64, 32, 16],
    [64, 32, 16],
  ];
  octaves.forEach((cells, channel) => {
    const sum = new Float32Array(size * size);
    cells.forEach((count, octave) => {
      const lattice = Float32Array.from({ length: count * count }, random);
      const step = count / size;
      const weight = 1 / (octave + 1.4);
      for (let y = 0; y < size; y++) {
        const cy = Math.floor(y * step);
        const fy = y * step - cy;
        const row = cy * count;
        const next = ((cy + 1) % count) * count;
        for (let x = 0; x < size; x++) {
          const cx = Math.floor(x * step);
          const fx = x * step - cx;
          const right = (cx + 1) % count;
          const top = lattice[row + cx] * (1 - fx) + lattice[row + right] * fx;
          const bottom = lattice[next + cx] * (1 - fx) + lattice[next + right] * fx;
          sum[y * size + x] += (top * (1 - fy) + bottom * fy) * weight;
        }
      }
    });
    let low = Infinity;
    let high = -Infinity;
    for (const value of sum) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    for (let i = 0; i < sum.length; i++) pixels[i * 4 + channel] = ((sum[i] - low) / (high - low)) * 255;
  });
  return pixels;
}

export function createPress(canvas: HTMLCanvasElement): Press | null {
  const found = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance",
  });
  if (!found) return null;
  const gl: WebGL2RenderingContext = found;

  const uniforms = new Map<string, WebGLUniformLocation | null>();
  let ready = false;
  let plateWidth = 0;
  let plateHeight = 0;
  let sheet = { width: 1, height: 1, ratio: 1, pitch: 5 };

  /** Runs once at the start and again if the browser takes the GPU away and gives it back. */
  function setUp(): boolean {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type);
      if (!shader) return false;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    // One triangle that covers the sheet. A real buffer, because Firefox on a
    // Mac emulates attribute 0 slowly when it is missing.
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const name of ["uPlate", "uNoise", "uSheet", "uRatio", "uPitch", "uSlip", "uHeat", "uSpot"]) {
      uniforms.set(name, gl.getUniformLocation(program, name));
    }

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, paperNoise());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(uniforms.get("uNoise")!, 1);

    // The plate stays bound here for good; print() only refills it.
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(uniforms.get("uPlate")!, 0);
    // The plate is opaque, so this changes nothing but saves Safari a conversion.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    plateWidth = 0;
    return true;
  }

  const onLost = (event: Event) => {
    event.preventDefault();
    ready = false;
  };
  const onRestored = () => { ready = setUp(); };
  ready = setUp();
  if (!ready) return null;
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return {
    resize(width, height, ratio, pitch) {
      sheet = { width, height, ratio, pitch };
      const w = Math.round(width * ratio);
      const h = Math.round(height * ratio);
      // Setting a canvas size blanks it, even to the size it already has.
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    },
    print(plate, pull) {
      if (!ready) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (plate.width === plateWidth && plate.height === plateHeight) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, plate);
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, plate);
        plateWidth = plate.width;
        plateHeight = plate.height;
      }
      gl.uniform2f(uniforms.get("uSheet")!, sheet.width, sheet.height);
      gl.uniform1f(uniforms.get("uRatio")!, sheet.ratio);
      gl.uniform1f(uniforms.get("uPitch")!, sheet.pitch);
      gl.uniform2f(uniforms.get("uSlip")!, pull.slipX, pull.slipY);
      gl.uniform1f(uniforms.get("uHeat")!, pull.heat);
      gl.uniform4f(uniforms.get("uSpot")!, pull.spotX, pull.spotY, pull.spotRadius, pull.focus);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
