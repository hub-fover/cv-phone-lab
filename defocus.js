import { downloadCsv, loadExamplePhoto, loadPhoto, makePhotoInput } from './shared.js?v=3';
import { defocusExample } from './assets/defocus-example.js?v=3';
import { mountFocusBaseline } from './defocus-baseline.js?v=3';

const MIN_WIDTH_SEPARATION = 0.35;

function median(values) {
  const sorted = values.sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function crossing(profile, level, from, to, step) {
  for (let x = from; step * (to - x) >= 0; x += step) {
    const low = profile[x];
    const high = profile[x + 1];
    if (low <= level && high >= level && high > low) {
      return x + (level - low) / (high - low);
    }
  }
  return NaN;
}

export function measureEdgeWidth(rgba, width, height) {
  if (width < 12 || height < 5 || rgba.length !== width * height * 4) {
    throw new RangeError('框选范围太小。请重新选取边缘，并在两侧各保留一块平坦的黑色和白色区域。');
  }

  const profile = new Float32Array(width);
  const plateau = Math.max(3, Math.floor(width * 0.12));
  const widths = [];
  const testedRows = Math.min(height, 45);

  for (let row = 0; row < testedRows; row++) {
    const sourceY = Math.floor((row + 0.5) * height / testedRows);
    for (let x = 0; x < width; x++) {
      const i = (sourceY * width + x) * 4;
      profile[x] = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2];
    }

    let left = median(profile.slice(0, plateau));
    let right = median(profile.slice(-plateau));
    if (Math.abs(right - left) < 40) continue;
    if (right < left) {
      for (let x = 0; x < width; x++) profile[x] *= -1;
      left *= -1;
      right *= -1;
    }

    const contrast = right - left;
    const midLevel = left + 0.5 * contrast;
    const midpoint = Math.floor(width / 2) - 1;
    const innerLeft = plateau - 1;
    const innerRight = width - plateau - 1;
    const middleLeft = crossing(profile, midLevel, midpoint, innerLeft, -1);
    const middleRight = crossing(profile, midLevel, midpoint + 1, innerRight, 1);
    const middle = Math.abs(middleRight - midpoint) < Math.abs(middleLeft - midpoint) || !Number.isFinite(middleLeft)
      ? middleRight
      : middleLeft;
    if (!Number.isFinite(middle)) continue;

    const edge = Math.floor(middle);
    const lower = crossing(profile, left + 0.1 * contrast, edge, 0, -1);
    const upper = crossing(profile, left + 0.9 * contrast, edge, width - 2, 1);
    const span = upper - lower;
    if (span > 0 && span < 0.8 * width) widths.push(span);
  }

  if (widths.length < Math.ceil(testedRows * 0.6)) {
    throw new RangeError('选区中的黑白边缘不够清晰。请框住一条近似竖直的边缘，让两侧都留有余量。');
  }
  return { width: median(widths), validRows: widths.length, testedRows };
}

function orderedCalibration(calibration) {
  if (calibration.length < 3) throw new RangeError('请完成至少三张已知距离的标定照片。');
  const sorted = [...calibration].sort((a, b) => a.distance - b.distance);
  for (const { distance, width } of sorted) {
    if (!Number.isFinite(distance) || distance <= 0 || !Number.isFinite(width) || width <= 0) {
      throw new RangeError('请为每张标定照片输入正数距离，并框选黑白边缘。');
    }
  }
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].distance === sorted[i - 1].distance) {
      throw new RangeError('标定距离重复。请使用不同距离的照片。');
    }
    const separation = sorted[i].width - sorted[i - 1].width;
    if (separation <= -MIN_WIDTH_SEPARATION) {
      throw new RangeError('较远照片的边缘更清晰。请确认对焦未变化、所有目标都在焦平面后方，并检查距离与照片是否对应。');
    }
    if (separation < MIN_WIDTH_SEPARATION) {
      throw new RangeError('相邻标定照片的模糊差异太小。请加大标定距离间隔并补拍。');
    }
  }
  return sorted;
}

export function predictDistance(calibration, queryWidth) {
  const sorted = orderedCalibration(calibration);
  if (!Number.isFinite(queryWidth) || queryWidth <= 0) throw new RangeError('请框选待测照片的黑白边缘。');
  if (queryWidth < sorted[0].width || queryWidth > sorted.at(-1).width) {
    throw new RangeError('待测的模糊量超出标定范围。请补拍更近或更远的标定照片，并保持原对焦设置。');
  }
  const end = sorted.findIndex((sample) => sample.width >= queryWidth);
  if (end === 0) return sorted[0].distance;
  const before = sorted[end - 1];
  const after = sorted[end];
  const fraction = (queryWidth - before.width) / (after.width - before.width);
  return 1 / ((1 - fraction) / before.distance + fraction / after.distance);
}

function measureRegion(photo, region) {
  const canvas = document.createElement('canvas');
  canvas.width = region.width;
  canvas.height = Math.min(45, region.height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  for (let row = 0; row < canvas.height; row++) {
    const sourceY = region.y + Math.floor((row + 0.5) * region.height / canvas.height);
    context.drawImage(photo.image, region.x, sourceY, region.width, 1, 0, row, region.width, 1);
  }
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  return measureEdgeWidth(pixels, canvas.width, canvas.height);
}

function makePreview(photo, file) {
  const image = document.createElement('canvas');
  const ratio = Math.min(1, 900 / Math.max(photo.width, photo.height));
  image.width = Math.max(1, Math.round(photo.width * ratio));
  image.height = Math.max(1, Math.round(photo.height * ratio));
  image.getContext('2d').drawImage(photo.image, 0, 0, image.width, image.height);
  return { file, image, name: photo.name, width: photo.width, height: photo.height };
}

function drawCalibration(canvas, samples, estimate) {
  const context = canvas.getContext('2d');
  const width = 360;
  const height = 184;
  const left = 49;
  const right = width - 20;
  const top = 24;
  const bottom = height - 39;
  const minDistance = samples[0].distance;
  const maxDistance = samples.at(-1).distance;
  const maxWidth = 1.15 * samples.at(-1).width;
  const x = (distance) => left + (right - left) * (distance - minDistance) / (maxDistance - minDistance);
  const y = (edgeWidth) => bottom - (bottom - top) * edgeWidth / maxWidth;

  context.setTransform(2, 0, 0, 2, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#415e68';
  context.font = '11px system-ui, sans-serif';
  context.textAlign = 'left';
  context.fillText('过渡宽度（px）', 9, 14);
  context.textAlign = 'center';
  context.fillText('距离（cm）', (left + right) / 2, height - 6);

  for (let i = 0; i <= 3; i++) {
    const distance = minDistance + (maxDistance - minDistance) * i / 3;
    const edgeWidth = maxWidth * i / 3;
    context.strokeStyle = '#dce9ea';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(left, y(edgeWidth));
    context.lineTo(right, y(edgeWidth));
    context.moveTo(x(distance), top);
    context.lineTo(x(distance), bottom);
    context.stroke();
    context.textAlign = 'center';
    context.fillText(Number(distance.toPrecision(3)).toString(), x(distance), bottom + 16);
    context.textAlign = 'right';
    context.fillText(Number(edgeWidth.toPrecision(2)).toString(), left - 7, y(edgeWidth) + 4);
  }

  context.beginPath();
  context.moveTo(x(samples[0].distance), y(samples[0].width));
  for (let i = 1; i < samples.length; i++) {
    const before = samples[i - 1];
    const after = samples[i];
    for (let j = 1; j <= 16; j++) {
      const fraction = j / 16;
      const distance = 1 / ((1 - fraction) / before.distance + fraction / after.distance);
      const edgeWidth = before.width + fraction * (after.width - before.width);
      context.lineTo(x(distance), y(edgeWidth));
    }
  }
  context.lineWidth = 2;
  context.strokeStyle = '#176c60';
  context.stroke();

  function point(distance, edgeWidth, color, radius) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x(distance), y(edgeWidth), radius, 0, 2 * Math.PI);
    context.fill();
  }
  for (const sample of samples) point(sample.distance, sample.width, '#176c60', 4);
  if (estimate) point(estimate.distance, estimate.width, '#b95918', 5);
  canvas.setAttribute('aria-label', estimate ? '标定曲线，绿色为标定点，橙色为待测点' : '标定曲线，绿色为已知距离的标定点');
}

function newSample() {
  return { distance: '', photo: null, region: null, measurement: null, status: '', pending: false };
}

export function mountDefocus(root) {
  root.innerHTML = `
    <div class="experiment-panel stack">
      <header class="module-heading">
        <div>
          <h2>离焦测深</h2>
          <p>运行实拍焦栈观察清晰位置如何变化，或用手机拍摄并用边缘模糊量测距离。</p>
        </div>
        <div class="actions">
          <button type="button" class="button button-primary" data-action="focus-stack" aria-controls="focus-stack" aria-expanded="false">运行实拍焦栈</button>
          <button type="button" class="button button-secondary" data-action="own">用自己的手机做</button>
        </div>
      </header>
      <section class="stack focus-stack" id="focus-stack" aria-labelledby="focus-stack-heading" hidden></section>
      <details class="experiment-guide" data-capture-guide>
        <summary>手机拍摄步骤</summary>
        <ol>
          <li>把一块黑纸贴在白纸上，做出笔直的黑白边。用支架或书固定手机，在光线充足处打开原生相机的普通拍照模式，使用后置 1× 主摄。</li>
          <li>对近处参考物锁焦。iPhone 可长按画面直至显示「自动曝光/自动对焦锁定」。Android 可用相机的对焦锁定或专业模式的手动对焦，具体名称因机型而异。</li>
          <li>保持机位和焦点，把同一张边缘卡依次竖放在焦点后面。拍三张已知距离的标定照片和一张待测照片。可以先试 30、40、60 cm，待测卡放在标定范围内。先检查最近和最远的边缘是否有可见的清晰度差异。</li>
          <li>拍完回到网页，按记录的距离从相册导入原图。每张图点两个对角框住同一条黑白边，两侧都留出纯色区域。</li>
        </ol>
      </details>
      <p class="muted asset-credit" data-example-credit hidden>示例在 mDFF 的一帧手机实拍图上选取四处边缘，距离来自配准的深度数据。用自己的手机做实验时，同一条边缘在不同距离各拍一张。<a href="${defocusExample.source}">原始数据与拍摄说明</a> · <a href="${defocusExample.licenseUrl}">${defocusExample.license}</a></p>
      <div class="split">
        <div class="stack">
          <h3>标定照片</h3>
          <div class="actions">
            <button type="button" class="button button-secondary" data-action="demo">查看实拍示例</button>
            <button type="button" class="button button-secondary" data-action="reset">重置标定</button>
          </div>
          <div class="stack" data-calibration></div>
          <div class="actions"><button type="button" class="button button-secondary" data-action="add">添加标定照片</button></div>
          <h3>待测照片</h3>
          <div data-query></div>
        </div>
        <section class="stack result-panel" aria-label="离焦测深结果">
          <h3>测量结果</h3>
          <p class="notice" data-result role="status">先导入三张已知距离的照片和一张待测照片，或查看实拍示例。</p>
          <div data-chart hidden>
            <canvas width="720" height="368" style="display:block;width:100%;height:auto" role="img"></canvas>
            <p class="muted" data-legend>绿色圆点表示标定照片。</p>
          </div>
          <div class="actions">
            <button type="button" class="button button-primary" data-action="calculate">计算距离</button>
            <button type="button" class="button button-secondary" data-action="export" disabled>下载结果 CSV</button>
          </div>
        </section>
      </div>
    </div>`;

  const calibrationList = root.querySelector('[data-calibration]');
  const querySlot = root.querySelector('[data-query]');
  const resultText = root.querySelector('[data-result]');
  const chart = root.querySelector('[data-chart]');
  const legend = root.querySelector('[data-legend]');
  const resetButton = root.querySelector('[data-action="reset"]');
  const addButton = root.querySelector('[data-action="add"]');
  const exportButton = root.querySelector('[data-action="export"]');
  const captureGuide = root.querySelector('[data-capture-guide]');
  const demoButton = root.querySelector('[data-action="demo"]');
  const exampleCredit = root.querySelector('[data-example-credit]');
  const focusStack = root.querySelector('#focus-stack');
  const focusStackButton = root.querySelector('[data-action="focus-stack"]');
  mountFocusBaseline(focusStack, focusStackButton);
  let calibration = [newSample(), newSample(), newSample()];
  let query = newSample();
  let active = null;
  let estimate = null;
  let mode = '实拍';
  let exampleRequest = 0;

  function updateResult(showIncomplete = false) {
    chart.hidden = true;
    estimate = null;
    exportButton.disabled = true;
    const started = calibration.filter((sample) => sample.distance !== '' || sample.photo || sample.pending);
    if (started.length < 3 || started.some((sample) => !sample.measurement || !sample.distance || sample.pending)) {
      if (showIncomplete) resultText.textContent = '请填写至少三张标定照片的距离，并逐张框选黑白边缘。';
      else resultText.textContent = '完成标定照片的距离填写与框选后，即可计算待测距离。';
      return;
    }

    const rows = started.map((sample) => ({ ...sample.measurement, distance: Number(sample.distance) }));
    try {
      const sorted = orderedCalibration(rows);
      chart.hidden = false;
      if (!query.measurement || query.pending) {
        resultText.textContent = '标定完成。请导入待测照片，并框选黑白边缘。';
      } else {
        const distance = predictDistance(rows, query.measurement.width);
        const truth = Number(query.distance);
        const hasTruth = Number.isFinite(truth) && truth > 0;
        estimate = { distance, width: query.measurement.width, error: hasTruth ? Math.abs(distance - truth) : null };
        let errorText = hasTruth ? `，绝对误差 ${estimate.error.toFixed(2)} cm` : '';
        if (!hasTruth && query.distance !== '') errorText = '。尺量真值需填写正数';
        const prefix = mode === '公开实拍示例' ? '公开实拍示例 · ' : '';
        resultText.textContent = `${prefix}估计距离 ${distance.toFixed(2)} cm${errorText}。`;
        exportButton.disabled = false;
      }
      drawCalibration(chart.querySelector('canvas'), sorted, estimate);
      legend.textContent = estimate ? '绿色为标定照片，橙色为待测照片。' : '绿色圆点表示标定照片。';
    } catch (error) {
      if (!chart.hidden) {
        drawCalibration(chart.querySelector('canvas'), [...rows].sort((a, b) => a.distance - b.distance), null);
        legend.textContent = '绿色圆点表示标定照片。';
      }
      resultText.textContent = error.message;
    }
  }

  function renderEditor(sample, editor, refreshStatus) {
    editor.innerHTML = `
      <p class="muted" data-roi-help>点选边缘区域的第一个角。</p>
      <div class="photo-stage"><canvas tabindex="0" role="img" aria-label="照片框选区。用触屏点选，或用方向键移动光标并按回车。"></canvas></div>
      <div class="actions"><button type="button" class="button button-secondary">清除选区</button></div>`;
    const hint = editor.querySelector('[data-roi-help]');
    const canvas = editor.querySelector('canvas');
    const { photo } = sample;
    const ratio = Math.min(1, 900 / Math.max(photo.width, photo.height));
    canvas.width = Math.max(1, Math.round(photo.width * ratio));
    canvas.height = Math.max(1, Math.round(photo.height * ratio));
    canvas.style.cssText = 'display:block;width:100%;height:auto;cursor:crosshair;touch-action:manipulation';
    const context = canvas.getContext('2d');
    let first = null;
    let pointer = null;

    function paint() {
      context.drawImage(photo.image, 0, 0, canvas.width, canvas.height);
      context.save();
      context.scale(canvas.width / photo.width, canvas.height / photo.height);
      context.lineWidth = Math.max(1, photo.width / 165);
      context.strokeStyle = '#38dfad';
      context.fillStyle = 'rgb(56 223 173 / 17%)';
      if (sample.region) {
        const r = sample.region;
        context.fillRect(r.x, r.y, r.width, r.height);
        context.strokeRect(r.x, r.y, r.width, r.height);
      }
      for (const point of [first, pointer]) {
        if (!point) continue;
        const radius = context.lineWidth * 3;
        context.beginPath();
        context.moveTo(point.x - radius, point.y);
        context.lineTo(point.x + radius, point.y);
        context.moveTo(point.x, point.y - radius);
        context.lineTo(point.x, point.y + radius);
        context.stroke();
      }
      context.restore();
    }

    function pointAt(x, y) {
      return {
        x: Math.max(0, Math.min(photo.width - 1, Math.floor(x))),
        y: Math.max(0, Math.min(photo.height - 1, Math.floor(y))),
      };
    }

    async function pick(point) {
      if (sample.pending) return;
      pointer = null;
      if (!first) {
        first = point;
        hint.textContent = '点选相对的另一个角，让黑白边缘穿过选区。';
        paint();
        return;
      }
      const region = {
        x: Math.min(first.x, point.x),
        y: Math.min(first.y, point.y),
        width: Math.abs(first.x - point.x) + 1,
        height: Math.abs(first.y - point.y) + 1,
      };
      first = null;
      sample.measurement = null;
      sample.region = region;
      sample.status = '';
      const pending = { type: 'analysis', message: '正在测量边缘…' };
      sample.pending = pending;
      hint.textContent = pending.message;
      paint();
      refreshStatus();
      updateResult();
      try {
        // Files remain compressed between edits. Decode only while sampling original pixels.
        const original = photo.file ? await loadPhoto(photo.file) : photo;
        try {
          if (sample.pending !== pending) return;
          sample.measurement = measureRegion(original, region);
          hint.textContent = '选区已测量。再点两个角可重选。';
        } finally {
          original.dispose?.();
        }
      } catch (error) {
        if (sample.pending !== pending) return;
        sample.status = error.message;
        hint.textContent = '请重新点选两个角。';
      } finally {
        if (sample.pending === pending) {
          sample.pending = false;
          if (editor.isConnected) refreshStatus();
          else renderSamples();
          updateResult();
        }
      }
    }

    if (mode === '公开实拍示例') {
      hint.textContent = '绿色框标出用于计算的边缘区域。';
      canvas.removeAttribute('tabindex');
      canvas.setAttribute('aria-label', '实拍照片及预先标注的测量区域');
      canvas.style.cursor = 'default';
      editor.querySelector('button').hidden = true;
      paint();
      return;
    }

    canvas.addEventListener('click', (event) => {
      const rect = canvas.getBoundingClientRect();
      pick(pointAt((event.clientX - rect.left) * photo.width / rect.width, (event.clientY - rect.top) * photo.height / rect.height));
    });
    canvas.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        pick(pointer ?? pointAt(photo.width / 2, photo.height / 2));
        return;
      }
      const step = event.shiftKey ? 0.05 : 0.01;
      const directions = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (!directions[event.key]) return;
      event.preventDefault();
      const [dx, dy] = directions[event.key];
      const current = pointer ?? pointAt(photo.width / 2, photo.height / 2);
      pointer = pointAt(current.x + dx * photo.width, current.y + dy * photo.height);
      paint();
    });
    editor.querySelector('button').addEventListener('click', () => {
      first = null;
      pointer = null;
      if (sample.pending?.type === 'analysis') sample.pending = false;
      sample.region = null;
      sample.measurement = null;
      sample.status = '';
      hint.textContent = '点选边缘区域的第一个角。';
      paint();
      refreshStatus();
      updateResult();
    });
    if (sample.region) hint.textContent = '再点两个角可重选。';
    paint();
  }

  function renderSample(sample, index) {
    const isQuery = index === undefined;
    const distanceLabel = mode === '公开实拍示例'
      ? (isQuery ? '数据集待测深度（cm）' : `数据集标定深度 ${index + 1}（cm）`)
      : (isQuery ? '尺量真值（cm，可选）' : `标定距离 ${index + 1}（cm）`);
    const card = document.createElement('div');
    card.className = 'sample-card stack';
    card.innerHTML = `
      <div class="actions sample-inputs">
        <label class="field"><span>${distanceLabel}</span><input type="number" min="0.01" step="any" inputmode="decimal" placeholder="例如 30"></label>
        <div class="actions" data-file></div>
      </div>
      <p class="muted" style="overflow-wrap:anywhere" data-filename hidden></p>
      <p class="muted" data-measurement role="status"></p>
      <div class="stack" data-editor hidden></div>`;
    const distanceInput = card.querySelector('input');
    const fileActions = card.querySelector('[data-file]');
    const filename = card.querySelector('[data-filename]');
    const measurementText = card.querySelector('[data-measurement]');
    const editor = card.querySelector('[data-editor]');
    const selectButton = document.createElement('button');
    selectButton.className = 'button button-secondary';
    selectButton.type = 'button';
    selectButton.textContent = mode === '实拍' ? '框选边缘' : '查看边缘标注';
    selectButton.hidden = !sample.photo;

    function refreshStatus() {
      filename.hidden = !sample.photo;
      filename.textContent = sample.photo?.name ?? '';
      if (sample.pending) measurementText.textContent = sample.pending.message;
      else if (sample.status) measurementText.textContent = sample.status;
      else if (sample.measurement) {
        const result = sample.measurement;
        measurementText.textContent = `过渡宽度 ${result.width.toFixed(2)} px（${result.validRows}/${result.testedRows} 条有效扫描线）`;
      } else measurementText.textContent = sample.photo ? '请框选边缘。' : '尚未选图';
    }

    const fileInput = makePhotoInput({ onFile: async (file) => {
      const pending = { type: 'file', message: '正在读取照片…' };
      sample.pending = pending;
      sample.status = '';
      refreshStatus();
      updateResult();
      try {
        const original = await loadPhoto(file);
        try {
          if (sample.pending !== pending) return;
          sample.photo = makePreview(original, file);
        } finally {
          original.dispose();
        }
        sample.region = null;
        sample.measurement = null;
        sample.pending = false;
        active = sample;
      } catch (error) {
        if (sample.pending !== pending) return;
        sample.status = error.message;
        sample.pending = false;
      }
      renderSamples();
      updateResult();
    } });
    if (mode === '实拍') fileActions.append(fileInput);
    fileActions.append(selectButton);

    selectButton.addEventListener('click', () => {
      active = active === sample ? null : sample;
      renderSamples();
    });
    if (!isQuery && index >= 3) {
      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'button button-secondary';
      removeButton.textContent = '移除';
      removeButton.addEventListener('click', () => {
        sample.pending = false;
        calibration.splice(index, 1);
        if (active === sample) active = null;
        renderSamples();
        updateResult();
      });
      fileActions.append(removeButton);
    }
    distanceInput.value = sample.distance;
    distanceInput.readOnly = mode !== '实拍';
    distanceInput.addEventListener('input', () => {
      sample.distance = distanceInput.value;
      updateResult();
    });
    refreshStatus();
    if (active === sample && sample.photo) {
      selectButton.textContent = '收起照片';
      editor.hidden = false;
      renderEditor(sample, editor, refreshStatus);
    }
    return card;
  }

  function renderSamples() {
    calibrationList.replaceChildren(...calibration.map(renderSample));
    querySlot.replaceChildren(renderSample(query));
  }

  function replaceSession(nextCalibration, nextQuery, isExample = false) {
    for (const sample of [...calibration, query]) sample.pending = false;
    mode = isExample ? '公开实拍示例' : '实拍';
    resetButton.hidden = isExample;
    addButton.hidden = isExample;
    exampleCredit.hidden = !isExample;
    calibration = nextCalibration;
    query = nextQuery;
    active = isExample ? query : null;
    renderSamples();
    updateResult();
  }

  function reset() {
    exampleRequest += 1;
    demoButton.disabled = false;
    replaceSession([newSample(), newSample(), newSample()], newSample());
  }

  demoButton.addEventListener('click', async () => {
    const request = ++exampleRequest;
    demoButton.disabled = true;
    resultText.textContent = '正在读取实拍示例…';
    try {
      const photo = await loadExamplePhoto(defocusExample.url, defocusExample.name);
      try {
        if (request !== exampleRequest) return;
        const preview = makePreview(photo);
        const samples = defocusExample.samples.map(({ distance, region }, index) => ({
          ...newSample(), distance: String(distance), region,
          photo: { ...preview, name: `${photo.name} · 区域 ${index + 1}` },
          measurement: measureRegion(photo, region),
        }));
        replaceSession(samples.slice(0, -1), samples.at(-1), true);
      } finally {
        photo.dispose();
      }
    } catch (error) {
      if (request === exampleRequest) resultText.textContent = error.message;
    } finally {
      if (request === exampleRequest) demoButton.disabled = false;
    }
  });
  root.querySelector('[data-action="own"]').addEventListener('click', () => {
    focusStack.hidden = true;
    focusStackButton.setAttribute('aria-expanded', 'false');
    if (mode !== '实拍') reset();
    else if (demoButton.disabled) {
      exampleRequest += 1;
      demoButton.disabled = false;
      updateResult();
    }
    captureGuide.open = true;
    captureGuide.querySelector('summary').focus({ preventScroll: true });
    captureGuide.scrollIntoView({ block: 'nearest' });
  });
  resetButton.addEventListener('click', reset);
  addButton.addEventListener('click', () => {
    calibration.push(newSample());
    renderSamples();
    calibrationList.lastElementChild.querySelector('input').focus();
  });
  root.querySelector('[data-action="calculate"]').addEventListener('click', () => updateResult(true));
  exportButton.addEventListener('click', () => {
    if (!estimate) return;
    const makeRow = (sample, role, distance = '', error = '') => [
      mode, role, sample.photo.name, sample.distance, sample.measurement.width.toFixed(4),
      sample.measurement.validRows, distance, error,
    ];
    const rows = calibration.filter((sample) => sample.measurement).map((sample) => makeRow(sample, '标定'));
    downloadCsv('离焦测深.csv', [
      ['数据来源', '照片角色', '文件名', '参考距离（cm）', '过渡宽度（px）', '有效扫描线', '估计距离（cm）', '绝对误差（cm）'],
      ...rows,
      makeRow(query, '待测', estimate.distance.toFixed(4), estimate.error?.toFixed(4) ?? ''),
    ]);
  });
  renderSamples();
}
