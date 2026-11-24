/* Pure linked-profile calculations. All coordinates in nm; no UI or canvas. */
(function (root) {
  "use strict";
  const Fields = root.Fields || require("./field.js");
  const metrics = {
    sigma: { title: "Mean CRB σ̃", units: "nm", logarithmic: true },
    iso: {
      title: "Directional isotropy",
      units: "dimensionless",
      logarithmic: false,
    },
    condition: {
      title: "log₁₀ κ(F)",
      units: "dimensionless",
      logarithmic: false,
    },
    normalized: {
      title: "Normalized CRB σ̃√N/L",
      units: "dimensionless",
      logarithmic: true,
    },
  };
  function profile(c, x, metric, extent, n = 181) {
    if (!metrics[metric] || !(extent > 0) || n < 2)
      throw new RangeError("Invalid profile settings");
    const kernel = Fields.prepare(c),
      sample = new Float64Array(7);
    const values = new Float64Array(n),
      y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      y[i] = -extent + (i * 2 * extent) / (n - 1);
      kernel.sample(x, y[i], sample);
      values[i] = sample[3]
        ? NaN
        : metric === "sigma"
          ? sample[0] / Math.sqrt(c.N)
          : metric === "iso"
            ? sample[1]
            : metric === "condition"
              ? sample[2]
              : sample[0] / c.L;
    }
    return { x, y, values, metric, extent };
  }
  const api = { metrics, profile };
  root.Diagnostics = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
