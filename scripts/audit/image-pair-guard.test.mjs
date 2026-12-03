import assert from 'node:assert/strict';
import { assertThemePair } from './image-pair-guard.mjs';
const fixture = 'docs/audit/captures/2026-12-03-screen-sweep-final-0313863/sheets/portal-light.jpg';
assert.throws(() => assertThemePair(fixture, fixture), /byte-identical theme pair/);
console.log('IMAGE_PAIR_GUARD_NEGATIVE_CONTROL:PASS');
