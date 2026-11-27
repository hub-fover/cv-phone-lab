import {loadPhoto, makePhotoInput} from './shared.js?v=2';
import {computeNormals} from './photometric-solver.js?v=3';
import {example} from './assets/photometric-example.js?v=3';

const phoneLabels = ['左侧', '右侧', '上方', '下方'];
const sourceCode = 'https://github.com/soravux/pms/blob/c85f431c71f1d1b485904f2b172d009723a527d8/pms.py';

function phoneLights(degrees) {
  const radians = degrees * Math.PI / 180;
  const side = Math.sin(radians);
  const front = Math.cos(radians);
  return [[-side, 0, front], [side, 0, front], [0, side, front], [0, -side, front]];
}

function showMap(canvas, result, light = null) {
  const {width, height, normals, valid} = result;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const context = canvas.getContext('2d');
  const map = context.createImageData(width, height);
  for (let i = 0; i < valid.length; i += 1) {
    if (!valid[i]) continue;
    const p = i * 4;
    const n = i * 3;
    const x = normals[n];
    const y = normals[n + 1];
    const z = normals[n + 2];
    if (light) {
      const intensity = Math.max(0, x * light[0] + y * light[1] + z * light[2]);
      const gray = 255 * (0.12 + 0.88 * intensity) ** (1 / 2.2);
      map.data[p] = map.data[p + 1] = map.data[p + 2] = gray;
    } else {
      map.data[p] = (x + 1) * 127.5;
      map.data[p + 1] = (y + 1) * 127.5;
      map.data[p + 2] = (z + 1) * 127.5;
    }
    map.data[p + 3] = 255;
  }
  context.putImageData(map, 0, 0);
}

function getPixels(canvas, image, width, height) {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', {willReadFrequently: true});
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

function workingSize(width, height) {
  const scale = Math.min(1, 640 / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

async function readPhonePhoto(file) {
  const photo = await loadPhoto(file);
  try {
    const image = document.createElement('canvas');
    const [width, height] = workingSize(photo.width, photo.height);
    image.width = width;
    image.height = height;
    image.getContext('2d').drawImage(photo.image, 0, 0, width, height);
    return {image, width: photo.width, height: photo.height};
  } finally {
    photo.dispose();
  }
}

function compareReference(result, reference) {
  let sum = 0, count = 0;
  const {normals, valid} = result;
  for (let i = 0; i < valid.length; i += 1) {
    const p = i * 4;
    if (!valid[i] || reference.data[p + 3] < 128) continue;
    const x = reference.data[p] / 127.5 - 1;
    const y = reference.data[p + 1] / 127.5 - 1;
    const z = reference.data[p + 2] / 127.5 - 1;
    const norm = Math.hypot(x, y, z);
    const n = i * 3;
    const dot = (x * normals[n] + y * normals[n + 1] + z * normals[n + 2]) / norm;
    sum += Math.acos(Math.max(-1, Math.min(1, dot)));
    count += 1;
  }
  return count ? sum / count * 180 / Math.PI : null;
}

export function mountPhotometric(root) {
  root.classList.add('experiment-panel');
  root.innerHTML = `
    <div class="panel-heading">
      <h2>光度立体</h2>
      <p>固定相机，逐次改变灯光的位置。比较同一像素的亮度，恢复表面的朝向。</p>
    </div>
    <div class="toolbar">
      <button type="button" class="button button-primary" data-ps-demo>运行实拍示例</button>
      <button type="button" class="button button-secondary" data-ps-own>用自己的照片</button>
    </div>
    <p class="source-note">实拍数据来自 <a href="${example.source}" target="_blank" rel="noopener noreferrer">${example.credit}</a>，采用 <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>。浏览器计算移植自 <a href="${sourceCode}" target="_blank" rel="noopener noreferrer">soravux/pms（MIT）</a> 的校准光度立体代码。</p>
    <div data-ps-work hidden>
      <div data-ps-phone hidden>
        <details class="phone-help" open>
          <summary>四张照片怎么拍</summary>
          <div class="phone-help-content">
            <p>用支架固定手机，选一个不反光的浅色物体和深色背景。锁定对焦与曝光，关闭闪光灯和滤镜。压暗室内背景光。</p>
            <p>用同一盏灯依次从画面左、右、上、下照射。灯与物体保持相同距离，距物体至少约五个物体宽度。灯光方向与相机正面方向各约成 45°。手机与物体保持原位，四次各拍一张原图。</p>
          </div>
        </details>
        <label class="ps-angle">灯光与相机方向的夹角（度）
          <input data-ps-angle type="number" min="20" max="70" step="any" value="45" inputmode="decimal">
        </label>
      </div>
      <p data-ps-demo-hint hidden>${example.note}。可取消一张照片，再算一次比较变化。</p>
      <div class="ps-photos" data-ps-slots></div>
      <div class="toolbar">
        <button class="button button-primary" type="button" data-ps-run>计算法线</button>
      </div>
    </div>
    <p class="notice" role="status" aria-live="polite" data-ps-status>可先运行实拍示例。</p>
    <div data-ps-result hidden>
      <div class="ps-results">
        <figure class="ps-result-figure">
          <canvas data-ps-normals role="img" aria-label="恢复的彩色法线图"></canvas>
          <figcaption>表面法线图。红、绿、蓝对应向右、向上、朝向相机的法线分量。</figcaption>
        </figure>
        <figure class="ps-result-figure">
          <canvas data-ps-shade role="img" aria-label="根据法线重新打光的灰度图"></canvas>
          <figcaption><label>旋转虚拟灯
            <input data-ps-relight type="range" min="-180" max="180" value="35">
          </label></figcaption>
        </figure>
      </div>
      <details class="phone-help" data-ps-reference hidden>
        <summary>对照数据作者的恢复结果</summary>
        <div class="phone-help-content">
          <figure class="ps-result-figure ps-reference-figure">
            <canvas data-ps-reference-canvas role="img" aria-label="数据作者恢复的彩色法线图"></canvas>
            <figcaption data-ps-reference-caption></figcaption>
          </figure>
        </div>
      </details>
      <div class="toolbar">
        <a class="button button-secondary" data-ps-save download="photometric-normals.png">保存法线图 PNG</a>
      </div>
    </div>`;

  const find = selector => root.querySelector(selector);
  const slots = find('[data-ps-slots]');
  const dataset = find('[data-ps-demo]');
  const own = find('[data-ps-own]');
  const run = find('[data-ps-run]');
  const angle = find('[data-ps-angle]');
  const status = find('[data-ps-status]');
  const resultPanel = find('[data-ps-result]');
  const normals = find('[data-ps-normals]');
  const shade = find('[data-ps-shade]');
  const relight = find('[data-ps-relight]');
  const save = find('[data-ps-save]');
  const referenceBox = find('[data-ps-reference]');
  const referenceCanvas = find('[data-ps-reference-canvas]');
  const photos = [null, null, null, null];
  const selections = [true, true, true, true];
  const scratch = document.createElement('canvas');
  let mode = null;
  let demoFrames = null;
  let demoReference = null;
  let result = null;
  let busy = false;

  function setBusy(state) {
    busy = state;
    dataset.disabled = own.disabled = angle.disabled = state;
    for (const control of slots.querySelectorAll('button, input')) control.disabled = state;
    run.disabled = state || (mode === 'own' && photos.some(photo => !photo))
      || (mode === 'demo' && selections.filter(Boolean).length < 3);
  }

  function clearResult(message = '') {
    resultPanel.hidden = true;
    result = null;
    save.removeAttribute('href');
    if (message) status.textContent = message;
  }

  function drawSlots() {
    slots.replaceChildren();
    phoneLabels.forEach((label, index) => {
      const tile = document.createElement('figure');
      tile.className = 'ps-slot';
      const name = document.createElement('figcaption');
      name.textContent = mode === 'demo' ? example.frames[index].label : label;
      tile.append(name);

      const preview = mode === 'demo' ? demoFrames?.[index]?.image : photos[index]?.image;
      if (preview) {
        preview.className = 'ps-preview';
        const description = `${name.textContent}照射下的照片`;
        if (preview instanceof HTMLImageElement) preview.alt = description;
        else {
          preview.setAttribute('role', 'img');
          preview.setAttribute('aria-label', description);
        }
        tile.append(preview);
      }
      if (mode === 'demo') {
        const choice = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = selections[index];
        checkbox.addEventListener('change', () => {
          selections[index] = checkbox.checked;
          clearResult('照片选择已更新。至少保留三张，再计算法线。');
          setBusy(false);
        });
        choice.append(checkbox, ' 参与计算');
        tile.append(choice);
      } else {
        tile.append(makePhotoInput({
          label: preview ? '换一张' : '选照片',
          async onFile(file) {
            if (busy) return;
            clearResult(`正在读取${label}光照照片…`);
            setBusy(true);
            try {
              photos[index] = await readPhonePhoto(file);
              status.textContent = `已选 ${photos.filter(Boolean).length} / 4 张照片。`;
              drawSlots();
            } catch (error) {
              status.textContent = error.message;
            } finally {
              setBusy(false);
            }
          },
        }));
      }
      slots.append(tile);
    });
  }

  function showMode(next) {
    mode = next;
    dataset.setAttribute('aria-pressed', String(next === 'demo'));
    own.setAttribute('aria-pressed', String(next === 'own'));
    find('[data-ps-work]').hidden = false;
    find('[data-ps-phone]').hidden = next !== 'own';
    find('[data-ps-demo-hint]').hidden = next !== 'demo';
    drawSlots();
  }

  async function getDemoFrame(entry) {
    const response = await fetch(new URL(entry.file, import.meta.url));
    if (!response.ok) throw new Error('暂时无法读取实拍示例，请重试。');
    const blob = await response.blob();
    return loadPhoto(new File([blob], entry.label, {type: blob.type}));
  }

  function refreshLighting() {
    if (!result) return;
    const radians = Number(relight.value) * Math.PI / 180;
    showMap(shade, result, [0.78 * Math.cos(radians), 0.78 * Math.sin(radians), 0.626]);
  }

  async function solve() {
    clearResult('正在计算表面法线…');
    await new Promise(resolve => setTimeout(resolve, 20));
    const selected = mode === 'demo' ? selections : [true, true, true, true];
    const input = (mode === 'demo' ? demoFrames : photos).filter((_, i) => selected[i]);
    if (input.length < 3 || input.some(photo => !photo)) throw new Error('请先选好照片。');
    const {width, height} = input[0];
    if (input.some(photo => photo.width !== width || photo.height !== height)) {
      throw new Error('四张照片的尺寸和方向必须一致。请用相机的同一个镜头和比例重新拍摄。');
    }
    const [w, h] = workingSize(width, height);
    const degrees = Number(angle.value);
    if (mode === 'own' && (!angle.validity.valid || degrees < 20 || degrees > 70)) {
      throw new Error('请输入 20° 到 70° 之间的灯光夹角。');
    }
    const lights = (mode === 'demo' ? example.frames.map(frame => frame.light) : phoneLights(degrees))
      .filter((_, i) => selected[i]);
    const frames = input.map(photo => getPixels(scratch, photo.image, w, h));
    const reference = mode === 'demo' ? getPixels(referenceCanvas, demoReference.image, w, h) : null;
    result = computeNormals(frames, lights, {
      linear: mode === 'demo' && example.linear,
      mask: reference?.data,
    });
    scratch.width = scratch.height = 1;
    if (!result.count) throw new Error('没有可恢复的像素。请检查照片是否太暗、过曝或放错了灯光方向。');
    showMap(normals, result);
    refreshLighting();
    referenceBox.hidden = !reference;
    if (reference) {
      const meanAngle = compareReference(result, reference);
      find('[data-ps-reference-caption]').textContent = meanAngle === null
        ? '数据作者根据同组照片重建的法线。'
        : `与作者重建的法线平均相差 ${meanAngle.toFixed(1)}°。这是两种恢复结果的比较，作者法线同样由照片估计。`;
    }
    save.href = normals.toDataURL('image/png');
    resultPanel.hidden = false;
    status.textContent = `已从 ${input.length} 张照片恢复 ${result.count.toLocaleString('zh-CN')} 个像素的表面法线。`;
  }

  run.addEventListener('click', async () => {
    setBusy(true);
    try {
      await solve();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });
  dataset.addEventListener('click', async () => {
    clearResult('正在读取实拍示例…');
    setBusy(true);
    try {
      if (!demoFrames) {
        const loaded = await Promise.allSettled([...example.frames, example.reference].map(getDemoFrame));
        const failure = loaded.find(entry => entry.status === 'rejected');
        if (failure) {
          for (const entry of loaded) entry.value?.dispose();
          throw failure.reason;
        }
        const images = loaded.map(entry => entry.value);
        demoReference = images.pop();
        demoFrames = images;
      }
      selections.fill(true);
      showMode('demo');
      setBusy(true);
      await solve();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });
  own.addEventListener('click', () => {
    clearResult('选择四张来自同一机位的照片。');
    showMode('own');
    setBusy(false);
  });
  angle.addEventListener('input', () => clearResult('灯光夹角已更新。可重新计算法线。'));
  relight.addEventListener('input', refreshLighting);
}
