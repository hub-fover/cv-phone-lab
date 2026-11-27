const VIEW_WIDTH = 620;
const VIEW_HEIGHT = 420;
const INITIAL_YAW = 18;
const INITIAL_PITCH = -8;
const RADIANS = Math.PI / 180;

function getBounds(points) {
  const minimum = [Infinity, Infinity, Infinity];
  const maximum = [-Infinity, -Infinity, -Infinity];
  let count = 0;
  for (let i = 0; i < points.length; i += 3) {
    if (!Number.isFinite(points[i] + points[i + 1] + points[i + 2])) continue;
    for (let axis = 0; axis < 3; axis += 1) {
      const value = points[i + axis];
      minimum[axis] = Math.min(minimum[axis], value);
      maximum[axis] = Math.max(maximum[axis], value);
    }
    count += 1;
  }
  const center = minimum.map((value, axis) => (value + maximum[axis]) / 2);
  const dimensions = minimum.map((value, axis) => maximum[axis] - value);
  return {count, center, minimum, dimensions};
}

function savePly(points, count) {
  const rows = [
    'ply', 'format ascii 1.0', 'comment camera coordinates in millimeters',
    `element vertex ${count}`, 'property float x', 'property float y',
    'property float z', 'end_header',
  ];
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i];
    const y = points[i + 1];
    const z = points[i + 2];
    if (Number.isFinite(x + y + z)) rows.push(`${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`);
  }
  const url = URL.createObjectURL(new Blob([rows.join('\n'), '\n'], {type: 'application/octet-stream'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'structured-light-point-cloud.ply';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function mountPointCloud(container) {
  container.innerHTML = `
    <h3>重建点云</h3>
    <canvas class="structured-cloud" width="${VIEW_WIDTH}" height="${VIEW_HEIGHT}" role="img" aria-label="可旋转的三维重建点云"></canvas>
    <label class="field">水平旋转（也可拖动点云）
      <input data-cloud-yaw type="range" min="-180" max="180" value="${INITIAL_YAW}">
    </label>
    <div class="actions">
      <button class="button button-secondary" type="button" data-cloud-reset>恢复视角</button>
      <button class="button button-secondary" type="button" data-cloud-save>下载点云 PLY</button>
    </div>`;
  const canvas = container.querySelector('canvas');
  const control = container.querySelector('[data-cloud-yaw]');
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(VIEW_WIDTH, VIEW_HEIGHT);
  const depths = new Float32Array(VIEW_WIDTH * VIEW_HEIGHT);
  let points = null;
  let bounds = null;
  let yaw = INITIAL_YAW;
  let pitch = INITIAL_PITCH;
  let pointer = null;
  let pending = 0;

  function draw() {
    pending = 0;
    if (!points) return;
    const [cx, cy, cz] = bounds.center;
    const step = 3 * Math.max(1, Math.ceil(bounds.count / 28000));
    const scale = 0.86 * VIEW_HEIGHT / Math.max(1, Math.hypot(...bounds.dimensions));
    const cosYaw = Math.cos(yaw * RADIANS);
    const sinYaw = Math.sin(yaw * RADIANS);
    const cosPitch = Math.cos(pitch * RADIANS);
    const sinPitch = Math.sin(pitch * RADIANS);
    const data = pixels.data;
    data.fill(0);
    depths.fill(Infinity);
    for (let i = 0; i < points.length; i += step) {
      const x = points[i] - cx;
      const y = points[i + 1] - cy;
      const z = points[i + 2] - cz;
      if (!Number.isFinite(x + y + z)) continue;
      const turnedX = x * cosYaw + z * sinYaw;
      const turnedZ = z * cosYaw - x * sinYaw;
      const turnedY = y * cosPitch - turnedZ * sinPitch;
      const depth = turnedZ * cosPitch + y * sinPitch;
      const sx = Math.round(VIEW_WIDTH / 2 + turnedX * scale);
      const sy = Math.round(VIEW_HEIGHT / 2 + turnedY * scale);
      if (sx < 1 || sy < 1 || sx >= VIEW_WIDTH - 1 || sy >= VIEW_HEIGHT - 1) continue;
      const shade = 1 - (points[i + 2] - bounds.minimum[2]) / Math.max(1, bounds.dimensions[2]);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const pixel = (sy + dy) * VIEW_WIDTH + sx + dx;
          if (depth >= depths[pixel]) continue;
          depths[pixel] = depth;
          const pos = 4 * pixel;
          data[pos] = 43 + 131 * shade;
          data[pos + 1] = 127 + 112 * shade;
          data[pos + 2] = 193 + 42 * shade;
          data[pos + 3] = 255;
        }
      }
    }
    context.putImageData(pixels, 0, 0);
  }

  function scheduleDraw() {
    if (!pending) pending = requestAnimationFrame(draw);
  }

  function resetAngle() {
    yaw = INITIAL_YAW;
    pitch = INITIAL_PITCH;
    control.value = yaw;
    scheduleDraw();
  }

  canvas.addEventListener('pointerdown', event => {
    if (pointer || (event.pointerType === 'mouse' && event.button !== 0)) return;
    pointer = {id: event.pointerId, x: event.clientX, y: event.clientY};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (pointer?.id !== event.pointerId) return;
    yaw = (yaw + 0.7 * (event.clientX - pointer.x) + 540) % 360 - 180;
    pitch = Math.max(-80, Math.min(80, pitch + 0.7 * (event.clientY - pointer.y)));
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    control.value = Math.round(yaw);
    scheduleDraw();
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });
  control.addEventListener('input', () => {
    yaw = Number(control.value);
    scheduleDraw();
  });
  container.querySelector('[data-cloud-reset]').addEventListener('click', resetAngle);
  container.querySelector('[data-cloud-save]').addEventListener('click', () => {
    if (points) savePly(points, bounds.count);
  });

  return {
    setPoints(next) {
      bounds = getBounds(next);
      if (!bounds.count) {
        this.clear();
        return;
      }
      points = next;
      container.hidden = false;
      resetAngle();
    },
    clear() {
      points = bounds = null;
      container.hidden = true;
    },
  };
}
