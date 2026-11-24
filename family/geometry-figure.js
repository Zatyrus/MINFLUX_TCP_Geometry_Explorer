/* Compose CRB panels at their native scale so grid ticks and annotations remain vector text. */
(() => {
  const xml = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]);
  function wrap(text, maxWidth, measure) {
    const lines = [];
    let current = "";
    for (const word of text.trim().split(/\s+/)) {
      if (current && measure(current + word) > maxWidth) {
        lines.push(current.trimEnd());
        current = "";
      }
      for (const char of word) {
        if (current && measure(current + char) > maxWidth) {
          lines.push(current.trimEnd());
          current = "";
        }
        current += char;
      }
      current += " ";
    }
    if (current.trim()) lines.push(current.trimEnd());
    return lines;
  }
  function compose(panels, settings, appearance, metadata, caption) {
    const {ink, background, family, fontCSS, fontLicense, measure} = appearance;
    const slide = settings.preset === "presentation";
    const outer = slide ? 6 : settings.tight ? 10 : 30;
    const spacing = slide || settings.tight ? 12 : 36;
    const headingFont = 21, letterFont = 23, lineHeight = 25, headerFont = 26;
    const letterGutter = Math.max(40, ...panels.map(p => measure(p.letter, letterFont, 700) + 10));
    const left = Math.min(...panels.map(p => settings.letters
      ? Math.min(p.bounds.left, p.plotLeft - letterGutter) : p.bounds.left));
    const right = Math.max(...panels.map(p => p.bounds.right));
    const cellWidth = right - left;
    const headings = panels.map(p => settings.titles
      ? wrap(p.title, right - p.plotLeft, text => measure(text, headingFont, 700)) : []);

    function arrange(columns) {
      const width = 2 * outer + columns * cellWidth + (columns - 1) * spacing;
      const header = settings.header && !slide ? wrap(settings.headerText.trim() || "MINFLUX TCP Geometry Explorer",
        width - 2 * outer, text => measure(text, headerFont, 700)) : [];
      const rows = [];
      let y = outer + (header.length ? header.length * 32 + spacing : 0);
      for (let start = 0; start < panels.length; start += columns) {
        const row = panels.slice(start, start + columns);
        const top = Math.min(...row.map(p => p.bounds.top));
        const bottom = Math.max(...row.map(p => p.bounds.bottom));
        const lines = Math.max(settings.letters ? 1 : 0, ...headings.slice(start, start + row.length).map(h => h.length));
        const headHeight = lines ? lines * lineHeight + 8 : 0;
        rows.push({start, panels: row, y, top, headHeight});
        y += headHeight + bottom - top + spacing;
      }
      const height = y - spacing + outer;
      return {width, height, header, rows, slideWidth: Math.max(width, height * 16 / 9)};
    }

    let layout;
    if (slide) {
      // Maximize the common data scale inside a widescreen frame. A balanced final row stays centered.
      for (let columns = 1; columns <= panels.length; columns++) {
        const candidate = arrange(columns);
        if (!layout || candidate.slideWidth < layout.slideWidth) layout = candidate;
      }
    } else {
      const columns = settings.arrangement === "column" ? 1 :
        settings.arrangement === "row" ? panels.length : Math.min(2, panels.length);
      layout = arrange(columns);
    }
    const width = slide ? 16 * Math.ceil(layout.slideWidth / 16) : Math.ceil(layout.width);
    const height = slide ? width * 9 / 16 : Math.ceil(layout.height);
    const insetY = slide ? (height - layout.height) / 2 : 0;

    let graphics = "";
    for (const row of layout.rows) {
      const rowWidth = row.panels.length * cellWidth + (row.panels.length - 1) * spacing;
      const insetX = slide ? (width - rowWidth) / 2 : outer;
      row.panels.forEach((p, col) => {
        const x = insetX + col * (cellWidth + spacing);
        const titleX = p.plotLeft - left;
        graphics += `<g data-export-panel="${xml(p.kind)}" transform="translate(${x} ${row.y + insetY})">`;
        if (settings.letters) graphics += `<text data-panel-letter="" x="${titleX - letterGutter}" y="${letterFont}" font-size="${letterFont}" font-weight="700">${xml(p.letter)}</text>`;
        headings[row.start + col].forEach((line, i) => {
          graphics += `<text data-panel-heading="" x="${titleX}" y="${letterFont + i * lineHeight}" font-size="${headingFont}" font-weight="700">${xml(line)}</text>`;
        });
        graphics += `<g transform="translate(${-left} ${row.headHeight - row.top})">${p.body}</g></g>`;
      });
    }
    const ground = settings.transparent ? "" : `<rect width="${width}" height="${height}" fill="${xml(background)}"/>`;
    const header = layout.header.map((line, i) => `<text x="${outer}" y="${outer + headerFont + 32 * i}" font-weight="700" font-size="${headerFont}">${xml(line)}</text>`).join("");
    const surfaceCSS = settings.transparent ? ".export-plot-ground{fill:none}" : "";
    const title = !slide && settings.header ? settings.headerText || "MINFLUX TCP Geometry Explorer" :
      panels.length === 1 ? panels[0].title : "MINFLUX TCP Geometry Explorer";
    const desc = slide ? panels.map(p => p.title).join(". ") : caption;
    const record = slide ? "" : `<metadata>${xml(JSON.stringify(metadata, (_, v) => v === Infinity ? "Infinity" : v))}</metadata>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${settings.printWidth_mm}mm" height="${settings.printWidth_mm * height / width}mm" role="img" aria-labelledby="figure-title figure-description"><title id="figure-title">${xml(title)}</title><desc id="figure-description">${xml(desc)}</desc>${record}<metadata id="embedded-font-license">${xml(fontLicense)}</metadata><style>${fontCSS}${surfaceCSS}</style>${ground}<g fill="${xml(ink)}" font-family="${xml(family)}">${header}${graphics}</g></svg>`;
  }
  window.GeometryFigure = {compose};
})();
