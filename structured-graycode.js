/*
 * Adapted from OpenCV 3.4.20 opencv_contrib/modules/structured_light/src/graycodepattern.cpp.
 * JavaScript port of GrayCodePattern's generation, pixel decoding, and
 * shadow mask. Uses typed arrays and records validity explicitly.
 * https://github.com/opencv/opencv_contrib/blob/3.4.20/modules/structured_light/src/graycodepattern.cpp
 *
 * Copyright (C) 2015, OpenCV Foundation, all rights reserved.
 * Third party copyrights are property of their respective owners.
 *
 * Redistribution and use in source and binary forms, with or without modification,
 * are permitted provided that the following conditions are met:
 *
 *   * Redistribution's of source code must retain the above copyright notice,
 *     this list of conditions and the following disclaimer.
 *   * Redistribution's in binary form must reproduce the above copyright notice,
 *     this list of conditions and the following disclaimer in the documentation
 *     and/or other materials provided with the distribution.
 *   * The name of the copyright holders may not be used to endorse or promote products
 *     derived from this software without specific prior written permission.
 *
 * This software is provided by the copyright holders and contributors "as is" and
 * any express or implied warranties, including, but not limited to, the implied
 * warranties of merchantability and fitness for a particular purpose are disclaimed.
 * In no event shall the Intel Corporation or contributors be liable for any direct,
 * indirect, incidental, special, exemplary, or consequential damages
 * (including, but not limited to, procurement of substitute goods or services;
 * loss of use, data, or profits; or business interruption) however caused
 * and on any theory of liability, whether in contract, strict liability,
 * or tort (including negligence or otherwise) arising in any way out of
 * the use of this software, even if advised of the possibility of such damage.
 */

export function grayCodeSequence(projectorWidth, projectorHeight) {
  const pairs = [];
  for (const [axis, size] of [['x', projectorWidth], ['y', projectorHeight]]) {
    for (let bit = Math.ceil(Math.log2(size)) - 1; bit >= 0; bit -= 1) {
      const name = `${axis.toUpperCase()} 位 ${bit + 1}`;
      pairs.push({ axis, bit, inverted: false, name: `${name} · 正片` });
      pairs.push({ axis, bit, inverted: true, name: `${name} · 反片` });
    }
  }
  return [...pairs, { solid: 255, name: '全白' }, { solid: 0, name: '全黑' }];
}

export function grayCodeIntensity(pattern, column, row) {
  if ('solid' in pattern) return pattern.solid;
  const coordinate = pattern.axis === 'x' ? column : row;
  const gray = coordinate ^ (coordinate >>> 1);
  const bit = (gray >>> pattern.bit) & 1;
  return (pattern.inverted ? 1 - bit : bit) * 255;
}

export function decodeGrayCode({
  frames, width, height, projectorWidth, projectorHeight, rowOffset = 0, blackThreshold = 40, whiteThreshold = 5,
}) {
  const columnBits = Math.ceil(Math.log2(projectorWidth));
  const rowBits = Math.ceil(Math.log2(projectorHeight));
  const pairCount = columnBits + rowBits;
  const pixelCount = width * height;
  if (frames.length !== 2 * pairCount + 2 || frames.some((frame) => frame.length !== pixelCount)) {
    throw new Error('图案帧不完整，或照片尺寸不一致。');
  }

  const white = frames[2 * pairCount];
  const black = frames[2 * pairCount + 1];
  const keys = new Int32Array(pixelCount).fill(-1);
  let validCount = 0;
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if (Math.abs(white[pixel] - black[pixel]) <= blackThreshold) continue;
    let column = 0;
    let row = 0;
    let binaryBit = 0;
    let valid = true;
    for (let pair = 0; pair < pairCount; pair += 1) {
      const delta = frames[2 * pair][pixel] - frames[2 * pair + 1][pixel];
      if (Math.abs(delta) < whiteThreshold) {
        valid = false;
        break;
      }
      if (pair === columnBits) binaryBit = 0;
      binaryBit ^= Number(delta > 0);
      if (pair < columnBits) column = 2 * column + binaryBit;
      else row = 2 * row + binaryBit;
    }
    row -= rowOffset;
    if (valid && column < projectorWidth && row >= 0 && row < projectorHeight) {
      keys[pixel] = column * projectorHeight + row;
      validCount += 1;
    }
  }
  return { keys, validCount };
}
