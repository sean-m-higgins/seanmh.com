// Marina City: sixteen petals round a core, twice. Sizes are the real ones, in metres.
// Every storey of every petal is built in plan (a true half circle), then projected,
// so edge petals close into crescents by themselves.
import { DIR, MAT, T, WATER, alpha, clamp, lerp, mix, rng, tone } from "./core.js";
import { mast, part, ring } from "./massing.js";

const N = 16, STEP = (2 * Math.PI) / N;
const NOTCH = 16.3, DEEP = 3.2, HALF = NOTCH * Math.sin(STEP / 2), CHORD = NOTCH * Math.cos(STEP / 2);
const GARAGE = [6.5, 57.5], DECKS = 19, FLATS = [66, 170.5], STOREYS = 40;
const lightAt = (a) => clamp(-Math.cos(a) * DIR[0] - Math.sin(a) * DIR[1]);

/* nineteen turns of parking ramp, a gap, forty floors of flats, the core and a mast. */
export function marina(x, z, id = 0) {
  const draw = (pen) => {
    const { cam, ctx } = pen, R = rng(`marina${id}`), full = !pen.simple;
    const mid = cam.p(x, 0, z), Z = mid[2], s = cam.f / Z, face = Math.atan2(cam.z - z, cam.x - x);
    const ink = pen.at(T.night, Z), C = (m, t) => pen.at(tone(MAT[m], clamp(t)), Z), at = (c) => pen.at(c, Z);
    const fine = full && s > 5, medium = full && s > 2.6;
    const hairline = clamp(s * 0.12, 0.5, 1.5);

    // A plan point becomes {x, k}: its column on screen, and pixels per metre there.
    const spot = (px, pz) => {
      const p = cam.p(px, 0, pz);
      return { x: p[0], k: cam.f / p[2], px, pz };
    };
    const Y = (q, y) => cam.hy - q.k * ((cam.mirror ? 2 * WATER - y : y) - cam.y);
    const polar = (a, r) => spot(x + r * Math.cos(a), z + r * Math.sin(a));
    const turned = (q, n) => Math.cos(n) * (cam.x - q.px) + Math.sin(n) * (cam.z - q.pz) > 0;

    // heights may vary along a curve, so y is a number or a function of the point
    const trace = (pts, y, first = true) => pts.forEach((q, i) => (i || !first ? ctx.lineTo(q.x, Y(q, y.call ? y(q) : y)) : ctx.moveTo(q.x, Y(q, y.call ? y(q) : y))));
    const band = (pts, y0, y1, fill) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      trace(pts, y0);
      trace([...pts].reverse(), y1, false);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const plate = (pts, y, fill) => {
      ctx.beginPath();
      trace(pts, y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const stroke = (pts, y, w, color) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      trace(pts, y);
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.lineCap = "butt";
      ctx.lineJoin = "round";
      ctx.stroke();
    };
    /** Tone that rolls smoothly along a curve; columns on screen never move with height. */
    const roll = (pts, color) => {
      const x0 = Math.min(...pts.map((q) => q.x)), x1 = Math.max(...pts.map((q) => q.x));
      if (x1 - x0 < 0.5) return color(pts[0]);
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      for (const q of pts) g.addColorStop(clamp((q.x - x0) / (x1 - x0)), color(q));
      return g;
    };
    const cylinder = (r, y0, y1, color, o = {}) => {
      const pts = Array.from({ length: 41 }, (_, i) => {
        const a = face - Math.PI / 2 + (i / 40) * Math.PI;
        return { ...polar(a, r), a };
      });
      band(pts, y0, y1, roll(pts, (q) => color(lightAt(q.a))));
      if (o.staves && fine) for (let i = 2; i < 40; i += o.staves) {
        ctx.beginPath(), ctx.moveTo(pts[i].x, Y(pts[i], y0)), ctx.lineTo(pts[i].x, Y(pts[i], y1));
        (ctx.lineWidth = 0.7), (ctx.strokeStyle = alpha(ink, 0.2)), ctx.stroke();
      }
      if (o.ink && full) {
        ctx.beginPath(), trace(pts, y0), trace([...pts].reverse(), y1, false), ctx.closePath();
        (ctx.lineWidth = clamp(s * 0.16, 0.6, 2)), (ctx.strokeStyle = ink), ctx.stroke();
      }
      return pts;
    };
    /** A round column that spreads into the slab it carries. */
    const column = (q, y0, y1, w, spread, rise, fill, shade) => {
      const hw = (w * q.k) / 2, hs = (spread * q.k) / 2, b = Y(q, y0), t = Y(q, y1), n = Y(q, y1 - rise);
      ctx.beginPath();
      ctx.moveTo(q.x - hw, b), ctx.lineTo(q.x - hw, n), ctx.quadraticCurveTo(q.x - hw, t, q.x - hs, t);
      ctx.lineTo(q.x + hs, t), ctx.quadraticCurveTo(q.x + hw, t, q.x + hw, n), ctx.lineTo(q.x + hw, b), ctx.closePath();
      (ctx.fillStyle = fill), ctx.fill();
      ctx.beginPath();
      ctx.moveTo(q.x + hw * 0.2, b), ctx.lineTo(q.x + hw * 0.2, t);
      ctx.lineTo(q.x + hs, t), ctx.quadraticCurveTo(q.x + hw, t, q.x + hw, n), ctx.lineTo(q.x + hw, b), ctx.closePath();
      (ctx.fillStyle = shade), ctx.fill();
    };
    const facing = (a) => Math.cos(a - face); // 1 towards us, 0 at the silhouette
    const farFirst = (list) => list.sort((p, q) => facing(p.a) - facing(q.a));
    const shadow = (a, r) => (full ? pen.shadowAt(x + r * Math.cos(a), z + r * Math.sin(a), self) : -1);

    /* ---- the street, and the glass lobby behind its columns ---- */
    cylinder(11.5, 0, GARAGE[0], (t) => at(mix(T.night, T.lake, 0.2 + t * 0.4)), { staves: 2 });
    const stems = farFirst(Array.from({ length: N }, (_, j) => ({ a: j * STEP })).filter((c) => facing(c.a) > -0.05));
    for (const { a } of stems) column(polar(a, 17.4), 0, GARAGE[0], 1.1, 3.4, 2.2, C("terra", lightAt(a) * 0.8), C("terra", lightAt(a) * 0.3));

    /* ---- parking: one ramp winding up nineteen times, cars nosed out to the edge ---- */
    const fh = (GARAGE[1] - GARAGE[0]) / DECKS, RG = 19.4;
    const lift = (a) => (fh * (a - face)) / (2 * Math.PI);
    const rim = Array.from({ length: 65 }, (_, i) => {
      const a = face - Math.PI / 2 + (i / 64) * Math.PI;
      return { ...polar(a, RG), a, up: lift(a) };
    });
    const inner = rim.map((q) => ({ ...polar(q.a, 13), a: q.a, up: q.up }));
    const ramp = (pts, y) => pts.map((q) => [q.x, Y(q, y + q.up)]);
    const rampBand = (y0, y1, fill) => pen.poly([...ramp(rim, y0), ...ramp(rim, y1).reverse()], fill);
    const rampLine = (y, w, color) => pen.line(ramp(rim, y), w, color);
    const garageShade = shadow(face, RG);
    const edgeSun = roll(rim, (q) => C("terra", 0.24 + lightAt(q.a) * 0.78)), edgeShade = roll(rim, (q) => C("terra", lightAt(q.a) * 0.42));
    const deck = roll(rim, (q) => at(mix(T.deep, T.lagoon, lightAt(q.a) * 0.08)));
    cylinder(18.3, GARAGE[0] - 0.5, GARAGE[1] + 0.2, (t) => at(mix(T.night, T.lake, 0.03 + t * 0.2)));
    const bays = farFirst(Array.from({ length: 48 }, (_, i) => ({ a: ((i + 0.5) / 48) * 2 * Math.PI })).filter((c) => facing(c.a) > 0.12));
    const posts = farFirst(Array.from({ length: N }, (_, j) => ({ a: j * STEP })).filter((c) => facing(c.a) > 0.04));
    const PAINT = [T.ice, T.cream, T.ice, T.mist, "#9cc4c6", "#9cc4c6", "#9cc4c6", T.lagoon, T.lagoon, T.lake, T.lake, T.deep, T.brass, T.terracotta];
    const car = (a, y) => {
      const q = polar(a, RG - 0.35), k = q.k, side = Math.sqrt(1 - facing(a) ** 2), w = (1.72 * facing(a) + 1.1 * side) * k * 0.5;
      const X = (u) => q.x + u * w, V = (v) => Y(q, y + lift(((a - face + 3 * Math.PI) % (2 * Math.PI)) - Math.PI + face) + v);
      const lit = y < garageShade ? 0.1 : 0.12 + lightAt(a) * 0.72, base = PAINT[Math.floor(R() * PAINT.length)], paint = at(mix(mix(base, T.deep, 0.78), base, lit * 0.62));
      const shape = (pts, fill) => pen.poly(pts.map(([u, v]) => [X(u), V(v)]), fill);
      shape([[-0.8, 0.9], [-0.6, 1.42], [-0.45, 1.5], [0.45, 1.5], [0.6, 1.42], [0.8, 0.9]], paint);
      shape([[-0.68, 0.92], [-0.52, 1.36], [0.52, 1.36], [0.68, 0.92]], at(mix(T.night, T.lake, 0.35 + lit * 0.3)));
      shape([[-0.94, 0], [-1, 0.3], [-1, 0.78], [-0.86, 0.96], [0.86, 0.96], [1, 0.78], [1, 0.3], [0.94, 0]], paint);
      if (!fine) return;
      shape([[-0.5, 0.42], [-0.5, 0.62], [0.5, 0.62], [0.5, 0.42]], at(mix(base, T.night, 0.72)));
      for (const u of [-0.74, 0.74]) shape([[u - 0.14, 0.55], [u - 0.14, 0.76], [u + 0.14, 0.76], [u + 0.14, 0.55]], at(mix(T.brassLight, T.cream, lit)));
    };
    for (let f = 0; f <= DECKS; f++) {
      const y = GARAGE[0] + f * fh, last = f === DECKS, sun = y < garageShade ? edgeShade : edgeSun;
      // floor plate, running back into the dark
      if (y < cam.y || cam.mirror) pen.poly([...ramp(rim, y), ...ramp(inner, y).reverse()], last ? edgeShade : deck);
      if (medium && !last) {
        for (const { a } of bays) if (R() < 0.74) car(a, y);
        for (const { a } of posts) {
          const q = polar(a, RG - 0.7), up = lift(((a - face + 3 * Math.PI) % (2 * Math.PI)) - Math.PI + face), t = y < garageShade ? 0.15 : lightAt(a);
          column(q, y + up, y + up + fh, 0.62, 2.7 * (0.35 + 0.65 * facing(a)), 1, C("terra", 0.02 + t * 0.3), at(mix(T.deep, T.lagoon, t * 0.6)));
        }
      }
      // slab edge and kerb, then two guard cables
      rampBand(y - 0.6, y + 0.34, sun);
      if (full) rampLine(y - 0.6, clamp(s * 0.17, 0.5, 2), alpha(ink, 0.85));
      if (medium) rampLine(y + 0.36, hairline, alpha(ink, 0.4));
      if (fine && !last) for (const v of [0.72, 1.05]) rampLine(y + v, 0.7, alpha(at(T.ice), 0.5));
    }

    /* ---- the gap: a glazed drum in shadow, and columns branching to carry the flats ---- */
    const G0 = GARAGE[1] + 0.3, G1 = FLATS[0];
    const drum = cylinder(12.4, G0, G1, (t) => at(mix(T.night, T.lake, 0.16 + t * 0.42)), { staves: 2 });
    if (medium) stroke(drum, lerp(G0, G1, 0.52), hairline, alpha(at(T.aqua), 0.35));
    band(drum, G1 - 2.6, G1, alpha(at(T.night), 0.5));

    /* ---- flats ---- */
    const h = (FLATS[1] - FLATS[0]) / STOREYS, SLAB = 0.98, RAIL = 0.62, ARC = 26;
    const petals = Array.from({ length: N }, (_, i) => {
      const a = (i + 0.5) * STEP, c = [x + CHORD * Math.cos(a), z + CHORD * Math.sin(a)];
      const pts = Array.from({ length: ARC + 1 }, (_, j) => {
        const p = (j / ARC) * Math.PI, along = -HALF * Math.cos(p), out = DEEP * Math.sin(p);
        const q = spot(c[0] + out * Math.cos(a) - along * Math.sin(a), c[1] + out * Math.sin(a) + along * Math.cos(a));
        q.n = a + Math.atan2(-Math.cos(p) / HALF, Math.sin(p) / DEEP); // which way the rail faces here
        q.front = turned(q, q.n);
        // full height facing us, nothing where the edge turns away: ends close as crescents
        const bow = Math.abs(Math.cos(q.n) * (cam.x - q.px) + Math.sin(q.n) * (cam.z - q.pz)) / Math.hypot(cam.x - q.px, cam.z - q.pz);
        q.full = facing(a) > 0.8 ? 1 : clamp(bow * 1.25) ** 0.8;
        q.t = clamp(lightAt(a) * 0.6 + lightAt(q.n) * 0.56 - 0.08);
        return q;
      });
      return { i, a, c, pts };
    }).filter((p) => facing(p.a) > -0.32);
    farFirst(petals);
    const door = [0, 0.3, 0.7, 1]; // two narrow lights either side of a sliding pair
    for (const p of petals) {
      const { pts, a } = p, front = pts.filter((q) => q.front), back = pts.filter((q) => !q.front), A = pts[0], B = pts[ARC];
      if (front.length < 2) continue;
      // join the hidden stretch to the visible one so the loop closes without a gap
      if (back.length) back.push(...(pts[0].front ? [] : [front[0]])), pts[0].front && back.unshift(front.at(-1));
      const glazed = turned(spot(...p.c), a), shade = shadow(a, NOTCH + DEEP);
      const L = B.x < A.x ? B : A, E = L === A ? B : A, wallAt = (u) => ({ x: lerp(L.x, E.x, u), k: lerp(L.k, E.k, u) });
      const outer = 1 - facing(a), edgeW = hairline * (1 + outer * 0.5);
      const look = (dim) => ({
        slab: roll(front, (q) => C("terra", (0.05 + q.t) * dim)),
        rail: roll(front, (q) => alpha(at(mix(tone(MAT.terra, clamp(q.t * 0.9 * dim)), T.mist, 0.3)), 0.13)),
        // inside of the rail on the far side of the loop
        behind: roll(pts, (q) => alpha(at(mix(T.lake, T.aqua, 0.2 + lightAt(a) * 0.4 * dim)), 0.55)),
        top: roll(front, (q) => C("terra", (0.12 + q.t) * dim)),
        under: roll(pts, (q) => at(mix(T.deep, T.lagoon, (lightAt(a) * 0.3 + lightAt(q.n) * 0.12) * dim))),
        floor: roll(pts, (q) => at(mix(T.lagoon, T.mist, (0.15 + q.t * 0.7) * dim))),
        // the low sun comes in from the left and finds the right-hand end of the recess
        wall: (() => {
          if (E.x - L.x < 1) return at(T.deep);
          const g = ctx.createLinearGradient(L.x, 0, E.x, 0), v = lightAt(a) * dim;
          g.addColorStop(0, at(mix(T.night, T.lake, 0.02 + v * 0.12)));
          g.addColorStop(0.6, at(mix(T.night, T.lake, 0.08 + v * 0.22)));
          g.addColorStop(1, at(mix(T.night, T.lake, 0.14 + v * 0.4)));
          return g;
        })(),
      });
      const lit = look(1), dull = look(0.42);
      // the stem between this petal and its outer neighbour, branching under each floor
      const seam = facing(a - STEP / 2) < facing(a + STEP / 2) ? a - STEP / 2 : a + STEP / 2;
      for (const j of facing(a) > 0.97 ? [a - STEP / 2, a + STEP / 2] : [seam]) if (facing(j) > 0) {
        const q = polar(j, NOTCH + 0.15), t = lightAt(j) * 0.9, w = 1.1 * (0.5 + 0.5 * facing(j));
        column(polar(j, NOTCH + 0.4), G0, G1 + 0.3, 1.25, 4.4 * (0.4 + 0.6 * facing(j)), 3.6, C("terra", 0.08 + t * 0.95), C("terra", t * 0.35));
        for (let f = 0; f < STOREYS; f++) {
          const y = FLATS[0] + f * h, d = y < shade ? 0.4 : 1;
          if (medium) column(q, y, y + h, w, w * 2.7, 0.9, C("terra", (0.12 + t * 0.9) * d), at(mix(T.lake, T.aqua, (0.12 + t * 0.6) * d)));
          else if (f === 0) column(q, y, FLATS[1], w, w, 0, C("terra", t * 0.6), C("terra", t * 0.25));
        }
      }
      for (let f = 0; f <= STOREYS; f++) {
        const y = FLATS[0] + f * h, m = y < shade ? dull : lit, above = y > cam.y && !cam.mirror, roof = f === STOREYS;
        if (above) {
          plate(pts, y, m.under);
          if (medium) stroke(pts, y, hairline * 0.8, alpha(ink, 0.45));
        } else plate(pts, y + SLAB, m.floor);
        if (roof) {
          band(back, y, y + 1.1, m.under);
          band(front, y, y + 1.1, m.slab);
          if (full) stroke(front, y, edgeW, alpha(ink, 0.8)), stroke(front, y + 1.1, edgeW, ink), front.at(-1).x - front[0].x > 2 && stroke(front, y + 0.3, hairline * 0.7, alpha(ink, 0.3));
          break;
        }
        const base = (q) => y + SLAB * (1 - q.full) * 0.75, top = (q) => y + SLAB + RAIL * q.full, sill = y + SLAB;
        band(back, base, sill, m.under);
        if (outer > 0.25 && facing(a) > 0.25) band(front, y + SLAB, y + h, alpha(at(T.deep), 0.66 * clamp(facing(a) * 2.4))); // the depth of an edge balcony
        if (glazed && E.x - L.x > 1) {
          band([wallAt(0), wallAt(1)], y + SLAB, y + h, m.wall);
          if (medium) room(p, y, wallAt, E.x - L.x, y < shade ? 0.5 : 1);
        }
        if (fine) life(p, y);
        // slab edge, then the railing standing on it
        band(back, sill, top, m.behind);
        band(front, base, sill, m.slab);
        band(front, sill, top, m.rail);
        if (fine) {
          ctx.beginPath();
          let was = -99;
          for (const q of balusters(p)) if (Math.abs(q.x - was) > 3) (was = q.x), ctx.moveTo(q.x, Y(q, sill)), ctx.lineTo(q.x, Y(q, top(q)));
          (ctx.lineWidth = clamp(s * 0.07, 0.5, 1)), (ctx.strokeStyle = alpha(at(T.aqua), 0.3)), ctx.stroke();
        }
        if (medium) stroke(front, top, clamp(s * 0.1, 0.5, 1.8), m.top), stroke(front, sill, hairline * 0.7, alpha(ink, 0.22));
        if (full) stroke(front, base, edgeW * 1.15, alpha(ink, 0.8));
      }
    }
    /** Evenly spaced posts along the visible rail. */
    function balusters(p) {
      if (p.posts) return p.posts;
      const n = 22, out = [];
      for (let j = 1; j < n; j++) {
        const f = (j / n) * ARC, i = Math.floor(f), a = p.pts[i], b = p.pts[Math.min(ARC, i + 1)];
        if (a.front && b.front) out.push({ x: lerp(a.x, b.x, f - i), k: lerp(a.k, b.k, f - i), full: lerp(a.full, b.full, f - i) });
      }
      return (p.posts = out.sort((a, b) => a.x - b.x));
    }
    /** The glass wall behind a balcony: a sliding pair between two narrow lights. */
    function room(p, y, wallAt, wide, dim) {
      const v = lightAt(p.a) * dim, lo = y + SLAB, hi = y + h - 0.12, r = R(), curtain = R(), litRoom = r < 0.1 * pen.litBoost;
      const pane = (a, b, y0, y1, fill) => band([wallAt(a), wallAt(b)], y0, y1, fill);
      const glow = at(R() < 0.75 ? mix(T.brassLight, "#fff0c4", 0.3) : "#e9b968");
      if (litRoom) {
        pane(0.31, 0.69, lo, hi, glow);
        if (R() < 0.5) pane(0.71, 0.96, lo, hi, glow);
        if (wide > 5) {
          const q = [wallAt(0.31), wallAt(0.69)], v0 = lo + RAIL + 0.1;
          pen.lights.push({ q: [[q[0].x, Y(q[0], v0)], [q[1].x, Y(q[1], v0)], [q[1].x, Y(q[1], hi)], [q[0].x, Y(q[0], hi)]].map((c) => c.map((n) => +n.toFixed(1))), color: glow });
        }
      } else if (r > 0.82) pane(0.32, r > 0.92 ? 0.68 : 0.5, lo, hi, at(mix(T.lake, T.aqua, 0.05 + v * 0.5))); // glass that holds some sky
      if (curtain < 0.2 && wide > 14) {
        const [a, b] = curtain < 0.08 ? [0.71, 0.97] : curtain < 0.15 ? [0.03, 0.29] : [0.6, 0.69];
        pane(a, b, lo, hi, at(mix(T.lagoon, T.cream, 0.2 + v * 0.45)));
        if (fine) for (let u = a + 0.05; u < b - 0.02; u += 0.07) pane(u, u + 0.016, lo, hi, alpha(ink, 0.3));
      }
      // shade under the floor above, kept off lit glass; then the frames
      for (const [a, b] of litRoom ? [[0, 0.3], [0.97, 1]] : [[0, 1]]) pane(a, b, hi - 0.42, y + h, alpha(at(T.night), 0.6));
      if (wide < 14) return;
      ctx.beginPath();
      for (const u of litRoom || !fine ? door.slice(1, 3) : [...door.slice(1, 3), 0.5]) {
        const q = wallAt(u);
        ctx.moveTo(q.x, Y(q, lo)), ctx.lineTo(q.x, Y(q, hi));
      }
      (ctx.lineWidth = clamp(s * 0.11, 0.5, 1.5)), (ctx.strokeStyle = alpha(at(T.aqua), 0.28 + v * 0.3)), ctx.stroke();
    }
    /** Somebody lives here: a chair, a plant, a bicycle, a line of lamps. */
    function life(p, y) {
      const k = R(), u = 0.24 + R() * 0.52, d = 0.45 + R() * 0.25;
      if (k > 0.3 || facing(p.a) < 0.45) return;
      const j = u * ARC, q = p.pts[Math.round(j)], c = spot(lerp(p.c[0], q.px, d), lerp(p.c[1], q.pz, d)), t = lightAt(p.a);
      const X = (m) => c.x + m * c.k, V = (m) => Y(c, y + SLAB + m), w = clamp(s * 0.12, 0.7, 1.6);
      const leaf = at(mix("#1c5b52", "#7fb89a", t * 0.75)), pale = at(mix(T.lagoon, T.cream, 0.3 + t * 0.6)), warm = at(mix(T.brassDark, T.terracotta, 0.3 + t * 0.7));
      const lines = (list, color, width = w) => {
        ctx.beginPath();
        for (const l of list) l.forEach(([a, b], i) => (i ? ctx.lineTo(X(a), V(b)) : ctx.moveTo(X(a), V(b))));
        (ctx.lineWidth = width), (ctx.strokeStyle = color), ctx.stroke();
      };
      const blob = (a, b, r, color) => (ctx.beginPath(), ctx.arc(X(a), V(b), r * c.k, 0, 7), (ctx.fillStyle = color), ctx.fill());
      if (k < 0.15) {
        // a tub with something growing over the rail
        pen.poly([[-0.3, 0.5], [0.3, 0.5], [0.22, 0], [-0.22, 0]].map(([a, b]) => [X(a), V(b)]), warm);
        for (const [a, b, r] of [[-0.24, 0.85, 0.3], [0.22, 0.95, 0.32], [0, 1.3, 0.3], [-0.05, 0.75, 0.3]]) blob(a, b + (k < 0.06 ? 0.25 : 0), r, leaf);
        blob(-0.1, k < 0.06 ? 1.62 : 1.36, 0.14, at(mix(T.lagoon, "#cfe3b4", 0.4 + t * 0.5)));
      } else if (k < 0.25) {
        // a chair, side on
        lines([[[-0.35, 1.05], [-0.25, 0.45], [0.3, 0.45], [0.36, 0]], [[-0.25, 0.45], [-0.36, 0]]], pale, w * 1.4);
      } else if (k < 0.29) {
        // a bicycle leaning on the rail
        for (const a of [-0.55, 0.55]) ctx.beginPath(), ctx.arc(X(a), V(0.34), 0.33 * c.k, 0, 7), (ctx.lineWidth = w), (ctx.strokeStyle = pale), ctx.stroke();
        lines([[[-0.55, 0.34], [-0.2, 0.85], [0.4, 0.85], [0.05, 0.36], [-0.2, 0.85]], [[0.55, 0.34], [0.36, 1.05], [0.5, 1.1]], [[-0.32, 0.95], [-0.1, 0.95]]], warm);
      } else {
        // a parasol, folded out over a table
        lines([[[0, 0], [0, 1.75]]], pale);
        pen.poly([[-0.95, 1.45], [0, 1.95], [0.95, 1.45]].map(([a, b]) => [X(a), V(b)]), k < 0.32 ? warm : pale);
      }
    }

    /* ---- roof: a recessed ring, the core rising through it, the mast ---- */
    const TOP = FLATS[1] + 1.1;
    cylinder(9.6, TOP - 0.6, 173.8, (t) => C("stone", t * 0.8), { ink: 1, staves: 2 });
    cylinder(10.1, 173.2, 174.1, (t) => C("terra", 0.1 + t), { ink: 1 });
    const core = cylinder(5.4, 174, 184, (t) => C("terra", 0.06 + t), { ink: 1, staves: 2 });
    if (medium) {
      for (const y of [177.4, 180.7]) stroke(core, y, hairline, alpha(ink, 0.22));
      band(core, 183, 184, alpha(at(T.lake), 0.45));
      for (const [i, y0, y1] of [[13, 174, 176.3], [27, 178, 180]]) band(core.slice(i, i + 3), y0, y1, at(mix(T.night, T.lake, 0.4)));
    }
    cylinder(5.9, 184, 185.4, (t) => C("terra", 0.1 + t), { ink: 1 });
    if (medium) for (const [a, b] of [[-4.4, 2.2], [-3.2, 1.3], [3.9, 2.8]]) {
      const p = cam.p(x + a, 185.3, z), q = cam.p(x + a, 185.3 + b, z);
      pen.line([p, q], clamp(s * 0.12, 0.6, 1.6), ink);
    }
    const tip = id ? 192 : 198;
    mast(pen, x - 1.5, z, 185.2, tip, 0.3);
    if (medium) for (let y = 187; y < tip - 1.5; y += 1.7) {
      const a = 0.75 * (1 - (y - 185) / (tip - 183));
      pen.line([cam.p(x - 1.5 - a, y, z), cam.p(x - 1.5 + a, y, z)], clamp(s * 0.09, 0.5, 1.3), ink);
    }
  };
  const self = part(ring(x, z, 18.5, 16), 0, 171, "terra", {}, { draw });
  return { name: "marina", parts: [self], box: [x - 20, x + 20, z - 20, z + 20] };
}

export const studies = { marina: [(x, z) => marina(x, z), 470, 178] };
