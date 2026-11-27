import { downloadCsv, loadPhoto, makePhotoInput } from './shared.js?v=3';
import { mountPointCloud } from './structured-cloud.js?v=3';
import { decodeGrayCode, grayCodeIntensity, grayCodeSequence } from './structured-graycode.js?v=3';
import { depthFromCalibration } from './structured-triangulation.js?v=3';

const course = {
  name: 'Brown University · Man',
  width: 1024,
  height: 768,
  rowOffset: 128,
  source: 'https://github.com/Vincent-2017/mlStructuredLight/tree/master/data/Gray/man/v1',
  sequence: Array.from({ length: 42 }, (_, index) => String(index < 40 ? index + 3 : index - 39).padStart(2, '0')),
};
const phone = { name: '手机自采', width: 8, height: 8 };
const phonePatterns = grayCodeSequence(phone.width, phone.height);
const asset = (filename) => new URL(`./assets/structured/${filename}`, import.meta.url);
const percent = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 });

function imageFrom(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('实拍帧加载失败，请重试。'));
    image.src = url;
  });
}

async function readCalibration() {
  try {
    const [metadata, rayData] = await Promise.all([
      fetch(asset('calibration.json')),
      fetch(asset('camera-rays.bin')),
    ]);
    if (!metadata.ok || !rayData.ok) return undefined;
    const model = await metadata.json();
    const bytes = new DataView(await rayData.arrayBuffer());
    if (bytes.byteLength !== model.width * model.height * 3 * 4) return undefined;
    const rays = new Float32Array(bytes.byteLength / 4);
    for (let i = 0; i < rays.length; i += 1) rays[i] = bytes.getFloat32(i * 4, true);
    return { ...model, rays };
  } catch {
    return undefined;
  }
}

function toGray(image, work, width, height) {
  work.width = width;
  work.height = height;
  const context = work.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0, width, height);
  const rgba = context.getImageData(0, 0, width, height).data;
  const result = new Uint8Array(width * height);
  for (let i = 0; i < result.length; i += 1) {
    const pixel = i * 4;
    result[i] = Math.round(0.299 * rgba[pixel] + 0.587 * rgba[pixel + 1] + 0.114 * rgba[pixel + 2]);
  }
  return result;
}

function paint(canvas, width, height, fill) {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  fill(image.data);
  context.putImageData(image, 0, 0);
}

function drawGray(canvas, gray, { width, height }) {
  paint(canvas, width, height, (data) => {
    for (let i = 0; i < gray.length; i += 1) {
      data.fill(gray[i], i * 4, i * 4 + 3);
      data[i * 4 + 3] = 255;
    }
  });
}

function drawPattern(canvas, pattern) {
  const tile = 64;
  canvas.width = tile * phone.width;
  canvas.height = tile * phone.height;
  const context = canvas.getContext('2d');
  for (let row = 0; row < phone.height; row += 1) {
    for (let col = 0; col < phone.width; col += 1) {
      context.fillStyle = grayCodeIntensity(pattern, col, row) ? '#fff' : '#000';
      context.fillRect(col * tile, row * tile, tile, tile);
    }
  }
}

function drawResult(canvas, result, view, dataset, { width, height }) {
  const invalid = [16, 32, 42, 255];
  const valid = [135, 236, 197, 255];
  paint(canvas, width, height, (data) => {
    for (let i = 0; i < result.keys.length; i += 1) {
      const key = result.keys[i];
      const depth = result.depth?.[i];
      if (key < 0 || (view === 'depth' && !Number.isFinite(depth))) {
        data.set(invalid, i * 4);
        continue;
      }
      if (view === 'mask') {
        data.set(valid, i * 4);
        continue;
      }
      let value = Math.floor(key / dataset.height) / (dataset.width - 1);
      if (view === 'row') value = (key % dataset.height) / (dataset.height - 1);
      if (view === 'depth') value = Math.max(0, Math.min(1, (depth - result.near) / Math.max(0.01, result.far - result.near)));
      data[i * 4] = 28 + 226 * value;
      data[i * 4 + 1] = 118 + 117 * Math.sin(Math.PI * value);
      data[i * 4 + 2] = 190 - 146 * value;
      data[i * 4 + 3] = 255;
    }
  });
}

function saveCanvas(canvas, filename) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }, 'image/png');
}

export function mountStructured(root) {
  root.innerHTML = `
    <article class="experiment-panel">
      <header class="panel-heading module-heading">
        <div>
          <h2>结构光三维重建</h2>
          <p>投影格雷码条纹，解码相机像素对应的投影行列。带标定的实拍样例支持三角测量。</p>
        </div>
        <div class="actions">
          <button class="button button-primary" type="button" data-example>载入实拍样例</button>
          <button class="button button-secondary" type="button" data-own>用手机采集</button>
        </div>
      </header>
      <div class="split">
        <div class="stack">
          <details class="experiment-guide" data-guide>
            <summary>手机拍摄步骤</summary>
            <ol>
              <li>用连接投影仪的电脑打开本页，选择「用手机采集」并展开投影图案。选哑光物体，适当调暗房间。</li>
              <li>固定手机、物体和投影仪。手机尽量锁定曝光与对焦，保持取景和焦距一致。</li>
              <li>电脑依次切换图案，手机按序拍摄 ${phonePatterns.length} 帧。在手机网页选中对应的帧，即可拍摄或从相册导入。</li>
            </ol>
            <p>自采结果显示相机到投影仪的像素对应。获取实际深度还需标定相机和投影仪。</p>
          </details>
          <div class="stack" data-capture hidden>
            <details class="experiment-guide">
              <summary>打开 8 × 8 投影图案</summary>
              <canvas data-pattern class="photo-stage" aria-label="当前格雷码投影图案"></canvas>
              <div class="actions">
                <button class="button button-secondary" type="button" data-full>全屏投影</button>
                <button class="button button-secondary" type="button" data-prev>上一帧</button>
                <button class="button button-secondary" type="button" data-next>下一帧</button>
              </div>
              <p>全屏时使用左右方向键切换帧，按 Esc 退出。</p>
            </details>
          </div>
          <label class="field">查看采集帧<select data-frame aria-label="采集帧"></select></label>
          <div class="actions" data-capture-inputs hidden></div>
          <div class="photo-stage">
            <canvas data-photo aria-label="当前拍摄帧" hidden></canvas>
            <p class="notice" data-placeholder>载入样例或导入照片后可查看采集帧。</p>
          </div>
          <p class="muted" data-credit hidden>实拍序列。<a href="${course.source}" target="_blank" rel="noopener noreferrer">Brown University 课程数据</a> · <a href="./assets/structured/LICENSE-dataset.txt" target="_blank" rel="noopener noreferrer">MIT 许可</a></p>
        </div>
        <div class="stack">
          <div class="field-row">
            <label class="field">全白与全黑阈值 <output data-black-out>40</output><input data-black type="range" min="0" max="100" value="40"></label>
            <label class="field">图案正反差阈值 <output data-white-out>5</output><input data-white type="range" min="1" max="50" value="5"></label>
          </div>
          <button class="button button-primary" type="button" data-run disabled>运行格雷码解码</button>
          <p class="notice" data-status role="status">可载入实拍序列，也可按图案顺序采集照片。</p>
          <label class="field">结果图<select data-view>
            <option value="column">投影列坐标</option>
            <option value="row">投影行坐标</option>
            <option value="mask">有效区域</option>
            <option value="depth" disabled>三角测量深度</option>
          </select></label>
          <div class="photo-stage" data-result-stage hidden><canvas data-result aria-label="结构光解码结果"></canvas></div>
          <p class="muted" data-readout hidden></p>
          <div class="actions">
            <button class="button button-secondary" type="button" data-save disabled>下载当前图</button>
            <button class="button button-secondary" type="button" data-report disabled>下载实验记录</button>
          </div>
          <div class="stack" data-cloud hidden></div>
          <p class="muted">格雷码移植自 <a href="https://github.com/opencv/opencv_contrib/blob/3.4.20/modules/structured_light/src/graycodepattern.cpp" target="_blank" rel="noopener noreferrer">OpenCV 3.4.20 GrayCodePattern</a>（BSD 3-Clause），三角测量移植自 <a href="https://github.com/Vincent-2017/mlStructuredLight/blob/master/utilities/intersectLineWithPlane.m" target="_blank" rel="noopener noreferrer">Brown University 课程代码</a>（MIT）。</p>
        </div>
      </div>
    </article>`;

  const el = (name) => root.querySelector(`[data-${name}]`);
  const work = document.createElement('canvas');
  const frame = el('frame');
  const photo = el('photo');
  const canvas = el('result');
  const status = el('status');
  const view = el('view');
  const depthOption = view.querySelector('[value="depth"]');
  const cloud = mountPointCloud(el('cloud'));
  let dataset = phone;
  let frames = [];
  let dimensions;
  let result;
  let calibration;
  let request = 0;
  let busy = false;

  function message(text, error = false) {
    status.textContent = text;
    status.dataset.kind = error ? 'error' : 'info';
  }

  function clearResult() {
    result = undefined;
    depthOption.disabled = true;
    if (view.value === 'depth') view.value = 'column';
    el('result-stage').hidden = true;
    el('readout').hidden = true;
    el('save').disabled = true;
    el('report').disabled = true;
    cloud.clear();
  }

  function drawSelected() {
    const index = Number(frame.value);
    photo.hidden = !frames[index];
    el('placeholder').hidden = !photo.hidden;
    if (frames[index]) drawGray(photo, frames[index], dimensions);
    if (dataset === phone) {
      drawPattern(el('pattern'), phonePatterns[index]);
      el('prev').disabled = index === 0;
      el('next').disabled = index === phonePatterns.length - 1;
    }
  }

  function updateFrameList(selected = 0) {
    frame.replaceChildren(...grayCodeSequence(dataset.width, dataset.height).map(({ name }, i) => (
      new Option(`${i + 1}. ${name}${frames[i] ? ' · 已载入' : ''}`, String(i))
    )));
    frame.value = String(selected);
    drawSelected();
  }

  function updateReady() {
    const loaded = frames.filter(Boolean).length;
    const total = frame.options.length;
    el('run').disabled = busy || loaded !== total;
    return { loaded, total };
  }

  function updateThresholds() {
    for (const key of ['black', 'white']) el(`${key}-out`).value = el(key).value;
  }

  function start(next) {
    request += 1;
    busy = false;
    dataset = next;
    frames = [];
    dimensions = undefined;
    calibration = undefined;
    clearResult();
    el('credit').hidden = next !== course;
    el('capture').hidden = next !== phone;
    el('capture-inputs').hidden = next !== phone;
    el('black').value = next === course ? '20' : '40';
    el('white').value = next === course ? '3' : '5';
    updateThresholds();
    updateFrameList(next === course ? course.sequence.length - 2 : 0);
    updateReady();
  }

  function showResult() {
    if (!result) return;
    drawResult(canvas, result, view.value, dataset, dimensions);
    el('result-stage').hidden = false;
    el('readout').hidden = false;
    const legend = {
      column: `蓝色到黄色对应投影列 0–${dataset.width - 1}。深色区域缺少有效编码。`,
      row: `蓝色到黄色对应投影行 0–${dataset.height - 1}。深色区域缺少有效编码。`,
      mask: '绿色为有效像素，深色为阴影、条纹对比不足或越界的像素。',
      depth: `蓝色较近（${result.near?.toFixed(0)} mm），黄色较远（${result.far?.toFixed(0)} mm）。色阶取深度的 5%–95% 分位数。`,
    };
    el('readout').textContent = legend[view.value];
  }

  function solve() {
    result = decodeGrayCode({
      frames,
      ...dimensions,
      projectorWidth: dataset.width,
      projectorHeight: dataset.height,
      rowOffset: dataset.rowOffset,
      blackThreshold: Number(el('black').value),
      whiteThreshold: Number(el('white').value),
    });
    if (calibration) {
      Object.assign(result, depthFromCalibration(result.keys, dataset, calibration));
      depthOption.disabled = !Number.isFinite(result.near);
    }
    if (result.pointCount) cloud.setPoints(result.points);
    else cloud.clear();
    if (view.value === 'depth' && depthOption.disabled) view.value = 'column';
    showResult();
    const coverage = percent.format(result.validCount / result.keys.length);
    const detail = calibration ? `通过行列一致性检查的点共 ${result.pointCount.toLocaleString()} 个。`
      : dataset === course ? '标定数据暂时无法载入，当前可查看投影坐标。' : '';
    message(`解码有效 ${coverage}（${result.validCount.toLocaleString()} / ${result.keys.length.toLocaleString()} 像素）。${detail}`);
    el('save').disabled = false;
    el('report').disabled = false;
  }

  el('example').addEventListener('click', async () => {
    start(course);
    const token = request;
    busy = true;
    updateReady();
    message('正在读取 Brown University 的实拍序列…');
    try {
      const readModel = readCalibration();
      const captured = [];
      for (let begin = 0; begin < course.sequence.length; begin += 6) {
        const batch = await Promise.all(course.sequence.slice(begin, begin + 6).map((id) => imageFrom(asset(`${id}.png`))));
        if (token !== request) return;
        for (const image of batch) {
          dimensions ??= { width: image.naturalWidth, height: image.naturalHeight };
          captured.push(toGray(image, work, dimensions.width, dimensions.height));
        }
      }
      const model = await readModel;
      if (token !== request) return;
      if (model?.width === dimensions.width && model.height === dimensions.height) calibration = model;
      frames = captured;
      updateFrameList(course.sequence.length - 2);
      solve();
      if (!depthOption.disabled) {
        view.value = 'depth';
        showResult();
      }
    } catch (error) {
      if (token === request) message(error.message, true);
    } finally {
      if (token === request) {
        busy = false;
        updateReady();
      }
    }
  });

  async function captureFrame(file) {
    const token = request;
    const index = Number(frame.value);
    let loaded;
    try {
      loaded = await loadPhoto(file);
      if (token !== request || dataset !== phone) return;
      const scale = Math.min(1, 480 / Math.max(loaded.width, loaded.height));
      const width = Math.max(1, Math.round(loaded.width * scale));
      const height = Math.max(1, Math.round(loaded.height * scale));
      if (dimensions && (width !== dimensions.width || height !== dimensions.height)) {
        throw new Error('这张照片的画幅与前面不同。请统一手机方向和相机设置后再重拍。');
      }
      dimensions = { width, height };
      frames[index] = toGray(loaded.image, work, width, height);
      clearResult();
      updateFrameList(Number(frame.value));
      const { loaded: count, total } = updateReady();
      message(`已采集 ${count} / ${total} 帧。${count === total ? '可运行解码。' : '请选择下一帧。'}`);
    } catch (error) {
      if (token === request) message(error.message, true);
    } finally {
      loaded?.dispose();
    }
  }

  function stepFrame(delta) {
    const next = Number(frame.value) + delta;
    if (dataset === phone && next >= 0 && next < phonePatterns.length) {
      frame.value = String(next);
      drawSelected();
    }
  }

  el('capture-inputs').append(
    makePhotoInput({ label: '拍摄当前帧', camera: true, primary: true, onFile: captureFrame }),
    makePhotoInput({ label: '从相册导入当前帧', onFile: captureFrame }),
  );
  el('own').addEventListener('click', () => {
    if (dataset !== phone || el('capture').hidden) {
      start(phone);
      message('请保持相机固定，逐帧拍摄或导入照片。');
    }
    el('guide').open = true;
  });
  el('full').addEventListener('click', () => {
    const pattern = el('pattern');
    if (pattern.requestFullscreen) pattern.requestFullscreen().catch(() => saveCanvas(pattern, 'gray-code-pattern.png'));
    else saveCanvas(pattern, 'gray-code-pattern.png');
  });
  el('prev').addEventListener('click', () => stepFrame(-1));
  el('next').addEventListener('click', () => stepFrame(1));
  el('pattern').addEventListener('click', () => {
    if (document.fullscreenElement === el('pattern')) stepFrame(1);
  });
  document.addEventListener('keydown', (event) => {
    if (document.fullscreenElement !== el('pattern')) return;
    if (event.key === 'ArrowRight') stepFrame(1);
    if (event.key === 'ArrowLeft') stepFrame(-1);
  });
  frame.addEventListener('change', drawSelected);
  for (const key of ['black', 'white']) {
    el(key).addEventListener('input', updateThresholds);
    el(key).addEventListener('change', () => {
      if (result) solve();
    });
  }
  view.addEventListener('change', showResult);
  el('run').addEventListener('click', solve);
  el('save').addEventListener('click', () => saveCanvas(canvas, `structured-light-${view.value}.png`));
  el('report').addEventListener('click', () => downloadCsv('structured-light-report.csv', [
    ['样本', '照片数', '投影尺寸', '全白全黑阈值', '正反差阈值', '有效像素', '总像素', '三维点数', '深度5%分位数（mm）', '深度95%分位数（mm）'],
    [dataset.name, frames.length, `${dataset.width} × ${dataset.height}`, el('black').value,
      el('white').value, result.validCount, result.keys.length, result.pointCount, result.near?.toFixed(2), result.far?.toFixed(2)],
  ]));
  updateFrameList();
}
