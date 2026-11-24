function installTCPField() {
/* Per-point field sampling uses Float64. Live and final fields differ only in grid spacing. */
(function (root) {
  "use strict";
  const K = root.MINFLUX || require("./model.js");
  const { exp, hypot, sqrt, log10, max, abs } = Math;
  const STATIONARY_RTOL = 8 * Number.EPSILON;
  function prepare(c, optics = null) {
    K.evaluate(1, 1, c); // Validate once, outside the pixel loop.
    const count = c.q.length,
      b = K.background(c);
    const a = (4 * Math.log(2)) / (c.w * c.w),
      ea = Math.E * a;
    const quadratic = c.beam === "quadratic";
    const m = new Float64Array(count),
      gx = new Float64Array(count),
      gy = new Float64Array(count);
    const p = new Float64Array(count);
    const summary = {
      p,
      total: 0,
      sx: 0,
      sy: 0,
      underflow: false,
      stationary: false,
    };
    function probabilities(x, y, gridIndex = -1) {
      let total = 0,
        sx = 0,
        sy = 0,
        underflow = false,
        stationary = !quadratic;
      for (let i = 0; i < count; i++) {
        const dx = x - c.q[i][0],
          dy = y - c.q[i][1],
          r2 = dx * dx + dy * dy;
        stationary &&=
          r2 === 0 || abs(1 - a * r2) <= STATIONARY_RTOL * max(1, a * r2);
        const cached = gridIndex >= 0 ? optics?.[i] : null;
        let signal, radial;
        if (cached?.ready[gridIndex]) {
          signal = cached.values[2 * gridIndex];
          radial = cached.values[2 * gridIndex + 1];
        } else {
          const envelope = quadratic ? 1 : exp(-a * r2);
          signal = ea * r2 * envelope;
          radial = 2 * ea * envelope * (quadratic ? 1 : 1 - a * r2);
          if (cached) {
            cached.values[2 * gridIndex] = signal;
            cached.values[2 * gridIndex + 1] = radial;
            cached.ready[gridIndex] = 1;
          }
        }
        const factor = radial * c.weights[i];
        m[i] = signal * c.weights[i] + b;
        gx[i] = factor * dx;
        gy[i] = factor * dy;
        total += m[i];
        sx += gx[i];
        sy += gy[i];
        underflow ||= signal === 0 && r2 !== 0;
      }
      for (let i = 0; i < count; i++) p[i] = m[i] / total;
      // This view is reused, just like p. Callers must copy values they retain.
      summary.total = total;
      summary.sx = sx;
      summary.sy = sy;
      summary.underflow = underflow;
      summary.stationary = stationary;
      return summary;
    }
    // Output: per-photon sigma, isotropy, log10(condition), validity mask,
    // per-photon major/minor sigma, covariance-major angle in radians.
    function sample(
      x,
      y,
      out = new Float64Array(7),
      offset = 0,
      gridIndex = -1,
    ) {
      const { total, sx, sy, underflow, stationary } = probabilities(
        x,
        y,
        gridIndex,
      );
      let xx = 0,
        xy = 0,
        yy = 0,
        zero = false;
      for (let i = 0; i < count; i++) {
        const u = (gx[i] - p[i] * sx) / total,
          v = (gy[i] - p[i] * sy) / total;
        if (p[i] > 0) {
          xx += (u * u) / p[i];
          xy += (u * v) / p[i];
          yy += (v * v) / p[i];
        } else zero = true;
      }
      const high = (xx + yy + hypot(xx - yy, 2 * xy)) / 2;
      const low = high > 0 ? max(0, (xx * yy - xy * xy) / high) : 0;
      const status =
        !(total > 0) || !Number.isFinite(total) || underflow
          ? 3
          : stationary
            ? 4
            : zero
              ? 2
              : !(low > high * K.RANK_RTOL && high > 0)
                ? 1
                : 0;
      out[offset + 3] = status;
      out[offset] = status ? NaN : sqrt((1 / low + 1 / high) / 2);
      out[offset + 1] = status ? NaN : sqrt(low / high);
      out[offset + 2] = status ? NaN : log10(high / low);
      if (out.length >= offset + 7) {
        out[offset + 4] = status ? NaN : 1 / sqrt(low);
        out[offset + 5] = status ? NaN : 1 / sqrt(high);
        out[offset + 6] = 0.5 * Math.atan2(-2 * xy, yy - xx);
      }
      return out;
    }
    return { probabilities, sample, b };
  }
  // Reuse unchanged exposure optics across a vertex drag. Probabilities, their
  // quotient-rule gradients and F are always recomputed from all exposures.
  // No subtractive updates of summed intensities or Fisher entries are used.
  // Entries are filled lazily so cancelled jobs never expose uncomputed cells.
  function prepareGrid(c, n, extent, cache) {
    const optics = c.q.map((q) => {
      const key = JSON.stringify([q, c.w, c.beam, n, extent]);
      let entry = cache.get(key);
      if (!entry) {
        entry = {
          values: new Float64Array(n * n * 2),
          ready: new Uint8Array(n * n),
        };
        cache.set(key, entry);
        // Bound bytes as well as count because a fine-grid beam uses more space.
        let bytes = 0;
        for (const v of cache.values()) bytes += v.values.byteLength + v.ready.byteLength;
        while (cache.size > 1 && (cache.size > 32 || bytes > 16 * 1024 * 1024)) {
          const oldest = cache.keys().next().value, v = cache.get(oldest);
          bytes -= v.values.byteLength + v.ready.byteLength;
          cache.delete(oldest);
        }
      } else {
        cache.delete(key);
        cache.set(key, entry);
      }
      return entry;
    });
    const kernel = prepare(c, optics);
    return (row, col, out) =>
      kernel.sample(
        -extent + (col * (2 * extent)) / (n - 1),
        extent - (row * (2 * extent)) / (n - 1),
        out,
        0,
        row * n + col,
      );
  }
  function grid(c, n = 101, extent = 90, cache = new Map()) {
    const prepared = prepareGrid(c, n, extent, cache),
      data = new Float64Array(n * n * 4),
      cell = new Float64Array(7);
    for (let row = 0; row < n; row++)
      for (let col = 0; col < n; col++) {
        prepared(row, col, cell);
        const offset = 4 * (row * n + col);
        for (let k = 0; k < 4; k++) data[offset + k] = cell[k];
      }
    return { n, data, extent };
  }
  const api = { prepare, prepareGrid, grid };
  root.Fields = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
}
installTCPField();
