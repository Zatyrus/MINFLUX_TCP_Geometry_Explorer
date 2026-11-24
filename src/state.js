/* Editor transitions for model configurations and history. */
(function (root) {
  "use strict";
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function defaults(N = 100) {
    return {
      L: 100,
      N,
      w: 360,
      b: 0,
      bgMode: "fixed",
      sbr: 10,
      beam: "doughnut",
      preset: "triangle+center",
      q: root.MINFLUX.geometry(),
      weights: [1, 1, 1, 1],
    };
  }
  function scale(c, L) {
    const ratio = L / c.L;
    c.q = c.q.map((z) => z.map((v) => v * ratio));
    c.L = L;
  }
  function move(c, i, x, y, snap = false) {
    if (snap) {
      const a = Math.atan2(y, x);
      x = (c.L / 2) * Math.cos(a);
      y = (c.L / 2) * Math.sin(a);
    }
    c.q[i] = [x, y];
    c.preset = "custom";
  }
  // K is capped for interactive responsiveness. Fixed N is redistributed over
  // the new exposure set; adding an exposure does not add photons to the budget.
  const MIN_SPOTS = 2,
    MAX_SPOTS = 16;
  function add(c) {
    if (c.q.length >= MAX_SPOTS) return false;
    const angle = c.q.length * Math.PI * (3 - Math.sqrt(5));
    c.q.push([(c.L / 2) * Math.cos(angle), (c.L / 2) * Math.sin(angle)]);
    c.weights.push(1);
    c.preset = "custom";
    return true;
  }
  function remove(c, index) {
    if (
      c.q.length <= MIN_SPOTS ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= c.q.length
    )
      return false;
    c.q.splice(index, 1);
    c.weights.splice(index, 1);
    c.preset = "custom";
    return true;
  }
  function pointerTarget(c, emitter, x, y, hitRadius, mode = "auto") {
    if (
      mode === "emitter" ||
      Math.hypot(x - emitter[0], y - emitter[1]) <= hitRadius
    )
      return -1;
    let target = -1,
      dist = hitRadius;
    c.q.forEach((z, i) => {
      const d = Math.hypot(x - z[0], y - z[1]);
      if (d < dist) {
        target = i;
        dist = d;
      }
    });
    return target;
  }
  function history(initial) {
    let back = [],
      forward = [],
      current = clone(initial);
    return {
      commit(value) {
        if (JSON.stringify(value) === JSON.stringify(current)) return;
        back.push(current);
        if (back.length > 60) back.shift();
        current = clone(value);
        forward = [];
      },
      undo() {
        if (!back.length) return clone(current);
        forward.push(current);
        current = back.pop();
        return clone(current);
      },
      redo() {
        if (!forward.length) return clone(current);
        back.push(current);
        current = forward.pop();
        return clone(current);
      },
      get canUndo() {
        return back.length > 0;
      },
      get canRedo() {
        return forward.length > 0;
      },
    };
  }
  const api = {
    clone,
    defaults,
    scale,
    move,
    add,
    remove,
    MIN_SPOTS,
    MAX_SPOTS,
    pointerTarget,
    history,
  };
  root.Editor = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
