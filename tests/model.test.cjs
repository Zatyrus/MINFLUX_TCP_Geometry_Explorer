'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../src/model.js');
const editor = require('../src/state.js');
const estimator = require('../src/estimator.js');

test('local bound in nm at (9, -8) and inverse square-root photon scaling', () => {
  const config = editor.defaults();
  const baseline = model.evaluate(9, -8, config).mean_sigma;
  const brighter = model.evaluate(9, -8, { ...config, N: 400 }).mean_sigma;
  assert.ok(Math.abs(baseline - 3.462277193484908) < 1e-10);
  assert.ok(Math.abs(brighter - baseline / 2) < 1e-10);
});

test('default finite-photon run reproduces 200 fits and reported RMS error', async () => {
  const run = await estimator.simulate(editor.defaults(), [9, -8], { trials: 200, seed: 20170110, domain: 90 });
  assert.equal(run.records.length, 200);
  assert.equal(run.records.filter(record => record.converged).length, 200);
  assert.ok(Math.abs(run.stats.rmsError - 3.662058048505688) < 1e-8);
  for (const record of run.records) assert.equal(record.counts.reduce((sum, count) => sum + count), 100);
});
