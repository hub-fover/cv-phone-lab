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
      reject(new Error('浏览器读不了这张照片。请另存为 JPEG 或 PNG 后重试。'));
    };
    image.src = url;
  });
}

export function makePhotoInput({ label = '从相册选图', camera = false, onFile }) {
  const wrapper = document.createElement('span');
  wrapper.className = 'photo-input';
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*,.heic,.heif';
  input.hidden = true;
  if (camera) input.setAttribute('capture', 'environment');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button button-secondary';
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
