import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCacheBustedUrl,
  isJsonContentType,
  shouldTriggerLiveUpdate,
  stripCacheBustParam,
} from './pwaUpdate';

describe('pwaUpdate helpers', () => {
  it('appends and replaces the _r cache-bust parameter while preserving path and hash', () => {
    const first = buildCacheBustedUrl('https://canasta.netlify.app/#table', 'v1.05-b012');
    assert.equal(first, 'https://canasta.netlify.app/?_r=v1.05-b012#table');

    const replaced = buildCacheBustedUrl(
      'https://canasta.netlify.app/?lang=fr&_r=old123#rules',
      'v1.05-b013'
    );
    assert.equal(replaced, 'https://canasta.netlify.app/?lang=fr&_r=v1.05-b013#rules');
  });

  it('strips only the _r query param and returns null when absent', () => {
    assert.equal(stripCacheBustParam('https://canasta.netlify.app/'), null);
    assert.equal(stripCacheBustParam('https://canasta.netlify.app/?lang=fr'), null);
    assert.equal(
      stripCacheBustParam('https://canasta.netlify.app/?_r=1700000#play'),
      '/#play'
    );
    assert.equal(
      stripCacheBustParam('https://canasta.netlify.app/game?lang=fr&_r=999&mode=2v2'),
      '/game?lang=fr&mode=2v2'
    );
  });

  it('decides whether a live update reload should trigger without looping', () => {
    assert.equal(shouldTriggerLiveUpdate('dev', 'v1.05-b012', null), false);
    assert.equal(shouldTriggerLiveUpdate('v1.05-b012', 'v1.05-b012', null), false);
    assert.equal(shouldTriggerLiveUpdate('v1.05-b012', 'v1.05-b013', null), true);
    assert.equal(shouldTriggerLiveUpdate('v1.05-b012', 'v1.05-b013', 'v1.05-b013'), false);
    assert.equal(shouldTriggerLiveUpdate('v1.05-b012', 'v1.05-b013', 'v1.05-b013', true), true);
  });

  it('accepts only JSON content-types and rejects HTML auth redirects', () => {
    assert.equal(isJsonContentType('application/json; charset=utf-8'), true);
    assert.equal(isJsonContentType('application/problem+json'), true);
    assert.equal(isJsonContentType('text/html; charset=utf-8'), false);
    assert.equal(isJsonContentType(null), false);
  });
});
