/*
 * Ray-plane intersection adapted from Douglas Lanman and Gabriel Taubin's
 * Build Your Own 3D Scanner course code, utilities/intersectLineWithPlane.m and
 * slScan.m. The browser computes depth in millimetres with the provided
 * calibration and rejects inconsistent column/row intersections.
 * Copyright (c) 2009 Douglas Lanman. MIT license in
 * assets/structured/LICENSE-dataset.txt.
 * https://github.com/Vincent-2017/mlStructuredLight/blob/master/utilities/intersectLineWithPlane.m
 */

function intersect(plane, origin, x, y, z) {
  const toPlane = plane[3] - (plane[0] * origin[0] + plane[1] * origin[1] + plane[2] * origin[2]);
  const projection = plane[0] * x + plane[1] * y + plane[2] * z;
  return toPlane / projection;
}

export function depthFromCalibration(keys, dataset, { origin, columns, rows, rays }) {
  const depth = new Float32Array(keys.length).fill(NaN);
  const points = new Float32Array(keys.length * 3).fill(NaN);
  const values = [];
  for (let i = 0; i < keys.length; i += 1) {
    if (keys[i] < 0) continue;
    const offset = i * 3;
    const x = rays[offset];
    const y = rays[offset + 1];
    const z = rays[offset + 2];
    const columnDistance = intersect(columns[Math.floor(keys[i] / dataset.height)], origin, x, y, z);
    const rowDistance = intersect(rows[keys[i] % dataset.height], origin, x, y, z);
    if (!Number.isFinite(columnDistance) || !Number.isFinite(rowDistance) || columnDistance <= 0 || rowDistance <= 0) continue;
    if (Math.abs(columnDistance - rowDistance) > 0.03 * Math.max(columnDistance, rowDistance)) continue;
    points[offset] = origin[0] + columnDistance * x;
    points[offset + 1] = origin[1] + columnDistance * y;
    points[offset + 2] = origin[2] + columnDistance * z;
    depth[i] = points[offset + 2];
    values.push(depth[i]);
  }
  values.sort((a, b) => a - b);
  return {
    depth,
    points,
    pointCount: values.length,
    near: values[Math.floor((values.length - 1) * 0.05)],
    far: values[Math.floor((values.length - 1) * 0.95)],
  };
}
