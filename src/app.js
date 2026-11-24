/* Interactive plots, controls and export. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const isPressed = id => $(id).getAttribute("aria-pressed") === "true";
  const setPressed = (id, value) => $(id).setAttribute("aria-pressed", String(value));

  const K = MINFLUX,
    E = Editor;
  const SIZE = 600,
    PAD = 50,
    PLOT = 510;
  let EXTENT = 90;
  const nativeSpotColors = [
    "#087f93",
    "#b77509",
    "#c73558",
    "#7959a3",
    "#087758",
    "#c05b3f",
    "#52697d",
  ];
  const rgbBytes = hex => hex.slice(1).match(/../g).map(pair => parseInt(pair,16));
const signedNormal = { negative: "#127885", zero: "#f5f5f5", positive: "#b54f14" };
const signedAccessible = MINFLUXPalette.roles(false);
function signedTable(colors) {
  const [negative,zero,positive] = [colors.negative,colors.zero,colors.positive].map(rgbBytes);
  return Array.from({length:513},(_,i)=>{
    const value=(i-256)/256, weight=Math.abs(value), end=value<0?negative:positive;
    return end.map((channel,j)=>Math.round(zero[j]+(channel-zero[j])*weight));
  });
}
const signedNormalTable=signedTable(signedNormal), signedAccessibleTable=signedTable(signedAccessible);
function comparisonColor(value) {
  const index=Math.max(0,Math.min(512,Math.round(256*(1+value))));
  return (colorBlind?signedAccessibleTable:signedNormalTable)[index];
}
function maskColor(index,width) {
  if (!colorBlind) return [221,226,232];
  // The diagonal band distinguishes missing cells from every continuous Cividis level.
  const band=(index%width+Math.floor(index/width))%6;
  return band<2 ? [109,118,127] : [229,233,235];
}

function undefinedKey(x, baseline) {
  const fill = colorBlind ? "#e5e9eb" : "#dde2e8";
  const strokes = colorBlind
    ? '<path d="M0 5L5 0M0 12L12 0M7 12L16 3" fill="none" stroke="#6d767f" stroke-width="2"/>'
    : "";
  return `<g class="undefined-key" transform="translate(${x} ${baseline-12})"><rect width="16" height="12" fill="${fill}" stroke="#7b848a"/>${strokes}<text x="22" y="12" font-size="16">Undefined</text></g>`;
}

  let COLORS = nativeSpotColors;
  // Select the higher-contrast ink for each numbered marker, including exports.
  function markerInk(hex) {
    const linear = hex.slice(1).match(/../g).map((pair) => {
      const s = parseInt(pair, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722 > .179 ? "#000000" : "#ffffff";
  }
  const X = (x) => PAD + ((x + EXTENT) * PLOT) / (2 * EXTENT);
  const Y = (y) => PAD + ((EXTENT - y) * PLOT) / (2 * EXTENT);
  const productVersion = "0.1.1";
  let configs = [E.defaults(), E.defaults(400)];
  // Editing coordinates changes c.preset to custom. Keep the last selected
  // predefined shape independently for each configuration's Reset TCP action.
  const lastPredefinedTCP = configs.map((c) => c.preset);
  let emitter = [9, -8],
    emitterB = [9, -8],
    linkEmitter = true,
    linkAcquisition = false,
    difference = "off",
    active = 0,
    comparison = false,
    advanced = false,
    monteCarlo = false;
  let workspaceTab = "exploreTab";
  let metric = "sigma",
    colorMode = "locked",
    spacing = 18,
    mag = 1;
  const defaultStyle = {
    cmap: "viridis",
    lineWidth: 1,
    fillAlpha: 0.1,
    lattice: true,
    colorA: "#145e98",
    colorB: "#7959a3",
    emitterColor: "#b64e0e",
    panelColor: "#f5f9fb",
    windowScale: 1,
    fontSize: 20,
    markerSize: 1,
    grid: false,
    figureStyle: "native",
    fontFamily: "DejaVu Sans",
  };
  let style = { ...defaultStyle };
  const mcDimensionInputs = {markerSize: "mcMarkerSize", lineWidth: "mcLineWidth", backdropWidth: "mcBackdropWidth"};
  const mcColorInputs = Array.from(document.querySelectorAll("input[data-mc-color]"));
  function defaultMCAppearance(analytical = defaultStyle) {
    return {colors: {}, markerSize: analytical.markerSize, lineWidth: 2.4, backdropWidth: analytical.lineWidth};
  }
  let mcAppearance = defaultMCAppearance();
  const copyMCAppearance = () => ({...mcAppearance, colors: {...mcAppearance.colors}});
  let theme = "light";
  let colorBlind = false,
    previousColors = null;
  let familyPlotInk = "", familyPlotSurface = "";
  function readFamilyFrameColors() {
    const root = document.documentElement;
    if (!root || typeof getComputedStyle !== "function") return;
    root.dataset.familyDark = String(theme === "dark");
    root.dataset.familyCb = String(colorBlind);
    const css = getComputedStyle(root);
    familyPlotInk = css.getPropertyValue("--mf-plot-ink").trim();
    familyPlotSurface = css.getPropertyValue("--mf-plot-surface").trim();
  }
  const nativeInk = () =>
    theme === "dark"
      ? "#d7e5ef"
      : style.figureStyle === "matplotlib"
        ? "#000000"
        : "#4b6579";
  const ink = () => style.figureStyle === "native" && familyPlotInk ? familyPlotInk : nativeInk();
  const nativePanelBackground = () =>
    theme === "dark" &&
    (style.panelColor === defaultStyle.panelColor ||
      style.figureStyle === "matplotlib")
      ? "#172b3a"
      : style.figureStyle === "matplotlib"
        ? "#ffffff"
        : style.panelColor;
  const panelBackground = () =>
    style.figureStyle === "native" && style.panelColor === defaultStyle.panelColor && familyPlotSurface
      ? familyPlotSurface : nativePanelBackground();
  const exportInk = () => (theme === "dark" ? "#d7e5ef" : "#000000");
  const exportBackground = () => (theme === "dark" ? "#142b3b" : "#ffffff");
  function automaticSimulationColors() {
    const dark = theme === "dark";
    const paint = MINFLUXPalette.roles(dark);
    return {
      estimates: dark ? "#eceeef" : "#c6c8ca",
      ambiguous: colorBlind ? paint.highlight : dark ? "#f1b14e" : "#a36009",
      mean: colorBlind ? paint.mean : dark ? "#c7a5f3" : "#7959a3",
      empirical: colorBlind ? paint.observed : dark ? "#c7a5f3" : "#a17ad0",
      theory: colorBlind ? paint.bound : dark ? "#66c9cf" : "#087f93",
      truth: style.emitterColor,
      backdrop: ellipseColor(configs[active]),
    };
  }
  function simulationColors() {
    const colors = { ...automaticSimulationColors(), ...mcAppearance.colors };
    // A slim opposing rim keeps a pale point visible on white paper and on
    // the covariance strokes. It follows a user-selected fill as well.
    colors.estimateOutline = markerInk(colors.estimates) === "#000000"
      ? (theme === "dark" ? "#333739" : "#202224")
      : "#f3f4f5";
    return colors;
  }
  const ellipseColor = (c) => {
    const color = c === configs[1] ? style.colorB : style.colorA;
    return theme === "dark" &&
      color === (c === configs[1] ? defaultStyle.colorB : defaultStyle.colorA)
      ? c === configs[1]
        ? "#c7a5f3"
        : "#65bde6"
      : color;
  };
  const gridSpacing = () =>
    spacing * (EXTENT < 90 ? EXTENT / 90 : Math.ceil(EXTENT / 90));
  const ticks = () =>
    EXTENT === 90
      ? [-80, -40, 0, 40, 80]
      : [-1, -0.5, 0, 0.5, 1].map((t) => t * EXTENT);
  function updateExtent() {
    if (drag) return; // Keep the coordinate transform fixed throughout a drag.
    const visible = comparison ? configs : [configs[0]];
    const maximum = Math.max(
      ...visible
        .flatMap((c, i) => [...c.q.flat(), ...position(i)])
        .map(Math.abs),
    );
    const fitted =
      $("fieldView").value === "fit"
        ? Math.max(3, Math.ceil(maximum / 0.9))
        : Math.max(90, 10 * Math.ceil(maximum / 9));
    EXTENT = Math.max(1, fitted * style.windowScale);
    for (const id of ["emitterX", "emitterY"]) {
      $(id).min = -EXTENT;
      $(id).max = EXTENT;
    }
  }
  let selectedProbe = 0,
    drag = null,
    frame = 0,
    settleTimer,
    pendingSpatial = false;
  let fields = null,
    requestKey = "",
    requestId = 0,
    pending = false;
  const PREVIEW_GRID = 31, MIDDLE_GRID = 101, FINAL_GRID = 301;
  let lastResolution = PREVIEW_GRID;
  let history = E.history(configs);
  const position = (i) => (i === 1 && !linkEmitter ? emitterB : emitter);
  function setPosition(p, i = active) {
    if (i === 1 && !linkEmitter) emitterB = p;
    else emitter = p;
    invalidateSimulation();
  }
  const canvasKeys = new Map();
  const overlayKeys = new Map();
  let rasterSettleTimer = 0;
  $("explorerPane").addEventListener("input", event => {
    if (event.target.type !== "range") return;
    clearTimeout(rasterSettleTimer);
    rasterSettleTimer = setTimeout(() => {
      rasterSettleTimer = 0;
      if ($("explorerPane").hidden) return;
      drawMaps();
      if (monteCarlo) {
        if (simulationResult) drawSimulation(simulationResult, false);
        else drawSimulationPreview();
      }
    }, 180);
  }, true);
  let tableKey = "",
    profileKey = "";
  let requestedExtent = 90;

  const controlIds = ["preset", "L", "N", "bg", "beam", "w", "bgMode", "sbr"];

  // Each cached Float64 field is independent of N. Yield according to elapsed time.
  async function calculate(request, isCurrent, cache) {
    if (!isCurrent(request.id)) return null;
    const started = performance.now(),
      output = [];
    const extent = request.extent || 90;
    cache.optics ??= new Map();
    for (const c of request.configs) {
      const geometry = [c.q, c.weights, c.w, c.beam, MINFLUX.background(c), extent];
      const cacheKey = resolution => JSON.stringify([geometry, resolution]);
      const key = cacheKey(request.resolution);
      if (cache.has(key)) {
        output.push(cache.get(key));
        continue;
      }
      const n = request.resolution,
        data = new Float64Array(n * n * 4);
      const sample = Fields.prepareGrid(c, n, extent, cache.optics),
        cell = new Float64Array(7);
      // A settled 301² field contains the 101² field at every third point on both axes.
      const previous = request.previousResolution ? cache.get(cacheKey(request.previousResolution)) : null;
      const stride = previous ? (n - 1) / (previous.n - 1) : 0;
      let checkpoint = performance.now();
      for (let row = 0; row < n; row++) {
        const reuseRow = previous && Number.isInteger(stride) && row % stride === 0;
        for (let col = 0; col < n; col++) {
          const offset = 4 * (row * n + col);
          if (reuseRow && col % stride === 0) {
            const original = 4 * (row / stride * previous.n + col / stride);
            for (let k = 0; k < 4; k++) data[offset + k] = previous.data[original + k];
            continue;
          }
          sample(row, col, cell);
          for (let k = 0; k < 4; k++) data[offset + k] = cell[k];
        }
        if (performance.now() - checkpoint > 6) {
          await new Promise((resolve) => setTimeout(resolve, 0));
          if (!isCurrent(request.id)) return null;
          checkpoint = performance.now();
        }
      }
      if (!isCurrent(request.id)) return null;
      const field = { n, data, extent };
      cache.set(key, field);
      if (cache.size > 6) cache.delete(cache.keys().next().value);
      output.push(field);
    }
    return {
      id: request.id,
      key: request.key,
      output,
      ms: performance.now() - started,
      resolution: request.resolution,
    };
  }
  const modelSource = [installTCPModel, installTCPField]
    .map(initialize => '(' + initialize.toString() + ')();').join('\n');
  let worker;
  try {
    const source =
      modelSource +
      "\nconst cache=new Map(); let newest=0; const calculate=" +
      calculate.toString() +
      "; onmessage=async e=>{const r=e.data;newest=r.id;if(r.cancel)return;try{const a=await calculate(r,id=>id===newest,cache);if(a)postMessage(a)}catch(err){postMessage({id:r.id,key:r.key,error:String(err)})}};";
    const url = URL.createObjectURL(
      new Blob([source], { type: "text/javascript" }),
    );
    worker = new Worker(url);
    URL.revokeObjectURL(url);
  } catch (_) {
    worker = null;
  }
  const fallbackCache = new Map();
  const previewOptics = new Map();
  const previewFields = new Map();
  const displayFields = new Map();
  const displayKey = (c) => JSON.stringify([fieldKey(c), EXTENT]);
  function fieldKey(c) {
    return [c.q, c.weights, c.w, c.beam, K.background(c)];
  }
  function visibleFieldKey() {
    return JSON.stringify([(comparison ? configs : [configs[0]]).map(fieldKey), EXTENT]);
  }
  function accept(result, paint = true) {
    if (!result || result.id !== requestId || result.key !== requestKey || result.key !== visibleFieldKey()) return;
    $("renderStatus").parentElement?.classList.toggle("field-error", !!result.error);
    if (result.error) {
      fieldFailure = String(result.error);
      updateWarnings();
      $("renderStatus").textContent = "Field error: " + result.error;
      return;
    }
    fields = result;
    fieldFailure = "";
    pending = result.resolution !== FINAL_GRID;
    result.output.forEach((field, i) => {
      const key = displayKey(configs[i]), previous = displayFields.get(key);
      // An unchanged comparison partner can retain its finest completed field.
      displayFields.delete(key);
      displayFields.set(key, previous && previous.n > field.n ? previous : field);
    });
    while (displayFields.size > 6) displayFields.delete(displayFields.keys().next().value);
    updateWarnings();
    const stage = result.resolution === FINAL_GRID ? "Complete" : result.resolution === PREVIEW_GRID ? "Preview" : "Refining";
    $("renderStatus").textContent = `${stage} · ${result.resolution} × ${result.resolution}${worker ? "" : " · cooperative fallback"}`;
    if (paint && !$("explorerPane").hidden) drawMaps();
    if ($("exportTab").getAttribute("aria-selected") === "true") refreshExport();
    if (!pending) return;
    // First let the preview paint. A numerical edit cancels both the timer and the obsolete job.
    const next = result.resolution === PREVIEW_GRID ? MIDDLE_GRID : FINAL_GRID;
    settleTimer = setTimeout(() => {
      if (result.id === requestId && result.key === visibleFieldKey()) requestFieldStage(next);
    }, next === MIDDLE_GRID ? 140 : 24);
  }
  if (worker) {
    worker.onmessage = (e) => accept(e.data);
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      if (pending && !pendingSpatial && lastResolution !== PREVIEW_GRID) requestFieldStage(lastResolution);
    };
  }
  function requestFieldStage(resolution, paint = true) {
    const visible = comparison ? configs : [configs[0]];
    const request = {id: ++requestId, key: requestKey, configs: E.clone(visible), resolution, extent: EXTENT};
    lastResolution = resolution;
    if (resolution === PREVIEW_GRID) {
      const output = visible.map(c => {
        const key = displayKey(c);
        const field = previewFields.get(key) || Fields.grid(c, PREVIEW_GRID, EXTENT, previewOptics);
        previewFields.delete(key);
        previewFields.set(key, field);
        while (previewFields.size > 8) previewFields.delete(previewFields.keys().next().value);
        return field;
      });
      accept({...request, output}, paint);
      return;
    }
    updateCalculationStatus();
    $("renderStatus").textContent = `Refining · calculating ${resolution} × ${resolution} samples…`;
    if (resolution === FINAL_GRID) request.previousResolution = MIDDLE_GRID;
    if (worker) worker.postMessage(request);
    else calculate(request, id => id === requestId, fallbackCache)
      .then(accept)
      .catch(error => accept({id: request.id, key: request.key, error: String(error)}));
  }
  function startFields(paint = true) {
    const key = visibleFieldKey();
    if (key === requestKey && !fieldFailure) return;
    clearTimeout(settleTimer);
    requestKey = key;
    pendingSpatial = false;
    requestedExtent = EXTENT;
    pending = true;
    fieldFailure = "";
    const retained = (comparison ? configs : [configs[0]]).map(c => displayFields.get(displayKey(c)));
    if (retained.every(f => f?.n === FINAL_GRID)) {
      lastResolution = FINAL_GRID;
      accept({id: ++requestId, key, resolution: FINAL_GRID, output: retained}, paint);
    } else {
      requestFieldStage(PREVIEW_GRID, paint);
    }
  }
  function schedule(spatial = true) {
    invalidateSimulation();
    if (!pendingSpatial && (!requestKey || (spatial || requestedExtent !== EXTENT) && requestKey !== visibleFieldKey())) {
      clearTimeout(settleTimer);
      // Invalidate before the next animation frame, even while an edit has no preview yet.
      ++requestId;
      if (worker && pending && lastResolution > PREVIEW_GRID) worker.postMessage({id:requestId, cancel:true});
      requestKey = "";
      pendingSpatial = pending = true;
      lastResolution = PREVIEW_GRID;
      fieldFailure = "";
      updateCalculationStatus();
    }
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      if (pendingSpatial) startFields(false);
      render();
    });
  }
  function finish() {
    if (linkAcquisition)
      ["N", "b", "beam", "w", "bgMode", "sbr"].forEach(
        (k) => (configs[1 - active][k] = configs[active][k]),
      );
    history.commit(configs);
    syncControls();
    schedule();
  }
  function setSettingsLevel(isAdvanced) {
    advanced = isAdvanced;
    document.body.classList.toggle("advanced", advanced);
    $("basicTab").setAttribute("aria-pressed", String(!advanced));
    $("advancedTab").setAttribute("aria-pressed", String(advanced));
  }
  $("basicTab").onclick = () => setSettingsLevel(false);
  $("advancedTab").onclick = () => setSettingsLevel(true);
  function setTab(id, keepExportScope = false) {
    if (id === "basicTab" || id === "advancedTab") {
      setSettingsLevel(id === "advancedTab");
      id = "exploreTab";
    }
    const tabs = [
      "exploreTab",
      "comparisonTab",
      "monteCarloTab",
      "helpTab",
      "experimentsTab",
      "scienceTab",
      "exportTab",
    ];
    tabs.forEach((t) => {
      $(t).setAttribute("aria-selected", String(t === id));
      $(t).tabIndex = t === id ? 0 : -1;
    });
    const exploring = ["exploreTab", "comparisonTab", "monteCarloTab"].includes(
      id,
    );
    $("explorerPane").hidden = !exploring;
    ["help", "experiments", "science", "export"].forEach(
      (name) => ($(name + "Pane").hidden = id !== name + "Tab"),
    );
    if (id === "exportTab") {
      exportWorkspaceComparison = workspaceTab === "comparisonTab";
      if (!keepExportScope && lastExportWorkspace !== workspaceTab)
        $("exportScope").value = workspaceTab === "monteCarloTab" ? "simulation" : exportWorkspaceComparison ? "comparison" : "single";
      lastExportWorkspace = workspaceTab;
      configureExport();
    }
    if (exploring) {
      workspaceTab = id;
      const wasComparison = comparison;
      comparison = id === "comparisonTab";
      monteCarlo = id === "monteCarloTab";
      if (!comparison) active = 0;
      setSettingsLevel(advanced);
      document.body.classList.toggle("comparison", comparison);
      document.body.classList.toggle("monte-carlo", monteCarlo);
      // Entering Comparison always opens its four analytical panels, even if
      // the previous workspace was displaying a Monte Carlo realization.
      $("analysisMode").value = monteCarlo ? "simulation" : "analytical";
      simulationMode();
      $("explorerPane").setAttribute("aria-labelledby", id);
      syncControls();
      schedule(wasComparison !== comparison);
    }
  }
  function selectWorkspaceTab(id) {
    const fragments = {exploreTab: 'explore', comparisonTab: 'comparison', monteCarloTab: 'monte-carlo',
      helpTab: 'help', experimentsTab: 'experiments', scienceTab: 'science', exportTab: 'export'};
    const hash = '#' + fragments[id];
    if (location.hash !== hash) {
      try { history.pushState(history.state, '', hash); } catch (_) { location.hash = hash; }
    }
    setTab(id);
  }
  [
    "exploreTab",
    "comparisonTab",
    "monteCarloTab",
    "helpTab",
    "experimentsTab",
    "scienceTab",
    "exportTab",
  ].forEach((id, i, ids) => {
    $(id).onclick = () => selectWorkspaceTab(id);
    $(id).onkeydown = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const next =
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? ids.length - 1
            : (i + (e.key === "ArrowRight" ? 1 : ids.length - 1)) % ids.length;
      selectWorkspaceTab(ids[next]);
      $(ids[next]).focus();
    };
  });

  function syncNumericInputs() {
    for (const number of document.querySelectorAll?.("input[data-range]") ||
      []) {
      const slider = $(number.dataset.range);
      if (document.activeElement !== number) number.value = slider.value;
      number.disabled = slider.disabled;
    }
  }
  // All parameter entry paths reuse the existing input/change handlers, so
  // scaling, acquisition links, history and field invalidation stay identical.
  for (const number of document.querySelectorAll?.("input[data-range]") || []) {
    const slider = $(number.dataset.range);
    const apply = (commit = false) => {
      if (number.value.trim() === "" || !Number.isFinite(+number.value)) {
        if (commit) number.value = slider.value;
        return;
      }
      if (!commit && !number.checkValidity()) return;
      const min = +slider.min,
        max = +slider.max,
        step = +slider.step || 1;
      const value = Math.max(
        min,
        Math.min(max, min + Math.round((+number.value - min) / step) * step),
      );
      slider.value = Number(value.toFixed(8));
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      if (commit) {
        number.value = slider.value;
        slider.dispatchEvent(new Event("change", { bubbles: true }));
      }
    };
    number.addEventListener("input", () => apply());
    number.addEventListener("change", () => apply(true));
    slider.addEventListener("input", syncNumericInputs);
    for (const input of [slider, number])
      input.addEventListener(
        "wheel",
        (e) => {
          if (slider.disabled || document.activeElement !== input || !e.deltaY)
            return;
          e.preventDefault();
          number.value =
            +slider.value + (e.deltaY < 0 ? 1 : -1) * (+slider.step || 1);
          apply(true);
        },
        { passive: false },
      );
  }
  function syncControls() {
    window.MFInterface?.syncRanges && queueMicrotask(window.MFInterface.syncRanges);
    updateExtent();
    const c = configs[active];
    controlIds.forEach((id) => {
      $(id).value = id === "bg" ? c.b * 100 : c[id];
    });
    $("Lval").textContent = `${c.L} nm`;
    $("Nval").textContent = c.N;
    $("bgval").textContent = `${(K.background(c) * 100).toFixed(2)}% peak`;
    $("wval").textContent = `${c.w} nm`;
    $("sbrval").textContent = c.sbr;
    $("bg").disabled = c.bgMode === "nominal";
    $("sbr").disabled = c.bgMode !== "nominal";
    syncNumericInputs();
    $("emitterX").value = position(active)[0].toFixed(2);
    $("emitterY").value = position(active)[1].toFixed(2);
    $("comparisonControls").hidden = !comparison;
    $("analysisMode").disabled = comparison;
    $("simulationControls").hidden = !monteCarlo;
    $("editConfig").value = active;
    $("undo").disabled = !history.canUndo;
    $("redo").disabled = !history.canRedo;
    selectedProbe = Math.min(selectedProbe, c.q.length - 1);
    $("addSpot").disabled = c.q.length >= E.MAX_SPOTS;
    $("removeSpot").disabled = c.q.length <= E.MIN_SPOTS;
    $("spotCount").textContent =
      `${c.q.length} scouting spots · fixed total N=${c.N}`;
    const spotKey = `${active}:${c.q.length}`;
    if ($("selectedSpot").dataset.key !== spotKey) {
      $("selectedSpot").innerHTML = c.q
        .map((_, i) => `<option value="${i}">Spot ${i}</option>`)
        .join("");
      $("selectedSpot").dataset.key = spotKey;
    }
    $("selectedSpot").value = selectedProbe;
    const nextTable = JSON.stringify([active, c.q, c.weights]);
    // Avoid replacing the exact-coordinate form while pointer events arrive.
    // Its current values are populated on release or when the disclosure opens.
    if (drag || !$("geometryDetails").open) return;
    if (nextTable === tableKey) return;
    tableKey = nextTable;
    $("probeTable").innerHTML =
      '<table><caption class="small">Configuration ' +
      "AB"[active] +
      " · exact minima (nm) & relative signal gains</caption><thead><tr><th>Spot</th><th>x (nm)</th><th>y (nm)</th><th>Gain</th><th>Action</th></tr></thead><tbody>" +
      c.q
        .map(
          (q, i) =>
            `<tr><td><span class="spot-index" style="background:${COLORS[i % COLORS.length]};color:${markerInk(COLORS[i % COLORS.length])}">${i}</span></td>${[q[0], q[1], c.weights[i]].map((v, j) => `<td><input data-probe="${i}" data-axis="${j}" aria-label="Probe ${i} ${["x in nm", "y in nm", "signal gain"][j]}" type="number" min="${j === 2 ? 0.05 : -500}" max="${j === 2 ? 4 : 500}" step="0.05" value="${v.toFixed(3)}"></td>`).join("")}<td><button data-remove="${i}" ${c.q.length <= E.MIN_SPOTS ? "disabled" : ""} aria-label="Remove scouting spot ${i}">Remove</button></td></tr>`,
        )
        .join("") +
      "</tbody></table>";
  }
  controlIds.forEach((id) => {
    $(id).addEventListener("input", () => {
      const c = configs[active],
        value = $(id).value;
      if (id === "L") E.scale(c, Math.max(5, Math.min(500, +value)));
      else if (id === "preset" && value !== "custom") {
        lastPredefinedTCP[active] = value;
        c.preset = value;
        c.q = K.geometry(c.L, value);
        c.weights = c.q.map(() => 1);
      } else
        c[id === "bg" ? "b" : id] = ["preset", "beam", "bgMode"].includes(id)
          ? value
          : +value / (id === "bg" ? 100 : 1);
      if (
        linkAcquisition &&
        comparison &&
        ["N", "bg", "beam", "w", "bgMode", "sbr"].includes(id)
      ) {
        const other = configs[1 - active];
        ["N", "b", "beam", "w", "bgMode", "sbr"].forEach(
          (k) => (other[k] = c[k]),
        );
      }
      syncControls();
      schedule(id !== "N");
    });
    $(id).addEventListener("change", () => {
      history.commit(configs);
      syncControls();
    });
  });
  $("probeTable").addEventListener("change", (e) => {
    const input = e.target;
    if (!input.dataset.probe) return;
    const i = +input.dataset.probe,
      axis = +input.dataset.axis;
    if (
      !input.value.trim() ||
      !input.checkValidity() ||
      !Number.isFinite(+input.value)
    ) {
      syncControls();
      return;
    }
    if (axis === 2) configs[active].weights[i] = +input.value;
    else {
      configs[active].q[i][axis] = +input.value;
      configs[active].preset = "custom";
    }
    finish();
  });
  ["emitterX", "emitterY"].forEach((id, i) =>
    $(id).addEventListener("change", () => {
      if (
        $(id).value.trim() &&
        $(id).checkValidity() &&
        Number.isFinite(+$(id).value)
      )
        setPosition(
          position(active).map((v, j) => (i === j ? +$(id).value : v)),
        );
      syncControls();
      schedule(false);
    }),
  );
  $("resetTCP").onclick = () => {
    const c = configs[active];
    c.preset = lastPredefinedTCP[active];
    c.q = K.geometry(c.L, c.preset);
    c.weights = c.q.map(() => 1);
    finish();
  };
  $("origin").onclick = () => {
    setPosition([0, 0]);
    syncControls();
    schedule(false);
  };
  $("geometryDetails").addEventListener("toggle", syncControls);
  $("selectedSpot").onchange = () => {
    selectedProbe = +$("selectedSpot").value;
    render();
  };
  $("snap").onclick = () => setPressed("snap", !isPressed("snap"));
  $("addSpot").onclick = () => {
    if (!E.add(configs[active])) return;
    selectedProbe = configs[active].q.length - 1;
    $("editorStatus").textContent =
      "Added a unit-gain exposure. N is shared across all spots; background convention is recalculated.";
    finish();
  };
  function removeSpot(index) {
    if (!E.remove(configs[active], index)) return;
    selectedProbe = Math.min(index, configs[active].q.length - 1);
    $("editorStatus").textContent =
      "Removed exposure. A two-spot TCP cannot supply regular 2D position rank; inspect the diagnostics.";
    finish();
  }
  $("removeSpot").onclick = () => removeSpot(selectedProbe);
  $("probeTable").addEventListener("click", (e) => {
    if (e.target.dataset.remove !== undefined)
      removeSpot(+e.target.dataset.remove);
  });
  $("editConfig").onchange = () => {
    active = +$("editConfig").value;
    invalidateSimulation();
    syncControls();
    render();
  };
  $("copyA").onclick = () => {
    configs[1] = E.clone(configs[0]);
    lastPredefinedTCP[1] = lastPredefinedTCP[0];
    finish();
  };
  $("undo").onclick = () => {
    configs = history.undo();
    linkAcquisition = false;
    setPressed("linkAcquisition", false);
    syncControls();
    schedule();
  };
  $("redo").onclick = () => {
    configs = history.redo();
    linkAcquisition = false;
    setPressed("linkAcquisition", false);
    syncControls();
    schedule();
  };
  $("reset").onclick = () => {
    configs[active] = E.defaults();
    lastPredefinedTCP[active] = configs[active].preset;
    setPosition([9, -8]);
    finish();
  };
  function sourcePreset(N) {
    configs[active] = E.defaults(N);
    lastPredefinedTCP[active] = configs[active].preset;
    $("fieldView").value = "context";
    style.windowScale = 1;
    syncStyle();
    setPosition([9, -8]);
    spacing = N === 1000 ? 9 : 18;
    mag = 1;
    metric = "sigma";
    colorMode = "locked";
    $("spacing").value = spacing;
    $("mag").value = 1;
    $("magval").textContent = "1×";
    $("metric").value = metric;
    $("colorMode").value = colorMode;
    finish();
  }
  $("panelA").onclick = () => sourcePreset(100);
  $("panelB").onclick = () => sourcePreset(1000);
  ["metric", "colorMode", "spacing", "mag", "gradients"].forEach((id) =>
    $(id).addEventListener("input", () => {
      metric = $("metric").value;
      colorMode = $("colorMode").value;
      spacing = +$("spacing").value;
      mag = +$("mag").value;
      $("magval").textContent = mag + "×";
      syncNumericInputs();
      schedule(false);
    }),
  );
  $("fieldView").onchange = () => {
    syncControls();
    schedule();
  };
  function plotPointer(svg, event) {
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    const pixel = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const units = (2 * EXTENT) / PLOT;
    const clamp = value => Math.max(-EXTENT, Math.min(EXTENT, value));
    return {
      x: clamp((pixel.x - PAD) * units - EXTENT),
      y: clamp(EXTENT - (pixel.y - PAD) * units),
      inside: pixel.x >= PAD && pixel.x <= PAD + PLOT && pixel.y >= PAD && pixel.y <= PAD + PLOT,
      radius: Math.max(14 / Math.hypot(matrix.a, matrix.b), 11 * style.markerSize + 3) * units
    };
  }
  ["editA", "editB", "editC", "editD"].forEach((id, panel) => {
    const svg = $(id);
    const index = panel >= 2 ? 1 : 0;
    function targetAt(point) {
      return E.pointerTarget(configs[index], position(index), point.x, point.y, point.radius, $("interaction").value);
    }
    function hover(point) {
      let cursor = "default";
      if (point?.inside) {
        const [x, y] = position(index);
        const onEmitter = Math.hypot(x - point.x, y - point.y) <= point.radius;
        cursor = onEmitter || targetAt(point) >= 0 ? "grab" : "crosshair";
      }
      if (svg.style.cursor !== cursor) svg.style.cursor = cursor;
    }
    svg.addEventListener("pointerenter", event => {
      if (!drag) hover(plotPointer(svg, event));
    });
    svg.addEventListener("pointerleave", () => {
      if (!drag) svg.style.removeProperty("cursor");
    });
    svg.addEventListener("pointerdown", event => {
      if (drag || (event.button !== undefined && event.button !== 0)) return;
      const point = plotPointer(svg, event);
      if (!point) return;
      event.preventDefault();
      active = index;
      const target = targetAt(point);
      selectedProbe = target >= 0 ? target : selectedProbe;
      drag = { index, target, pointerId: event.pointerId, svg };
      svg.style.cursor = "grabbing";
      svg.setPointerCapture(event.pointerId);
      if (target < 0) setPosition([point.x, point.y], index);
      syncControls();
      schedule(target >= 0);
    });
    svg.addEventListener("pointermove", event => {
      const point = plotPointer(svg, event);
      if (!drag) { hover(point); return; }
      if (!point || drag.svg !== svg || drag.pointerId !== event.pointerId) return;
      if (drag.target < 0) setPosition([point.x, point.y], drag.index);
      else E.move(configs[drag.index], drag.target, point.x, point.y, isPressed("snap"));
      syncControls();
      schedule(drag.target >= 0);
    });
    const end = event => {
      if (!drag || drag.svg !== svg || drag.pointerId !== event.pointerId) return;
      const spatial = drag.target >= 0;
      history.commit(configs);
      drag = null;
      if (event.type === "pointerup") hover(plotPointer(svg, event));
      else svg.style.removeProperty("cursor");
      syncControls();
      schedule(spatial);
    };
    svg.addEventListener("pointerup", end);
    svg.addEventListener("pointercancel", end);
    svg.addEventListener("lostpointercapture", end);
    svg.addEventListener("keydown", (e) => {
      const movement = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
      }[e.key];
      if (!movement || !e.target.dataset.handle) return;
      e.preventDefault();
      active = panel >= 2 ? 1 : 0;
      const handle = e.target.dataset.handle,
        step = e.shiftKey ? 5 : 1;
      if (handle === "emitter")
        setPosition(
          position(active).map((v, i) =>
            Math.max(-EXTENT, Math.min(EXTENT, v + movement[i] * step)),
          ),
        );
      else {
        const i = +handle,
          q = configs[active].q[i];
        E.move(
          configs[active],
          i,
          Math.max(-EXTENT, Math.min(EXTENT, q[0] + movement[0] * step)),
          Math.max(-EXTENT, Math.min(EXTENT, q[1] + movement[1] * step)),
          isPressed("snap"),
        );
        selectedProbe = i;
      }
      history.commit(configs);
      syncControls();
      schedule(handle !== "emitter");
    });
  });
  // Compact palettes are interpolated RGB stops, not exact external-library
  // lookup tables. Quantization applies only to display colors, never numbers.
  const paletteStops = {
    viridis: [
      [68, 1, 84],
      [65, 68, 135],
      [42, 120, 142],
      [34, 168, 132],
      [122, 209, 81],
      [253, 231, 37],
    ],
    cividis: MINFLUXPalette.cividis,
    magma: [
      [0, 0, 4],
      [44, 17, 95],
      [114, 31, 129],
      [183, 55, 121],
      [240, 112, 101],
      [254, 194, 135],
      [252, 253, 191],
    ],
    gray: [
      [250, 250, 250],
      [25, 25, 25],
    ],
  };
  const paletteTables = Object.fromEntries(
    Object.entries(paletteStops).map(([name, colors]) => [
      name,
      Array.from({ length: 256 }, (_, t) => {
        const z = (t / 255) * (colors.length - 1),
          i = Math.min(colors.length - 2, Math.floor(z)),
          f = z - i;
        return colors[i].map((v, j) =>
          Math.round(v * (1 - f) + colors[i + 1][j] * f),
        );
      }),
    ]),
  );
  function palette(t) {
    return paletteTables[style.cmap][
      Math.round(Math.max(0, Math.min(1, t)) * 255)
    ];
  }
  function syncMCAppearance() {
    const colors = simulationColors();
    for (const input of mcColorInputs) input.value = colors[input.dataset.mcColor];
    for (const [key,id] of Object.entries(mcDimensionInputs)) $(id).value = mcAppearance[key];
    document.documentElement.style.setProperty("--sim-surface", panelBackground());
    document.documentElement.style.setProperty("--sim-line-width", String(mcAppearance.lineWidth));
    for (const [key,color] of Object.entries(colors))
      document.documentElement.style.setProperty("--sim-" + key, color);
    $("mcAutoColors").disabled = !Object.keys(mcAppearance.colors).length;
  }
  function repaintMC() {
    syncMCAppearance();
    syncNumericInputs();
    if (simulationResult) drawSimulation(simulationResult, false);
    else if (monteCarlo) drawSimulationPreview();
  }
  for (const input of mcColorInputs) input.addEventListener("input", () => {
    mcAppearance.colors[input.dataset.mcColor] = input.value;
    repaintMC();
  });
  for (const [key,id] of Object.entries(mcDimensionInputs)) $(id).addEventListener("input", () => {
    mcAppearance[key] = Number($(id).value);
    repaintMC();
  });
  $("mcAutoColors").onclick = () => { mcAppearance.colors = {}; repaintMC(); };

  function syncStyle() {
    window.MFInterface?.syncRanges && queueMicrotask(window.MFInterface.syncRanges);
    for (const id of Object.keys(defaultStyle)) {
      if (!$(id)) continue;
      if (typeof defaultStyle[id] === "boolean") $(id).checked = style[id];
      else $(id).value = style[id];
    }
    $("lineWidthVal").textContent = `${style.lineWidth} px`;
    $("fillAlphaVal").textContent = `${Math.round(style.fillAlpha * 100)}%`;
    $("windowScaleVal").textContent = `${style.windowScale.toFixed(2)}×`;
    $("fontSizeVal").textContent = `${style.fontSize} px`;
    $("markerSizeVal").textContent = `${style.markerSize.toFixed(2)}×`;
    syncMCAppearance();
    syncNumericInputs();
    document.documentElement?.style?.setProperty("--ui-scale", 1);
    document.documentElement?.style?.setProperty(
      "--emitter-color",
      style.emitterColor,
    );
    document.documentElement?.style?.setProperty(
      "--figure-font",
      '"' + style.fontFamily + '"',
    );
    document.body.classList.toggle(
      "matplotlib",
      style.figureStyle === "matplotlib",
    );
  }
  Object.keys(defaultStyle).filter(id => $(id)).forEach((id) =>
    $(id).addEventListener("input", () => {
      style[id] =
        typeof defaultStyle[id] === "boolean"
          ? $(id).checked
          : typeof defaultStyle[id] === "number"
            ? +$(id).value
            : $(id).value;
      syncStyle();
      if (id === "windowScale") syncControls();
      schedule(false);
      if (simulationResult) drawSimulation(simulationResult);
      if ($("exportTab").getAttribute("aria-selected") === "true")
        refreshExport();
    }),
  );
  $("resetStyle").onclick = () => {
    style = { ...defaultStyle };
    mcAppearance = defaultMCAppearance();
    if (colorBlind) Object.assign(style, accessibleColors());
    else if (theme === "dark") style.emitterColor = "#ff9c59";
    spacing = 18;
    mag = 1;
    $("spacing").value = spacing;
    $("mag").value = mag;
    $("magval").textContent = "1×";
    syncStyle();
    syncControls();
    schedule(false);
    if (simulationResult) drawSimulation(simulationResult);
    if ($("exportTab").getAttribute("aria-selected") === "true")
      refreshExport();
  };
  function accessibleColors() {
    const roles = MINFLUXPalette.roles(theme === "dark");
    return { cmap: "cividis", colorA: roles.observed.toLowerCase(), colorB: roles.truth.toLowerCase(),
             emitterColor: roles.truth.toLowerCase() };
  }
  function syncTheme() {
    readFamilyFrameColors();
    document.body.classList.toggle("dark", theme === "dark");
    document.body.classList.toggle("colorblind", colorBlind);
    $("themeToggle").setAttribute("aria-pressed", String(theme === "dark"));
    $("themeToggle").setAttribute("aria-checked", String(theme === "dark"));
    $("colorBlindToggle").setAttribute("aria-checked", String(colorBlind));
    COLORS = colorBlind ? MINFLUXPalette.spots(theme === "dark") : nativeSpotColors;
    try { localStorage.setItem("minflux-crb-theme", JSON.stringify({theme, colorBlind})); } catch {}
    syncStyle();
    canvasKeys.clear();
    profileKey = "";
    lastLegendKey = "";
    tableKey = "";
    syncControls();
  }
  function repaintTheme() {
    syncTheme();
    schedule(false);
    if (simulationResult) drawSimulation(simulationResult);
    if ($("exportTab").getAttribute("aria-selected") === "true") refreshExport();
  }
  function nativeEmitter() { return theme === "dark" ? "#ff9c59" : defaultStyle.emitterColor; }
  $("themeToggle").onclick = () => {
    const priorAccessible = colorBlind ? accessibleColors() : null;
    const oldDefault = colorBlind ? priorAccessible.emitterColor : nativeEmitter();
    const oldNative = nativeEmitter();
    theme = theme === "light" ? "dark" : "light";
    if (style.emitterColor === oldDefault) style.emitterColor = colorBlind ? accessibleColors().emitterColor : nativeEmitter();
    if (priorAccessible) {
      const next = accessibleColors();
      for (const key of ["colorA","colorB"]) if (style[key] === priorAccessible[key]) style[key] = next[key];
    }
    if (previousColors?.emitterColor === oldNative) previousColors.emitterColor = nativeEmitter();
    repaintTheme();
  };
  function setColorBlind(enabled) {
    colorBlind = enabled;
    if (enabled) {
      previousColors = Object.fromEntries(Object.keys(accessibleColors()).map(k => [k, style[k]]));
      Object.assign(style, accessibleColors());
    } else {
      Object.assign(style, previousColors || {});
      previousColors = null;
    }
  }
  $("colorBlindToggle").onclick = () => {
    setColorBlind(!colorBlind);
    repaintTheme();
  };
  function cellAt(field, i) {
    return field.data.subarray(4 * i, 4 * i + 4);
  }
  function fieldValue(cell, c) {
    if (cell[3]) return NaN;
    return metric === "sigma"
      ? cell[0] / Math.sqrt(c.N)
      : metric === "iso"
        ? cell[1]
        : metric === "condition"
          ? cell[2]
          : cell[0] / c.L;
  }
  let rangeKey = "",
    rangeCache = null;
  function ranges() {
    const key = JSON.stringify([
      fields?.id,
      configs.map((c) => [c.N, c.L]),
      metric,
      colorMode,
    ]);
    if (key === rangeKey && rangeCache) return rangeCache;
    const value = computeRanges();
    rangeKey = key;
    rangeCache = value;
    return value;
  }
  function computeRanges() {
    const locked = { sigma: 30, iso: 1, condition: 8, normalized: 1 }[metric];
    if (!fields || colorMode === "locked" || metric === "iso")
      return [locked, locked];
    // An exact 95th percentile of finite samples. Sort each population only once.
    const quantile = values => {
      values.sort((a, b) => a - b);
      return Math.max(1e-12, values[Math.floor((values.length - 1) * .95)] || locked);
    };
    const independent = colorMode === "independent", joint = [], maxima = [];
    for (const [i, f] of fields.output.entries()) {
      const values = independent ? [] : joint, c = configs[i];
      const index = metric === "condition" ? 2 : 0;
      const divisor = metric === "sigma" ? Math.sqrt(c.N) : metric === "normalized" ? c.L : 1;
      for (let j = 0; j < f.data.length; j += 4) {
        const v = f.data[j + index] / divisor;
        if (!f.data[j + 3] && Number.isFinite(v)) values.push(v);
      }
      if (independent) maxima.push(quantile(values));
    }
    if (independent) return maxima;
    const common = quantile(joint);
    return [common, common];
  }
  function rasterEdge(canvas, preview = false) {
    const cssWidth = canvas.clientWidth || SIZE;
    const density = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    return Math.max(1, Math.min(preview ? SIZE : 1536, Math.round(cssWidth * density)));
  }
  function spatialContext(canvas, edge = rasterEdge(canvas)) {
    if (canvas.width !== edge || canvas.height !== edge) {
      canvas.width = edge;
      canvas.height = edge;
    }
    const ctx = canvas.getContext("2d");
    const scale = edge / SIZE;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return ctx;
  }
  // Keep analytical tick labels, axis labels and frames as vector geometry.
  function vectorAxes(svgWidth, extent = EXTENT) {
    const sx = v => PAD + (v + extent) * PLOT / (2 * extent);
    const sy = v => PAD + (extent - v) * PLOT / (2 * extent);
    const values = extent === 90 ? [-80, -40, 0, 40, 80] : [-1, -.5, 0, .5, 1].map(v => v * extent);
    return spatialAxes(sx, sy, values, values, tickText, svgWidth);
  }
  function spatialAxes(sx, sy, xTicks, yTicks, label = tickText, svgWidth = 644) {
    const size = style.fontSize * Math.max(1, Math.min(1.52, 400 / (svgWidth || 644)));
    const frame = style.figureStyle === "matplotlib"
      ? '<path d="M50 50V560H560"/>' : '<rect x="50" y="50" width="510" height="510"/>';
    const xMarks = xTicks.map(v => `<path d="M${sx(v)} 560v5"/>`).join("");
    const yMarks = yTicks.map(v => `<path d="M50 ${sy(v)}h-5"/>`).join("");
    const xLabels = xTicks.map(v => `<text x="${sx(v)}" y="588" text-anchor="middle">${label(v)}</text>`).join("");
    const yLabels = yTicks.map(v => `<text x="42" y="${sy(v)+size*.33}" text-anchor="end" font-size="${Math.min(size,68/Math.max(1,label(v).length))}">${label(v)}</text>`).join("");
    return `<g class="vector-axes" aria-hidden="true" pointer-events="none" fill="${ink()}" font-family="${style.fontFamily}" font-size="${size}"><g fill="none" stroke="${ink()}" stroke-width="1">${frame}${xMarks}${yMarks}</g>${xLabels}${yLabels}<text x="305" y="623" text-anchor="middle">x (nm)</text><text transform="translate(-9 305) rotate(-90)" text-anchor="middle">y (nm)</text></g>`;
  }
  function ellipse(ctx, x, y, a, selected = false, color = style.colorA) {
    if (!a.valid) return;
    ctx.save();
    ctx.translate(X(x), Y(y));
    ctx.rotate(-a.angle);
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      (a.sigma_major * mag * PLOT) / (2 * EXTENT),
      (a.sigma_minor * mag * PLOT) / (2 * EXTENT),
      0,
      0,
      2 * Math.PI,
    );
    ctx.fillStyle = selected ? style.emitterColor : color;
    ctx.globalAlpha = style.fillAlpha;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = selected ? style.lineWidth + 1 : style.lineWidth;
    ctx.strokeStyle = selected ? style.emitterColor : color;
    ctx.stroke();
    ctx.restore();
  }
  function drawCanvas(id, field, c, range, showHeat, showEllipses, edge) {
    const ctx = spatialContext($(id), edge);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = panelBackground();
    ctx.fillRect(PAD, PAD, PLOT, PLOT);
    if (showHeat && field) {
      const temp = document.createElement("canvas");
      temp.width = field.n;
      temp.height = field.n;
      const tc = temp.getContext("2d"),
        img = tc.createImageData(field.n, field.n);
      const divisor =
        metric === "sigma" ? Math.sqrt(c.N) : metric === "normalized" ? c.L : 1;
      const channel = metric === "iso" ? 1 : metric === "condition" ? 2 : 0;
      for (let i = 0; i < field.n * field.n; i++) {
        const offset = 4 * i;
        const rgb = field.data[offset + 3]
          ? maskColor(i,field.n)
          : palette(field.data[offset + channel] / divisor / range);
        img.data[offset] = rgb[0];
        img.data[offset + 1] = rgb[1];
        img.data[offset + 2] = rgb[2];
        img.data[offset + 3] = 255;
      }
      tc.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      const step = PLOT / (field.n - 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(PAD, PAD, PLOT, PLOT);
      ctx.clip();
      ctx.drawImage(
        temp,
        PAD - step / 2,
        PAD - step / 2,
        PLOT + step,
        PLOT + step,
      );
      ctx.restore();
    }
    if (style.grid) drawCoordinateGrid(ctx, X, Y, ticks(), showHeat);
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD, PAD, PLOT, PLOT);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(X(0), Y(0), ((c.L / 2) * PLOT) / (2 * EXTENT), 0, Math.PI * 2);
    ctx.strokeStyle = showHeat ? "#ffffffbd" : "#8194a6";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (showEllipses && style.lattice) {
      const fast = Fields.prepare(c),
        sample = new Float64Array(7),
        scale = 1 / Math.sqrt(c.N);
      const step = gridSpacing(),
        edge = Math.floor((0.9 * EXTENT) / step) * step;
      for (let x = -edge; x <= edge; x += step)
        for (let y = -edge; y <= edge; y += step) {
          fast.sample(x, y, sample);
          const a = {
            valid: sample[3] === 0,
            sigma_major: sample[4] * scale,
            sigma_minor: sample[5] * scale,
            angle: sample[6],
          };
          ellipse(ctx, x, y, a, false, ellipseColor(c));
          if (!a.valid) {
            ctx.strokeStyle = theme === "dark" ? "#c3cfd8" : "#627482";
            ctx.strokeRect(X(x) - 2, Y(y) - 2, 4, 4);
          }
        }
    }

    ctx.restore();
    if (showHeat && !field) {
      ctx.fillStyle = "#38586b";
      ctx.font = "13px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("Updating field · current point metrics below", 305, 25);
    }
  }
  function overlay(id, c, pos) {
    const panelWidth = $(id).clientWidth || 600;
    const markerScale = style.markerSize * Math.max(1, Math.min(1.75, 530 / panelWidth));
    const key = JSON.stringify([
      panelWidth, c,
      pos,
      style,
      theme,
      colorBlind,
      EXTENT,
      active,
      selectedProbe,
    ]);
    if (overlayKeys.get(id) === key) return;
    overlayKeys.set(id, key);
    const svg = $(id),
      oldFocus = document.activeElement?.id;
    const symbol = (x, y, color, label, handle, index) => {
      const radius = (handle === "emitter" ? 11 : 9) * markerScale;
      const selected =
        handle !== "emitter" &&
        c === configs[active] &&
        index === selectedProbe;
      const selection = selected
        ? `<circle cx="${X(x)}" cy="${Y(y)}" r="${radius + 5}" fill="none" stroke="${theme === "dark" ? "#fff" : "#172638"}" stroke-width="2" pointer-events="none"/>`
        : "";
      return `<g>${selection}<circle cx="${X(x)}" cy="${Y(y)}" r="${radius + 2}" fill="${theme === "dark" ? "#101c28" : "#fff"}" pointer-events="none"/><circle id="${id}-${index}" data-handle="${handle}" role="button" tabindex="0" ${handle !== "emitter" ? `aria-pressed="${selected}"` : ""} aria-label="${label}" cx="${X(x)}" cy="${Y(y)}" r="${radius}" fill="${handle === "emitter" ? panelBackground() : color}" stroke="${color}" stroke-width="${2 * markerScale}"/><text x="${X(x)}" y="${Y(y) + 4 * markerScale}" font-size="${12 * markerScale}" font-weight="700" font-family="system-ui" text-anchor="middle" fill="${handle === "emitter" ? style.emitterColor : markerInk(color)}" pointer-events="none">${index === "emitter" ? "+" : index}</text></g>`;
    };
    let html = c.q
      .map((q, i) =>
        symbol(
          ...q,
          COLORS[i % COLORS.length],
          `Probe ${i}, x ${q[0].toFixed(2)}, y ${q[1].toFixed(2)} nm. Arrow keys move probe.`,
          i,
          i,
        ),
      )
      .join("");
    // Exact probability zeros remain masked and named in legends/point status.
    // Rimmed numbered markers replace the visually intrusive yellow boxes.
    const info = K.evaluate(...pos, c);
    if (info.valid)
      html =
        `<defs><clipPath id="${id}-clip"><rect x="${PAD}" y="${PAD}" width="${PLOT}" height="${PLOT}"/></clipPath></defs><g clip-path="url(#${id}-clip)"><ellipse cx="${X(pos[0])}" cy="${Y(pos[1])}" rx="${(info.sigma_major * mag * PLOT) / (2 * EXTENT)}" ry="${(info.sigma_minor * mag * PLOT) / (2 * EXTENT)}" transform="rotate(${(-info.angle * 180) / Math.PI} ${X(pos[0])} ${Y(pos[1])})" fill="${style.emitterColor}" fill-opacity="${style.fillAlpha}" stroke="${style.emitterColor}" stroke-width="${style.lineWidth + 1}" pointer-events="none"/></g>` +
        html;
    html += symbol(
      ...pos,
      style.emitterColor,
      `Emitter x ${pos[0].toFixed(2)}, y ${pos[1].toFixed(2)} nm. Arrow keys move emitter.`,
      "emitter",
      "emitter",
    );
    svg.innerHTML = `${vectorAxes(panelWidth)}<defs><clipPath id="${id}-markers"><rect x="${PAD}" y="${PAD}" width="${PLOT}" height="${PLOT}"/></clipPath></defs><g clip-path="url(#${id}-markers)">${html}</g>`;
    if (oldFocus?.startsWith(id + "-"))
      $(oldFocus)?.focus({ preventScroll: true });
  }
  let lastLegendKey = "";
  function drawMaps() {
    const range = ranges();
    $("comparisonRow").hidden = !comparison;
    $("differenceControls").hidden = !comparison;
    const panels = [
      ["heat", "editA", 0, true],
      ["ellipses", "editB", 0, false],
      ["heatB", "editC", 1, true],
      ["ellipsesB", "editD", 1, false],
    ];
    for (const [id, overlayId, i, heat] of panels) {
      const canvas = $(id);
      if ((i === 1 && !comparison) || !canvas.clientWidth) continue;
      const c = configs[i],
        f = displayFields.get(displayKey(c)),
        max = range[i] || range[0],
        preview = Boolean(rasterSettleTimer) || (f ? f.n === PREVIEW_GRID : pending && lastResolution === PREVIEW_GRID),
        edge = rasterEdge(canvas, preview);
      const key = JSON.stringify([
        heat ? [displayKey(c), f?.n] : null,
        c,
        heat ? max : null,
        heat ? metric : null,
        spacing,
        mag,
        style,
        EXTENT,
        theme,
      ]);
      const drawn = canvasKeys.get(id);
      if ((!drawn || drawn.key !== key || (!preview && drawn.edge !== edge)) && (!heat || f || !drawn)) {
        drawCanvas(id, f, c, max, heat, !heat, edge);
        canvasKeys.set(id, {key, edge});
      }
      overlay(overlayId, c, position(i));
    }
    const legendKey = JSON.stringify([
      ranges(),
      metric,
      colorMode,
      style,
      spacing,
      mag,
      EXTENT,
      linkEmitter, theme, colorBlind,
    ]);
    if (legendKey !== lastLegendKey) {
      lastLegendKey = legendKey;
      const spec = Diagnostics.metrics[metric];
      $("mapMetricTitleA").textContent = spec.title;
      $("mapMetricTitleB").textContent = spec.title;
      ["colorLegendA", "colorLegendB"].forEach((id, i) => {
        const max = range[i] || range[0];
        const gradient = paletteStops[style.cmap]
          .map(
            (rgb, j, all) =>
              `<stop offset="${j / (all.length - 1)}" stop-color="rgb(${rgb})"/>`,
          )
          .join("");
        $(id).innerHTML =
          `<svg viewBox="-44 0 644 90" role="img" aria-label="${spec.title} color scale in ${spec.units}"><defs><linearGradient id="scale-${i}">${gradient}</linearGradient></defs><g fill="${ink()}" font-family="system-ui" font-size="19"><text x="50" y="22">${spec.title} (${spec.units})</text>${undefinedKey(455,22)}<rect x="50" y="34" width="510" height="14" fill="url(#scale-${i})" stroke="#8095a4"/><path d="M50 48v6 M305 48v6 M560 48v6" stroke="${ink()}"/><text x="50" y="77">0</text><text x="305" y="77" text-anchor="middle">${(max / 2).toPrecision(3)}</text><text x="560" y="77" text-anchor="end">${metric === "iso" ? "" : "≥ "}${max.toPrecision(3)}</text></g></svg>`;
      });
      ["legendB", "legendD"].forEach((id, i) => {
        $(id).innerHTML =
          `<span><i class="key-swatch" style="background:${ellipseColor(configs[i])}"></i> ${style.lattice ? "Local covariance bound" : "Selected ellipse only"}</span><span><i class="key-swatch" style="background:${style.emitterColor}"></i> Selected emitter</span><span><i class="invalid-swatch outline"></i> Undefined bound</span>`;
      });
      $("ellipseNote").textContent =
        `Ellipse grid ${Number(gridSpacing().toPrecision(4))} nm · semiaxes ×${mag.toFixed(2)} · ${colorMode} color range.`;
    }
    drawDifference();
  }
  function coordinateGridColor(onHeat = false) {
    if (onHeat) return "#ffffff55";
    if (colorBlind) return MINFLUXPalette.roles(theme === "dark").grid;
    return theme === "dark" ? "#6f94ad66" : "#8194a650";
  }
  function drawCoordinateGrid(ctx, sx, sy, values, onHeat = false, yValues = values) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(50, 50, 510, 510);
    ctx.clip();
    ctx.strokeStyle = coordinateGridColor(onHeat);
    ctx.lineWidth = 1;
    values.forEach((v) => {
      ctx.beginPath();
      ctx.moveTo(sx(v), 50);
      ctx.lineTo(sx(v), 560);
      ctx.stroke();
    });
    yValues.forEach((v) => {
      ctx.beginPath();
      ctx.moveTo(50, sy(v));
      ctx.lineTo(560, sy(v));
      ctx.stroke();
    });
    ctx.restore();
  }
  function comparisonValues(kind) {
    if (!fields || fields.output.length < 2) return null;
    const [a, b] = fields.output,
      values = new Float64Array(a.n * a.n);
    let extent = 0;
    for (let i = 0; i < values.length; i++) {
      const va = a.data[4 * i] / Math.sqrt(configs[0].N),
        vb = b.data[4 * i] / Math.sqrt(configs[1].N);
      values[i] =
        a.data[4 * i + 3] || b.data[4 * i + 3] || !(va > 0) || !(vb > 0)
          ? NaN
          : kind === "ratio"
            ? Math.log2(vb / va)
            : vb - va;
      if (Number.isFinite(values[i]))
        extent = Math.max(extent, Math.abs(values[i]));
    }
    return { values, n: a.n, extent: extent || 1 };
  }
  function drawDifference() {
    $("differencePanel").hidden = !comparison || difference === "off";
    if (!comparison || difference === "off") return;
    for (const kind of ["delta", "ratio"]) drawComparisonMap(kind);
  }
  function drawComparisonMap(kind) {
    const prefix = kind === "ratio" ? "ratio" : "difference";
    const canvas = $(prefix + "Map"), axes = $(prefix + "Axes");
    if (!canvas.clientWidth) return;
    const preview = Boolean(rasterSettleTimer) || fields?.resolution === PREVIEW_GRID;
    const edge = rasterEdge(canvas, preview);

    const key = JSON.stringify([
      fields?.id,
      configs.map((c) => c.N),
      kind, style, theme, colorBlind, EXTENT,
    ]);
    const drawn = canvasKeys.get(kind);
    if (drawn?.key === key && (preview || drawn.edge === edge)) return;
    canvasKeys.set(kind, {key, edge});
    const ctx = spatialContext(canvas, edge);
    ctx.clearRect(0, 0, SIZE, SIZE);
    axes.innerHTML = vectorAxes(axes.clientWidth);
    if (!fields || fields.output.length < 2) {
      return;
    }
    const { n, values, extent } = comparisonValues(kind);
    const temp = document.createElement("canvas");
    temp.width = temp.height = n;
    const tc = temp.getContext("2d"),
      image = tc.createImageData(n, n);
    values.forEach((v, i) => {
      const rgb = Number.isFinite(v) ? comparisonColor(v / extent) : maskColor(i,n);
      image.data.set([...rgb, 255], 4 * i);
    });
    tc.putImageData(image, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const step = PLOT / (n - 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD, PAD, PLOT, PLOT);
    ctx.clip();
    ctx.drawImage(
      temp,
      PAD - step / 2,
      PAD - step / 2,
      PLOT + step,
      PLOT + step,
    );
    ctx.restore();
    $(kind === "ratio" ? "ratioLegend" : "differenceLegend").textContent =
      colorBlind ? "Blue · B more precise　 Orange · A more precise　 Hatched · undefined"
                 : "Teal · B more precise　 Orange · A more precise　 Gray · undefined";
    const paint = colorBlind ? signedAccessible : signedNormal;
    const ticksLabel =
      kind === "ratio" ? [2 ** -extent, 1, 2 ** extent] : [-extent, 0, extent];
    $(kind === "ratio" ? "ratioColorbar" : "differenceColorbar").innerHTML =
      `<svg viewBox="-44 0 644 90"><defs><linearGradient id="diff-${kind}"><stop stop-color="${paint.negative}"/><stop offset=".5" stop-color="${paint.zero}"/><stop offset="1" stop-color="${paint.positive}"/></linearGradient></defs><g font-family="${style.fontFamily}" font-size="19" fill="${ink()}"><text x="50" y="20">${kind === "ratio" ? "σ̃B / σ̃A (log₂ colors)" : "σ̃B − σ̃A (nm)"}</text><rect x="50" y="32" width="510" height="12" fill="url(#diff-${kind})"/><text x="50" y="73">${Number(ticksLabel[0].toPrecision(3))}</text><text x="305" y="73" text-anchor="middle">${ticksLabel[1]}</text><text x="560" y="73" text-anchor="end">${Number(ticksLabel[2].toPrecision(3))}</text></g></svg>`;
  }
  $("difference").onchange = () => {
    difference = $("difference").value;
    schedule(false);
  };
  $("linkEmitter").onclick = () => {
    linkEmitter = !linkEmitter;
    setPressed("linkEmitter", linkEmitter);
    emitterB = [...emitter];
    syncControls();
    schedule(false);
  };
  $("linkAcquisition").onclick = () => {
    linkAcquisition = !linkAcquisition;
    setPressed("linkAcquisition", linkAcquisition);
    if (linkAcquisition)
      ["N", "b", "beam", "w", "bgMode", "sbr"].forEach(
        (k) => (configs[1 - active][k] = configs[active][k]),
      );
    syncControls();
    schedule();
  };
  const num = (x) =>
    Number.isFinite(x) ? x.toPrecision(4) : x === Infinity ? "∞" : "-";
  /* Diagnostics for the current emitter(s), independent of display magnification. */
let fieldFailure = "", simulationFailure = "", simulationFailureKey = "";
function placeWarningCard() {
  const card = $("warningCard"), sidebar = card.parentElement;
  if (!sidebar || typeof window.matchMedia !== "function") return;
  const pane = $("explorerPane");
  const narrow = window.matchMedia("(max-width: 1180px)");
  function place() {
    const parent = narrow.matches ? pane : sidebar;
    if (card.parentElement !== parent) parent.insertBefore(card, parent.firstElementChild);
  }
  place();
  narrow.addEventListener?.("change", place);
}
function issueCounts(errors, warnings, more = false) {
  const names = [];
  if (errors) names.push(errors + (more ? " more" : "") + (errors === 1 ? " error" : " errors"));
  if (warnings) names.push(warnings + (more ? " more" : "") + (warnings === 1 ? " warning" : " warnings"));
  return names.join(" · ");
}
function updateCalculationStatus() {
  const error = Boolean(fieldFailure || (monteCarlo && simulationFailure));
  let label = "Complete";
  let level = "ok";
  if (error) {
    level = "error";
    label = "Check model";
  } else if (simulationProgress) {
    level = "pending";
    const {done,total} = simulationProgress;
    label = `${done.toLocaleString("en-US")}/${total.toLocaleString("en-US")} trials`;
  } else if (pending || !fields || fields.resolution !== FINAL_GRID) {
    level = "pending";
    label = lastResolution === PREVIEW_GRID ? "Preview" : "Refining";
  } else if (monteCarlo && !simulationResult) {
    label = "Ready to run";
  }
  $("fieldCheck").dataset.level = level;
  if ($("fieldStatusValue").textContent !== label) $("fieldStatusValue").textContent = label;
}

let previousWarningBody = null, previousWarningRemainder = null;
function warningContents(issue) {
  if (!Array.isArray(issue)) return escape(issue);
  return issue.map(part => Array.isArray(part)
    ? `<span data-mf-result="tcp-${part[0]}">${escape(part[1])}</span>`
    : escape(part)).join("");
}
function updateWarnings(infos) {
  updateCalculationStatus();
  if (!infos) infos = (comparison ? configs : [configs[0]]).map((c,i) => K.evaluate(...position(i), c));
  const errors = [], warnings = [];
  if (fieldFailure) errors.push("Field calculation failed. " + fieldFailure);
  infos.forEach((a,i) => {
    const prefix = "AB"[i] + " at the emitter · ";
    if (!a.p) errors.push(prefix + "Zero total intensity. Exposure probabilities and the CRB are undefined.");
    else if (a.underflow) errors.push(prefix + "Intensity underflow prevents a reliable CRB.");
    else if (a.numerical_stationary) warnings.push(prefix + "Stationary optics give no resolved first-order information. The CRB is unavailable.");
    else {
      if (a.fisher_rank < 2) warnings.push([prefix, ["fisher-rank", "Fisher rank " + a.fisher_rank + "/2"], ". The two-dimensional CRB is unavailable."]);
      if (a.nonregular) warnings.push(prefix + "An exposure has zero probability. The ordinary CRB is unavailable at this point.");
      if (a.valid && a.condition > 1e6) warnings.push(prefix + "The Fisher matrix is poorly conditioned (κ > 10⁶).");
    }
  });
  if (monteCarlo) {
    const domain = +$("domain").value;
    if (simulationFailure) errors.push(simulationFailure);
    else if (domain > 0 && position(active).some(v => Math.abs(v) > domain))
      warnings.push("The emitter lies outside the MLE search square. Increase the half-width or move the emitter.");
    const rates = simulationResult?.rates;
    if (rates?.failed) warnings.push([["mc-failures", rates.failed + " of " + rates.total + " fits failed to converge."]]);
    if (rates?.boundary) {
      const percent = (100 * rates.boundary / rates.total).toFixed(1);
      warnings.push([["mc-boundary", `${rates.boundary}/${rates.total} fits (${percent}%) reached a square edge.`], " ", ["mc-search-domain", `The MLE search limits x and y to ±${simulationResult.settings.domain} nm`], "."]);
    }
    if (rates?.ambiguous) warnings.push([["mc-ambiguous", rates.ambiguous + " of " + rates.total + " fits had competing likelihood maxima."]]);
  }
  const issues = errors.concat(warnings);
  const level = errors.length ? "error" : warnings.length ? "warning" : "ok";
  $("warningCard").dataset.level = level;
  $("modelCheck").dataset.level = level;
  // Keep the live region quiet on redraws and retain the user's disclosure state.
  const count = issueCounts(errors.length, warnings.length) || "Clear";
  if ($("warningCount").textContent !== count) $("warningCount").textContent = count;
  const primary = warningContents(issues[0] || "No active warnings or errors.");
  if (previousWarningBody !== primary) {
    $("warningLog").innerHTML = primary;
    previousWarningBody = primary;
  }
  const more = $("warningMore");
  more.hidden = issues.length < 2;
  if (more.hidden) {
    if (previousWarningRemainder) $("warningRemainder").innerHTML = "";
    previousWarningRemainder = null;
    return;
  }
  const remaining = issueCounts(errors.length ? errors.length - 1 : 0,
    errors.length ? warnings.length : warnings.length - 1, true);
  if ($("warningMoreLabel").textContent !== remaining) $("warningMoreLabel").textContent = remaining;
  const paragraphs = issues.slice(1).map(issue => "<p>" + warningContents(issue) + "</p>").join("");
  if (previousWarningRemainder !== paragraphs) {
    $("warningRemainder").innerHTML = paragraphs;
    previousWarningRemainder = paragraphs;
  }
}

  // Keep the actual result elements mounted while the position and grid change.
  // Each cell is a separate focus/hover target, including matrix off-diagonals.
  let inspectorCount = 0;
  let inspectorSources = [];
  function prepareInspector(count) {
    if (inspectorCount === count) return;
    const statSections = [], positionSections = [], matrixSections = [];
    for (let i = 0; i < count; i++) {
      const id = "AB"[i];
      const value = (key, tag = "span", suffix = "") => `<${tag} id="local-${id}-${key}${suffix}" data-mf-result="tcp-${key}"></${tag}>`;
      const stat = (label, output) => `<div class="stat">${label}${output}</div>`;
      statSections.push(`<div class="small">Configuration ${id}</div><div class="metrics">` + [
        stat('<span data-mf-result-name="tcp-mean-crb">Mean CRB σ̃</span>', value("mean-crb", "strong")),
        stat('<span data-mf-result-name="tcp-isotropy">Isotropy</span>', value("isotropy", "strong")),
        stat('<span><bdi data-mf-result-name="tcp-major">Major</bdi> / <bdi data-mf-result-name="tcp-minor">minor</bdi> (nm)</span>', `<strong>${value("major", "bdi")} / ${value("minor", "bdi")}</strong>`),
        stat('<span data-mf-result-name="tcp-jacobian-rank">Jacobian rank</span>', value("jacobian-rank", "strong"))
      ].join("") + "</div>");
      positionSections.push(`<span data-mf-result-name="tcp-x|tcp-y">${id} at</span> (${value("x")}, ${value("y")}) nm. <span data-mf-result-name="tcp-sbr">Local SBR</span> ${value("sbr")}.` +
        `<span id="local-${id}-convention-row" hidden> <span data-mf-result-name="tcp-convention">Zero-term source convention σ̃*</span>=${value("convention")} nm.</span>`);
      const matrix = (prefix) => `<span id="local-${id}-${prefix}-entries">[[${value(prefix + "-xx")},${value(prefix + "-xy")}],[${value(prefix + "-xy", "span", "-repeat")},${value(prefix + "-yy")}]]</span><span id="local-${id}-${prefix}-empty" data-mf-result="tcp-${prefix}-empty" hidden></span>`;
      matrixSections.push(`${id}: <span data-mf-result-name="tcp-fisher-xx|tcp-fisher-xy|tcp-fisher-yy" id="local-${id}-fisher-name">F (nm⁻²)</span> = ${matrix("fisher")}\n<span data-mf-result-name="tcp-lambda-min|tcp-lambda-max">F eigenvalues</span> = ${value("lambda-min")},${value("lambda-max")}; <span data-mf-result-name="tcp-fisher-rank">numerical F rank</span> = ${value("fisher-rank")}\n<span data-mf-result-name="tcp-singular-max|tcp-singular-min">J singular values (nm⁻¹)</span> = ${value("singular-max")},${value("singular-min")}\n<span data-mf-result-name="tcp-condition">κ(F)</span> = ${value("condition")}\n<span data-mf-result-name="tcp-angle">Covariance major / weakest Fisher direction</span> = ${value("angle")}\nStrong Fisher direction is orthogonal (major angle + 90°).\n<span data-mf-result-name="tcp-probability" id="local-${id}-allocation-name">p</span> = <span id="local-${id}-allocation"></span><span id="local-${id}-allocation-empty" data-mf-result="tcp-probabilities-empty" hidden>unavailable</span>\n<span data-mf-result-name="tcp-bound-xx|tcp-bound-xy|tcp-bound-yy" id="local-${id}-bound-name">Covariance (nm²)</span> = ${matrix("bound")}`);
    }
    $("metrics").innerHTML = statSections.join("");
    $("status").innerHTML = positionSections.join(" ");
    $("matrixDetails").innerHTML = matrixSections.join("\n\n");
    const hosts = [$("metrics"), $("status"), $("matrixDetails")];
    inspectorSources = Array.from({length: count}, (_, i) => {
      const prefix = `local-${"AB"[i]}-`;
      const nodes = Object.create(null);
      for (const host of hosts) {
        for (const element of host.querySelectorAll(`[id^="${prefix}"]`)) nodes[element.id.slice(prefix.length)] = element;
      }
      return nodes;
    });
    inspectorCount = count;
  }
  function updateInspector(infos) {
    prepareInspector(infos.length);
    for (const [i, a] of infos.entries()) {
      const nodes = inspectorSources[i];
      const set = (key, text) => {
        const value = String(text);
        if (nodes[key].textContent !== value) nodes[key].textContent = value;
      };
      const matrix = (prefix, entries, unavailable) => {
        nodes[prefix + "-entries"].hidden = !entries;
        nodes[prefix + "-empty"].hidden = !!entries;
        const name = nodes[prefix + "-name"];
        const tips = entries ? ["xx","xy","yy"].map(axis => "tcp-" + prefix + "-" + axis).join("|") : "tcp-" + prefix + "-empty";
        if (name.dataset.mfResultName !== tips) name.dataset.mfResultName = tips;
        if (!entries) { set(prefix + "-empty", unavailable); return; }
        set(prefix + "-xx", entries[0][0]);
        set(prefix + "-xy", entries[0][1]);
        set(prefix + "-xy-repeat", entries[1][0]);
        set(prefix + "-yy", entries[1][1]);
      };
      set("mean-crb", a.valid ? a.mean_sigma.toFixed(2) + " nm" : a.nonregular ? "Nonregular" : "Undefined");
      set("isotropy", a.valid ? a.isotropy.toFixed(3) : "-");
      set("major", a.valid ? a.sigma_major.toFixed(2) : "-");
      set("minor", a.valid ? a.sigma_minor.toFixed(2) : "-");
      set("jacobian-rank", a.rank + " / 2");
      const [x, y] = position(i);
      set("x", x.toFixed(2)); set("y", y.toFixed(2)); set("sbr", num(a.sbr));
      const substituted = a.nonregular && a.invertible;
      nodes["convention-row"].hidden = !substituted;
      if (substituted) set("convention", a.convention_sigma.toFixed(4));
      matrix("fisher", a.F, "unavailable");
      set("lambda-min", num(a.eigenvalues?.[0])); set("lambda-max", num(a.eigenvalues?.[1]));
      set("fisher-rank", a.fisher_rank);
      set("singular-max", num(a.singular_values?.[0])); set("singular-min", num(a.singular_values?.[1]));
      set("condition", num(a.condition));
      set("angle", a.valid && a.isotropy < 1 - 1e-8 ? num(((((a.angle * 180) / Math.PI) % 180) + 180) % 180) + "° from +x (mod 180°)" : "undefined/nonregular or isotropic");
      const p = a.p || [], target = nodes.allocation;
      if (target.childElementCount !== p.length) {
        target.innerHTML = p.map((_, j) => `<span data-mf-result="tcp-probability" aria-label="Exposure ${j} probability"></span>`).join(",");
      }
      nodes["allocation-empty"].hidden = !!p.length;
      const allocationName = nodes["allocation-name"], tip = p.length ? "tcp-probability" : "tcp-probabilities-empty";
      if (allocationName.dataset.mfResultName !== tip) allocationName.dataset.mfResultName = tip;
      p.forEach((fraction, j) => {
        const cell = target.children[j], text = num(fraction);
        if (cell.textContent !== text) {
          cell.textContent = text;
          cell.setAttribute("aria-label", `Exposure ${j} probability ${text}`);
        }
      });
      matrix("bound", a.valid ? a.cov : null, "not an ordinary CRB here");
    }
  }
  function metrics() {
    const visible = comparison ? configs : [configs[0]],
      infos = visible.map((c, i) => K.evaluate(...position(i), c));
    updateWarnings(infos);
    updateInspector(infos);
    const key = JSON.stringify([
      visible,
      visible.map((_, i) => position(i)),
      metric,
      EXTENT,
      style,
      theme, colorBlind, $("gradients").checked,
    ]);
    if (key !== profileKey) {
      drawProfile(visible);
      const maximum = Math.max(
        ...infos.flatMap((a) =>
          (a.numerical_stationary ? [] : a.J || []).map((v) =>
            Math.hypot(...v),
          ),
        ),
        1e-20,
      );
      drawJacobian(infos[0], "jacobian", 0, maximum);
      $("gradientBPanel").hidden = !comparison;
      if (comparison) drawJacobian(infos[1], "jacobianB", 1, maximum);
      profileKey = key;
    }
  }
  let profileSeries = [], profileDataKey = "", profileDrawingKey = "";
  function drawProfile(visible) {
    const svg = $("profile"), width = svg.clientWidth;
    if (!width) return;
    const height = 157, spec = Diagnostics.metrics[metric];
    const dataKey = JSON.stringify([visible, visible.map((_, i) => position(i)[0]), metric, EXTENT]);
    if (dataKey !== profileDataKey) {
      profileSeries = visible.map((c, i) => Diagnostics.profile(c, position(i)[0], metric, EXTENT));
      profileDataKey = dataKey;
    }
    const left = 36, right = width - 14, top = 24, bottom = height - 39;
    const gx = y => left + (y + EXTENT) * (right - left) / (2 * EXTENT);
    const drawingKey = JSON.stringify([dataKey, width, style.fontFamily, style.fontSize, visible.map(ellipseColor), theme]);
    if (drawingKey !== profileDrawingKey) {
      const finite = profileSeries.flatMap(p => Array.from(p.values).filter(Number.isFinite));
      const log = spec.logarithmic;
      const low = log ? Math.max(Number.MIN_VALUE, Math.min(...finite, 1) * .8) : 0;
      const maximum = metric === "iso" ? 1 : Math.max(...finite, metric === "condition" ? 1 : 1e-5) * 1.12;
      const high = maximum > low ? maximum : low + 1;
      const gy = v => bottom - (log ? Math.log(v/low)/Math.log(high/low) : (v-low)/(high-low)) * (bottom-top);
      const fontsize = Math.max(10, Math.min(13, style.fontSize * .56));
      const measure = {sigma:"σ̃ (nm)",normalized:"σ̃√N/L",iso:"Isotropy",condition:"log₁₀ κ(F)"}[metric];
      let drawing = `<g fill="${ink()}" font-family="${style.fontFamily}, sans-serif" font-size="${fontsize}"><text x="2" y="13">${measure}${log ? " · log scale" : ""}</text>`;
      for (let j=0; j<=3; j++) {
        const v = log ? low*(high/low)**(j/3) : low+(high-low)*j/3;
        const y = gy(v);
        drawing += `<text x="${left-4}" y="${y+3}" text-anchor="end">${Number(v.toPrecision(2))}</text><path d="M${left} ${y}H${right}" stroke="${theme==="dark"?"#385565":"#d6e2e8"}"/>`;
      }
      for (const y of [-EXTENT,0,EXTENT])
        drawing += `<text x="${gx(y)}" y="${bottom+15}" text-anchor="middle">${tickText(y)}</text>`;
      drawing += `<text x="${(left+right)/2}" y="${height-4}" text-anchor="middle">Spatial y (nm)</text></g>`;
      for (const [i, p] of profileSeries.entries()) {
        let path = "", move = true;
        for (let j=0; j<p.values.length; j++) {
          const v = p.values[j];
          if (!Number.isFinite(v) || (log && v<=0)) { move = true; continue; }
          path += `${move?"M":"L"}${gx(p.y[j]).toFixed(2)} ${gy(v).toFixed(2)}`;
          move = false;
        }
        const color = ellipseColor(visible[i]);
        drawing += `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.6"${i?' stroke-dasharray="5 3"':''}/><path id="profileGuide${i}" data-mf-result="tcp-profile-y" d="M0 ${top}V${bottom}" stroke="${color}" stroke-dasharray="2 3"/>`;
      }
      svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
      svg.innerHTML = drawing;
      $("profileTitle").textContent = `${spec.title} · linked y-profile`;
      $("profileLegend").innerHTML = visible.map((c,i) =>
        `<span><i class="key-swatch" style="background:${ellipseColor(c)}"></i>${"AB"[i]} · <span data-mf-result-name="tcp-profile-x">x</span>=<span data-mf-result="tcp-profile-x">${position(i)[0].toFixed(2)} nm</span>${i?" · dashed":" · solid"}</span>`).join("");
      $("profileNote").textContent = "Vertical guides mark the selected y. Gaps indicate an undefined bound.";
      profileDrawingKey = drawingKey;
    }
    for (let i=0; i<visible.length; i++)
      $("profileGuide"+i).setAttribute("transform", `translate(${gx(position(i)[1])} 0)`);
  }
  function drawJacobian(a, id, index, maximum) {
    $(id).hidden = !$("gradients").checked;
    const vectors = a.numerical_stationary ? [] : a.J || [],
      scale = 80 / maximum;
    let s = `<path d="M65 115 H295 M180 15 V215" stroke="#8aa0b0" fill="none"/><g class="gradient-axis-labels" fill="${ink()}" font-family="${style.fontFamily}" font-size="14"><text x="180" y="239" text-anchor="middle">∂pᵢ / ∂x (nm⁻¹)</text><text transform="translate(25 115) rotate(-90)" text-anchor="middle">∂pᵢ / ∂y (nm⁻¹)</text></g>`;
    vectors.forEach(([u, v], i) => {
      if (Math.hypot(u, v) === 0) return; // A zero vector has no arrowhead.
      const x = 180 + u * scale,
        y = 115 - v * scale,
        angle = Math.atan2(-v, u);
      s += `<g data-mf-result="tcp-gradient-vector" aria-label="Photon probability gradient for exposure ${i}"><path d="M180 115 L${x} ${y} M${x - 7 * Math.cos(angle - 0.4)} ${y - 7 * Math.sin(angle - 0.4)} L${x} ${y} L${x - 7 * Math.cos(angle + 0.4)} ${y - 7 * Math.sin(angle + 0.4)}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="2"/><text x="${x + 5}" y="${y - 5}" fill="${ink()}" font-size="14">${i}</text></g>`;
    });
    s += `<g fill="${ink()}" font-family="${style.fontFamily}" font-size="14"><text x="12" y="272"><tspan data-mf-result-name="tcp-jacobian-rank">J rank</tspan> <tspan data-mf-result="tcp-jacobian-rank">${a.rank}/2</tspan> · configuration ${"AB"[index]}</text><text x="12" y="297"><tspan data-mf-result-name="tcp-singular-max">s₁</tspan> = <tspan data-mf-result="tcp-singular-max">${num(a.singular_values?.[0])}</tspan>, <tspan data-mf-result-name="tcp-singular-min">s₂</tspan> = <tspan data-mf-result="tcp-singular-min">${num(a.singular_values?.[1])}</tspan> nm⁻¹</text><text x="12" y="322"><tspan data-mf-result-name="tcp-gradient-scale">80 px</tspan> = <tspan data-mf-result="tcp-gradient-scale">${num(maximum)} nm⁻¹</tspan> · shared scale</text><text x="12" y="347" data-mf-result="tcp-direction-summary">${a.numerical_stationary ? "Optical stationary: unresolved directions" : a.rank < 2 ? "Missing first-order direction" : a.valid ? "Local rank ≠ global uniqueness" : "Nonregular exposure probabilities"}</text></g>`;
    $(id).innerHTML = s;
  }
  function render() {
    const descriptions = (comparison ? configs : [configs[0]]).map(
      (c, i) =>
        `${"AB"[i]}: ${c.preset}, K=${c.q.length}, L=${c.L} nm, N=${c.N}, w=${c.w} nm, ${c.beam}, b=${K.background(c).toPrecision(3)}${c.bgMode === "nominal" ? " (SBR₀=" + c.sbr + ")" : ""}`,
    );
    $("configSummary").textContent =
      descriptions.join(" · ") + ` · Shared axes ±${EXTENT} nm`;
    drawMaps();
    metrics();
    if (monteCarlo && !simulationResult) drawSimulationPreview();
  }
  // Export uses the final scientific grid; each heat cell and ellipse is vector
  // geometry. Metadata is embedded and also printed as readable figure text.
  const escape = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&apos;",
        })[c],
    );
  function metadata() {
    return {
      application: "MINFLUX TCP Geometry Explorer",
      version: productVersion,
      model: "conditional multinomial; known background and gains",
      configs: E.clone(comparison ? configs : [configs[0]]).map((c) => ({
        ...c,
        K: c.q.length,
        effective_b: K.background(c),
      })),
      emitter_nm: [...emitter],
      emitters_nm: configs.map((_, i) => [...position(i)]),
      linkEmitter,
      linkAcquisition,
      comparison,
      difference,
      field_resolution: FINAL_GRID,
      extent_nm: [-EXTENT, EXTENT],
      view_window: $("fieldView").value || "context",
      appearance: { ...style },
      theme,
      metric,
      colorMode,
      spacing_nm: gridSpacing(),
      requested_spacing_nm: spacing,
      ellipse_magnification: mag,
      estimator: null,
      seed: null,
      trials: 0,
      source:
        "Balzarotti et al. 2017; arXiv:1611.03401v1; conditional multinomial model and idealized extensions",
      zero_policy:
        "ordinary CRB masked; exact-zero convention only in diagnostic readout",
      inverse_eigenvalue_rtol: K.RANK_RTOL,
    };
  }
  function vectorField(n, colorAt) {
    const byColor = new Map(), step = PLOT / (n - 1), origin = PAD - step / 2;
    for (let row = 0; row < n; row++) {
      let start = 0, color = colorAt(row * n).join(",");
      for (let col = 1; col <= n; col++) {
        const next = col === n ? "" : colorAt(row * n + col).join(",");
        if (next === color) continue;
        let runs = byColor.get(color);
        if (!runs) byColor.set(color, runs = []);
        runs.push(`M${start} ${row}h${col - start}v1H${start}z`);
        start = col; color = next;
      }
    }
    const paths = Array.from(byColor, ([color, runs]) => `<path fill="rgb(${color})" d="${runs.join("")}"/>`);
    return `<g shape-rendering="crispEdges" transform="translate(${origin} ${origin}) scale(${step})">${paths.join("")}</g>`;
  }
  function svgFigure(onlyPanel = null, showColorKey = true) {
    if (!fields || fields.resolution !== FINAL_GRID || pending)
      throw new Error("Wait for the final field before exporting.");
    const meta = metadata(),
      range = ranges();
    const height = comparison ? 1580 : 880;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}"><title>MINFLUX TCP Geometry Explorer</title><metadata>${escape(JSON.stringify(meta))}</metadata><rect width="1200" height="${height}" fill="${theme === "dark" ? "#0f1b27" : "white"}"/><g font-family="Arial,sans-serif" fill="${ink()}"><text x="30" y="30" font-size="22">MINFLUX TCP Geometry Explorer</text><text x="30" y="53" font-size="12">Idealized optical model → local analytical prediction. No estimator simulation or experimental measurements.</text>`;
    for (let panel = 0; panel < (comparison ? 4 : 2); panel++) {
      if (onlyPanel !== null && panel !== onlyPanel) continue;
      const i = Math.floor(panel / 2),
        c = configs[i],
        showHeat = panel % 2 === 0,
        f = fields.output[i];
      svg += `<g data-panel="${panel}" transform="translate(${(panel % 2) * 600} ${75 + 700 * i})"><text x="50" y="15" font-size="19">${"AB"[i]}${showHeat ? 1 : 2} · ${showHeat ? Diagnostics.metrics[metric].title : "covariance ellipses"}</text><defs><clipPath id="clip${panel}"><rect x="50" y="50" width="510" height="510"/></clipPath></defs><g clip-path="url(#clip${panel})"><rect x="50" y="50" width="510" height="510" fill="${panelBackground()}"/>`;
      if (showHeat) svg += vectorField(f.n, j => {
        const cell = cellAt(f, j);
        return cell[3] ? maskColor(j, f.n) : palette(fieldValue(cell, c) / (range[i] || range[0]));
      });
      if (style.grid)
        ticks().forEach((v) => {
          svg += `<path d="M${X(v)} 50V560 M50 ${Y(v)}H560" fill="none" stroke="${coordinateGridColor(showHeat)}"/>`;
        });
      svg += `<circle cx="${X(0)}" cy="${Y(0)}" r="${((c.L / 2) * PLOT) / (2 * EXTENT)}" fill="none" stroke="${showHeat ? "#fff" : "#8194a6"}" stroke-dasharray="4 4"/>`;
      const vectorEllipse = (x, y, selected = false) => {
        const a = K.evaluate(x, y, c);
        if (!a.valid)
          return `<rect x="${X(x) - 2}" y="${Y(y) - 2}" width="4" height="4" fill="none" stroke="#68737c"/>`;
        return `<ellipse cx="0" cy="0" rx="${(a.sigma_major * mag * PLOT) / (2 * EXTENT)}" ry="${(a.sigma_minor * mag * PLOT) / (2 * EXTENT)}" transform="translate(${X(x)} ${Y(y)}) rotate(${(-a.angle * 180) / Math.PI})" fill="${selected ? style.emitterColor : ellipseColor(c)}" fill-opacity="${style.fillAlpha}" stroke="${selected ? style.emitterColor : ellipseColor(c)}" stroke-width="${selected ? style.lineWidth + 1 : style.lineWidth}"/>`;
      };
      if (!showHeat && style.lattice) {
        const step = gridSpacing(),
          edge = Math.floor((0.9 * EXTENT) / step) * step;
        for (let x = -edge; x <= edge; x += step)
          for (let y = -edge; y <= edge; y += step) svg += vectorEllipse(x, y);
      }
      svg += vectorEllipse(...position(i), true) + "</g>";
      svg += `<g clip-path="url(#clip${panel})">`;
      c.q.forEach((q, j) => {
        const radius = 9 * style.markerSize;
        svg += `<circle cx="${X(q[0])}" cy="${Y(q[1])}" r="${radius + 2}" fill="${theme === "dark" ? "#101c28" : "#fff"}"/><circle cx="${X(q[0])}" cy="${Y(q[1])}" r="${radius}" fill="${COLORS[j % COLORS.length]}" stroke="${COLORS[j % COLORS.length]}" stroke-width="${style.markerSize}"/><text x="${X(q[0])}" y="${Y(q[1]) + 4 * style.markerSize}" text-anchor="middle" font-weight="700" font-size="${12 * style.markerSize}" data-marker-number="" fill="${markerInk(COLORS[j % COLORS.length])}">${j}</text>`;
      });
      const [ex, ey] = position(i),
        er = 9 * style.markerSize;
      svg += `<circle cx="${X(ex)}" cy="${Y(ey)}" r="${er + 2}" fill="${theme === "dark" ? "#101c28" : "#fff"}"/><circle cx="${X(ex)}" cy="${Y(ey)}" r="${er}" fill="${panelBackground()}" stroke="${style.emitterColor}" stroke-width="2"/><path d="M${X(ex) - 5 * style.markerSize} ${Y(ey)} h${10 * style.markerSize} M${X(ex)} ${Y(ey) - 5 * style.markerSize} v${10 * style.markerSize}" stroke="${style.emitterColor}" stroke-width="${style.lineWidth + 1}"/><rect x="50" y="50" width="510" height="510" fill="none" stroke="#698091"/>`;
      svg += "</g>";
      ticks().forEach((v) => {
        svg += `<text x="${X(v)}" y="588" text-anchor="middle" font-size="${(style.fontSize * 12) / 13}">${Number(v.toPrecision(4))}</text><text x="39" y="${Y(v) + 4}" text-anchor="end" font-size="${(style.fontSize * 12) / 13}">${Number(v.toPrecision(4))}</text>`;
      });
      svg += `<text x="305" y="623" text-anchor="middle" font-size="${(style.fontSize * 12) / 13}">x (nm)</text><text transform="translate(12 305) rotate(-90)" text-anchor="middle" font-size="${(style.fontSize * 12) / 13}">y (nm)</text>`;
      if (showHeat && showColorKey) {
        const stops = paletteStops[style.cmap]
          .map(
            (rgb, k, all) =>
              `<stop offset="${k / (all.length - 1)}" stop-color="rgb(${rgb})"/>`,
          )
          .join("");
        svg += `<g data-export-legend=""><defs><linearGradient id="figure-scale-${panel}">${stops}</linearGradient></defs><rect x="50" y="667" width="510" height="12" fill="url(#figure-scale-${panel})"/>`;
        const maximum = range[i] || range[0],
          spec = Diagnostics.metrics[metric];
        svg += `<g font-size="16"><text x="50" y="655">${escape(spec.title)} (${escape(spec.units)})</text>${undefinedKey(455,655)}<text x="50" y="700">0</text><text x="305" y="700" text-anchor="middle">${(maximum / 2).toPrecision(3)}</text><text x="560" y="700" text-anchor="end">${metric === "iso" ? "" : "≥ "}${maximum.toPrecision(3)}</text></g></g>`;
      } else if (!showHeat)
        svg += `<text x="50" y="632" font-size="14">Radius-1 covariance semiaxes × ${mag.toFixed(2)}</text><text x="50" y="653" font-size="14">Grid ${Number(gridSpacing().toPrecision(4))} nm; gray: invalid inverse</text>`;
      svg += `<text class="export-parameters" x="50" y="681" font-size="11">K=${c.q.length}, N=${c.N}, L=${c.L} nm, w=${c.w} nm; b=${K.background(c).toPrecision(4)} (${escape(c.bgMode)})</text></g>`;
    }
    svg += `<text x="30" y="${height - 75}" font-size="11">Emitters A (${position(
      0,
    )
      .map((x) => x.toFixed(2))
      .join(", ")})${
      comparison
        ? "; B (" +
          position(1)
            .map((x) => x.toFixed(2))
            .join(", ") +
          ")"
        : ""
    } nm; ellipse grid ${Number(gridSpacing().toPrecision(4))} nm; radius-1 axes × ${mag}.</text><text x="30" y="${height - 50}" font-size="11">Exact minima at b=0: nonregular; ${colorBlind ? "hatched heatmap cells" : "gray heatmap cells"}: invalid inverse. N includes background photons.</text><text x="30" y="${height - 25}" font-size="11">Source-inspired: Balzarotti et al., Science 355, 606–612 (2017), doi:10.1126/science.aak9913. Full metadata embedded.</text></g></svg>`;
    return svg;
  }
  function save(blob, name) {
    const url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  /* Vector panel writers: only titles, axes, ticks and color scales are visible.
 * Interpretation, display conventions and numeric diagnostics stay in captions. */
const embeddedFontNotice = "Fonts are (c) Bitstream (see below). DejaVu changes are in public domain.\nGlyphs imported from Arev fonts are (c) Tavmjong Bah (see below)\n\nBitstream Vera Fonts Copyright\n------------------------------\n\nCopyright (c) 2003 by Bitstream, Inc. All Rights Reserved. Bitstream Vera is\na trademark of Bitstream, Inc.\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof the fonts accompanying this license (\"Fonts\") and associated\ndocumentation files (the \"Font Software\"), to reproduce and distribute the\nFont Software, including without limitation the rights to use, copy, merge,\npublish, distribute, and/or sell copies of the Font Software, and to permit\npersons to whom the Font Software is furnished to do so, subject to the\nfollowing conditions:\n\nThe above copyright and trademark notices and this permission notice shall\nbe included in all copies of one or more of the Font Software typefaces.\n\nThe Font Software may be modified, altered, or added to, and in particular\nthe designs of glyphs or characters in the Fonts may be modified and\nadditional glyphs or characters may be added to the Fonts, only if the fonts\nare renamed to names not containing either the words \"Bitstream\" or the word\n\"Vera\".\n\nThis License becomes null and void to the extent applicable to Fonts or Font\nSoftware that has been modified and is distributed under the \"Bitstream\nVera\" names.\n\nThe Font Software may be sold as part of a larger software package but no\ncopy of one or more of the Font Software typefaces may be sold by itself.\n\nTHE FONT SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS\nOR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF COPYRIGHT, PATENT,\nTRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL BITSTREAM OR THE GNOME\nFOUNDATION BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, INCLUDING\nANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES,\nWHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF\nTHE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM OTHER DEALINGS IN THE\nFONT SOFTWARE.\n\nExcept as contained in this notice, the names of Gnome, the Gnome\nFoundation, and Bitstream Inc., shall not be used in advertising or\notherwise to promote the sale, use or other dealings in this Font Software\nwithout prior written authorization from the Gnome Foundation or Bitstream\nInc., respectively. For further information, contact: fonts at gnome dot\norg. \n\nArev Fonts Copyright\n------------------------------\n\nCopyright (c) 2006 by Tavmjong Bah. All Rights Reserved.\n\nPermission is hereby granted, free of charge, to any person obtaining\na copy of the fonts accompanying this license (\"Fonts\") and\nassociated documentation files (the \"Font Software\"), to reproduce\nand distribute the modifications to the Bitstream Vera Font Software,\nincluding without limitation the rights to use, copy, merge, publish,\ndistribute, and/or sell copies of the Font Software, and to permit\npersons to whom the Font Software is furnished to do so, subject to\nthe following conditions:\n\nThe above copyright and trademark notices and this permission notice\nshall be included in all copies of one or more of the Font Software\ntypefaces.\n\nThe Font Software may be modified, altered, or added to, and in\nparticular the designs of glyphs or characters in the Fonts may be\nmodified and additional glyphs or characters may be added to the\nFonts, only if the fonts are renamed to names not containing either\nthe words \"Tavmjong Bah\" or the word \"Arev\".\n\nThis License becomes null and void to the extent applicable to Fonts\nor Font Software that has been modified and is distributed under the \n\"Tavmjong Bah Arev\" names.\n\nThe Font Software may be sold as part of a larger software package but\nno copy of one or more of the Font Software typefaces may be sold by\nitself.\n\nTHE FONT SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND,\nEXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF\nMERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT\nOF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL\nTAVMJONG BAH BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,\nINCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL\nDAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING\nFROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM\nOTHER DEALINGS IN THE FONT SOFTWARE.\n\nExcept as contained in this notice, the name of Tavmjong Bah shall not\nbe used in advertising or otherwise to promote the sale, use or other\ndealings in this Font Software without prior written authorization\nfrom Tavmjong Bah. For further information, contact: tavmjong @ free\n. fr.\n\n$Id: LICENSE 2133 2007-11-28 02:46:28Z lechimp $\n";
const exportSets = {
  single: ["heatA", "covA"],
  information3: ["heatA", "profile", "gradA"],
  comparison: ["heatA", "covA", "heatB", "covB"],
  comparison5: ["heatA", "covA", "heatB", "covB", "profile"],
};
const panelNames = {
  heatA: "Mean CRB · configuration A",
  covA: "Covariance · configuration A",
  heatB: "Mean CRB · configuration B",
  covB: "Covariance · configuration B",
  profile: "Linked y-profile",
  gradA: "Probability gradients · A",
  gradB: "Probability gradients · B",
  delta: "Difference of mean CRB",
  ratio: "Ratio of mean CRB",
  simulation: "Finite-N localization",
};
function chosenPanels() {
  const key = $("exportScope").value;
  return exportSets[key] || [key];
}
const tickText = (v) =>
  Number.isFinite(v) ? Number(v.toPrecision(3)).toString() : "undefined";

function vectorProfile() {
  const visible = comparison ? configs : [configs[0]],
    spec = Diagnostics.metrics[metric];
  const series = visible.map((c, i) =>
    Diagnostics.profile(c, position(i)[0], metric, EXTENT),
  );
  const finite = series.flatMap((p) =>
    Array.from(p.values).filter(Number.isFinite),
  );
  const log = spec.logarithmic;
  let low =
    metric === "iso"
      ? 0
      : log
        ? Math.max(Number.MIN_VALUE, Math.min(...finite, 1) * 0.8)
        : 0;
  let high =
    metric === "iso"
      ? 1
      : Math.max(...finite, metric === "condition" ? 1 : 1e-5) * 1.12;
  if (!(high > low)) high = low + 1;
  const px = (y) => 75 + ((y + EXTENT) * 480) / (2 * EXTENT);
  const py = (v) =>
    510 -
    (log
      ? Math.log(v / low) / Math.log(high / low)
      : (v - low) / (high - low)) *
      420;
  let out = '<path d="M75 90V510H555" fill="none" stroke="'+exportInk()+'"/>';
  for (let k = 0; k <= 4; k++) {
    const v = log
      ? low * (high / low) ** (k / 4)
      : low + ((high - low) * k) / 4;
    const y = -EXTENT + (2 * EXTENT * k) / 4;
    out += `<text x="${px(y)}" y="540" text-anchor="middle">${tickText(y)}</text><text x="65" y="${py(v) + 5}" text-anchor="end">${v.toPrecision(2)}</text>`;
    if (style.grid)
      out += `<path d="M75 ${py(v)}H555" stroke="#ddd" fill="none"/>`;
  }
  series.forEach((p, i) => {
    let path = "",
      pen = false;
    p.values.forEach((v, j) => {
      if (!Number.isFinite(v) || (log && v <= 0)) {
        pen = false;
        return;
      }
      path += (pen ? "L" : "M") + px(p.y[j]) + "," + py(v);
      pen = true;
    });
    out += `<path d="${path}" fill="none" stroke="${ellipseColor(configs[i])}" stroke-width="${style.lineWidth + 1}" ${i ? 'stroke-dasharray="7 4"' : ""}/><path d="M${px(position(i)[1])} 90V510" stroke="${ellipseColor(configs[i])}" stroke-dasharray="3 4" fill="none"/>`;
  });
  return (
    out +
    `<text x="315" y="575" text-anchor="middle">Spatial y (nm)</text><text transform="translate(18 300) rotate(-90)" text-anchor="middle">${escape(spec.title)} (${escape(spec.units)})${log ? " · log scale" : ""}</text>`
  );
}

function vectorGradients(index) {
  const infos = (comparison ? configs : [configs[0]]).map((c, i) => K.evaluate(...position(i), c));
  const max = Math.max(...infos.flatMap(a => (a.numerical_stationary ? [] : a.J || []).map(v => Math.hypot(...v))),0) || 1;
  const exponent = Math.floor(Math.log10(max)), unit=10**exponent;
  const superscript=String(exponent).split("").map(c=>c==="-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]).join("");
  const units=exponent===0 ? "nm⁻¹" : "10"+superscript+" nm⁻¹";
  const scale = 207 / max, a = infos[index], origin = 320;
  let out = '<path d="M89 320H552 M320 88V552" fill="none" stroke="'+exportInk()+'"/>';
  for (const v of [-max,-max/2,0,max/2,max]) {
    const label=tickText(v/unit);
    out += `<text x="${origin+v*scale}" y="578" text-anchor="middle">${label}</text><text x="83" y="${origin-v*scale+5}" text-anchor="end">${label}</text>`;
  }
  if (!a.numerical_stationary)
    (a.J || []).forEach(([u, v], i) => {
      if (!(Math.hypot(u, v) > 0)) return;
      const x = origin + u * scale,
        y = origin - v * scale,
        angle = Math.atan2(-v, u);
      out += `<path d="M${origin} ${origin}L${x} ${y} M${x - 9 * Math.cos(angle - 0.4)} ${y - 9 * Math.sin(angle - 0.4)}L${x} ${y}L${x - 9 * Math.cos(angle + 0.4)} ${y - 9 * Math.sin(angle + 0.4)}" stroke="${COLORS[i % COLORS.length]}" stroke-width="${style.lineWidth + 1}" fill="none"/><text x="${x+5}" y="${y-6}" font-size="14">${i}</text>`;
    });
  return out + `<text x="320" y="612" text-anchor="middle">∂pᵢ / ∂x (${units})</text><text transform="translate(15 320) rotate(-90)" text-anchor="middle">∂pᵢ / ∂y (${units})</text>`;

}

function vectorDifference(kind, showColorKey) {
  const field = comparisonValues(kind);
  if (!field) throw Error("Comparison field is not ready.");
  let out = "";
  out +=
    '<defs><clipPath id="difference-clip-' +
    kind +
    '"><rect x="50" y="50" width="510" height="510"/></clipPath></defs><g clip-path="url(#difference-clip-' +
    kind +
    ')">';
  out += vectorField(field.n, i => {
    const v = field.values[i];
    return Number.isFinite(v) ? comparisonColor(v / field.extent) : maskColor(i, field.n);
  });
  out +=
    '</g><rect x="50" y="50" width="510" height="510" stroke="'+exportInk()+'" fill="none"/>';
  ticks().forEach((v) => {
    out += `<text x="${X(v)}" y="585" text-anchor="middle">${tickText(v)}</text><text x="43" y="${Y(v) + 5}" text-anchor="end">${tickText(v)}</text>`;
  });
  out +=
    '<text x="305" y="612" text-anchor="middle">x (nm)</text><text transform="translate(12 305) rotate(-90)" text-anchor="middle">y (nm)</text>';
  if (!showColorKey) return out;
  out += '<g data-export-legend="">';
  for (let i = 0; i < 100; i++) {
    const rgb = comparisonColor((i / 99 - 0.5) * 2);
    out += `<rect x="${50 + i * 5.1}" y="647" width="5.2" height="12" fill="rgb(${rgb})"/>`;
  }
  const values =
    kind === "ratio"
      ? [2 ** -field.extent, 1, 2 ** field.extent]
      : [-field.extent, 0, field.extent];
  return (
    out +
    `<text x="50" y="637">${kind === "ratio" ? "σ̃B / σ̃A (log₂ colors)" : "σ̃B − σ̃A (nm)"}</text>${undefinedKey(455,637)}<text x="50" y="683">${tickText(values[0])}</text><text x="305" y="683" text-anchor="middle">${values[1]}</text><text x="560" y="683" text-anchor="end">${tickText(values[2])}</text><text x="50" y="712" font-size="15">B more precise</text><text x="560" y="712" text-anchor="end" font-size="15">A more precise</text></g>`
  );
}

function panelBody(kind, showColorKey) {
  if (kind === "profile") return vectorProfile();
  if (kind === "gradA" || kind === "gradB")
    return vectorGradients(kind === "gradB" ? 1 : 0);
  if (kind === "delta" || kind === "ratio") return vectorDifference(kind, showColorKey);
  const parser = new DOMParser();
  if (kind === "simulation") {
    if (!simulationResult)
      throw Error("Run the current Monte Carlo simulation first.");
    const doc = parser.parseFromString(simulationSVG(), "image/svg+xml");
    const g = doc.querySelector('g[transform="translate(100 60)"]');
    g.removeAttribute("transform");
    return g;
  }
  const index = { heatA: 0, covA: 1, heatB: 2, covB: 3 }[kind];
  const doc = parser.parseFromString(svgFigure(index, showColorKey), "image/svg+xml");
  const g = doc.querySelector(`[data-panel="${index}"]`);
  if (!g) throw Error("The selected configuration field is not ready.");
  g.removeAttribute("transform");
  // Keep panel titles and annotations separate from the plotted data.
  Array.from(g.children)
    .filter(
      (e) =>
        e.tagName === "text" &&
        (+e.getAttribute("y") === 15 ||
          +e.getAttribute("y") >= 680 ||
          (kind.startsWith("cov") && +e.getAttribute("y") >= 630)),
    )
    .forEach((e) => e.remove());
  return g;
}

const figureMeasure = document.createElement("canvas").getContext("2d");
function measureFigureText(value, size, weight = 400, family = style.fontFamily) {
  figureMeasure.font = weight+" "+size+'px "'+family+'"';
  return figureMeasure.measureText(value).width;
}
function cleanPanel(kind, showColorKey) {
  const original = panelBody(kind, showColorKey);
  const root = typeof original === "string" ? new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg">${original}</svg>`, "image/svg+xml",
  ).documentElement : original;
  if (root.querySelector("parsererror")) throw Error("The panel could not be drawn.");
  const texts = Array.from(root.querySelectorAll("text"));
  const visible = texts.filter(t => !t.closest("[clip-path],defs"));
  for (const t of texts) {
    if (!t.hasAttribute("data-marker-number")) t.setAttribute("fill", exportInk());
    t.setAttribute("font-family", style.fontFamily);
    if (!t.hasAttribute("font-size")) t.setAttribute("font-size", t.parentElement?.closest("[font-size]")?.getAttribute("font-size") || String(style.fontSize));
  }
  root.querySelectorAll('.vector-axes > g[stroke],rect[width="510"][height="510"][fill="none"],[stroke="black"],[stroke="#000000"],[stroke="#000"]').forEach(el => el.setAttribute("stroke", exportInk()));
  root.querySelectorAll('rect[x="50"][y="50"][width="510"][height="510"]').forEach(r => {
    if (r.getAttribute("fill") && r.getAttribute("fill") !== "none" && !r.closest("defs")) {
      r.setAttribute("fill", panelBackground());
      r.classList.add("export-plot-ground");
    }
  });
  // The heading meets the left edge of the plotted data, independently of tick-label width.
  const plotLeft = kind === "profile" ? 75 : kind.startsWith("grad") ? 89 : 50;
  const bounds = {left:plotLeft,right:560,top:kind==="profile" ? 90 : kind.startsWith("grad") ? 88 : 50,bottom:kind==="profile" ? 510 : 560};
  const fontSize = t => Number.parseFloat(t.getAttribute("font-size")) || style.fontSize;
  const textWidth = t => measureFigureText(t.textContent,fontSize(t),t.getAttribute("font-weight") || "400");
  let tickLeft = 50;
  for (const t of visible) {
    if (t.getAttribute("text-anchor")==="end" && t.hasAttribute("x") && +t.getAttribute("x")<100 && !t.hasAttribute("transform")) {
      tickLeft = Math.min(tickLeft,+t.getAttribute("x")-textWidth(t));
    }
  }
  for (const t of visible) {
    const size = fontSize(t), width = textWidth(t);
    let x = Number(t.getAttribute("x") || 0), y = Number(t.getAttribute("y") || 0);
    let left, right, top, bottom;
    const rotate = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)\s*rotate\(-90\)/.exec(t.getAttribute("transform") || "");
    if (rotate) {
      x = Math.min(+rotate[1],tickLeft-9-size*.24);
      y = +rotate[2];
      t.setAttribute("transform",`translate(${x} ${y}) rotate(-90)`);
      left=x-size; right=x+size*.28; top=y-width/2; bottom=y+width/2;
    } else {
      const anchor=t.getAttribute("text-anchor");
      left=x-(anchor==="middle" ? width/2 : anchor==="end" ? width : 0);
      right=left+width; top=y-size; bottom=y+size*.28;
    }
    for (let parent=t.parentElement;parent && parent!==root;parent=parent.parentElement) {
      const translate=/^translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)$/.exec(parent.getAttribute("transform") || "");
      if (translate) {left+=+translate[1];right+=+translate[1];top+=+translate[2];bottom+=+translate[2];}
    }
    bounds.left=Math.min(bounds.left,left); bounds.right=Math.max(bounds.right,right);
    bounds.top=Math.min(bounds.top,top); bounds.bottom=Math.max(bounds.bottom,bottom);
  }
  for (const k of ["left","top"]) bounds[k]=Math.floor(bounds[k])-4;
  for (const k of ["right","bottom"]) bounds[k]=Math.ceil(bounds[k])+4;
  return {body:root.tagName.toLowerCase()==="svg" ? root.innerHTML : root.outerHTML, bounds, plotLeft};
}
let drawingCache = {fields:null,result:null,key:"",panels:new Map()};
function capturedPanels(kinds,settings) {
  const key=JSON.stringify([configs,position(0),position(1),comparison,EXTENT,metric,colorMode,mag,spacing,style,theme,colorBlind,simulationLayers,isPressed("simulationGrid"),isPressed("simulationTCP"),isPressed("simulationBackdrop")]);
  if (drawingCache.fields!==fields || drawingCache.result!==simulationResult || drawingCache.key!==key) {
    drawingCache={fields,result:simulationResult,key,panels:new Map()};
  }
  return kinds.map((kind,i) => {
    const showColorKey = settings.preset !== "presentation";
    const key = kind + (showColorKey ? ":key" : ":no-key");
    if (!drawingCache.panels.has(key)) drawingCache.panels.set(key,cleanPanel(kind, showColorKey));
    return {kind,index:i,letter:Array.from(settings.panelLetters)[i] || String.fromCharCode(65+i),
      title:kind.startsWith("heat") ? Diagnostics.metrics[metric].title+" · configuration "+kind.at(-1) : panelNames[kind],
      ...drawingCache.panels.get(key)};
  });
}
/* The preview, its written records and the panel archive share this captured state. */
let exportPreviewURL = null, currentArtwork = "", currentFigureRecord = null;
let lastExportWorkspace = "", exportWorkspaceComparison = false, savingSourceData = false, savingPanelFiles = false;
function exportSettings() {
  return {scope:$("exportScope").value,arrangement:$("exportArrangement").value,preset:$("exportPreset").value,
    printWidth_mm:+$("exportWidth").value,dpi:+$("exportDPI").value,titles:$("exportTitles").checked,letters:$("exportMarks").checked,
    header:$("exportHeader").checked,tight:$("exportTight").checked,transparent:$("exportTransparent").checked,
    panelLetters:Array.from($("exportLetterText").value).filter(char=>/[\p{L}\p{N}]/u.test(char)).join(""),headerText:$("exportHeaderText").value.trim(),individualFormat:$("individualFormat").value};
}

function configureExport() {
  const panels = chosenPanels();
  comparison = ($("exportScope").value === "profile" && exportWorkspaceComparison) ||
    panels.some(p => ["heatB", "covB", "gradB", "delta", "ratio"].includes(p));
  updateExtent();
  if (!panels.includes("simulation")) startFields();
  refreshExport();
}
function configurationIndices(kinds) {
  const ids = new Set();
  for (const kind of kinds) {
    if (kind==="delta" || kind==="ratio" || (kind==="profile" && comparison)) {ids.add(0); ids.add(1);}
    else ids.add(kind.endsWith("B") ? 1 : 0);
  }
  return [...ids].sort();
}
function captureContext(kinds) {
  const simulation=kinds.includes("simulation") ? simulationResult : null;
  const spec=Diagnostics.metrics[metric];
  const configurations=configurationIndices(kinds).map(i=>{
    const config=E.clone(simulation ? simulation.config : configs[i]);
    const pos=simulation ? [...simulation.truth] : [...position(i)];
    return {i,name:"AB"[i],config,pos,evaluation:simulation ? simulation.theory : K.evaluate(...pos,config)};
  });
  return {configurations, simulation,metric,spec,extent:EXTENT,range:ranges().slice(),mag,spacing:gridSpacing(),colorMode,
    lattice:style.lattice, layers:{...simulationLayers},backdrop:isPressed("simulationBackdrop"),showTCP:isPressed("simulationTCP"),
    view:simulation ? simulationViewport(simulation) : null};
}
function runningText(name) {return name.charAt(0).toLowerCase()+name.slice(1);}
function panelReading(kind,c) {
  const units=c.spec.units;
  if (kind.startsWith("heat")) return `Color shows the ${runningText(c.spec.title)} (${units}) across the field. Gray cells mark locations where the ordinary bound is unavailable.`;
  if (kind.startsWith("cov")) return c.lattice ? `Radius-1 ellipses trace local covariance in the field. Semiaxes are enlarged ${tickText(c.mag)}×.` : `The selected emitter's radius-1 covariance contour is enlarged ${tickText(c.mag)}× where an ordinary inverse exists.`;
  if (kind.startsWith("grad")) return "Each numbered vector gives the Cartesian probability gradient for one exposure at the selected emitter (nm⁻¹).";
  if (kind==="profile") return `The ${runningText(c.spec.title)} profile follows spatial y through the selected x. ${c.configurations.length===2 ? "Solid and dashed curves identify configurations A and B." : "The vertical marker identifies the selected y."}`;
  if (kind==="delta") return "The signed difference B minus A compares mean CRB (nm) at matched coordinates. Negative values favor B.";
  if (kind==="ratio") return "Color encodes log₂ of the mean CRB ratio B/A. Ratios below one favor B.";
  const layers={estimates:"converged estimates",ambiguous:"flags for competing maxima",truth:"the true emitter",mean:"the sample mean",empirical:"the empirical covariance contour",theory:"the local CRB contour"};
  const shown=Object.keys(layers).filter(k=>c.layers[k]).map(k=>layers[k]);
  return (shown.length ? "Visible layers include "+shown.join(", ")+". " : "All estimate and reference layers are hidden. ")+
    (c.view.mode==="tcp" ? "The view is centered on the TCP origin." : "The view is centered on the true emitter.")+(c.backdrop ? ` The backdrop shows local bound ellipses enlarged ${tickText(c.mag)}×.` : "");
}
function includedConfigurations(panels,c) {
  const used=new Set();
  for (const p of panels) {
    if (p.kind==="delta" || p.kind==="ratio" || p.kind==="profile") c.configurations.forEach(d=>used.add(d.i));
    else used.add(p.kind.endsWith("B") ? 1 : 0);
  }
  return used;
}
function captionFor(panels,c,settings) {
  const sim=c.simulation, used=includedConfigurations(panels,c);
  const lead=sim ? "Finite-photon MINFLUX localization by bounded maximum likelihood." :
    used.size===1 ? "Local precision of two-dimensional MINFLUX localization." : "Local precision of two MINFLUX exposure geometries.";
  const body=panels.map(p => (settings.letters ? "("+p.letter+") " : "")+p.title+". "+panelReading(p.kind,c));
  const details=c.configurations.filter(d=>used.has(d.i)).map(d=>{
    const cfg=d.config;
    return `Configuration ${d.name} used ${cfg.q.length} exposures, a ${cfg.L} nm TCP and ${cfg.N} detected photons including background. `+
      (sim ? "" : d.evaluation.valid ? `At (${d.pos.map(tickText).join(", ")}) nm the local mean CRB was ${tickText(d.evaluation.mean_sigma)} nm.` : `At (${d.pos.map(tickText).join(", ")}) nm the ordinary CRB is unavailable (${runningText(d.evaluation.reason || "Undefined probabilities")}).`);
  });
  if (sim) details.push(`Of ${sim.trials} draws (seed ${sim.seed}), ${sim.trials-sim.rates.failed} fits converged, ${sim.rates.boundary} reached the boundary and ${sim.rates.ambiguous} had competing maxima. The search extended ±${sim.settings.domain} nm from the origin.`);
  else details.push("The conditional multinomial model treats the optical profile, gains and background as known.");
  return [lead,...body,details.join(" ").replace(/ {2,}/g," ")].join("\n\n");
}
function parameterRows(c) {
  const rows = [["Observation model", "2D conditional multinomial, fixed detected total including background; known optics, gains and background"]];
  for (const d of c.configurations) {
    const a = d.name + " · ", cfg = d.config;
    rows.push(
      [a + "TCP geometry", cfg.preset], [a + "TCP diameter L", cfg.L, "nm"],
      [a + "Optical profile", cfg.beam], [a + "Optical size w", cfg.w, "nm"],
      [a + "Exposures", cfg.q.length], [a + "Detected count N", cfg.N, "photons"],
      [a + "Emitter (x, y)", d.pos.join(", "), "nm"],
      [a + "Background convention", cfg.bgMode === "nominal" ? "Fixed nominal SBR at the origin" : "Fixed per-exposure background"],
      [a + "Effective background b (fraction of unit-peak signal per exposure)", K.background(cfg)]
    );
    if (cfg.bgMode === "nominal") rows.push([a + "Nominal SBR at the origin", cfg.sbr]);
    rows.push(
      [a + "TCP minima (x, y), in order", cfg.q.map((xy, i) => `q${i} (${xy.join(", ")})`).join(" · "), "nm"],
      [a + "Relative gains, in exposure order", cfg.weights.join(", ")],
      [a + "Ordinary local inverse", d.evaluation.reason || "Undefined probabilities"]
    );
  }
  rows.push(["Fisher inverse relative eigenvalue threshold", K.RANK_RTOL]);
  if (c.simulation) {
    const r = c.simulation, s = r.settings;
    rows.push(
      ["Finite-photon estimator", r.estimator], ["Independent draws", r.trials], ["Random seed and generator", r.seed + " · " + r.rng],
      ["MLE domain on each axis", `[−${s.domain}, +${s.domain}]`, "nm"], ["Coarse search grid", `${s.gridSize} × ${s.gridSize}`],
      ["Maximum search starts", s.starts], ["Position tolerance", s.tolerance, "nm"], ["Maximum refinement iterations", s.maxIterations],
      ["Bootstrap resamples", r.bootstrap ?? solver.bootstrapResamples], ["Monte Carlo view", c.view.mode],
      ["Monte Carlo view half-width", c.view.halfWidth_nm, "nm"]
    );
  } else {
    rows.push(
      ["Grid sampling", `${FINAL_GRID} × ${FINAL_GRID} endpoint-inclusive points`], ["Grid half-width on each axis", c.extent, "nm"],
      ["Spatial statistic", c.spec.title, c.spec.units], ["Color limits", c.colorMode],
      ["Radius-1 ellipse magnification", c.mag], ["Ellipse lattice spacing", c.spacing, "nm"]
    );
  }
  return rows.map(([name, value, unit]) => [name, String(value ?? "").trim() || "-", String(unit ?? "").trim() || "-"]);
}
function figureJSON(value) {return JSON.stringify(value,(key,v)=>v===Infinity ? "Infinity" : v,2);}
function selectedFigureMetadata(panels,r,individual=false) {
  const selected={...r.meta,panelOrder:panels.map(p=>p.kind),
    panelLabels:panels.map(p=>({key:p.kind,title:p.title,letter:r.settings.letters ? p.letter : null}))};
  if (individual) {
    const used=includedConfigurations(panels,r.context);
    const configurations=r.context.configurations.filter(d=>used.has(d.i));
    const names=configurations.map(d=>d.name);
    selected.sourceFigurePanelOrder=r.panels.map(p=>p.kind);
    selected.sourceFigureScope=r.settings.scope;
    selected.exportSettings={...r.settings,scope:panels[0].kind};
    selected.configurationOrder=names;
    selected.selectedPoint=selected.selectedPoint.filter(d=>names.includes(d.configuration));
    selected.modelParameters=selected.modelParameters.filter(d=>!/^([AB]) · /.test(d.name) || names.includes(d.name[0]));
    selected.configuration={...selected.configuration,configs:configurations.map(d=>({...d.config,K:d.config.q.length,effective_b:K.background(d.config)})),
      emitter_nm:configurations[0].pos,emitters_nm:configurations.map(d=>d.pos)};
  }
  return selected;
}
function renderCaptured(panels,r,individual=false) {
  if (r.settings.preset === "presentation") return window.GeometryFigure.compose(panels,r.settings,r.appearance,null,"");
  const selection=selectedFigureMetadata(panels,r,individual);
  const embedded={...selection,model:selection.configuration,panels:selection.panelOrder,appearance:selection.display,simulation:r.context.simulation};
  return window.GeometryFigure.compose(panels,r.settings,r.appearance,embedded,captionFor(panels,r.context,r.settings));
}
function captureFigure() {
  const kinds=chosenPanels(),settings=exportSettings();
  if (!(settings.printWidth_mm>=80 && settings.printWidth_mm<=400)) throw Error("Print width must be between 80 and 400 mm.");
  const panels=capturedPanels(kinds,settings),context=captureContext(kinds);
  const params=parameterRows(context);
  const r={panels,context,params,settings,meta:exportMetadata(),state:makeSnapshot(),
    appearance:{ink:exportInk(),background:exportBackground(),family:style.fontFamily,fontCSS:figureFontCSS,fontLicense:embeddedFontNotice,
      measure:((family)=>(text,size,weight)=>measureFigureText(text,size,weight,family))(style.fontFamily)}};
  r.meta.figureModel="Conditional multinomial at fixed total detected count in two dimensions, with known optics, gains and background.";
  r.meta.configurationOrder=context.configurations.map(d=>d.name);
  if (context.simulation) {
    const sim=context.simulation;
    Object.assign(r.meta.configuration,{estimator:sim.estimator,seed:sim.seed,trials:sim.trials,
      configs:[{...sim.config,K:sim.config.q.length,effective_b:sim.effective_b}],emitter_nm:[...sim.truth]});
    r.meta.simulation={...r.meta.simulation,truth_nm:[...sim.truth],countsPerTrial:sim.N,
      converged:sim.trials-sim.rates.failed,statistics:sim.stats,intervals:sim.intervals};
    r.meta.sampling="Fits use independent conditional multinomial draws from the true emitter. Failed fits are excluded from reported moments.";
  }
  r.meta.modelParameters=params.map(([name,value,unit])=>({name,value,unit}));
  r.caption=captionFor(panels,context,settings);
  r.parameters=params.map(([name,value,unit])=>name+" = "+value+(unit==="-" ? "" : " "+unit)).join("\n");
  r.metadata=selectedFigureMetadata(panels,r);
  r.svg=renderCaptured(panels,r);
  return r;
}
function exportPixelSize(svg,settings) {
  const box=svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const width=Math.round(settings.printWidth_mm/25.4*settings.dpi);
  return {width,height:Math.max(1,Math.round(width*box[3]/box[2])),height_mm:settings.printWidth_mm*box[3]/box[2]};
}

async function pngWithPrintDensity(blob, dpi) {
  const density = new Uint8Array(21);
  const view = new DataView(density.buffer);
  const pixelsPerMeter = Math.round(dpi / 0.0254);
  view.setUint32(0, 9);
  density.set([112, 72, 89, 115], 4); // pHYs
  view.setUint32(8, pixelsPerMeter);
  view.setUint32(12, pixelsPerMeter);
  density[16] = 1; // Metres
  let crc = 0xffffffff;
  for (const byte of density.subarray(4, 17)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  view.setUint32(17, (crc ^ 0xffffffff) >>> 0);

  // Only header chunks can carry pHYs. Keep the compressed image bytes in the original blob.
  const parts = [];
  let keepFrom = 0;
  for (let offset = 8; offset + 12 <= blob.size;) {
    const header = await blob.slice(offset, offset + 8).arrayBuffer();
    const length = new DataView(header).getUint32(0);
    const type = String.fromCharCode(...new Uint8Array(header, 4, 4));
    const next = offset + 12 + length;
    if (next > blob.size) break;
    if (type === "IDAT") {
      parts.push(blob.slice(keepFrom, offset), density, blob.slice(offset));
      return new Blob(parts, {type: "image/png"});
    }
    if (type === "pHYs") {
      parts.push(blob.slice(keepFrom, offset));
      keepFrom = next;
    }
    offset = next;
  }
  throw Error("The PNG encoder returned an incomplete file.");
}
function exportMetadata() {
  const r = simulationResult;
  return {
    panelOrder: chosenPanels(), configuration: metadata(), exportSettings: exportSettings(),
    display: {...style, monteCarlo: copyMCAppearance(), theme, colorBlind, gradientColors:[...COLORS], colorRangeMax: ranges(), ellipseMagnification: mag,
      actualGridSpacing_nm: gridSpacing(), simulationGrid: isPressed("simulationGrid"),
      simulationBackdrop: isPressed("simulationBackdrop"), showTCP: isPressed("simulationTCP"),
      simulationViewport: chosenPanels().includes("simulation") ? simulationViewport(r) : null, simulationLayers: {...simulationLayers}},
    seriesKeys: {profile: "A solid, B dashed; vertical lines mark selected y", probeColors: [...COLORS],
      difference: "B minus A (nm) or log2(B/A), gray undefined", simulation: simulationColors()},
    selectedPoint: configs.map((c,i) => ({configuration: "AB"[i], position_nm: [...position(i)], ...K.evaluate(...position(i),c)})),
    simulation: chosenPanels().includes("simulation") && r ? {trials:r.trials,seed:r.seed,rng:r.rng,settings:r.settings,rates:r.rates} : null,
    contourConvention: "Radius-1 semiaxes are principal covariance standard deviations. Magnification affects only drawing.",
    sampling: `Final analytical heatmaps use a ${FINAL_GRID} × ${FINAL_GRID} endpoint-inclusive grid. Invalid ordinary inverses are masked.`,
  };
}
function feedback(message, error = false) {
  $("exportFeedback").textContent = message;
  $("exportFeedback").dataset.error = String(error);
}
const recordButtons = ["copyCaption","downloadCaption","copyParameters","downloadParameters","copyMetadata","downloadMetadata"];
function refreshExport() {
  if ($("exportTab").getAttribute("aria-selected") !== "true") return;
  const sim = chosenPanels().includes("simulation");
  const ready = sim ? !!simulationResult : fields && !pending && fields.resolution===FINAL_GRID;
  const oldURL=exportPreviewURL;
  function clearPreview() {
    currentArtwork=""; currentFigureRecord=null; exportPreviewURL=null;
    $("exportPreview").hidden=true; $("exportPreview").removeAttribute("src");
    $("exportDimensions").textContent="";
    for (const id of ["exportCaption","exportParameters","exportMetadata"]) $(id).value="";
    $("exportParameterRows").replaceChildren();
    for (const id of ["download","downloadPNG","saveData","downloadPanels",...recordButtons]) $(id).disabled=true;
  }
  try {
    if (!ready) {
      clearPreview();
      $("exportStatus").textContent=sim ? "Run the finite-N simulation to export its results." : `Preparing the final ${FINAL_GRID} × ${FINAL_GRID} grid…`;
      return;
    }
    const r=captureFigure(), size=exportPixelSize(r.svg,r.settings);
    exportPreviewURL=URL.createObjectURL(new Blob([r.svg],{type:"image/svg+xml"}));
    currentFigureRecord=r; currentArtwork=r.svg;
    $("exportPreview").src=exportPreviewURL; $("exportPreview").hidden=false;
    $("exportPreview").parentElement.classList.toggle("geometry-alpha",r.settings.transparent);
    const layout = r.settings.preset === "presentation" ? "Widescreen 16:9" : r.panels.length === 1 ? "Single panel" :
      {paired:"Paired rows",row:"One row",column:"One column"}[r.settings.arrangement];
    $("exportDimensions").textContent=`${layout} · ${r.settings.printWidth_mm} × ${Number(size.height_mm.toFixed(2))} mm · ${size.width} × ${size.height} px · ${r.settings.dpi} dpi`;
    $("exportCaption").value=r.caption; $("exportParameters").value=r.parameters; $("exportMetadata").value=figureJSON(r.metadata);
    $("exportParameterRows").innerHTML=r.params.map(([key,value,unit])=>`<tr><th scope="row">${escape(key)}</th><td>${escape(value)}</td><td>${escape(unit)}</td></tr>`).join("");
    $("exportStatus").textContent="";
    for (const id of ["download","downloadPNG",...recordButtons]) $(id).disabled=false;
    $("saveData").disabled=savingSourceData; $("downloadPanels").disabled=savingPanelFiles;
  } catch(error) {
    clearPreview();
    $("exportStatus").textContent=error.message;
  } finally {
    if (oldURL) URL.revokeObjectURL(oldURL);
  }
}
$("exportScope").onchange=()=>{feedback("");configureExport();};
function syncPresentationControls() {
  const slide = $("exportPreset").value === "presentation";
  const arrangement = $("exportArrangement");
  const slideOption = arrangement.querySelector('option[value="slide"]');
  slideOption.hidden = slideOption.disabled = !slide;
  for (const id of ["exportArrangement","exportHeader","exportHeaderText","exportTight"]) $(id).disabled = slide;
}
$("exportPreset").onchange=()=>{
  const slide = $("exportPreset").value === "presentation";
  syncPresentationControls();
  $("exportWidth").value = slide ? 320 : 180;
  $("exportArrangement").value = slide ? "slide" : "paired";
  $("exportTight").checked = slide;
  if (slide) $("exportHeader").checked = false;
  refreshExport();
};
for (const id of ["exportDPI","exportWidth","exportTitles","exportMarks","exportArrangement","exportHeader","exportTight","exportTransparent","exportLetterText","exportHeaderText"]) {
  $(id).oninput=()=>{feedback("");refreshExport();};
}
$("individualFormat").onchange=()=>{refreshExport();};
$("refreshExport").onclick=()=>{configureExport();feedback(currentArtwork ? "Preview and figure records refreshed." : "");};
for (const [kind, filename, mime] of [["Caption","MINFLUX_figure_caption.txt","text/plain"],["Parameters","MINFLUX_model_parameters.txt","text/plain"],["Metadata","MINFLUX_figure_metadata.json","application/json"]]) {
  const field=$("export"+kind);
  $("download"+kind).onclick=()=>{if(currentFigureRecord) save(new Blob([field.value+"\n"],{type:mime}),filename);};
  $("copy"+kind).onclick=async()=>{
    if (!currentFigureRecord) return;
    try {
      if (!navigator.clipboard?.writeText) throw Error();
      await navigator.clipboard.writeText(field.value);
      feedback(kind+" copied.");
    } catch {
      field.focus(); field.select();
      feedback(document.execCommand("copy") ? kind+" copied." : "The text is selected. Use your copy shortcut.");
    }
  };
}
function filenamePrefix(panel,r) {
  const safe=r.settings.letters ? panel.letter.replace(/[^\p{L}\p{N}]/gu,"") : "";
  return safe || "panel_"+String(panel.index+1).padStart(2,"0");
}
async function savePanelFiles() {
  const r=currentFigureRecord, format=$("individualFormat").value;
  if (!r || savingPanelFiles) return;
  savingPanelFiles=true; $("downloadPanels").disabled=true;
  try {
    const zip=new JSZip(), entries=[];
    for (const [i,p] of r.panels.entries()) {
      feedback(`Preparing panel ${i+1} of ${r.panels.length}…`);
      const base=filenamePrefix(p,r)+"_"+p.kind, svg=renderCaptured([p],r,true);
      const files=[];
      if (format!=="png") {zip.file(base+".svg",svg); files.push(base+".svg");}
      if (format!=="svg") {zip.file(base+".png",await (await rasterizeFigure(svg,r.settings)).arrayBuffer()); files.push(base+".png");}
      entries.push({key:p.kind,title:p.title,letter:r.settings.letters ? p.letter : null,files,caption:captionFor([p],r.context,r.settings)});
    }
    zip.file("figure_caption.txt",r.caption+"\n");
    zip.file("model_parameters.txt",r.parameters+"\n");
    zip.file("figure_metadata.json",figureJSON({...r.metadata,individualFiles:entries})+"\n");
    zip.file("snapshot.json",figureJSON(r.state)+"\n");
    const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:5}});
    save(blob,"MINFLUX_TCP_panels_"+r.settings.scope+".zip");
    feedback(`Saved ${r.panels.length} individual panel${r.panels.length===1 ? "" : "s"}.`);
  } catch(error) {feedback("Panel archive could not be saved. "+error.message,true);}
  finally {savingPanelFiles=false;$("downloadPanels").disabled=!currentFigureRecord;}
}
$("downloadPanels").onclick=savePanelFiles;

/* Display the same kernel calculation in the workspace and the standalone Science view. */
document.getElementById("runScienceExample").onclick = () => {
  const config = Editor.defaults(100);
  const at100 = MINFLUX.evaluate(9, -8, config);
  const at400 = MINFLUX.evaluate(9, -8, {...config, N:400});
  document.getElementById("scienceExampleResult").textContent = JSON.stringify({
    configuration: config, p: at100.p, J: at100.J, F_nm_minus2: at100.F, covariance_nm2: at100.cov,
    sigma_nm: at100.mean_sigma, isotropy: at100.isotropy,
    photon_scaling_ratio: at400.mean_sigma / at100.mean_sigma, expected_ratio: 0.5,
  }, null, 2);
};


/* Settings are authoritative; fields and completed simulations are regenerated.
   Validate the entire input before cancelling jobs or changing any control. */
const snapshotFormat = "minflux-crb-geometry-explorer";
const previousSnapshotFormat = "minflux-multinomial-explorer";
const snapshotRevision = "conditional-multinomial-crb/2.7";
const workspaceTabs = ["exploreTab", "comparisonTab", "monteCarloTab"];
const solver = {gridSize: 31, tolerance_nm: 0.001, maxIterations: 600, starts: 8, rng: "Mulberry32", bootstrapResamples: 200};
const snapshotsDisclosures = () => Array.from(document.querySelectorAll?.("#explorerPane details[id]") || []);
function makeSnapshot() {
  return {
    format: snapshotFormat, schemaVersion: 2, applicationVersion: productVersion, modelRevision: snapshotRevision,
    units: {q: "nm, Cartesian [x,y]", L: "nm, nominal TCP diameter", w: "nm, optical size parameter",
      b: "background per exposure, fraction of unit peak", N: "total detected photons including background",
      sbr: "nominal signal/background at the origin", weights: "relative gains in exposure order"},
    model: {configurations: E.clone(configs), emitters_nm: [[...emitter], [...emitterB]],
      configurationOrder: ["A", "B"], linkEmitter, linkAcquisition,
      emitterConvention: "When linked both configurations use A. The second stored position is B's independent coordinate.",
      lastPredefinedTCP: [...lastPredefinedTCP]},
    workspace: {tab: workspaceTab, active, advanced, selectedProbe, difference,
      fieldView: $("fieldView").value, interaction: $("interaction").value, snap: isPressed("snap"),
      gradients: $("gradients").checked, disclosures: Object.fromEntries(snapshotsDisclosures().map(el=>[el.id,el.open]))},
    appearance: {style: {...style}, monteCarlo: copyMCAppearance(), previousColors: previousColors && {...previousColors}, theme, colorBlind, metric, colorMode,
      referenceSpacing_nm: spacing, ellipseMagnification: mag},
    simulation: {trials: +$("trials").value, seed: +$("seed").value, domain_nm: +$("domain").value,
      completed: !!simulationResult && simulationKey === currentSimulationKey(), solver: {...solver},
      showTCP: isPressed("simulationTCP"), layers: {...simulationLayers}, grid: isPressed("simulationGrid"), backdrop: isPressed("simulationBackdrop")},
    figure: exportSettings(),
  };
}
function invalid(path) { throw new Error("Invalid snapshot field: "+path+"."); }
function requireNumber(value,path,min=-Infinity,max=Infinity,integer=false) {
  if (!Number.isFinite(value) || value<min || value>max || (integer && !Number.isInteger(value))) invalid(path);
  return value;
}
function requireBoolean(value,path) { if (typeof value !== "boolean") invalid(path); return value; }
function requireChoice(value,allowed,path) { if (!allowed.includes(value)) invalid(path); return value; }
function controlChoice(id,value) {
  return requireChoice(value,Array.from($(id).options,o=>o.value),id);
}
function numericControl(id,value,integer=false) {
  const el=$(id);
  return requireNumber(value,id,el.min===""?-Infinity:+el.min,el.max===""?Infinity:+el.max,integer);
}
function pair(value,path) {
  if (!Array.isArray(value) || value.length!==2) invalid(path);
  return value.map(v=>requireNumber(v,path));
}
function colorValue(value,key) {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) invalid(key);
  return value;
}
function validateSnapshot(s) {
  if (s?.format !== snapshotFormat && s?.format !== previousSnapshotFormat)
    throw Error("Choose a MINFLUX TCP Geometry Explorer snapshot JSON file.");
  if (s.figure?.preset === "manuscript") s.figure.preset = "publication";
  if (![1,2].includes(s.schemaVersion) || s.modelRevision !== snapshotRevision)
    throw Error("This snapshot needs a different version of the explorer.");
  const {model:m, workspace:v, appearance:a, simulation:r, figure:f}=s;
  if (!m || !v || !a?.style || !r?.solver || !r.layers || !f) invalid("settings");
  if (JSON.stringify(m.configurationOrder)!=='["A","B"]') invalid("configurationOrder");
  if (![m.configurations,m.emitters_nm,m.lastPredefinedTCP].every(x=>Array.isArray(x)&&x.length===2)) invalid("A/B configurations");
  const parsed=m.configurations.map((c,i)=>{
    if (!c || !Array.isArray(c.q) || c.q.length<E.MIN_SPOTS || c.q.length>E.MAX_SPOTS ||
        !Array.isArray(c.weights) || c.weights.length!==c.q.length) invalid("exposure geometry");
    const config={L:numericControl("L",c.L),N:numericControl("N",c.N,true),w:numericControl("w",c.w),
      b:numericControl("bg",c.b*100)/100,bgMode:controlChoice("bgMode",c.bgMode),sbr:numericControl("sbr",c.sbr),
      beam:controlChoice("beam",c.beam),preset:controlChoice("preset",c.preset),
      q:c.q.map(q=>pair(q,"spot coordinates")),weights:c.weights.map(g=>requireNumber(g,"gain",0.05,4))};
    requireNumber(c.b,"background",0); config.b=c.b; // preserve the exact binary64 value
    if (!Number.isFinite(K.background(config))) invalid("effective background");
    K.evaluate(...pair(m.emitters_nm[i],"emitter coordinates"),config);
    if (controlChoice("preset",m.lastPredefinedTCP[i])==="custom") invalid("lastPredefinedTCP");
    return config;
  });
  m.configurations=parsed;
  for (const k of ["linkEmitter","linkAcquisition"]) requireBoolean(m[k],k);
  requireChoice(v.tab,workspaceTabs,"workspace.tab");
  requireChoice(v.active,v.tab==="comparisonTab"?[0,1]:[0],"active configuration");
  requireNumber(v.selectedProbe,"selected spot",0,parsed[v.active].q.length-1,true);
  for (const k of ["advanced","snap","gradients"]) requireBoolean(v[k],k);
  for (const k of ["difference","fieldView","interaction"]) controlChoice(k,v[k]);
  if (!v.disclosures || typeof v.disclosures!=="object" || Array.isArray(v.disclosures)) invalid("disclosures");
  for (const value of Object.values(v.disclosures)) requireBoolean(value,"disclosure");
  requireChoice(a.theme,["light","dark"],"theme"); requireBoolean(a.colorBlind,"colorBlind");
  for (const k of ["metric","colorMode"]) controlChoice(k,a[k]);
  controlChoice("spacing",String(requireNumber(a.referenceSpacing_nm,"referenceSpacing_nm")));
  numericControl("mag",a.ellipseMagnification);
  const safeStyle={};
  for (const [k,defaultValue] of Object.entries(defaultStyle)) {
    const value=a.style[k];
    if (typeof defaultValue==="number") numericControl(k,value);
    else if (typeof defaultValue==="boolean") requireBoolean(value,k);
    else if (defaultValue.startsWith("#")) colorValue(value,k);
    else if (k === "figureStyle") requireChoice(value,["native","matplotlib"],k);
    else controlChoice(k,value);
    safeStyle[k]=value;
  }
  a.style=safeStyle;
  // Fall back to the analytical marker and backdrop widths when MC styles are absent.
  if (a.monteCarlo === undefined) a.monteCarlo = defaultMCAppearance(safeStyle);
  else {
    const saved = a.monteCarlo;
    if (!saved || typeof saved !== "object" || !saved.colors || typeof saved.colors !== "object" || Array.isArray(saved.colors)) invalid("appearance.monteCarlo");
    const restored = defaultMCAppearance();
    for (const [key,id] of Object.entries(mcDimensionInputs)) restored[key] = numericControl(id,saved[key]);
    for (const input of mcColorInputs) {
      const role = input.dataset.mcColor;
      if (Object.hasOwn(saved.colors,role)) restored.colors[role] = colorValue(saved.colors[role],role);
    }
    a.monteCarlo = restored;
  }
  if (a.colorBlind) {
    const base=a.previousColors;
    if (!base) invalid("previousColors");
    a.previousColors={cmap:controlChoice("cmap",base.cmap),colorA:colorValue(base.colorA,"colorA"),
      colorB:colorValue(base.colorB,"colorB"),emitterColor:colorValue(base.emitterColor,"emitterColor")};
  } else a.previousColors=null;
  numericControl("trials",r.trials,true); numericControl("seed",r.seed,true); numericControl("domain",r.domain_nm);
  if (s.schemaVersion === 1 && !Object.hasOwn(r,"showTCP")) r.showTCP = false;
  for (const k of ["grid","backdrop","completed","showTCP"]) requireBoolean(r[k],k);
  for (const k of Object.keys(solver)) if (r.solver[k]!==solver[k]) invalid("solver."+k);
  for (const k of Object.keys(simulationLayers)) requireBoolean(r.layers[k],k);
  if (r.completed && m.emitters_nm[m.linkEmitter?0:v.active].some(z=>Math.abs(z)>r.domain_nm)) invalid("emitter outside MLE domain");
  // Preserve the saved arrangement and print dimensions of figure-only inputs.
  if (f.preset === "teaching") f.preset = "publication";
  if (Object.hasOwn(f,"equations")) {
    requireBoolean(f.equations,"equations");
    delete f.equations;
  }
  controlChoice("exportScope",f.scope); controlChoice("exportPreset",f.preset);
  if (f.preset === "presentation") {
    requireChoice(f.arrangement,["slide"],"export arrangement");
    f.tight = true;
    f.header = false;
  } else requireChoice(f.arrangement,["paired","row","column"],"export arrangement");
  controlChoice("exportDPI",String(f.dpi)); numericControl("exportWidth",f.printWidth_mm);
  for (const k of ["letters","titles"]) requireBoolean(f[k],k);
  for (const k of ["header","tight","transparent"]) {
    if (!Object.hasOwn(f,k)) f[k]=false;
    requireBoolean(f[k],k);
  }
  for (const [k,limit] of [["panelLetters",5],["headerText",100]]) {
    if (!Object.hasOwn(f,k)) f[k]="";
    if (typeof f[k]!=="string" || f[k].length>limit) invalid(k);
  }
  if (!Object.hasOwn(f,"individualFormat")) f.individualFormat="both";
  requireChoice(f.individualFormat,["both","svg","png"],"individualFormat");
  return s;
}
// Figure-only files can omit the second configuration.
function importFigureSettings(raw) {
  const m=raw?.model;
  if (m?.version !== "2.6" || !m.configs?.length || m.configs.length>2 || !Array.isArray(raw.panels))
    return null;
  const figures=Object.keys(exportSets).find(k=>JSON.stringify(exportSets[k])===JSON.stringify(raw.panels));
  const scope=figures || (raw.panels.length===1 ? raw.panels[0] : null);
  if (!scope) throw Error("Unsupported panel selection in this data file.");
  const d=raw.display || {}, sim=raw.simulation, cb=d.colorBlind===true, dark=(d.theme || m.theme)==="dark";
  const style={...defaultStyle};
  for (const key of Object.keys(style)) style[key]=d[key] ?? m.appearance?.[key] ?? style[key];
  const defaults=[E.defaults(),E.defaults(400)];
  const configurations=defaults.map((c,i)=>m.configs[i] || c);
  const emitters=m.emitters_nm || [m.emitter_nm,m.emitter_nm];
  const snap={
    format:snapshotFormat,schemaVersion:1,modelRevision:snapshotRevision,applicationVersion:m.version,
    model:{configurationOrder:["A","B"],configurations,emitters_nm:emitters,linkEmitter:m.linkEmitter ?? true,
      linkAcquisition:m.linkAcquisition ?? false,lastPredefinedTCP:configurations.map(c=>c.preset==="custom"?"triangle+center":c.preset)},
    workspace:{tab:scope==="simulation"?"monteCarloTab":m.comparison?"comparisonTab":"exploreTab",active:0,advanced:false,
      selectedProbe:0,difference:m.difference || "off",fieldView:m.view_window || "context",interaction:"auto",snap:false,gradients:true,disclosures:{}},
    appearance:{style,monteCarlo:d.monteCarlo,previousColors:cb?{cmap:defaultStyle.cmap,colorA:defaultStyle.colorA,colorB:defaultStyle.colorB,emitterColor:dark?"#ff9c59":defaultStyle.emitterColor}:null,
      theme:dark?"dark":"light",colorBlind:cb,metric:m.metric,colorMode:m.colorMode,
      referenceSpacing_nm:m.requested_spacing_nm ?? 18,ellipseMagnification:m.ellipse_magnification ?? 1},
    simulation:{solver:{...solver},trials:sim?.trials ?? 200,seed:sim?.seed ?? 20170110,domain_nm:sim?.settings?.domain ?? 90,
      completed:!!sim,grid:d.simulationGrid ?? false,backdrop:d.simulationBackdrop ?? false,
      layers:{estimates:true,ambiguous:true,truth:true,mean:true,empirical:true,theory:true}},
    figure:{scope,preset:"publication",arrangement:"paired",dpi:300,printWidth_mm:180,titles:true,letters:true},
  };
  return snap;
}
function restoreSnapshot(s) {
  const {model:m,workspace:v,appearance:a,simulation:r,figure:f}=s;
  simulationFailure = ""; fieldFailure = "";
  clearTimeout(settleTimer);
  if (frame) cancelAnimationFrame(frame);
  frame=0; pendingSpatial=false; requestId++; requestKey=""; fields=null; pending=false;
  simulationRevision++; simulationWorker?.terminate(); simulationWorker=null; simulationResult=null; simulationProgress=null; simulationKey="";
  $("simulationJSON").disabled=true; $("cancelSimulation").disabled=true; clearSimulationMetrics();
  $("simulationStatus").textContent="Set the trials and seed, then select Run simulation.";
  for (const id of Object.keys(layerButtons)) $(id).disabled=false;
  configs=m.configurations; history=E.history(configs); [emitter,emitterB]=m.emitters_nm;
  lastPredefinedTCP.splice(0,2,...m.lastPredefinedTCP);
  linkEmitter=m.linkEmitter; linkAcquisition=m.linkAcquisition;
  active=v.active; selectedProbe=v.selectedProbe; advanced=v.advanced; difference=v.difference;
  style=a.style; mcAppearance=a.monteCarlo; theme=a.theme; colorBlind=a.colorBlind; previousColors=a.previousColors;
  metric=a.metric; colorMode=a.colorMode; spacing=a.referenceSpacing_nm; mag=a.ellipseMagnification;
  const values={difference,metric,colorMode,spacing,mag,fieldView:v.fieldView,interaction:v.interaction,
    trials:r.trials,seed:r.seed,domain:r.domain_nm,exportScope:f.scope,exportPreset:f.preset,
    exportArrangement:f.arrangement,exportWidth:f.printWidth_mm,exportDPI:f.dpi,
    exportLetterText:f.panelLetters,exportHeaderText:f.headerText,individualFormat:f.individualFormat};
  for (const [id,value] of Object.entries(values)) $(id).value=String(value);
  for (const [id,value] of Object.entries({snap:v.snap,linkEmitter,linkAcquisition,
    simulationTCP:r.showTCP,simulationGrid:r.grid,simulationBackdrop:r.backdrop})) setPressed(id,value);
  for (const [id,value] of Object.entries({gradients:v.gradients,exportTitles:f.titles,exportMarks:f.letters,
    exportHeader:f.header,exportTight:f.tight,exportTransparent:f.transparent})) $(id).checked=value;
  syncPresentationControls();
  for (const [id,k] of Object.entries(layerButtons)) {
    simulationLayers[k]=r.layers[k];
    setPressed(id,r.layers[k]);
  }
  $("magval").textContent=mag+"×";
  $("editorStatus").textContent="";
  if (!Object.hasOwn(v.disclosures,"simulationPlotLegend") && Object.hasOwn(v.disclosures,"simulationDisplayOptions")) {
    $("simulationPlotLegend").open=v.disclosures.simulationDisplayOptions;
  }
  for (const el of snapshotsDisclosures()) if (Object.hasOwn(v.disclosures,el.id)) el.open=v.disclosures[el.id];
  drag=null; overlayKeys.clear(); rangeKey=""; tableKey=""; profileKey=""; backdropKey="";
  syncTheme(); setTab(v.tab); setTab("exportTab",true);
  if (r.completed) runSimulation(false);
}
$("downloadJSON").onclick=()=>{
  try {
    const state=validateSnapshot(makeSnapshot());
    save(new Blob([JSON.stringify(state,null,2)+"\n"],{type:"application/json"}),"MINFLUX_snapshot_v2.json");
    feedback("Snapshot saved.");
  } catch(error) { feedback(error.message,true); }
};
$("loadSnapshot").onclick=()=>$("snapshotFile").click();
let importAttempt=0;
$("snapshotFile").onchange=async()=>{
  const input=$("snapshotFile"), file=input.files?.[0], attempt=++importAttempt;
  input.value="";
  if (!file) return;
  try {
    const raw=JSON.parse(await file.text());
    if (attempt!==importAttempt) return;
    const figureSettings=importFigureSettings(raw);
    const s=validateSnapshot(figureSettings || raw);
    restoreSnapshot(s);
    feedback(figureSettings ? "Figure settings loaded. Defaults fill any missing values." : s.simulation.completed ? "Snapshot loaded. Seed and run settings restored." : "Snapshot loaded.");
  } catch(error) { feedback(error instanceof SyntaxError ? "The selected file is not valid JSON." : error.message,true); }
};

/* Publication source data. Tables use the numerical results used to draw the
   selected panels, retaining full precision and an explicit validity column. */
const statColumns = {sigma:"mean_crb_nm",iso:"isotropy",condition:"log10_fisher_condition",normalized:"normalized_crb"};
const statusNames = ["regular","rank_deficient_or_ill_conditioned","nonregular_probability_zero","undefined_intensity_or_underflow","stationary_optics"];
function csvText(header, rows) {
  const field = v => {
    if (v == null || (typeof v === "number" && !Number.isFinite(v))) return "";
    const text=String(v);
    return /[",\r\n]/.test(text) ? '"'+text.replaceAll('"','""')+'"' : text;
  };
  return [header,...rows].map(row=>row.map(field).join(",")).join("\r\n")+"\r\n";
}
function gridXY(f,j) {
  return [-f.extent + (j % f.n)*(2*f.extent)/(f.n-1), f.extent - Math.floor(j/f.n)*(2*f.extent)/(f.n-1)];
}
function panelTable(kind) {
  const i=kind.endsWith("B")?1:0, cfg=configs[i], pos=position(i);
  const rows=[];
  if (kind.startsWith("heat")) {
    const f=fields.output[i], limit=ranges()[i] ?? ranges()[0];
    for (let j=0;j<f.n*f.n;j++) {
      const cell=cellAt(f,j), value=fieldValue(cell,cfg);
      rows.push([...gridXY(f,j),value,statusNames[cell[3]],Number.isFinite(value) && value>limit]);
    }
    return {name:kind+"_"+statColumns[metric],header:["x_nm","y_nm",statColumns[metric],"crb_status","above_color_limit"],rows,
      note:`Endpoint-inclusive ${f.n} × ${f.n} grid. The displayed statistic is ${Diagnostics.metrics[metric].title} (${Diagnostics.metrics[metric].units}). Color limits are 0 to ${limit}. Values above the limit retain their numerical value. Gray grid cells have an empty value and an explicit crb_status.`};
  }
  if (kind.startsWith("cov")) {
    function ellipseRow(layer,x,y) {
      const a=K.evaluate(x,y,cfg), c=a.valid?a.cov:null;
      rows.push([layer,x,y,a.valid,a.reason,c?.[0][0],c?.[0][1],c?.[1][1],
        a.valid?a.sigma_major:null,a.valid?a.sigma_minor:null,
        a.valid && a.isotropy<1-1e-8 ? (a.angle*180/Math.PI+180)%180 : null,
        a.valid?a.sigma_major*mag:null,a.valid?a.sigma_minor*mag:null]);
    }
    if (style.lattice) {
      const step=gridSpacing(), edge=Math.floor(.9*EXTENT/step)*step;
      for(let x=-edge;x<=edge;x+=step) for(let y=-edge;y<=edge;y+=step) ellipseRow("lattice",x,y);
    }
    ellipseRow("emitter",...pos);
    return {name:kind+"_covariance",header:["layer","x_nm","y_nm","valid","status","cov_xx_nm2","cov_xy_nm2","cov_yy_nm2",
      "sigma_major_nm","sigma_minor_nm","major_angle_deg","drawn_major_nm","drawn_minor_nm"],rows,
      note:`Each row describes a lattice point or the selected emitter. The symmetric covariance has cov_yx = cov_xy. Physical 1σ semiaxes are in sigma_major_nm and sigma_minor_nm. The drawn semiaxes include magnification ×${mag}. Angles run counterclockwise from +x modulo 180°. Orientation is empty for an isotropic or unavailable bound.`};
  }
  if(kind==="profile") {
    (comparison?configs:[configs[0]]).forEach((c,k)=>{
      const p=Diagnostics.profile(c,position(k)[0],metric,EXTENT);
      p.values.forEach((value,j)=>rows.push(["AB"[k],p.x,p.y[j],value,Number.isFinite(value),position(k)[1]]));
    });
    return {name:"y_profile",header:["configuration","fixed_x_nm","y_nm",statColumns[metric],"valid","selected_y_nm"],rows,
      note:"181 equally spaced y samples per configuration, in increasing y. The selected x fixes the slice. selected_y_nm locates its vertical reference line. An empty metric breaks the curve."};
  }
  if(kind.startsWith("grad")) {
    const a=K.evaluate(...pos,cfg);
    cfg.q.forEach((q,j)=>rows.push([j,...q,cfg.weights[j],...pos,a.p?.[j],a.J?.[j]?.[0],a.J?.[j]?.[1],a.rank,
      !!a.J && !a.numerical_stationary && Math.hypot(...a.J[j])>0]));
    return {name:kind+"_probability_gradients",header:["exposure","spot_x_nm","spot_y_nm","signal_gain","emitter_x_nm","emitter_y_nm","p","dp_dx_per_nm","dp_dy_per_nm","jacobian_rank","arrow_drawn"],rows,
      note:"One row per numbered exposure. The Cartesian components of ∇p are in nm⁻¹. arrow_drawn records whether the vector has a resolved nonzero direction."};
  }
  if(kind==="delta" || kind==="ratio") {
    const [a,b]=fields.output, data=comparisonValues(kind);
    for(let j=0;j<a.n*a.n;j++) {
      const ca=cellAt(a,j),cb=cellAt(b,j),sa=ca[0]/Math.sqrt(configs[0].N),sb=cb[0]/Math.sqrt(configs[1].N);
      rows.push([...gridXY(a,j),sa,sb,statusNames[ca[3]],statusNames[cb[3]],...(kind==="ratio"?[sb/sa,data.values[j]]:[data.values[j]])]);
    }
    return {name:kind==="ratio"?"mean_crb_ratio_B_over_A":"mean_crb_difference_B_minus_A",
      header:["x_nm","y_nm","mean_crb_A_nm","mean_crb_B_nm","status_A","status_B",...(kind==="ratio"?["ratio_B_over_A","log2_ratio_B_over_A"]:["B_minus_A_nm"])],rows,
      note:"Configurations are compared at identical coordinates. Positive differences or ratios above one mean the uncertainty is larger for B. The plotted ratio colors use log₂(B/A). A masked source leaves the comparison empty."};
  }
  if(kind!=="simulation") throw Error("Unknown export panel.");
  const r=simulationResult, view=simulationViewport(r);
  const headers=["row_type","trial","x_nm","y_nm","converged","boundary","ambiguous","negative_log_likelihood","shown",
    "cov_xx_nm2","cov_xy_nm2","cov_yy_nm2","drawn_major_nm","drawn_minor_nm","angle_rad",...r.config.q.map((_,k)=>"count_"+k),"tcp_exposure"];
  r.records.forEach((record,j)=>{
    const p=record.position || [null,null], visible=record.converged && simulationContains(view,p) &&
      (record.ambiguous?simulationLayers.ambiguous:simulationLayers.estimates);
    rows.push(["trial",j+1,...p,record.converged,record.boundary,record.ambiguous,record.nll,visible,
      null,null,null,null,null,null,...record.counts]);
  });
  function annotation(name,center,visible,cov=null) {
    rows.push([name,null,...center,null,null,null,null,visible,cov?.[0][0],cov?.[0][1],cov?.[1][1]]);
  }
  annotation("true_emitter",r.truth,simulationLayers.truth);
  if(r.theory.valid) annotation("theoretical_covariance",r.truth,simulationLayers.theory,r.theory.cov);
  if(r.stats) {
    annotation("empirical_mean",r.stats.mean,simulationLayers.mean);
    annotation("empirical_covariance",r.stats.mean,simulationLayers.empirical,r.stats.cov);
  }
  if(isPressed("simulationBackdrop"))
    for(const p of simulationBackdropGeometry(r.config,view))
      rows.push(["analytical_backdrop",null,p.x,p.y,null,null,null,null,p.valid,null,null,null,p.major,p.minor,p.valid?p.angle:null]);
  if (view.mode === "tcp") r.config.q.forEach(([x,y],i) => {
    const row = Array(headers.length).fill(null);
    row[0]="tcp_minimum"; row[2]=x; row[3]=y; row[8]=simulationContains(view,[x,y]); row[headers.length-1]=i;
    rows.push(row);
  });
  rows.forEach(row=>{while(row.length<headers.length)row.push(null);});
  return {name:"finite_N_localization",header:headers,rows,
    note:`Trial numbers start at 1. Counts are in exposure order (0 through K−1) and sum to N=${r.N} for each trial. Failed, ambiguous, cropped and hidden estimates are retained. 'shown' identifies a visible trial or enabled annotation layer. Summary rows give the true position, empirical mean and covariance layers. The empirical covariance uses denominator T, the number of converged fits. Backdrop semiaxes include display magnification, with angle in radians from +x. The search domain is ±${r.settings.domain} nm; the display covers x from ${view.x_nm.join(" to ")} nm and y from ${view.y_nm.join(" to ")} nm. TCP overlay rows, when enabled, identify numbered minima by tcp_exposure. Seed ${r.seed} (${r.rng}).`};
}
async function saveSourceData() {
  if (savingSourceData || !currentArtwork) return;
  savingSourceData=true; $("saveData").disabled=true; feedback("Compressing source data…");
  try {
    const r=currentFigureRecord, state=validateSnapshot(r.state), zip=new JSZip();
    const panels=r.panels.map(p=>p.kind);
    const notes=[];
    panels.forEach((kind,i)=>{
      const table=panelTable(kind), filename=filenamePrefix(r.panels[i],r)+"_"+table.name+".csv";
      zip.file(filename,csvText(table.header,table.rows));
      notes.push(filename+"\n"+table.note);
    });
    const selected=r.metadata;
    zip.file("model_parameters.txt",r.parameters+"\n");
    zip.file("snapshot.json",JSON.stringify(state,null,2)+"\n");
    zip.file("figure_metadata.json",JSON.stringify(selected,(k,v)=>v===Infinity?"Infinity":v,2)+"\n");
    zip.file("README.txt",[
      `MINFLUX TCP Geometry Explorer v${productVersion} - figure source data`,r.caption,
      "Files follow figure order. Filename prefixes follow displayed letters or panel order when letters are hidden. Configuration A or B in the rest of a filename identifies the experimental configuration. CSV files use UTF-8, a comma delimiter, a decimal point and unrounded numerical samples. Empty numeric cells mean unavailable or inapplicable. Coordinates are Cartesian in nm, with +y upwards. Grids are ordered by descending y, then increasing x.",
      ...notes,
      "Geometry and overlays\nIn snapshot.json, model.configurations lists A then B. The ordered q array contains the [x,y] coordinates of the numbered minima and weights contains the corresponding signal gains. The dashed TCP circle is centered at the origin with diameter L. The emitter and any selected covariance overlay use the position and covariance in figure_metadata.json → selectedPoint. Multiply physical covariance semiaxes by the recorded ellipse magnification to obtain the drawn axes.",
      "Model and validity\nThe total photon budget N is fixed across exposures and includes background. Mean CRB is sqrt(trace(F⁻¹)/2) in nm. Isotropy is the minor/major standard-deviation ratio. The normalized CRB is mean CRB × sqrt(N)/L. Invalid regular inverses remain masked, including nonregular zero-probability points, deficient Fisher rank, stationary optics and numerical underflow. Zero is a physical value; empty cells must not be replaced by zero.",
      "Reproduction\nIn this release, select Export → Load from JSON and open snapshot.json. The snapshot stores both configurations, link rules, emitters, scientific and display parameters, figure settings and Monte Carlo settings. Completed simulations are rerun from the recorded seed. figure_metadata.json contains the values used for this figure's display and diagnostics."
    ].join("\n\n")+"\n");
    const blob=await zip.generateAsync({type:"blob",compression:"DEFLATE",compressionOptions:{level:6}});
    save(blob,"MINFLUX_source_data_"+state.figure.scope+".zip");
    feedback(`Saved source data for ${panels.length} panel${panels.length===1?"":"s"}.`);
  } catch(error) { feedback(error.message,true); }
  finally { savingSourceData=false; $("saveData").disabled=!currentArtwork; }
}
$("saveData").onclick=saveSourceData;

  $("download").onclick = () => downloadFigure("svg");
  $("downloadPNG").onclick = () => downloadFigure("png");
  function vectorImage(svg) {
    const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
    return new Promise((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
      image.onerror=()=>{URL.revokeObjectURL(url);reject(Error("The vector image could not be decoded."));};
      image.src=url;
    });
  }
  function svgViewport(svg,width,height,viewBox) {
    const end=svg.indexOf(">")+1;
    let header=svg.slice(0,end).replace(/\bwidth="[^"]*"/,`width="${width}"`).replace(/\bheight="[^"]*"/,`height="${height}"`);
    if (viewBox) header=header.replace(/\bviewBox="[^"]*"/,`viewBox="${viewBox.join(" ")}" preserveAspectRatio="none"`);
    return header+svg.slice(end);
  }
  async function stripPNG(svg,size) {
    // A high-resolution column can exceed a browser's canvas dimension or area limit.
    // Render successive vector viewports and feed PNG scanlines to one zlib stream.
    const box=svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
    const stripHeight=Math.max(1,Math.min(256,Math.floor(1500000/size.width)));
    const canvas=document.createElement("canvas");
    canvas.width=size.width; canvas.height=stripHeight;
    const context=canvas.getContext("2d",{willReadFrequently:true});
    if (!context) throw Error("The browser could not allocate a PNG strip.");
    const crcTable=new Uint32Array(256);
    for (let i=0;i<256;i++) {
      let crc=i;
      for (let bit=0;bit<8;bit++) crc=(crc>>>1)^((crc&1) ? 0xedb88320 : 0);
      crcTable[i]=crc>>>0;
    }
    function chunk(name,data) {
      const bytes=new Uint8Array(data.length+12), view=new DataView(bytes.buffer);
      view.setUint32(0,data.length);
      for (let i=0;i<4;i++) bytes[4+i]=name.charCodeAt(i);
      bytes.set(data,8);
      let crc=0xffffffff;
      for (const byte of bytes.subarray(4,8+data.length)) crc=crcTable[(crc^byte)&255]^(crc>>>8);
      view.setUint32(8+data.length,(crc^0xffffffff)>>>0);
      return bytes;
    }
    const header=new Uint8Array(13), dimensions=new DataView(header.buffer);
    dimensions.setUint32(0,size.width); dimensions.setUint32(4,size.height);
    header[8]=8; header[9]=6; // Eight-bit RGBA, standard compression and row filters.
    const parts=[Uint8Array.of(137,80,78,71,13,10,26,10),chunk("IHDR",header)];
    const deflater=new CompressionStream("deflate"), writer=deflater.writable.getWriter(), reader=deflater.readable.getReader();
    const collect=(async()=>{
      while (true) {const next=await reader.read();if (next.done) break;parts.push(chunk("IDAT",next.value));}
    })();
    try {
      for (let y=0;y<size.height;y+=stripHeight) {
        const rows=Math.min(stripHeight,size.height-y);
        const frame=[box[0],box[1]+box[3]*y/size.height,box[2],box[3]*rows/size.height];
        const image=await vectorImage(svgViewport(svg,size.width,rows,frame));
        context.clearRect(0,0,size.width,rows);
        context.drawImage(image,0,0,size.width,rows);
        const pixels=context.getImageData(0,0,size.width,rows).data, stride=size.width*4;
        const scanlines=new Uint8Array((stride+1)*rows);
        for (let row=0;row<rows;row++) scanlines.set(pixels.subarray(row*stride,(row+1)*stride),row*(stride+1)+1);
        await writer.write(scanlines);
      }
      await writer.close(); await collect;
      parts.push(chunk("IEND",new Uint8Array()));
      return new Blob(parts,{type:"image/png"});
    } catch(error) {
      await writer.abort(error).catch(()=>{});
      await collect.catch(()=>{});
      throw error;
    } finally {canvas.width=0;canvas.height=0;reader.releaseLock();writer.releaseLock();}
  }
  async function rasterizeFigure(svg,settings) {
    const size=exportPixelSize(svg,settings);
    if ((size.width*size.height>50000000 || Math.max(size.width,size.height)>24000) && typeof CompressionStream==="function") {
      return pngWithPrintDensity(await stripPNG(svg,size),settings.dpi);
    }
    // Decode at print dimensions to keep axes and annotations sharp.
    const image=await vectorImage(svgViewport(svg,size.width,size.height));
    const canvas=document.createElement("canvas");
    canvas.width=size.width;canvas.height=size.height;
    try {
      const ctx=canvas.getContext("2d");
      if (!ctx) throw Error("This image exceeds the browser's canvas limit.");
      ctx.drawImage(image,0,0,size.width,size.height);
      const blob=await new Promise(done=>canvas.toBlob(done,"image/png"));
      if (!blob) throw Error("PNG encoding exceeded this browser's image limit.");
      return await pngWithPrintDensity(blob,settings.dpi);
    } finally {canvas.width=0;canvas.height=0;}
  }
  async function downloadFigure(format) {
    const r=currentFigureRecord;
    if (!r) return refreshExport();
    const name=r.settings.scope==="simulation" ? "MINFLUX_Monte_Carlo" : "MINFLUX_TCP_figure";
    try {save(format==="svg" ? new Blob([r.svg],{type:"image/svg+xml"}) : await rasterizeFigure(r.svg,r.settings),name+"."+format);}
    catch(error) {feedback(error.message,true);}
  }

  // Ignore results from a simulation superseded by a model or run-setting change.
  let simulationWorker = null,
    simulationRevision = 0,
    simulationProgress = null,
    simulationResult = null,
    simulationKey = "";
  const simulationLayers = {
    estimates: true,
    ambiguous: true,
    truth: true,
    mean: true,
    empirical: true,
    theory: true,
  };
  const layerButtons = {
    simEstimates: "estimates",
    simAmbiguous: "ambiguous",
    simTruth: "truth",
    simMean: "mean",
    simEmpirical: "empirical",
    simTheory: "theory",
  };
  for (const button of $("simulationLegend").querySelectorAll("button")) {
    button.onclick = () => {
      const on = !isPressed(button.id);
      setPressed(button.id, on);
      const layer = layerButtons[button.id];
      if (layer) simulationLayers[layer] = on;
      if (simulationResult) drawSimulation(simulationResult, false);
      else if (monteCarlo) drawSimulationPreview();
      if ($("exportTab").getAttribute("aria-selected") === "true") refreshExport();
    };
  }
  const simulationSource = [installTCPModel, installTCPField, installTCPEstimator]
    .map(initialize => '(' + initialize.toString() + ')();').join('\n');
  function currentSimulationKey() {
    return JSON.stringify([
      active,
      configs[active],
      position(active),
      $("trials").value,
      $("seed").value,
      $("domain").value,
    ]);
  }
  function clearSimulationMetrics() {
    $("simulationMetrics").textContent = "";
    $("simulationMatrices").textContent = "";
    $("simulationMatrixDetails").hidden = true;
    $("simulationDiagnostics").textContent = "";
  }
  function invalidateSimulation() {
    if (simulationFailure && currentSimulationKey() !== simulationFailureKey) simulationFailure = "";
    if (!simulationKey || currentSimulationKey() === simulationKey) return;
    simulationRevision++;
    simulationWorker?.terminate();
    simulationWorker = null;
    simulationResult = null;
    simulationProgress = null;
    simulationKey = "";
    $("simulationStatus").textContent =
      "Settings changed. Run again for the current model and emitter.";
    $("simulationJSON").disabled = true;
    clearSimulationMetrics();
    $("simulationPlot").getContext("2d").clearRect(0, 0, 600, 600);
    $("cancelSimulation").disabled = true;
  }
  function simulationMode() {
    $("analyticalViews").hidden = false;
    $("simulationPanel").hidden = !monteCarlo;
    $("simulationDetails").hidden = !monteCarlo;
    $("simulationControls").hidden = !monteCarlo;
    $("diagnosticsPanel").hidden = false;
    $("covCardA").hidden = monteCarlo;
    if (monteCarlo) {
      if (simulationResult) drawSimulation(simulationResult, false);
      else drawSimulationPreview();
    }
  }
  $("analysisMode").onchange = () =>
    setTab(
      $("analysisMode").value === "simulation" ? "monteCarloTab" : "basicTab",
    );
  for (const id of ["trials", "seed", "domain"]) {
    $(id).oninput = $(id).onchange = () => {
      invalidateSimulation();
      updateWarnings();
      if (monteCarlo && !simulationResult) drawSimulationPreview();
    };
  }
  $("cancelSimulation").onclick = () => {
    simulationRevision++;
    simulationWorker?.terminate();
    simulationWorker = null;
    simulationResult = null;
    simulationProgress = null;
    simulationKey = "";
    $("simulationStatus").textContent =
      "Simulation cancelled; no partial sample is presented as final.";
    $("cancelSimulation").disabled = true;
    simulationFailure = ""; updateWarnings(); drawSimulationPreview();
  };
  /* Spatial framing is a display operation. Points and the MLE search domain are
   always stored in absolute sample coordinates, independently of these axes. */
function simulationViewport(result = simulationResult) {
  const config = result?.config || configs[active];
  const truth = result?.truth || position(active);
  const withTCP = isPressed("simulationTCP");
  const center = withTCP ? [0, 0] : [...truth];
  let farthest = 0;
  function include(point) {
    farthest = Math.max(farthest, Math.abs(point[0] - center[0]), Math.abs(point[1] - center[1]));
  }
  include(truth);
  if (withTCP) config.q.forEach(include);
  let fitted = 0;
  for (const record of result?.records || []) {
    if (!record.converged) continue;
    include(record.position);
    fitted++;
  }
  if (!withTCP && (!fitted || farthest === 0)) {
    const bound = result?.theory || K.evaluate(...truth, config);
    const fallback = bound.valid ? 3 * Math.sqrt(Math.max(bound.cov[0][0], bound.cov[1][1])) : config.L / 8;
    farthest = Math.max(farthest, Math.min(EXTENT, fallback));
  }
  const half = Math.max(withTCP ? EXTENT : 0.05, 1.15 * farthest);
  return {mode: withTCP ? "tcp" : "emitter", center_nm: center, halfWidth_nm: half,
    x_nm: [center[0] - half, center[0] + half], y_nm: [center[1] - half, center[1] + half]};
}
function simulationTicks(bounds) {
  const rough = (bounds[1] - bounds[0]) / 4;
  if (!(rough > 0) || !Number.isFinite(rough)) return [];
  const decade = 10 ** Math.floor(Math.log10(rough));
  const step = decade * [1, 2, 2.5, 5, 10].find(factor => factor * decade >= rough * (1 - 1e-12));
  const values = [];
  for (let k = Math.ceil(bounds[0] / step - 1e-10); k <= Math.floor(bounds[1] / step + 1e-10); k++)
    values.push(Number((k * step).toPrecision(12)));
  return values;
}
function simulationProjection(view) {
  const scale = PLOT / (2 * view.halfWidth_nm);
  const sharedTicks = view.mode === "tcp" && view.halfWidth_nm === EXTENT ? ticks() : null;
  return {sx: x => PAD + (x - view.x_nm[0]) * scale, sy: y => PAD + (view.y_nm[1] - y) * scale,
    xTicks: sharedTicks || simulationTicks(view.x_nm), yTicks: sharedTicks || simulationTicks(view.y_nm)};
}
function simulationContains(view, point) {
  return point[0] >= view.x_nm[0] && point[0] <= view.x_nm[1] && point[1] >= view.y_nm[0] && point[1] <= view.y_nm[1];
}
function simulationTCPMarks(config, view, sx, sy, panelWidth = 600) {
  if (view.mode !== "tcp") return "";
  // Open rings keep an estimate or the emitter visible at a coincident minimum.
  const size = style.markerSize * Math.max(1, Math.min(1.75, 530 / panelWidth));
  const radius = 7 * size;
  const rim = theme === "dark" ? "#102333" : "#ffffff";
  const circleR = (config.L / 2) * PLOT / (2 * view.halfWidth_nm);
  let marks = `<circle cx="${sx(0)}" cy="${sy(0)}" r="${circleR}" fill="none" stroke="${ink()}" stroke-opacity=".60" stroke-dasharray="4 4"/>`;
  config.q.forEach(([x,y],i) => {
    const px = sx(x), py = sy(y), color = COLORS[i % COLORS.length];
    const tx = px + 13 * size, ty = py - 13 * size;
    marks += `<g data-tcp-index="${i}"><circle cx="${px}" cy="${py}" r="${radius}" fill="none" stroke="${rim}" stroke-width="4"/><circle cx="${px}" cy="${py}" r="${radius}" fill="none" stroke="${color}" stroke-width="2.2"/><circle cx="${tx}" cy="${ty}" r="${9.2*size}" fill="${color}" stroke="${rim}" stroke-width="1"/><text data-marker-number="true" x="${tx}" y="${ty+4.2*size}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${12.5*size}" font-weight="700" fill="${markerInk(color)}">${i}</text></g>`;
  });
  return `<g data-tcp-geometry="true" pointer-events="none">${marks}</g>`;
}

  let backdropKey = "",
    backdropGeometry = [];
  function simulationBackdropGeometry(c, view) {
    const extent = view.halfWidth_nm;
    const key = JSON.stringify([fieldKey(c), c.N, view.center_nm, extent, spacing, mag]);
    if (key === backdropKey) return backdropGeometry;
    const step = spacing * (extent < 90 ? extent / 90 : Math.ceil(extent / 90));
    const [cx, cy] = view.center_nm;
    const radius = 0.9 * extent;
    const sample = Fields.prepare(c),
      z = new Float64Array(7),
      out = [];
    for (let i = Math.ceil((cx-radius)/step); i <= Math.floor((cx+radius)/step); i++)
      for (let j = Math.ceil((cy-radius)/step); j <= Math.floor((cy+radius)/step); j++) {
        const x = i * step, y = j * step;
        sample.sample(x, y, z);
        out.push({
          x,
          y,
          valid: z[3] === 0,
          major: (z[4] / Math.sqrt(c.N)) * mag,
          minor: (z[5] / Math.sqrt(c.N)) * mag,
          angle: z[6],
        });
      }
    backdropKey = key;
    backdropGeometry = out;
    return out;
  }
  function drawSimulationBase(c, view) {
    const canvas = $("simulationPlot");
    const ctx = spatialContext(canvas, rasterEdge(canvas, Boolean(rasterSettleTimer)));
    const d = view.halfWidth_nm;
    const {sx, sy, xTicks, yTicks} = simulationProjection(view);
    ctx.clearRect(0, 0, 600, 600);
    ctx.fillStyle = panelBackground();
    ctx.fillRect(50, 50, 510, 510);
    if (isPressed("simulationGrid"))
      drawCoordinateGrid(ctx, sx, sy, xTicks, false, yTicks);
    if (isPressed("simulationBackdrop")) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(50, 50, 510, 510);
      ctx.clip();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = simulationColors().backdrop;
      ctx.lineWidth = mcAppearance.backdropWidth;
      for (const p of simulationBackdropGeometry(c, view))
        if (p.valid) {
          ctx.beginPath();
          ctx.ellipse(
            sx(p.x),
            sy(p.y),
            (p.major * 510) / (2 * d),
            (p.minor * 510) / (2 * d),
            -p.angle,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
        }
      ctx.restore();
    }
    const svg = $("simulationAxes"), width = svg.clientWidth || 600;
    svg.innerHTML = spatialAxes(sx, sy, xTicks, yTicks, String, width) + simulationTCPMarks(c, view, sx, sy, width);
    return {sx, sy};
  }
  function drawSimulationPreview() {
    // A new run can supply these layers even if the preceding run could not.
    for (const id of ["simTheory", "simEmpirical", "simMean"]) $(id).disabled = false;
    const view = simulationViewport(null);
    const {sx, sy} = drawSimulationBase(configs[active], view);
    const [x, y] = position(active);
    const colors = simulationColors();
    const radius = 9 * style.markerSize;
    if (simulationLayers.truth) $("simulationAxes").innerHTML += `<path d="M${sx(x)-radius} ${sy(y)}h${2*radius} M${sx(x)} ${sy(y)-radius}v${2*radius}" stroke="${colors.truth}" stroke-width="2.5"/>`;
    $("simulationViewNote").textContent = "";
  }
  function drawSimulation(result, updateMetrics = true) {
    const ctx = $("simulationPlot").getContext("2d");
    const view = simulationViewport(result), d = view.halfWidth_nm;
    const {sx, sy} = drawSimulationBase(result.config, view);
    const colors = simulationColors();
    ctx.save();
    ctx.beginPath();
    ctx.rect(50, 50, 510, 510);
    ctx.clip();
    result.records
      .filter(
        (r) =>
          r.converged &&
          (r.ambiguous
            ? simulationLayers.ambiguous
            : simulationLayers.estimates),
      )
      .forEach((r) => {
        ctx.fillStyle = r.ambiguous ? colors.ambiguous + "d1" : colors.estimates;
        const x=sx(r.position[0]), y=sy(r.position[1]), radius=3*mcAppearance.markerSize;
        ctx.beginPath();
        if (r.ambiguous) {
          ctx.moveTo(x,y-radius*1.5);ctx.lineTo(x+radius*1.5,y);ctx.lineTo(x,y+radius*1.5);ctx.lineTo(x-radius*1.5,y);ctx.closePath();
        } else ctx.arc(x,y,radius,0,2*Math.PI);
        ctx.fill();
        if (!r.ambiguous) {
          ctx.strokeStyle = colors.estimateOutline;
          ctx.lineWidth = radius / 3;
          ctx.stroke();
        }
      });
    const contour = (center, cov, color, dash) => {
      const ev = K.eigen(cov[0][0], cov[0][1], cov[1][1]);
      const angle = 0.5 * Math.atan2(2 * cov[0][1], cov[0][0] - cov[1][1]);
      ctx.save();
      ctx.translate(sx(center[0]), sy(center[1]));
      ctx.rotate(-angle);
      ctx.setLineDash(dash);
      ctx.strokeStyle = color;
      ctx.lineWidth = mcAppearance.lineWidth;
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        (Math.sqrt(ev[1]) * 510) / (2 * d),
        (Math.sqrt(ev[0]) * 510) / (2 * d),
        0,
        0,
        2 * Math.PI,
      );
      ctx.stroke();
      ctx.restore();
    };
    if (result.theory.valid && simulationLayers.theory)
      contour(result.truth, result.theory.cov, colors.theory, [5, 3]);
    if (result.stats) {
      if (simulationLayers.empirical)
        contour(result.stats.mean, result.stats.cov, colors.empirical, []);
      if (simulationLayers.mean) {
        const size=7*mcAppearance.markerSize;
        ctx.fillStyle=colors.mean; ctx.strokeStyle=panelBackground(); ctx.lineWidth=1;
        ctx.fillRect(sx(result.stats.mean[0])-size/2,sy(result.stats.mean[1])-size/2,size,size);
        ctx.strokeRect(sx(result.stats.mean[0])-size/2,sy(result.stats.mean[1])-size/2,size,size);
      }
    }
    const [x, y] = result.truth;
    if (simulationLayers.truth) {
      ctx.strokeStyle = colors.truth;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(sx(x) - 9 * style.markerSize, sy(y));
      ctx.lineTo(sx(x) + 9 * style.markerSize, sy(y));
      ctx.moveTo(sx(x), sy(y) - 9 * style.markerSize);
      ctx.lineTo(sx(x), sy(y) + 9 * style.markerSize);
      ctx.stroke();
    }
    ctx.restore();
    const cropped = result.records.filter(
      (r) => r.converged && !simulationContains(view,r.position),
    ).length;
    const theory = result.theory;
    const contourOutside = simulationLayers.theory && theory.valid && [0,1].some(i =>
      Math.abs(result.truth[i] - view.center_nm[i]) + Math.sqrt(theory.cov[i][i]) > d);
    $("simulationViewNote").textContent = cropped ? `${cropped} converged estimates fall outside the displayed window.` :
      contourOutside ? "The theoretical contour extends beyond this view." : "";
    $("simTheory").disabled = !result.theory.valid;
    $("simEmpirical").disabled = $("simMean").disabled = !result.stats;
    if (!updateMetrics) return;
    updateWarnings();
    const m = result.stats, r = result.rates;
    const ci = key => result.intervals?.[key]?.map(value => value.toFixed(3)).join("–") || "-";
    const field = (key, value) => `<span data-mf-result="tcp-${key}">${escape(value)}</span>`;
    const pair = (key, values) => values.map(v => field(key, num(v))).join(", ");
    const matrix = (key, values) => "[" + values.map((row, y) => "[" + row.map((v, x) =>
      field(key + (x === y ? "-diagonal" : "-cross"), v)).join(",") + "]").join(",") + "]";
    $("simulationMatrixDetails").hidden = !m;
    if (m) {
      const rows = [
        ["Bias magnitude (nm)", "biasNorm", "mc-bias-length"],
        ["Mean variance tr(C)/2 (nm²)", "meanVariance", "mc-mean-variance"],
        ["Mean squared error tr(MSE)/2 (nm²)", "meanMSE", "mc-mean-mse"],
        ["RMS error per coordinate (nm)", "rmsError", "mc-rms-error"]
      ].map(([label, key, tip]) => `<tr><td data-mf-result-name="tcp-${tip}|tcp-${tip}-interval">${label}</td><td data-mf-result="tcp-${tip}">${m[key].toFixed(3)}</td><td data-mf-result="tcp-${tip}-interval">${ci(key)}</td></tr>`).join("");
      $("simulationMetrics").innerHTML = `<table aria-label="Empirical localization results" aria-describedby="simulationCohort"><tr><th>Quantity</th><th>Estimate</th><th data-mf-result-name="tcp-mc-bootstrap">95% Monte Carlo interval</th></tr>${rows}</table>` +
        `<p class="small"><span data-mf-result-name="tcp-mc-mean-position">Mean</span> (${pair("mc-mean-position", m.mean)}) nm; <span data-mf-result-name="tcp-mc-bias-vector">bias</span> (${pair("mc-bias-vector", m.bias)}) nm; <span data-mf-result-name="tcp-mc-standard-error">mean standard errors</span> (${pair("mc-standard-error", m.meanSE)}) nm. <span data-mf-result-name="tcp-mean-crb">Theory σ̃</span>: ${field("mean-crb", result.theory.valid ? num(result.theory.mean_sigma) + " nm" : result.theory.reason)}.</p>`;
      $("simulationMatrices").innerHTML = `<span data-mf-result-name="tcp-mc-cov-diagonal|tcp-mc-cov-cross">C (denominator T)</span> = ${matrix("mc-cov", m.cov)}\n<span data-mf-result-name="tcp-mc-mse-diagonal|tcp-mc-mse-cross">MSE</span> = ${matrix("mc-mse", m.mse)}\n<span data-mf-result-name="tcp-mc-unbiased-cov-diagonal|tcp-mc-unbiased-cov-cross">Unbiased covariance estimate (T−1)</span> = ${matrix("mc-unbiased-cov", m.unbiasedCov)}`;
    } else {
      $("simulationMatrices").textContent = "";
      $("simulationMetrics").innerHTML = field("mc-too-few", "Too few converged estimates to compute covariance.");
    }
    const failuresInterval = (100 * r.failureCI[0]).toFixed(1) + "–" + (100 * r.failureCI[1]).toFixed(1) + "%";
    $("simulationDiagnostics").innerHTML =
      `<p id="simulationCohort" class="small">Empirical results from ${field("mc-converged", (r.total - r.failed) + "/" + result.trials)} <span data-mf-result-name="tcp-mc-converged">converged fits</span>; boundary and ambiguous fits retained.</p>` +
      `<p class="small"><span data-mf-result-name="tcp-mc-failures">Failures</span> ${field("mc-failures", r.failed + "/" + r.total)} (<span data-mf-result-name="tcp-mc-failure-interval">Wilson 95%</span> ${field("mc-failure-interval", failuresInterval)}); <span data-mf-result-name="tcp-mc-boundary">boundaries</span> ${field("mc-boundary", r.boundary + "/" + r.total)}; <span data-mf-result-name="tcp-mc-ambiguous">competing maxima</span> ${field("mc-ambiguous", r.ambiguous + "/" + r.total)}. <span data-mf-result-name="tcp-mc-bootstrap">Bootstrap</span>: ${field("mc-bootstrap", result.bootstrap || 0)} resamples.</p>`;
  }
  function simulationSVG() {
    if (!simulationResult) throw new Error("Run a simulation first.");
    const colors = simulationColors();
    const r = simulationResult,
      view = simulationViewport(r), d = view.halfWidth_nm;
    const {sx, sy, xTicks, yTicks} = simulationProjection(view);
    const { records, elapsed_ms, ...reproducible } = r;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="900" viewBox="0 0 800 900"><title>Finite-N Monte Carlo localization</title><metadata>${escape(JSON.stringify({ ...reproducible, viewport: view, layers: simulationLayers, appearance: style, theme }))}</metadata><rect width="800" height="900" fill="${theme === "dark" ? "#0f1b27" : "white"}"/><g fill="${ink()}" font-family="Arial,sans-serif" font-size="13"><text x="35" y="30" font-size="20">Finite-N Monte Carlo · numerical MLE</text><text x="35" y="52">N=${r.N}, ${r.trials} trials, seed=${r.seed}; true position (${r.truth.map((v) => v.toFixed(2))}) nm</text><g transform="translate(100 60)" font-size="${style.fontSize}"><defs><clipPath id="mc-clip"><rect x="50" y="50" width="510" height="510"/></clipPath></defs><rect x="50" y="50" width="510" height="510" fill="${panelBackground()}"/><g clip-path="url(#mc-clip)">`;
    if (isPressed("simulationBackdrop"))
      svg += `<g data-covariance-backdrop="true" opacity=".5">${simulationBackdropGeometry(
        r.config,
        view,
      )
        .filter((p) => p.valid)
        .map(
          (p) =>
            `<ellipse cx="${sx(p.x)}" cy="${sy(p.y)}" rx="${(p.major * 510) / (2 * d)}" ry="${(p.minor * 510) / (2 * d)}" transform="rotate(${(-p.angle * 180) / Math.PI} ${sx(p.x)} ${sy(p.y)})" fill="none" stroke="${colors.backdrop}" stroke-width="${mcAppearance.backdropWidth}"/>`,
        )
        .join("")}</g>`;
    if (isPressed("simulationGrid")) {
      for (const x of xTicks) svg += `<path d="M${sx(x)} 50V560" stroke="${coordinateGridColor()}" fill="none"/>`;
      for (const y of yTicks) svg += `<path d="M50 ${sy(y)}H560" stroke="${coordinateGridColor()}" fill="none"/>`;
    }
    records
      .filter(
        (p) =>
          p.converged &&
          (p.ambiguous
            ? simulationLayers.ambiguous
            : simulationLayers.estimates),
      )
      .forEach((p) => {
        const x=sx(p.position[0]),y=sy(p.position[1]),r=3*mcAppearance.markerSize;
        svg += p.ambiguous
          ? `<path d="M${x} ${y-r*1.5}L${x+r*1.5} ${y}L${x} ${y+r*1.5}L${x-r*1.5} ${y}Z" fill="${colors.ambiguous}" fill-opacity=".82"/>`
          : `<circle cx="${x}" cy="${y}" r="${r}" fill="${colors.estimates}" stroke="${colors.estimateOutline}" stroke-width="${r / 3}"/>`;
      });
    const contour = (center, cov, color, dash = "") => {
      const ev = K.eigen(cov[0][0], cov[0][1], cov[1][1]),
        angle = 0.5 * Math.atan2(2 * cov[0][1], cov[0][0] - cov[1][1]);
      return `<ellipse cx="0" cy="0" rx="${(Math.sqrt(ev[1]) * 510) / (2 * d)}" ry="${(Math.sqrt(ev[0]) * 510) / (2 * d)}" transform="translate(${sx(center[0])} ${sy(center[1])}) rotate(${(-angle * 180) / Math.PI})" fill="none" stroke="${color}" stroke-width="${mcAppearance.lineWidth}" stroke-dasharray="${dash}"/>`;
    };
    if (r.theory.valid && simulationLayers.theory)
      svg += contour(r.truth, r.theory.cov, colors.theory, "5 3");
    if (r.stats && simulationLayers.empirical)
      svg += contour(r.stats.mean, r.stats.cov, colors.empirical);
    if (r.stats && simulationLayers.mean) {
      const size=7*mcAppearance.markerSize;
      svg += `<rect x="${sx(r.stats.mean[0])-size/2}" y="${sy(r.stats.mean[1])-size/2}" width="${size}" height="${size}" fill="${colors.mean}" stroke="${panelBackground()}"/>`;
    }
    if (simulationLayers.truth) {
      const radius = 9 * style.markerSize;
      svg += `<path d="M${sx(r.truth[0]) - radius} ${sy(r.truth[1])} h${2 * radius} M${sx(r.truth[0])} ${sy(r.truth[1]) - radius} v${2 * radius}" stroke="${colors.truth}" stroke-width="2.5"/>`;
    }
    svg += simulationTCPMarks(r.config, view, sx, sy) + "</g>" + spatialAxes(sx, sy, xTicks, yTicks, v=>String(v)) + "</g>";
    const labels = [
      ["estimates", "Unflagged estimates", colors.estimates],
      ["ambiguous", "Competing maxima", colors.ambiguous],
      ["truth", "True emitter", colors.truth],
      ["mean", "Empirical mean", colors.mean],
      ["empirical", "Empirical covariance", colors.empirical],
      [
        "theory",
        r.theory.valid ? "Theoretical CRB" : "CRB unavailable",
        colors.theory,
      ],
    ];
    labels.forEach(([key, label, color], i) => {
      const x = 35 + (i % 3) * 250,
        y = 700 + Math.floor(i / 3) * 28;
      let symbol;
      if (key === "ambiguous") symbol = `<rect x="${x+7}" y="${y-7}" width="6" height="6" fill="${color}" transform="rotate(45 ${x+10} ${y-4})"/>`;
      else if (key === "mean") symbol = `<rect x="${x+6}" y="${y-8}" width="8" height="8" fill="${color}"/>`;
      else if (key === "estimates")
        symbol = `<circle cx="${x + 10}" cy="${y - 4}" r="3" fill="${color}" stroke="${colors.estimateOutline}" stroke-width="1"/>`;
      else if (key === "truth")
        symbol = `<path d="M${x + 3} ${y - 4} h14 M${x + 10} ${y - 11} v14" stroke="${color}" stroke-width="2"/>`;
      else
        symbol = `<ellipse cx="${x + 10}" cy="${y - 4}" rx="10" ry="6" fill="none" stroke="${color}" stroke-width="${mcAppearance.lineWidth}" ${key === "theory" ? 'stroke-dasharray="5 3"' : ""}/>`;
      svg +=
        symbol +
        `<text x="${x + 27}" y="${y}">${label}${simulationLayers[key] ? "" : " (hidden)"}</text>`;
    });
    svg += `<text x="35" y="754">Display x ${view.x_nm.map(tickText).join(" to ")}, y ${view.y_nm.map(tickText).join(" to ")} nm. Search ±${r.settings.domain} nm.</text><text x="35" y="780">Radius-1 ellipses. Dots are simulated estimates under the declared model.</text><text x="35" y="802">Covariance and bias are distinct; the ordinary CRB assumes local unbiasedness.</text><text x="35" y="824">${r.rates.failed}/${r.trials} failed fits; ${r.rates.boundary} boundary; ${r.rates.ambiguous} competing maxima.</text><text x="35" y="846">${r.stats ? `Bias norm ${r.stats.biasNorm.toFixed(3)} nm; mean MSE ${r.stats.meanMSE.toFixed(3)} nm².` : "Empirical covariance unavailable."}</text><text x="35" y="870">Known optics/background; fixed detected N. No experimental measurements.</text></g></svg>`;
    return svg;
  }
  async function runSimulation(openWorkspace = true) {
    if (openWorkspace && !monteCarlo) setTab("monteCarloTab");
    for (const id of ["trials", "seed", "domain"]) {
      const input = $(id);
      if (!input.value.trim() || !input.checkValidity()) {
        const range = `${input.min}–${input.max}`;
        simulationFailure = {
          trials: `Enter a whole number of trials in the range ${range}.`,
          seed: `Enter a whole-number seed in the range ${range}.`,
          domain: `Choose an MLE square half-width of ${range} nm in ${input.step} nm steps.`,
        }[id];
        simulationFailureKey = currentSimulationKey();
        $("simulationStatus").textContent = simulationFailure; updateWarnings();
        return;
      }
    }
    simulationWorker?.terminate();
    simulationWorker = null;
    simulationResult = null;
    const revision = ++simulationRevision,
      key = currentSimulationKey();
    simulationKey = key;
    const c = E.clone(configs[active]),
      truth = [...position(active)],
      options = {
        N: c.N,
        trials: +$("trials").value,
        seed: +$("seed").value,
        domain: +$("domain").value,
      };
    $("simulationJSON").disabled = true;
    clearSimulationMetrics();
    $("simulationPlot").getContext("2d").clearRect(0, 0, 600, 600);
    $("cancelSimulation").disabled = false;
    simulationProgress = {done: 0, total: options.trials};
    simulationFailure = ""; updateWarnings(); drawSimulationPreview();
    $("simulationStatus").textContent = "Preparing fixed-N Monte Carlo…";
    const acceptSimulation = (data) => {
      if (revision !== simulationRevision || key !== currentSimulationKey())
        return;
      if (data.progress) {
        // A worker fallback repeats the same seeded fits before it reaches new trials.
        simulationProgress.done = Math.max(simulationProgress.done, data.progress[0]);
        updateCalculationStatus();
        $("simulationStatus").textContent =
          `Monte Carlo ${simulationProgress.done}/${simulationProgress.total} · seed ${options.seed} · ${simulationWorker ? "worker" : "cooperative fallback"}`;
        return;
      }
      if (!data.result && !data.error) return;
      simulationProgress = null;
      $("cancelSimulation").disabled = true;
      if (data.error) {
        simulationFailureKey = key;
        simulationFailure = "Monte Carlo run failed. " + String(data.error).replace(/^Error:\s*/, "");
        $("simulationStatus").textContent = simulationFailure; updateWarnings();
        if (!openWorkspace) feedback("Snapshot loaded. " + simulationFailure, true);
        simulationWorker?.terminate(); simulationWorker = null;
        return;
      }
      simulationResult = data.result;
      $("simulationJSON").disabled = false;
      $("simulationStatus").textContent =
        `Completed ${data.result.trials} fixed-N trials in ${(data.result.elapsed_ms / 1000).toFixed(2)} s · N=${c.N}, seed=${options.seed}, configuration ${"AB"[active]}.`;
      drawSimulation(data.result);
      if ($("exportTab").getAttribute("aria-selected") === "true") refreshExport();
      if (!openWorkspace) feedback("Snapshot loaded. Seeded simulation reproduced.");
      simulationWorker?.terminate();
      simulationWorker = null;
    };
    const fallback = () =>
      Estimator.simulate(
        c,
        truth,
        options,
        () => revision === simulationRevision,
        (done, total) => acceptSimulation({ progress: [done, total] }),
      )
        .then((result) => acceptSimulation({ result }))
        .catch((error) => acceptSimulation({ error: String(error) }));
    try {
      const source =
        simulationSource +
        "\nonmessage=async e=>{try{const {c,truth,options}=e.data;const result=await Estimator.simulate(c,truth,options,()=>true,(a,b)=>postMessage({progress:[a,b]}));postMessage({result})}catch(error){postMessage({error:String(error)})}};";
      const url = URL.createObjectURL(
        new Blob([source], { type: "text/javascript" }),
      );
      try {
        simulationWorker = new Worker(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      const job = simulationWorker;
      job.onmessage = (event) => {
        if (simulationWorker === job) acceptSimulation(event.data);
      };
      job.onerror = () => {
        if (simulationWorker !== job || revision !== simulationRevision) return;
        job.terminate();
        simulationWorker = null;
        fallback();
      };
      job.postMessage({ c, truth, options });
    } catch (_) {
      simulationWorker?.terminate();
      simulationWorker = null;
      fallback();
    }
  }
  $("runSimulation").onclick = runSimulation;
  $("simulationJSON").onclick = () => {
    if (!simulationResult) {
      $("simulationStatus").textContent = "Run a simulation before exporting.";
      return;
    }
    save(
      new Blob([JSON.stringify(simulationResult, null, 2)], {
        type: "application/json",
      }),
      "MINFLUX_finite_N.json",
    );
  };

  try {
    const saved = JSON.parse(localStorage.getItem("minflux-crb-theme"));
    if (saved?.theme === "dark") { theme = "dark"; style.emitterColor = nativeEmitter(); }
    if (saved?.colorBlind === true) setColorBlind(true);
  } catch {}
  placeWarningCard();
  syncTheme();
  syncControls();
  if (typeof ResizeObserver !== "undefined") {
    const resizePlots = new ResizeObserver((entries) => {
      profileKey = "";
      if ($("explorerPane").hidden) return;
      render();
      if (monteCarlo && simulationResult && entries.some(entry => entry.target.id === "simulationAxes"))
        drawSimulation(simulationResult, false);
    });
    for (const id of ["profile","editA","editB","editC","editD","simulationAxes","differenceAxes","ratioAxes"])
      resizePlots.observe($(id));
  }
  function observeScreenDensity() {
    const query = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query?.addEventListener?.("change", () => {
      if (!$("explorerPane").hidden) {
        render();
        if (monteCarlo && simulationResult) drawSimulation(simulationResult, false);
      }
      observeScreenDensity();
    }, {once:true});
  }
  observeScreenDensity();
  document.fonts?.addEventListener?.("loadingdone", () => {
    canvasKeys.clear();
    profileKey = "";
    render();
    if (simulationResult) drawSimulation(simulationResult);
    if ($("exportTab").getAttribute("aria-selected") === "true")
      refreshExport();
  });
  if (typeof location !== "undefined") {
    const routes = {"#explore":"exploreTab", "#comparison":"comparisonTab", "#monte-carlo":"monteCarloTab", "#help":"helpTab", "#experiments":"experimentsTab", "#science":"scienceTab", "#export":"exportTab"};
    function openFragment() {
    if (location.hash === '#instructions') {
      try { history.replaceState(history.state, '', '#experiments'); }
      catch (_) { location.replace('#experiments'); return; }
    }
      if (routes[location.hash]) {
        setTab(routes[location.hash]);
        return;
      }
      const target = $(location.hash.slice(1));
      const pane = target?.closest(".reading-pane");
      if (!pane) return;
      if (pane.hidden) setTab(pane.getAttribute("aria-labelledby"));
      if (target.closest("[hidden]")) {
        const input = pane.querySelector('input[type="search"]');
        input.value = "";
        input.dispatchEvent(new Event("input"));
      }
      requestAnimationFrame(() => target.scrollIntoView({block: "start"}));
    }
    openFragment();
    window.addEventListener("hashchange", openFragment);
  }
  startFields();
  render();
})();
