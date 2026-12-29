// Lofted car bodies. A handful of profile curves (width, shoulder line, bonnet line, roof line)
// are swept from tail to nose, with wheel arches cut by raising the sill around each axle.
// The same builder shapes the player's coupe, the Ambassador taxi and the hatchbacks.

import * as THREE from 'three';

/** Monotone cubic interpolation through [[z, value], ...]; smooth, and never overshoots. */
export function profile(keys) {
  const k = [...keys].sort((a, b) => a[0] - b[0]);
  const n = k.length;
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (z) => {
    if (z <= k[0][0]) return k[0][1];
    if (z >= k[n - 1][0]) return k[n - 1][1];
    let i = 0;
    while (z > k[i + 1][0]) i++;
    const h = k[i + 1][0] - k[i][0];
    const t = (z - k[i][0]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * k[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

/** Turns a grid of points into geometry, split into named parts that share smooth normals. */
function gridParts(rows, centre, pick, out) {
  const R = rows.length;
  const C = rows[0].length;
  const pos = new Float32Array(R * C * 3);
  rows.forEach((row, r) => row.forEach((p, c) => pos.set(p, (r * C + c) * 3)));
  const cells = [];
  const index = [];
  for (let r = 0; r < R - 1; r++) {
    for (let c = 0; c < C - 1; c++) {
      const a = r * C + c;
      const tri = [a, a + C, a + 1, a + 1, a + C, a + C + 1];
      cells.push({ r, c, tri });
      index.push(...tri);
    }
  }
  const full = new THREE.BufferGeometry();
  full.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  full.setIndex(index);
  full.computeVertexNormals();
  // Make sure the surface faces away from the body's centre line.
  const nor = full.attributes.normal;
  let facing = 0;
  for (let i = 0; i < nor.count; i++) {
    facing += nor.getX(i) * (pos[i * 3] - centre[0]) + nor.getY(i) * (pos[i * 3 + 1] - centre[1]);
  }
  const flip = facing < 0;
  if (flip) for (let i = 0; i < nor.array.length; i++) nor.array[i] *= -1;
  const groups = {};
  for (const { r, c, tri } of cells) {
    const name = pick((r + 0.5) / (R - 1), (c + 0.5) / (C - 1), rows[r][c], rows[r + 1][c + 1]);
    if (!name) continue;
    (groups[name] ||= []).push(...(flip ? [tri[0], tri[2], tri[1], tri[3], tri[5], tri[4]] : tri));
  }
  for (const [name, idx] of Object.entries(groups)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', full.attributes.position);
    g.setAttribute('normal', nor);
    g.setIndex(idx);
    const flat = g.toNonIndexed();
    flat.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2));
    (out[name] ||= []).push(flat);
  }
}

/**
 * spec: { rear, front, width, shoulder, centre, sill, bulge, wheels: [{ z, y, arch }], cabin }
 * cabin: { from, to, roof, belt, top, beltY, glassSide(z), glassTop(z) }
 * Returns { paint: [geo], glass: [geo], dark: [geo] }.
 */
export function buildBody(spec) {
  const out = { paint: [], glass: [], dark: [] };
  const W = profile(spec.width);
  const S = profile(spec.shoulder);
  const C = profile(spec.centre);
  const sill = profile(spec.sill);
  const bulge = profile(spec.bulge || [[0, 0.9], [0.25, 0.965], [0.55, 1], [0.82, 0.985], [1, 0.94]]);
  const topX = bulge(1);

  const zs = new Set();
  const lite = spec.lite; // background traffic: about a quarter of the triangles
  const N = lite ? 16 : 54;
  const ARCH = lite ? 8 : 14;
  for (let i = 0; i <= N; i++) zs.add(+(spec.rear + ((spec.front - spec.rear) * i) / N).toFixed(4));
  for (const w of spec.wheels) {
    for (let i = 0; i <= ARCH; i++) zs.add(+(w.z - Math.cos((i / ARCH) * Math.PI) * w.arch).toFixed(4));
    zs.add(w.z - w.arch - 0.004);
    zs.add(w.z + w.arch + 0.004);
  }
  const Z = [...zs].sort((a, b) => a - b);

  const bottom = (z) => {
    let y = sill(z);
    for (const w of spec.wheels) {
      const d = Math.abs(z - w.z);
      if (d <= w.arch + 1e-6) y = Math.max(y, w.y + Math.sqrt(Math.max(0, w.arch ** 2 - d * d)));
    }
    return y;
  };

  const SIDE = lite ? 5 : 9;
  const side = (z, sgn) => {
    const y0 = sill(z);
    const y1 = S(z);
    const b = Math.min(bottom(z), y1 - 0.03);
    return Array.from({ length: SIDE }, (_, i) => {
      const y = b + ((y1 - b) * i) / (SIDE - 1);
      return [sgn * W(z) * bulge((y - y0) / (y1 - y0)), y, z];
    });
  };
  for (const sgn of [-1, 1]) gridParts(Z.map((z) => side(z, sgn)), [0, 0.5], () => 'paint', out);

  const TOP = lite ? 7 : 13;
  const top = (z) =>
    Array.from({ length: TOP }, (_, i) => {
      const u = (i / (TOP - 1)) * 2 - 1;
      const e = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), spec.crown || 2.6)));
      return [u * W(z) * topX, S(z) + (C(z) - S(z)) * e, z];
    });
  gridParts(Z.map(top), [0, 0], () => 'paint', out);

  // Close the nose and tail.
  for (const z of [spec.rear, spec.front]) {
    const ring = [...side(z, -1), ...top(z).slice(1, -1), ...side(z, 1).reverse()];
    const mid = [0, (sill(z) + C(z)) / 2, z];
    const p = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      p.push(...mid, ...(z > 0 ? [...b, ...a] : [...a, ...b]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
    out.paint.push(g);
  }

  if (spec.cabin) {
    const c = spec.cabin;
    const roof = profile(c.roof);
    const belt = profile(c.belt);
    const topW = profile(c.top);
    const M = lite ? 20 : 34;
    const ROOF = lite ? 6 : 12;
    const cz = Array.from({ length: M + 1 }, (_, i) => c.from + ((c.to - c.from) * i) / M);
    const beltY = (z) => S(z) + (C(z) - S(z)) * 0.35 - 0.03;
    const edgeY = (z) => {
      const r = roof(z);
      return beltY(z) + (r - beltY(z)) * 0.9;
    };
    const SIDES = lite ? 5 : 8;
    for (const sgn of [-1, 1]) {
      gridParts(
        cz.map((z) =>
          Array.from({ length: SIDES }, (_, i) => {
            const t = i / (SIDES - 1);
            const x = belt(z) + (topW(z) - belt(z)) * Math.pow(t, 1.35);
            return [sgn * x, beltY(z) + (edgeY(z) - beltY(z)) * t, z];
          })
        ),
        [0, 0.8],
        (_, t, p) => (t < (lite ? 0.8 : 0.9) && c.glassSide(p[2]) ? 'glass' : 'paint'),
        out
      );
    }
    gridParts(
      cz.map((z) =>
        Array.from({ length: ROOF + 1 }, (_, i) => {
          const u = (i / ROOF) * 2 - 1;
          return [u * topW(z), edgeY(z) + (roof(z) - edgeY(z)) * (1 - Math.pow(Math.abs(u), 2.4)), z];
        })
      ),
      [0, 0],
      (_, t, p) => (c.glassTop(p[2]) && t > 0.07 && t < 0.93 ? 'glass' : 'paint'),
      out
    );
  }

  // Dark floor and wheel-arch liners, so nothing shows through the cut-outs.
  const inner = spec.inner;
  const floor = new THREE.BoxGeometry(inner * 2, 0.3, spec.front - spec.rear - 0.44).toNonIndexed();
  floor.translate(0, sill(0) + 0.17, (spec.front + spec.rear) / 2);
  out.dark.push(floor);
  for (const w of spec.wheels) {
    for (const sgn of [-1, 1]) {
      const ww = W(w.z) * 0.97 - inner;
      const g = new THREE.CylinderGeometry(w.arch, w.arch, ww, 16, 1, true, 0, Math.PI);
      g.rotateZ(Math.PI / 2);
      const p = g.attributes.position;
      // Keep only the upper half whichever way the cylinder came out.
      for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, -p.getY(i));
      g.translate(sgn * (inner + ww / 2), w.y, w.z);
      out.dark.push(g.toNonIndexed());
    }
  }
  return out;
}
