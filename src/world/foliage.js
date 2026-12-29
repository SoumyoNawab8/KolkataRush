// Unpacks the pictures of twigs, fronds and grasses (tools/blender/build_foliage.py) into textures.

import * as THREE from 'three';
import { size, cols, names, data } from './foliage.data.js';

/** Halves a picture. The cover is then lifted until as much of the leaf passes the cut as before, so crowns do not thin out with distance. */
function smaller(src, n, want) {
  const m = n >> 1;
  const out = new Uint8Array(m * m * 4);
  for (let y = 0; y < m; y++) {
    for (let x = 0; x < m; x++) {
      const o = (y * m + x) * 4;
      const i = (y * 2 * n + x * 2) * 4;
      for (let c = 0; c < 4; c++) out[o + c] = (src[i + c] + src[i + 4 + c] + src[i + n * 4 + c] + src[i + n * 4 + 4 + c] + 2) >> 2;
    }
  }
  let lo = 1;
  let hi = 6;
  for (let k = 0; k < 7; k++) {
    const mid = (lo + hi) / 2;
    let pass = 0;
    for (let i = 3; i < out.length; i += 4) if (out[i] * mid > 127) pass++;
    if (pass / (m * m) < want) lo = mid;
    else hi = mid;
  }
  for (let i = 3; i < out.length; i += 4) out[i] = Math.min(255, out[i] * lo);
  return out;
}

/** The only picture in the game that has to be decoded: resolves to { name: texture }. */
export async function loadFoliage(anisotropy = 4) {
  const img = new Image();
  img.src = data;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const out = {};
  names.forEach((name, i) => {
    const x = (i % cols) * size;
    const y = Math.floor(i / cols) * size;
    const rgb = g.getImageData(x, y, size, size).data;
    const cover = g.getImageData(cols * size + x, y, size, size).data;
    // Row 0 of a texture is its bottom edge.
    const px = new Uint8Array(size * size * 4);
    let solid = 0;
    for (let r = 0; r < size; r++) {
      for (let k = 0; k < size; k++) {
        const s = ((size - 1 - r) * size + k) * 4;
        const d = (r * size + k) * 4;
        px[d] = rgb[s];
        px[d + 1] = rgb[s + 1];
        px[d + 2] = rgb[s + 2];
        px[d + 3] = cover[s];
        if (cover[s] > 127) solid++;
      }
    }
    const t = new THREE.DataTexture(px, size, size);
    t.mipmaps = [{ data: px, width: size, height: size }];
    for (let n = size, from = px; n > 1; n >>= 1) {
      from = smaller(from, n, solid / (size * size));
      t.mipmaps.push({ data: from, width: n >> 1, height: n >> 1 });
    }
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = anisotropy;
    t.needsUpdate = true;
    out[name] = t;
  });
  return out;
}
