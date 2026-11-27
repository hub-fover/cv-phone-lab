// Browser port of photometricStereo() from soravux/pms, commit
// c85f431c71f1d1b485904f2b172d009723a527d8, by Yannick Hold-Geoffroy.
// Distributed under the MIT license in licenses/pms-MIT.txt.

const srgbToLinear = Float32Array.from({length: 256}, (_, byte) => {
  const value = byte / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
});

function pseudoInverse(lights) {
  let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;
  for (const [x, y, z] of lights) {
    a += x * x;
    b += x * y;
    c += x * z;
    d += y * y;
    e += y * z;
    f += z * z;
  }

  const xx = d * f - e * e;
  const xy = c * e - b * f;
  const xz = b * e - c * d;
  const yy = a * f - c * c;
  const yz = b * c - a * e;
  const zz = a * d - b * b;
  const determinant = a * xx + b * xy + c * xz;
  if (!(determinant > 1e-8 * (a + d + f) ** 3)) {
    throw new Error('当前光照方向不足以恢复三个法线分量。');
  }

  // For full-column-rank L, its pseudoinverse is (LᵀL)⁻¹ Lᵀ.
  return lights.map(([x, y, z]) => [
    (xx * x + xy * y + xz * z) / determinant,
    (xy * x + yy * y + yz * z) / determinant,
    (xz * x + yz * y + zz * z) / determinant,
  ]);
}

export function computeNormals(frames, lights, {linear = false, minLight = 0.025, mask = null} = {}) {
  const {width, height} = frames[0];
  const weights = pseudoInverse(lights);
  const normals = new Float32Array(3 * width * height);
  const valid = new Uint8Array(width * height);
  const toIntensity = linear ? byte => byte / 255 : byte => srgbToLinear[byte];
  let count = 0;
  for (let pixel = 0; pixel < valid.length; pixel += 1) {
    const offset = pixel * 4;
    if (mask && mask[offset + 3] < 128) continue;
    let nx = 0, ny = 0, nz = 0, brightest = 0;
    let clipped = false;
    for (let image = 0; image < frames.length; image += 1) {
      const data = frames[image].data;
      const [wx, wy, wz] = weights[image];
      const intensity = 0.2126 * toIntensity(data[offset])
        + 0.7152 * toIntensity(data[offset + 1]) + 0.0722 * toIntensity(data[offset + 2]);
      nx += wx * intensity;
      ny += wy * intensity;
      nz += wz * intensity;
      brightest = Math.max(brightest, intensity);
      clipped ||= intensity >= 0.99;
    }
    const albedo = Math.hypot(nx, ny, nz);
    if (clipped || brightest < minLight || albedo < 1e-8 || nz <= 0) continue;

    // Normalizing after the least-squares solve is equivalent to dividing I by
    // rho before that solve, as in the upstream implementation.
    const i = 3 * pixel;
    normals[i] = nx / albedo;
    normals[i + 1] = ny / albedo;
    normals[i + 2] = nz / albedo;
    valid[pixel] = 1;
    count += 1;
  }
  return {width, height, normals, valid, count};
}
