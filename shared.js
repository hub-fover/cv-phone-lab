export function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        URL.revokeObjectURL(url);
        reject(new Error('这张图像没有可用的像素，请换一张照片。'));
        return;
      }
      resolve({
        image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        name: file.name,
        dispose() { URL.revokeObjectURL(url); },
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      const heif = /image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
      const advice = heif
        ? '请将照片另存为 JPEG 后重试。iPhone 也可在「设置 → 相机 → 格式」选择「兼容性最佳」后重拍。'
        : '请另存为 JPEG 或 PNG 后重试。';
      reject(new Error(`浏览器读不了这张照片。${advice}`));
    };
    image.src = url;
  });
}

export async function loadExamplePhoto(url, name) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('暂时无法读取实拍示例，请重试。');
  const blob = await response.blob();
  return loadPhoto(new File([blob], name, { type: blob.type }));
}

export function makePhotoInput({ label = '从相册选图', camera = false, primary = false, onFile }) {
  const wrapper = document.createElement('span');
  wrapper.className = 'photo-input';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = camera ? 'image/*' : 'image/*,.heic,.heif';
  input.hidden = true;
  if (camera) input.setAttribute('capture', 'environment');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = primary ? 'button button-primary' : 'button button-secondary';
  button.textContent = label;
  button.addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const file = input.files[0];
    input.value = '';
    if (file) onFile(file);
  });
  wrapper.append(button, input);
  return wrapper;
}

function csvCell(value) {
  const plain = String(value ?? '');
  const safe = typeof value === 'string' && /^[\s]*[=+\-@\t\r]/.test(plain)
    ? `'${plain}`
    : plain;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], {type: 'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
