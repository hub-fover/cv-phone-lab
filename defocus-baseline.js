import { defocusExample } from './assets/defocus-example.js?v=3';
import { loadExamplePhoto } from './shared.js?v=3';

const FRAME_URLS = [defocusExample.url, ...Array.from({ length: 9 }, (_, offset) => (
  new URL(`./assets/mdff-focus-stack/mdff-scene11-ft${offset + 1}.webp`, import.meta.url)
))];
const FRAME_COLORS = [
  [68, 119, 170], [204, 187, 68], [238, 102, 119], [40, 129, 195], [238, 119, 51],
  [102, 153, 17], [191, 118, 196], [65, 175, 172], [222, 141, 39], [102, 80, 156],
];
const UNKNOWN = 255;
const UNKNOWN_COLOR = [186, 194, 195];
const WINDOW_SIZE = 15;

// The two second differences follow focus-metrics' LAPM (MIT, Copyright (c) 2022 lanery).
// https://github.com/hoogenboom-group/focus-metrics/blob/f45f4cead63fd11667843d0ad821e657e3eb354b/fmetrics/focus_metrics.py#L206
// Use the original Nayar absolute-value form without clipping negative responses.
// A summed-area table computes a local mean in place of the upstream global mean.
export function modifiedLaplacian(rgba, width, height) {
  const gray = new Float32Array(width * height);
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  for (let pixel = 0; pixel < gray.length; pixel++) {
    const offset = pixel * 4;
    gray[pixel] = .2126 * rgba[offset] + .7152 * rgba[offset + 1] + .0722 * rgba[offset + 2];
  }
  for (let y = 0; y < height; y++) {
    const row = y * width;
    const above = Math.max(0, y - 1) * width;
    const below = Math.min(height - 1, y + 1) * width;
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      const twiceCenter = 2 * gray[row + x];
      const horizontal = twiceCenter - gray[row + Math.max(0, x - 1)] - gray[row + Math.min(width - 1, x + 1)];
      const vertical = twiceCenter - gray[above + x] - gray[below + x];
      rowSum += Math.abs(horizontal) + Math.abs(vertical);
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + rowSum;
    }
  }
  return sums;
}

export function selectSharpestFrames(scores, width, height, windowSize) {
  const indices = new Uint8Array(width * height);
  const radius = Math.floor(windowSize / 2);
  const stride = width + 1;
  let valid = 0;
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius);
    const bottom = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      const area = (right - left) * (bottom - top);
      let best = 0;
      let second = 0;
      let frame = UNKNOWN;
      for (let i = 0; i < scores.length; i++) {
        const sum = scores[i];
        const value = sum[bottom * stride + right] - sum[bottom * stride + left]
          - sum[top * stride + right] + sum[top * stride + left];
        if (value > best) {
          second = best;
          best = value;
          frame = i;
        } else if (value > second) {
          second = value;
        }
      }
      const confirmed = best >= 1.25 * area && best - second >= .02 * best;
      indices[y * width + x] = confirmed ? frame : UNKNOWN;
      if (confirmed) valid++;
    }
  }
  return { indices, coverage: valid / indices.length };
}

async function loadFocusStack() {
  const loaded = await Promise.allSettled(FRAME_URLS.map((url, index) => loadExamplePhoto(url, `第 ${index + 1} 帧`)));
  try {
    if (loaded.some((result) => result.status === 'rejected')) throw new Error('焦栈照片未能完整读取。请检查网络后重试。');
    const photos = loaded.map((result) => result.value);
    const { width, height } = photos[0];
    if (photos.some((photo) => photo.width !== width || photo.height !== height)) {
      throw new Error('焦栈照片的尺寸不同，无法比较同一位置。');
    }
    const scratch = document.createElement('canvas');
    scratch.width = width;
    scratch.height = height;
    const context = scratch.getContext('2d', { willReadFrequently: true });
    const frames = photos.map(({ image }) => {
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, width, height);
    });
    const scores = frames.map((frame) => modifiedLaplacian(frame.data, width, height));
    return { frames, width, height, ...selectSharpestFrames(scores, width, height, WINDOW_SIZE) };
  } finally {
    for (const result of loaded) {
      if (result.status === 'fulfilled') result.value.dispose();
    }
  }
}

function focusMap(context, result) {
  const image = context.createImageData(result.width, result.height);
  for (let i = 0; i < result.indices.length; i++) {
    const color = FRAME_COLORS[result.indices[i]] ?? UNKNOWN_COLOR;
    image.data[i * 4] = color[0];
    image.data[i * 4 + 1] = color[1];
    image.data[i * 4 + 2] = color[2];
    image.data[i * 4 + 3] = 255;
  }
  return image;
}

function markPoint(context, x, y) {
  context.beginPath();
  context.arc(x, y, 7, 0, 2 * Math.PI);
  context.lineWidth = 4;
  context.strokeStyle = '#192429';
  context.stroke();
  context.lineWidth = 2;
  context.strokeStyle = '#fff';
  context.stroke();
}

export function mountFocusBaseline(panel, runButton) {
  panel.innerHTML = `
    <div>
      <h3 id="focus-stack-heading">多焦点实拍示例</h3>
      <p class="muted">用清晰度最大的焦点帧给场景分层。这个 Depth from Focus（DFF）示例用多张不同对焦的照片。下方的手机离焦实验用固定焦点的单张照片测距离。</p>
    </div>
    <p class="notice" data-focus-status role="status"></p>
    <div class="stack" data-focus-output hidden>
      <div class="split">
        <figure>
          <figcaption>同一场景的实拍照片</figcaption>
          <canvas data-focus-frame role="img"></canvas>
          <label class="focus-frame-control"><span data-focus-frame-label></span>
            <input data-focus-slider type="range" min="1" max="10" step="1" value="1" aria-label="实拍照片帧编号">
          </label>
        </figure>
        <figure>
          <figcaption>焦点分层图</figcaption>
          <canvas data-focus-map tabindex="0" role="img" aria-label="焦点分层图。点按或用方向键查看指定位置最清晰的照片。"></canvas>
          <p class="notice" data-focus-pick role="status"></p>
          <p class="muted">点按分层图定位最清晰的帧。不同颜色对应原始帧编号，编号没有按距离排列。灰色表示得分较低或相近。</p>
        </figure>
      </div>
      <div class="actions">
        <a class="button button-secondary" data-focus-save download="焦点分层图.png">下载分层图 PNG</a>
      </div>
    </div>
    <p class="muted">焦栈来自 <a href="${defocusExample.source}">mDFF 手机实拍数据集</a>（<a href="${defocusExample.licenseUrl}">CC BY 4.0</a>）。清晰度采用 15 × 15 像素的 LAPM 局部均值。<a href="https://doi.org/10.1016/j.patcog.2012.11.011">方法论文</a> · <a href="https://github.com/hoogenboom-group/focus-metrics/blob/f45f4cead63fd11667843d0ad821e657e3eb354b/fmetrics/focus_metrics.py#L206">LAPM 参考源码</a> · <a href="./assets/focus-metrics-MIT.txt">MIT 许可证</a></p>`;

  const status = panel.querySelector('[data-focus-status]');
  const output = panel.querySelector('[data-focus-output]');
  const photo = panel.querySelector('[data-focus-frame]');
  const map = panel.querySelector('[data-focus-map]');
  const pick = panel.querySelector('[data-focus-pick]');
  const slider = panel.querySelector('[data-focus-slider]');
  const frameLabel = panel.querySelector('[data-focus-frame-label]');
  const photoContext = photo.getContext('2d');
  const mapContext = map.getContext('2d');
  let result;
  let mapPixels;
  let selection;

  function paint() {
    const frameIndex = Number(slider.value) - 1;
    photoContext.putImageData(result.frames[frameIndex], 0, 0);
    mapContext.putImageData(mapPixels, 0, 0);
    if (selection) {
      markPoint(photoContext, selection.x, selection.y);
      markPoint(mapContext, selection.x, selection.y);
    }
    const label = `第 ${frameIndex + 1} 帧，共 ${result.frames.length} 帧`;
    photo.setAttribute('aria-label', `手机实拍，${label}`);
    slider.setAttribute('aria-valuetext', label);
    frameLabel.textContent = label;
  }

  function select(x, y) {
    selection = {
      x: Math.max(0, Math.min(result.width - 1, Math.floor(x))),
      y: Math.max(0, Math.min(result.height - 1, Math.floor(y))),
    };
    const index = result.indices[selection.y * result.width + selection.x];
    if (index !== UNKNOWN) slider.value = index + 1;
    pick.textContent = index === UNKNOWN ? '这个位置没有明显的清晰度峰值。' : `此处在第 ${index + 1} 帧最清晰。`;
    paint();
  }

  slider.addEventListener('input', () => {
    if (!result) return;
    selection = null;
    pick.textContent = '';
    paint();
  });
  map.addEventListener('click', (event) => {
    const bounds = map.getBoundingClientRect();
    select((event.clientX - bounds.left) * result.width / bounds.width, (event.clientY - bounds.top) * result.height / bounds.height);
  });
  map.addEventListener('keydown', (event) => {
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!Object.hasOwn(arrows, event.key)) return;
    const [dx, dy] = arrows[event.key];
    const point = selection ?? { x: result.width / 2, y: result.height / 2 };
    event.preventDefault();
    select(point.x + dx * Math.ceil(result.width / 30), point.y + dy * Math.ceil(result.height / 30));
  });

  runButton.addEventListener('click', async () => {
    panel.hidden = false;
    runButton.setAttribute('aria-expanded', 'true');
    panel.scrollIntoView({ block: 'nearest' });
    if (result) return;
    runButton.disabled = true;
    status.dataset.kind = '';
    status.textContent = '正在读取十张手机实拍照片并计算清晰度…';
    try {
      const reconstructed = await loadFocusStack();
      photo.width = map.width = reconstructed.width;
      photo.height = map.height = reconstructed.height;
      mapPixels = focusMap(mapContext, reconstructed);
      result = reconstructed;
      paint();
      panel.querySelector('[data-focus-save]').href = map.toDataURL('image/png');
      output.hidden = false;
      status.textContent = `已完成分层，有效区域约 ${Math.round(result.coverage * 100)}%。试着点按图中的木板和背景。`;
    } catch (error) {
      result = null;
      status.dataset.kind = 'error';
      status.textContent = error.message;
    } finally {
      runButton.disabled = false;
    }
  });
}
