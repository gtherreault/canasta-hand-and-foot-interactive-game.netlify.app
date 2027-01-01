import test from 'node:test';
import assert from 'node:assert/strict';
import { detectLayoutMode } from './useLayoutMode';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPADOS_SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const CLASSIC_IPAD_UA =
  'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const DESKTOP_CHROME_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('iPhone portrait stays in phone mode', () => {
  const res = detectLayoutMode({
    width: 390,
    height: 844,
    maxTouchPoints: 5,
    userAgent: IPHONE_UA,
  });
  assert.equal(res.deviceType, 'iphone');
  assert.equal(res.orientation, 'portrait');
  assert.equal(res.isLandscapeTablet, false);
  assert.equal(res.mode, 'phone');
});

test('iPhone landscape does not activate tablet landscape layout', () => {
  const res = detectLayoutMode({
    width: 844,
    height: 390,
    maxTouchPoints: 5,
    userAgent: IPHONE_UA,
  });
  assert.equal(res.deviceType, 'iphone');
  assert.equal(res.orientation, 'landscape');
  assert.equal(res.isLandscapeTablet, false);
  assert.equal(res.mode, 'phone');
});

test('iPadOS Safari reporting Macintosh + maxTouchPoints > 1 in portrait resolves to tablet-portrait', () => {
  const res = detectLayoutMode({
    width: 820,
    height: 1180,
    maxTouchPoints: 5,
    userAgent: IPADOS_SAFARI_UA,
  });
  assert.equal(res.deviceType, 'ipad');
  assert.equal(res.orientation, 'portrait');
  assert.equal(res.isLandscapeTablet, false);
  assert.equal(res.mode, 'tablet-portrait');
});

test('iPad Air landscape (1180x820) with iPadOS Safari UA activates tablet-landscape', () => {
  const res = detectLayoutMode({
    width: 1180,
    height: 820,
    maxTouchPoints: 5,
    userAgent: IPADOS_SAFARI_UA,
  });
  assert.equal(res.deviceType, 'ipad');
  assert.equal(res.orientation, 'landscape');
  assert.equal(res.isLandscapeTablet, true);
  assert.equal(res.mode, 'tablet-landscape');
});

test('iPad Mini landscape (1024x768) with classic iPad UA activates tablet-landscape', () => {
  const res = detectLayoutMode({
    width: 1024,
    height: 768,
    maxTouchPoints: 5,
    userAgent: CLASSIC_IPAD_UA,
  });
  assert.equal(res.deviceType, 'ipad');
  assert.equal(res.orientation, 'landscape');
  assert.equal(res.isLandscapeTablet, true);
  assert.equal(res.mode, 'tablet-landscape');
});

test('iPad Pro 12.9 landscape (1366x1024) activates tablet-landscape', () => {
  const res = detectLayoutMode({
    width: 1366,
    height: 1024,
    maxTouchPoints: 5,
    userAgent: IPADOS_SAFARI_UA,
  });
  assert.equal(res.deviceType, 'ipad');
  assert.equal(res.isLandscapeTablet, true);
  assert.equal(res.mode, 'tablet-landscape');
});

test('Wide desktop landscape (1440x900) also uses landscape wide layout cleanly', () => {
  const res = detectLayoutMode({
    width: 1440,
    height: 900,
    maxTouchPoints: 0,
    userAgent: DESKTOP_CHROME_UA,
  });
  assert.equal(res.deviceType, 'desktop');
  assert.equal(res.isLandscapeTablet, true);
  assert.equal(res.mode, 'tablet-landscape');
});
