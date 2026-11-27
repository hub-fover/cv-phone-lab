import { downloadCsv, loadPhoto, makePhotoInput } from './shared.js';

const pointLabels = ['参照杆底点', '参照杆影尖', '待测杆底点', '待测杆影尖'];
const demoPoints = [
  { x: 183, y: 184 },
  { x: 383, y: 264 },
  { x: 388, y: 368 },
  { x: 728, y: 504 },
];
const referenceColor = '#ffbd72';
const targetColor = '#7ef3cb';
const maximumAngle = 20;
const formatter = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });

const formatNumber = (number) => formatter.format(number);
const validPositive = (number) => Number.isFinite(number) && number > 0;

function rejection(reason, message) {
  return { ok: false, reason, message };
}

export function measureShadowHeight({ points, referenceHeight, imageWidth, imageHeight }) {
  if (!validPositive(referenceHeight)) {
    return rejection('height', '请输入大于零的参照杆高度。');
  }
  if (!Array.isArray(points) || points.length !== 4) {
    return rejection('points', '请标记两根杆的底点和影尖。');
  }
  if (!validPositive(imageWidth) || !validPositive(imageHeight) || points.some((point) =>
    !point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
    point.x < 0 || point.x >= imageWidth || point.y < 0 || point.y >= imageHeight
  )) {
    return rejection('bounds', '有选点超出照片范围，请重选。');
  }
  if (points.some((point, index) => points.slice(0, index).some((other) =>
    point.x === other.x && point.y === other.y
  ))) {
    return rejection('duplicate', '有两个选点重合，请重选。');
  }

  const [referenceBase, referenceTip, targetBase, targetTip] = points;
  const referenceX = referenceTip.x - referenceBase.x;
  const referenceY = referenceTip.y - referenceBase.y;
  const targetX = targetTip.x - targetBase.x;
  const targetY = targetTip.y - targetBase.y;
  const referenceLength = Math.hypot(referenceX, referenceY);
  const targetLength = Math.hypot(targetX, targetY);
  const minimumLength = Math.max(4, Math.min(imageWidth, imageHeight) * 0.015);
  if (Math.min(referenceLength, targetLength) < minimumLength) {
    return rejection('short', '至少一条影线过短。确认选了真实影尖，或换一张影子更清楚的照片。');
  }

  const dot = (referenceX * targetX + referenceY * targetY) / (referenceLength * targetLength);
  const angle = Math.acos(Math.min(1, Math.max(-1, dot))) * 180 / Math.PI;
  if (angle > maximumAngle) {
    return rejection('direction', '两条影线方向差异过大。请检查底点和影尖的顺序，尽量垂直俯拍。');
  }

  const ratio = targetLength / referenceLength;
  const height = referenceHeight * ratio;
  if (!Number.isFinite(height)) return rejection('height', '请输入合理的参照杆高度。');
  return { ok: true, height, referenceLength, targetLength, angle, ratio };
}

function makeExample() {
  const image = document.createElement('canvas');
  image.width = 950;
  image.height = 590;
  const ctx = image.getContext('2d');
  const ground = ctx.createLinearGradient(0, 0, image.width, image.height);
  ground.addColorStop(0, '#e5e2ce');
  ground.addColorStop(1, '#bcbba5');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, image.width, image.height);

  ctx.lineWidth = 1;
  ctx.strokeStyle = '#9c9d8a';
  ctx.beginPath();
  for (let x = 50; x < image.width; x += 170) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, image.height);
  }
  for (let y = 68; y < image.height; y += 145) {
    ctx.moveTo(0, y);
    ctx.lineTo(image.width, y);
  }
  ctx.stroke();

  for (const offset of [0, 2]) {
    const [base, tip] = demoPoints.slice(offset, offset + 2);
    const length = Math.hypot(tip.x - base.x, tip.y - base.y);
    const offsetX = -(tip.y - base.y) / length * 8;
    const offsetY = (tip.x - base.x) / length * 8;
    ctx.fillStyle = 'rgba(34, 46, 47, 0.56)';
    ctx.beginPath();
    ctx.moveTo(base.x + offsetX, base.y + offsetY);
    ctx.lineTo(tip.x + offsetX, tip.y + offsetY);
    ctx.lineTo(tip.x - offsetX, tip.y - offsetY);
    ctx.lineTo(base.x - offsetX, base.y - offsetY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = offset === 0 ? '#a74f22' : '#176559';
    ctx.beginPath();
    ctx.arc(base.x, base.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fff9e5';
    ctx.stroke();
  }

  return { image, width: image.width, height: image.height, name: '合成样例', dispose() {} };
}

export function mountShadow(root) {
  root.innerHTML = `
    <article class="experiment-panel">
      <header class="panel-heading">
        <h2>投影阴影测高</h2>
        <p class="muted">在同一张照片上量出两条影长，用参照杆的已知高度估算待测杆高度。</p>
      </header>
      <div class="split">
        <div class="stack shadow-controls">
          <details>
            <summary>怎么拍</summary>
            <p>在阳光下把两根细杆竖在同一平地上，靠近放置并保持影子分开。手机尽量垂直俯拍，把杆与地面的接触点和完整影子都拍进去。用尺量参照杆的高度。</p>
          </details>
          <div class="actions" data-photo-actions>
            <button type="button" class="button button-primary" data-action="example">载入合成样例</button>
          </div>
          <div class="field-row">
            <label class="field">参照杆高度（cm）<input data-value="reference" type="number" min="0" step="any" inputmode="decimal" placeholder="例如 10"></label>
            <label class="field">待测尺量值（cm，可选）<input data-value="truth" type="number" min="0" step="any" inputmode="decimal"></label>
          </div>
          <ol class="shadow-steps" aria-label="选点顺序">
            ${pointLabels.map((label, index) => `<li>${index + 1}. ${label}</li>`).join('')}
          </ol>
          <p class="notice" data-status role="status">载入样例，或导入一张照片开始标记。</p>
        </div>
        <div class="stack shadow-workspace">
          <div class="shadow-toolbar" data-photo-toolbar hidden>
            <p class="muted" data-image-name></p>
            <div class="actions">
              <button type="button" class="button button-secondary" data-action="zoom-out" aria-label="缩小照片">−</button>
              <output class="shadow-zoom" data-zoom>1×</output>
              <button type="button" class="button button-secondary" data-action="zoom-in" aria-label="放大照片">＋</button>
              <button type="button" class="button button-secondary" data-action="undo">撤销一点</button>
              <button type="button" class="button button-secondary" data-action="reset">重选</button>
            </div>
          </div>
          <div class="photo-stage shadow-viewport" data-photo-viewport>
            <p class="muted shadow-empty" data-empty>照片和选点会显示在这里。</p>
            <canvas class="shadow-canvas" data-photo-canvas tabindex="0" hidden aria-label="测高照片，触摸选点或用方向键移动十字准星，按回车选点"></canvas>
          </div>
          <section class="shadow-result" data-result hidden aria-label="测高结果" aria-live="polite">
            <div>
              <span class="muted">待测杆估计高度</span>
              <div class="shadow-metric"><output data-output="height"></output> <small>cm</small></div>
            </div>
            <div class="stack">
              <p class="shadow-formula" data-output="formula"></p>
              <p class="muted" data-output="error" hidden></p>
              <div class="actions"><button type="button" class="button button-secondary" data-action="export">下载结果 CSV</button></div>
            </div>
          </section>
        </div>
      </div>
    </article>`;

  const find = (selector) => root.querySelector(selector);
  const action = (name) => find(`[data-action="${name}"]`);
  const reference = find('[data-value="reference"]');
  const truth = find('[data-value="truth"]');
  const status = find('[data-status]');
  const viewport = find('[data-photo-viewport]');
  const canvas = find('[data-photo-canvas]');
  const toolbar = find('[data-photo-toolbar]');
  const resultPanel = find('[data-result]');
  const steps = Array.from(root.querySelectorAll('.shadow-steps li'));
  const ctx = canvas.getContext('2d');
  let source = null;
  let points = [];
  let zoom = 1;
  let type = '';
  let generation = 0;
  let cursor = null;
  let result = null;

  viewport.style.overflow = 'auto';
  viewport.style.maxHeight = 'min(500px, 62vh)';
  canvas.style.maxWidth = 'none';
  canvas.style.height = 'auto';
  canvas.style.marginInline = 'auto';
  canvas.style.touchAction = 'pan-x pan-y';
  canvas.style.cursor = 'crosshair';

  function post(message, kind = 'info') {
    status.textContent = message;
    status.dataset.kind = kind;
  }

  function draw() {
    if (!source || !ctx) return;
    const renderWidth = canvas.getBoundingClientRect().width || canvas.width;
    const scale = source.width / renderWidth;
    ctx.setTransform(canvas.width / source.width, 0, 0, canvas.height / source.height, 0, 0);
    ctx.clearRect(0, 0, source.width, source.height);
    ctx.drawImage(source.image, 0, 0, source.width, source.height);

    for (const offset of [0, 2]) {
      const start = points[offset];
      const end = points[offset + 1];
      if (!start || !end) continue;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.lineWidth = 5 * scale;
      ctx.strokeStyle = '#17252d';
      ctx.stroke();
      ctx.lineWidth = 3 * scale;
      ctx.strokeStyle = offset === 0 ? referenceColor : targetColor;
      ctx.stroke();
    }

    for (const [index, point] of points.entries()) {
      const radius = 11 * scale;
      const labelX = Math.max(radius, Math.min(source.width - radius, point.x));
      const labelY = Math.max(radius, Math.min(source.height - radius, point.y - 19 * scale));
      const color = index < 2 ? referenceColor : targetColor;
      ctx.beginPath();
      ctx.arc(point.x, point.y, 3 * scale, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#17252d';
      ctx.lineWidth = scale;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(labelX, labelY, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#17252d';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5 * scale;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = `bold ${13 * scale}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(index + 1), labelX, labelY);
    }

    if (cursor) {
      const extent = 8 * scale;
      ctx.beginPath();
      ctx.moveTo(cursor.x - extent, cursor.y);
      ctx.lineTo(cursor.x + extent, cursor.y);
      ctx.moveTo(cursor.x, cursor.y - extent);
      ctx.lineTo(cursor.x, cursor.y + extent);
      ctx.strokeStyle = '#17252d';
      ctx.lineWidth = 4 * scale;
      ctx.stroke();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 * scale;
      ctx.stroke();
    }
  }

  function layoutPhoto() {
    if (!source || viewport.clientWidth === 0) return;
    const maximumHeight = Math.min(500, window.innerHeight * 0.62);
    const fitWidth = Math.min(viewport.clientWidth, maximumHeight * source.width / source.height);
    canvas.style.width = `${Math.max(1, Math.floor(fitWidth * zoom))}px`;
    draw();
  }

  function update() {
    const referenceHeight = reference.valueAsNumber;
    const groundTruth = truth.valueAsNumber;
    const hasTruth = truth.value !== '' || truth.validity.badInput;
    const validTruth = validPositive(groundTruth);
    reference.setAttribute('aria-invalid', String((reference.value !== '' || reference.validity.badInput) && !validPositive(referenceHeight)));
    truth.setAttribute('aria-invalid', String(hasTruth && !validTruth));

    for (const [index, step] of steps.entries()) {
      step.dataset.complete = String(index < points.length);
      if (source && index === points.length) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    }
    action('undo').disabled = points.length === 0;
    action('reset').disabled = points.length === 0;
    action('zoom-in').disabled = zoom >= 3;
    action('zoom-out').disabled = zoom <= 1;
    find('[data-zoom]').textContent = `${zoom}×`;

    result = null;
    resultPanel.hidden = true;
    if (!source) return;
    if (points.length < 4) {
      post(`请点选${pointLabels[points.length]}。`);
      return;
    }
    const measurement = measureShadowHeight({
      points, referenceHeight, imageWidth: source.width, imageHeight: source.height,
    });
    if (!measurement.ok) {
      post(measurement.message, 'error');
      return;
    }

    result = measurement;
    if (hasTruth && !validTruth) post('尺量高度应大于零，或留空。', 'error');
    else if (measurement.angle > 10) post('两条影线有可见夹角。尽量垂直俯拍，核对选点。', 'warning');
    else post('测量完成。可撤销上一个点或重新标记。', 'success');

    find('[data-output="height"]').textContent = formatNumber(measurement.height);
    find('[data-output="formula"]').textContent =
      `${formatNumber(referenceHeight)} cm × ${formatNumber(measurement.targetLength)} px ÷ ${formatNumber(measurement.referenceLength)} px`;
    const error = find('[data-output="error"]');
    error.hidden = !validTruth;
    if (validTruth) {
      error.textContent = `尺量 ${formatNumber(groundTruth)} cm · 绝对误差 ${formatNumber(Math.abs(measurement.height - groundTruth))} cm`;
    }
    resultPanel.hidden = false;
  }

  function setSource(next, nextType) {
    source?.dispose();
    if (type === 'example' && nextType === 'photo') {
      reference.value = '';
      truth.value = '';
    }
    source = next;
    type = nextType;
    points = [];
    cursor = null;
    zoom = 1;
    const scale = Math.min(1, 1600 / Math.max(source.width, source.height));
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    toolbar.hidden = false;
    canvas.hidden = false;
    canvas.style.display = 'block';
    viewport.scrollTo(0, 0);
    find('[data-empty]').hidden = true;
    find('[data-image-name]').textContent = source.name;
    layoutPhoto();
  }

  async function openPhoto(file) {
    const request = ++generation;
    post('正在读取照片。');
    try {
      const next = await loadPhoto(file);
      if (request !== generation) {
        next.dispose();
        return;
      }
      setSource(next, 'photo');
      update();
    } catch (error) {
      if (request === generation) post(error.message, 'error');
    }
  }

  function addPoint(point) {
    if (!source || points.length >= 4) return;
    if (points.some((previous) => Math.hypot(point.x - previous.x, point.y - previous.y) < 1)) {
      post(`这个位置已经选过，请重新点选${pointLabels[points.length]}。`, 'error');
      return;
    }
    points.push(point);
    draw();
    update();
  }

  function setZoom(level) {
    const bounds = viewport.getBoundingClientRect();
    const previous = canvas.getBoundingClientRect();
    const centerX = bounds.left + viewport.clientLeft + viewport.clientWidth / 2;
    const centerY = bounds.top + viewport.clientTop + viewport.clientHeight / 2;
    const anchorX = (centerX - previous.left) / previous.width;
    const anchorY = (centerY - previous.top) / previous.height;
    zoom = level;
    layoutPhoto();
    const next = canvas.getBoundingClientRect();
    viewport.scrollLeft += next.left + next.width * anchorX - centerX;
    viewport.scrollTop += next.top + next.height * anchorY - centerY;
    update();
  }

  find('[data-photo-actions]').append(
    makePhotoInput({ onFile: openPhoto }),
    makePhotoInput({ label: '拍照并导入', camera: true, onFile: openPhoto }),
  );

  action('example').addEventListener('click', () => {
    generation += 1;
    setSource(makeExample(), 'example');
    reference.value = 10;
    truth.value = 17;
    points = demoPoints.map((point) => ({ ...point }));
    draw();
    update();
  });

  function imagePoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.min(source.width - 1, Math.max(0, (event.clientX - rect.left) / rect.width * source.width)),
      y: Math.min(source.height - 1, Math.max(0, (event.clientY - rect.top) / rect.height * source.height)),
    };
  }

  canvas.addEventListener('click', (event) => {
    if (!source || event.detail === 0) return;
    cursor = null;
    addPoint(imagePoint(event));
  });

  canvas.addEventListener('keydown', (event) => {
    if (!source || points.length >= 4) return;
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = directions[event.key];
    if (!direction && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    cursor ??= { x: source.width / 2, y: source.height / 2 };
    if (!direction) {
      addPoint({ ...cursor });
      return;
    }
    const stride = (event.shiftKey ? 12 : 2) * source.width / canvas.getBoundingClientRect().width;
    cursor.x = Math.min(source.width - 1, Math.max(0, cursor.x + direction[0] * stride));
    cursor.y = Math.min(source.height - 1, Math.max(0, cursor.y + direction[1] * stride));
    draw();
  });

  action('undo').addEventListener('click', () => {
    points.pop();
    draw();
    update();
  });
  action('reset').addEventListener('click', () => {
    points = [];
    cursor = null;
    draw();
    update();
  });
  action('zoom-in').addEventListener('click', () => setZoom(zoom + 1));
  action('zoom-out').addEventListener('click', () => setZoom(zoom - 1));
  action('export').addEventListener('click', () => {
    if (!result) return;
    const actual = truth.valueAsNumber;
    const round = (number) => Number(number.toFixed(4));
    downloadCsv('shadow-height.csv', [
      ['照片', '参照杆高度（cm）', '参照影长（px）', '待测影长（px）', '两条影线夹角（°）', '估计高度（cm）', '尺量高度（cm）', '绝对误差（cm）'],
      [source.name, reference.valueAsNumber, round(result.referenceLength), round(result.targetLength),
        round(result.angle), round(result.height), validPositive(actual) ? actual : '',
        validPositive(actual) ? round(Math.abs(result.height - actual)) : ''],
    ]);
  });
  reference.addEventListener('input', update);
  truth.addEventListener('input', update);
  window.addEventListener('resize', layoutPhoto);
  new ResizeObserver(layoutPhoto).observe(viewport);
  update();
}
