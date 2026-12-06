import assert from 'node:assert/strict';
import { mobileColumns, fitBoard, clampCamera } from '../src/utils/mobileLayout.js';
import { FIXED_BOARD_SIZE } from '../src/utils/boardLayout.js';

for (const [width, height] of [[844, 390], [932, 430], [667, 375], [740, 320], [568, 320]]) {
  const c = mobileColumns(width, height);
  assert(c.info >= 180 && c.tools === 44);
  assert(Math.abs(c.board + c.info + c.tools + c.gap * 2 - width) < .01);
  assert(c.board / FIXED_BOARD_SIZE.width * FIXED_BOARD_SIZE.height <= height + .01);
}
const full = mobileColumns(844, 390), compact = mobileColumns(667, 375);
assert(Math.abs(full.board / 390 - FIXED_BOARD_SIZE.width / FIXED_BOARD_SIZE.height) < .001);
assert(compact.board / FIXED_BOARD_SIZE.width * FIXED_BOARD_SIZE.height < 375);
const fit = fitBoard(480, 390);
const centered = clampCamera(1000, -1000, fit, 480, 390);
assert(Math.abs(centered.x) < .01 && centered.y >= 0);
const bounded = clampCamera(1000, -1000, fit * 2, 480, 390);
assert.equal(bounded.x, 0);
assert(bounded.y >= 390 - FIXED_BOARD_SIZE.height * fit * 2);
console.log('✅ Mobile layout: aspect fit, compact columns and camera bounds');
