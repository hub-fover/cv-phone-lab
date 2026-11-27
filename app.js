import { mountDefocus } from './defocus.js?v=3';
import { mountPhotometric } from './photometric.js?v=3';
import { mountStructured } from './structured.js?v=3';

const sections = {
  defocus: document.querySelector('#defocus'),
  photometric: document.querySelector('#photometric'),
  structured: document.querySelector('#structured'),
};

mountDefocus(sections.defocus);
mountPhotometric(sections.photometric);
mountStructured(sections.structured);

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

  if (experiment === 'photometric') {
    const shading = context.createRadialGradient(157, 55, 4, 179, 75, 48);
    shading.addColorStop(0, '#a8f4d7');
    shading.addColorStop(.5, '#3f937e');
    shading.addColorStop(1, '#183944');
    context.beginPath();
    context.arc(179, 75, 44, 0, Math.PI * 2);
    context.fillStyle = shading;
    context.fill();
    context.strokeStyle = guide;
    context.stroke();

    const lights = [[53, 44, 140, 56], [179, 8, 179, 31], [303, 44, 218, 56]];
    for (const [x, y, endX, endY] of lights) {
      line([[x, y], [endX, endY]], guide, 1, [4, 4]);
      point(x, y);
    }
    line([[157, 55], [131, 29], [135, 42]], bright, 1.6);
    line([[131, 29], [144, 34]], bright, 1.6);
    point(157, 55);
    return;
  }

  if (experiment === 'structured') {
    line([[35, 43], [64, 43], [64, 71], [35, 71], [35, 43]], '#f4fbff', 1.4);
    line([[43, 49], [43, 65]], bright);
    line([[50, 49], [50, 65]], bright);
    line([[57, 49], [57, 65]], bright);
    line([[64, 45], [189, 28]], guide, 1, [4, 4]);
    line([[64, 69], [189, 113]], guide, 1, [4, 4]);
    line([[159, 109], [191, 113], [305, 100]], guide);
    for (let row = 0; row < 6; row++) {
      const y = 30 + row * 15;
      line([[189, y + 3], [221, y - 4], [244, y - 15], [269, y - 15], [290, y - 4], [305, y - 7]], bright, 1.6);
    }
    line([[189, 33], [189, 113]], guide, 1, [3, 4]);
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
  if (location.hash === '#shadow') history.replaceState(null, '', '#structured');
  const requested = location.hash.slice(1);
  const selected = Object.hasOwn(sections, requested) ? requested : 'defocus';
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
