function installTCPModel() {
/* Pure scientific kernel. Units: nm, nm^-1, nm^-2. No UI or hidden geometry. */
(function (root) {
  "use strict";
  const RANK_RTOL = 1e-10;
  function geometry(L = 100, preset = "triangle+center") {
    if (preset === "line3")
      return [
        [-L / 2, 0],
        [0, 0],
        [L / 2, 0],
      ];
    const count = preset.startsWith("hexagon") ? 6 : 3;
    const q = Array.from({ length: count }, (_, i) => [
      (L / 2) * Math.cos((i * 2 * Math.PI) / count),
      (L / 2) * Math.sin((i * 2 * Math.PI) / count),
    ]);
    if (preset.endsWith("+center")) q.unshift([0, 0]);
    return q;
  }
  function optical(x, y, q, w, beam) {
    const a = (4 * Math.log(2)) / (w * w);
    return q.map(([qx, qy]) => {
      const dx = x - qx,
        dy = y - qy,
        rho2 = dx * dx + dy * dy;
      const envelope = beam === "quadratic" ? 1 : Math.exp(-a * rho2);
      const factor =
        2 * Math.E * a * envelope * (beam === "quadratic" ? 1 : 1 - a * rho2);
      return [Math.E * a * rho2 * envelope, factor * dx, factor * dy, rho2];
    });
  }
  function background(c) {
    if (c.bgMode !== "nominal") return c.b;
    return (
      optical(0, 0, c.q, c.w, c.beam).reduce(
        (s, z, i) => s + z[0] * c.weights[i],
        0,
      ) /
      (c.q.length * c.sbr)
    );
  }
  // Small symmetric eigensystem. det/lambda_max avoids trace-minus-gap cancellation.
  function eigen(a, b, d) {
    const hi = (a + d + Math.hypot(a - d, 2 * b)) / 2;
    const det = a * d - b * b;
    return [hi > 0 ? Math.max(0, det / hi) : 0, hi];
  }
  function evaluate(x, y, c) {
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !(c.N > 0) ||
      !Number.isFinite(c.N) ||
      !(c.w > 0) ||
      !Number.isFinite(c.w) ||
      !(c.b >= 0) ||
      !Number.isFinite(c.b) ||
      !["doughnut", "quadratic"].includes(c.beam) ||
      !["fixed", "nominal"].includes(c.bgMode) ||
      !Array.isArray(c.q) ||
      c.q.length < 2 ||
      c.weights.length !== c.q.length ||
      c.weights.some((v) => !(v > 0) || !Number.isFinite(v)) ||
      c.q.some((q) => q.length !== 2 || q.some((v) => !Number.isFinite(v))) ||
      (c.bgMode === "nominal" && (!(c.sbr > 0) || !Number.isFinite(c.sbr)))
    ) {
      throw new RangeError("Invalid scientific model configuration");
    }
    const b = background(c),
      optics = optical(x, y, c.q, c.w, c.beam);
    const means = optics.map((z, i) => z[0] * c.weights[i] + b);
    const total = means.reduce((s, z) => s + z, 0);
    if (!(total > 0))
      return {
        valid: false,
        rank: 0,
        fisher_rank: 0,
        reason: "zero total intensity",
      };
    const gs = optics.map((z, i) => [z[1] * c.weights[i], z[2] * c.weights[i]]);
    const sum = gs.reduce((s, z) => [s[0] + z[0], s[1] + z[1]], [0, 0]);
    const p = means.map((z) => z / total);
    const J = gs.map((z, i) => [
      (z[0] - p[i] * sum[0]) / total,
      (z[1] - p[i] * sum[1]) / total,
    ]);
    let xx = 0,
      xy = 0,
      yy = 0,
      jxx = 0,
      jxy = 0,
      jyy = 0;
    p.forEach((pi, i) => {
      const [u, v] = J[i];
      jxx += u * u;
      jxy += u * v;
      jyy += v * v;
      if (pi > 0) {
        xx += (c.N * u * u) / pi;
        xy += (c.N * u * v) / pi;
        yy += (c.N * v * v) / pi;
      }
    });
    const ev = eigen(xx, xy, yy),
      je = eigen(jxx, jxy, jyy);
    // Cauchy–Binet determinant avoids cancellation in nearly rank-one JᵀJ.
    let gramDet = 0;
    for (let i = 0; i < J.length; i++)
      for (let j = i + 1; j < J.length; j++) {
        const minor = J[i][0] * J[j][1] - J[i][1] * J[j][0];
        gramDet += minor * minor;
      }
    je[0] = je[1] > 0 ? gramDet / je[1] : 0;
    const sv = je.map(Math.sqrt);
    const rank = sv[1] > 0 ? (sv[0] > sv[1] * 1e-10 ? 2 : 1) : 0;
    const frank = ev[1] > 0 ? (ev[0] > ev[1] * RANK_RTOL ? 2 : 1) : 0;
    const nonregular = p.some((pi) => pi === 0);
    const underflow = optics.some((z) => z[0] === 0 && z[3] !== 0);
    // At the full-profile ring maximum every optical gradient can vanish.
    // Roundoff in 1-a*rho² must not create an enormous, apparently finite CRB.
    // Keep the raw derivatives/F for diagnosis; reject their inverse explicitly.
    const a = (4 * Math.log(2)) / (c.w * c.w);
    const stationary =
      c.beam === "doughnut" &&
      optics.every(
        (z) =>
          z[3] === 0 ||
          Math.abs(1 - a * z[3]) <= 8 * Number.EPSILON * Math.max(1, a * z[3]),
      );
    const invertible = frank === 2 && !underflow && !stationary;
    const result = {
      valid: invertible && !nonregular,
      invertible,
      rank: stationary ? 0 : rank,
      fisher_rank: stationary ? 0 : frank,
      numerical_stationary: stationary,
      nonregular,
      underflow,
      p,
      J,
      F: [
        [xx, xy],
        [xy, yy],
      ],
      eigenvalues: ev,
      singular_values: [sv[1], sv[0]],
      sbr: b > 0 ? (total - c.q.length * b) / (c.q.length * b) : Infinity,
      b,
      reason: stationary
        ? "Optical stationary configuration: first-order information below floating-point resolution"
        : underflow
          ? "Numerical intensity underflow"
          : nonregular
            ? "Nonregular probability zero"
            : frank < 2
              ? "Singular or numerically ill-conditioned F"
              : "Regular local CRB",
    };
    if (invertible) {
      const det = ev[0] * ev[1];
      const cov = [
        [yy / det, -xy / det],
        [-xy / det, xx / det],
      ];
      Object.assign(result, {
        convention_cov: cov,
        convention_sigma: Math.sqrt((1 / ev[0] + 1 / ev[1]) / 2),
        sigma_major: 1 / Math.sqrt(ev[0]),
        sigma_minor: 1 / Math.sqrt(ev[1]),
        isotropy: Math.sqrt(ev[0] / ev[1]),
        condition: ev[1] / ev[0],
        angle: 0.5 * Math.atan2(-2 * xy, yy - xx),
      });
      if (!nonregular)
        Object.assign(result, { cov, mean_sigma: result.convention_sigma });
    }
    return result;
  }
  const api = { geometry, optical, background, evaluate, eigen, RANK_RTOL };
  root.MINFLUX = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
}
installTCPModel();
