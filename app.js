import { mountDefocus } from './defocus.js?v=2';
import { mountShadow } from './shadow.js?v=2';

const sections = {
  defocus: document.querySelector('#defocus'),
  shadow: document.querySelector('#shadow'),
};

mountDefocus(sections.defocus);
mountShadow(sections.shadow);

function drawSchematic(experiment) {
  const canvas = document.querySelector('#hero-figure');
  const context = canvas.getContext('2d');
  if (!context) return;

  const width = canvas.width / 2;
  const height = canvas.height / 2;
  context.setTransform(2, 0, 0, 2, 0, 0);
  context.clearRect(0, 0, width, height);

  context.fillStyle = '#527080';
  for (let x = 10; x < width; x += 13) {
    for (let y = 10; y < height; y += 13) {
      context.fillRect(x, y, 1, 1);
    }
  }

  function line(points, color, lineWidth = 1, dash = []) {
    context.beginPath();
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.setLineDash(dash);
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.stroke();
    context.setLineDash([]);
  }

  function point(x, y) {
    context.fillStyle = '#78efc8';
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
  }

  const guide = '#819fa9';
  const bright = '#78efc8';

  if (experiment === 'shadow') {
    line([[28, 108], [338, 108]], guide);
    line([[85, 108], [85, 66]], '#f4fbff', 3);
    line([[198, 108], [198, 42]], '#f4fbff', 3);
    line([[46, 41], [147, 108]], guide, 1, [4, 4]);
    line([[150, 10], [298, 108]], guide, 1, [4, 4]);
    line([[85, 108], [147, 108]], bright, 3);
    line([[198, 108], [298, 108]], bright, 3);
    for (const x of [85, 147, 198, 298]) point(x, 108);
    return;
  }

  line([[29, 97], [331, 97]], guide);
  line([[29, 97], [29, 24]], guide);
  const rise = (x, middle, steepness) => 90 - 56 / (1 + Math.exp(-(x - middle) / steepness));
  const edge = (middle, steepness) => Array.from({length: 273}, (_, i) => {
    const x = i + 42;
    return [x, rise(x, middle, steepness)];
  });
  line(edge(118, 3.7), '#f4fbff', 1.5);
  line(edge(219, 20), bright, 2);
  for (const x of [175, 263]) {
    const y = rise(x, 219, 20);
    line([[x, y], [x, 112]], guide, 1, [3, 4]);
    point(x, y);
  }
  line([[175, 111], [263, 111]], bright);
  line([[175, 106], [175, 116]], bright);
  line([[263, 106], [263, 116]], bright);
}

function showExperiment() {
  const selected = location.hash === '#shadow' ? 'shadow' : 'defocus';
  for (const [name, section] of Object.entries(sections)) {
    section.hidden = name !== selected;
  }
  for (const tab of document.querySelectorAll('.experiment-tab')) {
    if (tab.hash === `#${selected}`) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  drawSchematic(selected);
}

for (const tab of document.querySelectorAll('.experiment-tab')) {
  tab.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== tab.hash) history.pushState(null, '', tab.hash);
    showExperiment();
  });
}

window.addEventListener('hashchange', showExperiment);
showExperiment();
