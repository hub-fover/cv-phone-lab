function lamp(number, position, strength) {
  const radius = Math.hypot(...position);
  return {
    label: `LED ${number}`,
    file: `./assets/photometric-monkey/led${number}.png`,
    light: position.map(value => strength * value / radius),
  };
}

export const example = {
  source: 'https://doi.org/10.15129/2c5ccc68-7c83-4913-bddd-e9d1585863da',
  credit: 'Emma Le Francois（斯特拉斯克莱德大学）的猴头模型数据集',
  note: '照片来自三星手机。使用论文中的灯位与相对强度，按同一表面各处光照方向近似一致求解',
  linear: true,
  frames: [
    lamp(1, [-27, 42, 10], 1),
    lamp(2, [-14, 42, 35], 0.640069),
    lamp(3, [14, 42, 35], 0.640069),
    lamp(4, [27, 42, 10], 1),
  ],
  reference: {
    label: '作者恢复的参考法线',
    file: './assets/photometric-monkey/reference-normals.png',
  },
};
