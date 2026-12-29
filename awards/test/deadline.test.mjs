import test from 'node:test';
import assert from 'node:assert/strict';
import {deadline, isClosed} from '../app/config.ts';

test('2026 ends worldwide at midnight UTC-12, noon UTC, 20:00 in Beijing', () => {
  for (const iso of [
    '2027-01-01T00:00:00-12:00',
    '2027-01-01T12:00:00Z',
    '2027-01-01T20:00:00+08:00',
  ]) assert.equal(deadline,Date.parse(iso));
  assert.equal(isClosed(Date.parse('2026-12-31T23:59:59.999-12:00')),false);
  assert.equal(isClosed(deadline),true);
  assert.equal(isClosed(deadline+1),true);
});
