function installTCPEstimator() {
/* Seeded fixed-N multinomial Monte Carlo and an independent bounded numerical MLE.
 * No published bias-correction algorithm is claimed. All distances are in nm.
 */
(function (root) {
  "use strict";
  const K = root.MINFLUX || require("./model.js");
  const F = root.Fields || require("./field.js");
  // Mulberry32, explicit uint32 arithmetic. Sampling and bootstrap use separate streams.
  function rng(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function multinomial(N, p, random) {
    if (
      !Number.isInteger(N) ||
      N < 1 ||
      p.some((v) => !Number.isFinite(v) || v < 0) ||
      Math.abs(p.reduce((a, b) => a + b, 0) - 1) > 1e-10
    )
      throw RangeError("Invalid multinomial parameters");
    const n = new Array(p.length).fill(0);
    for (let j = 0; j < N; j++) {
      const u = random();
      let cumulative = 0;
      for (let i = 0; i < p.length; i++) {
        cumulative += p[i];
        if (u < cumulative || i === p.length - 1) {
          n[i]++;
          break;
        }
      }
    }
    return n;
  }
  function prepare(
    c,
    {
      domain = 90,
      gridSize = 31,
      tolerance = 0.001,
      maxIterations = 600,
      starts = 8,
    } = {},
  ) {
    if (
      !(domain > 0) ||
      !Number.isFinite(domain) ||
      !Number.isInteger(gridSize) ||
      gridSize < 5 ||
      !(tolerance > 0) ||
      !Number.isInteger(starts) ||
      starts < 1
    )
      throw RangeError("Invalid MLE settings");
    const kernel = F.prepare(c),
      step = (2 * domain) / (gridSize - 1),
      coordinates = [],
      logs = [];
    for (let y = 0; y < gridSize; y++)
      for (let x = 0; x < gridSize; x++) {
        const q = [-domain + x * step, -domain + y * step];
        coordinates.push(q);
        logs.push(Float64Array.from(kernel.probabilities(...q).p, Math.log));
      }
    const objective = (q, counts) => {
      const ps = kernel.probabilities(...q).p;
      let value = 0;
      for (let i = 0; i < counts.length; i++)
        if (counts[i] > 0) {
          if (!(ps[i] > 0)) return Infinity;
          value -= counts[i] * Math.log(ps[i]);
        }
      return value;
    };
    function refine(start, counts) {
      let q = [...start],
        value = objective(q, counts),
        h = step,
        iterations = 0,
        evaluations = 1;
      while (h > tolerance && iterations++ < maxIterations) {
        let next = q,
          best = value;
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            if (dx || dy) {
              const p = [
                Math.max(-domain, Math.min(domain, q[0] + dx * h)),
                Math.max(-domain, Math.min(domain, q[1] + dy * h)),
              ];
              const v = objective(p, counts);
              evaluations++;
              if (v < best) {
                best = v;
                next = p;
              }
            }
        if (best < value) {
          q = next;
          value = best;
        } else h *= 0.5;
      }
      return {
        position: q,
        nll: value,
        converged: h <= tolerance && Number.isFinite(value),
        iterations,
        evaluations,
      };
    }
    function fit(counts) {
      if (
        counts.length !== c.q.length ||
        counts.some((v) => !Number.isInteger(v) || v < 0) ||
        counts.reduce((a, b) => a + b, 0) < 1
      )
        throw RangeError("Invalid count vector");
      const scores = logs.map((logp) => {
        let score = 0;
        for (let i = 0; i < counts.length; i++)
          if (counts[i] > 0) score -= counts[i] * logp[i];
        return Number.isNaN(score) ? Infinity : score;
      });
      // Refine separated coarse local minima, including constrained edge minima.
      const candidates = [];
      scores.forEach((value, i) => {
        if (!Number.isFinite(value)) return;
        const x = i % gridSize,
          y = Math.floor(i / gridSize);
        let local = true;
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            if (
              x + dx >= 0 &&
              x + dx < gridSize &&
              y + dy >= 0 &&
              y + dy < gridSize &&
              scores[(y + dy) * gridSize + x + dx] < value
            )
              local = false;
        if (local) candidates.push({ q: coordinates[i], value });
      });
      // Exact optical zeros can be maxima when their count is zero.
      c.q.forEach((q) => {
        if (q.every((v) => Math.abs(v) <= domain))
          candidates.push({ q, value: objective(q, counts) });
      });
      candidates.sort(
        (a, b) => a.value - b.value || a.q[0] - b.q[0] || a.q[1] - b.q[1],
      );
      const seeds = [];
      for (const v of candidates)
        if (
          seeds.every(
            (q) => Math.hypot(q[0] - v.q[0], q[1] - v.q[1]) > step * 0.5,
          )
        ) {
          seeds.push(v.q);
          if (seeds.length === starts) break;
        }
      const solutions = seeds
        .map((q) => refine(q, counts))
        .filter((s) => Number.isFinite(s.nll));
      if (!solutions.length)
        return {
          position: null,
          converged: false,
          boundary: false,
          ambiguous: false,
          reason: "No finite likelihood",
        };
      solutions.sort((a, b) => a.nll - b.nll);
      const minimum = solutions[0].nll,
        likelihoodTolerance =
          1e-8 *
          Math.max(
            1,
            counts.reduce((a, b) => a + b, 0),
          );
      const near = solutions.filter(
        (s) => s.nll - minimum <= likelihoodTolerance,
      );
      // Stable lexical selection among numerically tied maxima is part of this estimator.
      near.sort(
        (a, b) =>
          a.position[0] - b.position[0] || a.position[1] - b.position[1],
      );
      const best = near[0];
      return {
        ...best,
        boundary: best.position.some((v) => domain - Math.abs(v) <= 0.01),
        ambiguous: near.some(
          (s) =>
            Math.hypot(
              s.position[0] - best.position[0],
              s.position[1] - best.position[1],
            ) > 0.1,
        ),
        alternatives: near.map((s) => s.position),
        evaluations: solutions.reduce((sum, s) => sum + s.evaluations, 0),
        candidateMinima: candidates.length,
        seeds: seeds.length,
      };
    }
    return {
      fit,
      objective,
      settings: { domain, gridSize, tolerance, maxIterations, starts },
    };
  }
  function moments(points, truth) {
    const n = points.length;
    if (n < 2) return null;
    const mean = [0, 0];
    points.forEach((p) => {
      mean[0] += p[0] / n;
      mean[1] += p[1] / n;
    });
    const bias = mean.map((v, i) => v - truth[i]),
      cov = [
        [0, 0],
        [0, 0],
      ],
      mse = [
        [0, 0],
        [0, 0],
      ];
    points.forEach((p) => {
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          cov[i][j] += ((p[i] - mean[i]) * (p[j] - mean[j])) / n;
          mse[i][j] += ((p[i] - truth[i]) * (p[j] - truth[j])) / n;
        }
    });
    const unbiasedCov = cov.map((row) => row.map((v) => (v * n) / (n - 1)));
    return {
      n,
      mean,
      bias,
      biasNorm: Math.hypot(...bias),
      cov,
      unbiasedCov,
      mse,
      meanVariance: (cov[0][0] + cov[1][1]) / 2,
      meanMSE: (mse[0][0] + mse[1][1]) / 2,
      rmsError: Math.sqrt((mse[0][0] + mse[1][1]) / 2),
      meanSE: [
        Math.sqrt(unbiasedCov[0][0] / n),
        Math.sqrt(unbiasedCov[1][1] / n),
      ],
    };
  }
  function wilson(k, n) {
    const z = 1.959963984540054,
      p = k / n,
      den = 1 + (z * z) / n,
      mid = (p + (z * z) / (2 * n)) / den,
      half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
    return [Math.max(0, mid - half), Math.min(1, mid + half)];
  }
  function summarize(records, truth, seed, bootstrap = 200) {
    const points = records.filter((r) => r.converged).map((r) => r.position),
      stats = moments(points, truth);
    const failed = records.length - points.length,
      boundary = records.filter((r) => r.boundary).length,
      ambiguous = records.filter((r) => r.ambiguous).length;
    const rates = {
      failed,
      boundary,
      ambiguous,
      total: records.length,
      failureCI: wilson(failed, records.length),
      boundaryCI: wilson(boundary, records.length),
      ambiguityCI: wilson(ambiguous, records.length),
    };
    if (!stats) return { stats, rates };
    const random = rng((seed ^ 0xa5a5a5a5) >>> 0),
      samples = { biasNorm: [], rmsError: [], meanVariance: [], meanMSE: [] };
    for (let b = 0; b < bootstrap; b++) {
      const m = moments(
        Array.from(
          { length: points.length },
          () => points[Math.floor(random() * points.length)],
        ),
        truth,
      );
      Object.keys(samples).forEach((k) => samples[k].push(m[k]));
    }
    const intervals = {};
    Object.entries(samples).forEach(([k, values]) => {
      values.sort((a, b) => a - b);
      intervals[k] = [
        values[Math.floor(0.025 * (bootstrap - 1))],
        values[Math.ceil(0.975 * (bootstrap - 1))],
      ];
    });
    return {
      stats,
      rates,
      intervals,
      bootstrap,
      uncertainty:
        "95% percentile bootstrap for successful estimates, Wilson intervals for rates; mean SE from unbiased sample covariance",
    };
  }
  async function simulate(
    c,
    truth,
    { N = c.N, trials = 200, seed = 20170110, ...options } = {},
    isCurrent = () => true,
    progress = () => {},
  ) {
    if (
      !Number.isInteger(N) ||
      N < 1 ||
      N > 100000 ||
      !Number.isInteger(trials) ||
      trials < 2 ||
      trials > 10000 ||
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 4294967295
    )
      throw RangeError("Invalid simulation count, trials or seed");
    const start = performance.now(),
      estimator = prepare(c, options);
    if (
      truth.length !== 2 ||
      truth.some(
        (v) => !Number.isFinite(v) || Math.abs(v) > estimator.settings.domain,
      )
    )
      throw RangeError("True emitter must lie in the declared MLE domain");
    const p = Array.from(F.prepare(c).probabilities(...truth).p),
      random = rng(seed),
      records = [];
    if (p.some((v) => !Number.isFinite(v)))
      throw RangeError("Undefined true probabilities");
    let checkpoint = performance.now();
    for (let i = 0; i < trials; i++) {
      if (!isCurrent()) return null;
      const counts = multinomial(N, p, random),
        result = estimator.fit(counts);
      records.push({ counts, ...result });
      if (performance.now() - checkpoint > 12 || i === trials - 1) {
        progress(i + 1, trials);
        await new Promise((resolve) => setTimeout(resolve, 0));
        checkpoint = performance.now();
      }
    }
    if (!isCurrent()) return null;
    const summary = summarize(records, truth, seed);
    return {
      version: "2.0",
      model: "conditional multinomial; fixed total detected N",
      estimator:
        "bounded multistart grid + pattern search MLE",
      config: JSON.parse(JSON.stringify(c)),
      effective_b: K.background(c),
      truth: [...truth],
      N,
      trials,
      seed,
      rng: "Mulberry32",
      settings: estimator.settings,
      records,
      ...summary,
      theory: K.evaluate(...truth, { ...c, N }),
      elapsed_ms: performance.now() - start,
      units: { position: "nm", covariance: "nm²", Fisher: "nm⁻²" },
    };
  }
  const api = {
    rng,
    multinomial,
    prepare,
    moments,
    summarize,
    simulate,
    wilson,
  };
  root.Estimator = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
}
installTCPEstimator();
