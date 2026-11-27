export const defocusExample = {
  url: new URL('./mdff-scene11-ft0.png', import.meta.url),
  name: 'mDFF · 手机实拍',
  source: 'https://github.com/MaximilianStaab/mDFF#dataset',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  // The final region is held out of the distance calibration.
  samples: [
    { distance: 41.9, region: { x: 60, y: 168, width: 22, height: 18 } },
    { distance: 71.1, region: { x: 284, y: 144, width: 28, height: 25 } },
    { distance: 96.5, region: { x: 328, y: 32, width: 42, height: 18 } },
    { distance: 56.4, region: { x: 232, y: 252, width: 28, height: 25 } },
  ],
};
