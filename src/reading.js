/* Search each reading tab independently. Preserve all-word section filtering and
   highlight occurrences across inline elements without touching rendered math. */
(() => {
  "use strict";
  const blocks = "h2, h3, h4, p, li, pre, summary, details > code, .guide-callout > a, button, .katex-display";

  function highlight(block, pattern) {
    if (block.classList.contains("katex-display")) {
      const formula = block.querySelector(".katex-html");
      if (!formula || formula.textContent.search(pattern) < 0) return [];
      block.classList.add("formula-match");
      return [[block]];
    }

    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    const spans = [];
    let text = "";
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      spans.push({node, start: text.length});
      text += node.data;
    }
    const hits = Array.from(text.matchAll(pattern), m => ({
      start: m.index, end: m.index + m[0].length, marks: [],
    }));
    for (const {node, start} of spans) {
      const end = start + node.length;
      const parts = hits.filter(hit => hit.start < end && hit.end > start);
      if (!parts.length) continue;
      const fragment = document.createDocumentFragment();
      let last = 0;
      for (const hit of parts) {
        const from = Math.max(0, hit.start - start);
        const to = Math.min(node.length, hit.end - start);
        fragment.append(node.data.slice(last, from));
        const mark = document.createElement("mark");
        mark.textContent = node.data.slice(from, to);
        fragment.append(mark);
        hit.marks.push(mark);
        last = to;
      }
      fragment.append(node.data.slice(last));
      node.replaceWith(fragment);
    }
    return hits.map(hit => hit.marks);
  }

  function attach(pane) {
    const input = pane.querySelector('input[type="search"]');
    const article = pane.querySelector(".reading-article");
    const status = pane.querySelector('[role="status"]');
    const previous = pane.querySelector('[data-search="previous"]');
    const next = pane.querySelector('[data-search="next"]');
    const sections = [...article.querySelectorAll(".reading-section, .science-step, #embeddedGuide > section, .faq-item, #first-experiment, .guided-experiment")];
    let groups = [], current = -1, visibleSections = 0;

    function clearMarks() {
      const parents = new Set();
      for (const element of groups.flat()) {
        if (element.tagName === "MARK" && element.parentNode) {
          parents.add(element.parentNode);
          element.replaceWith(document.createTextNode(element.textContent));
        } else {
          element.classList.remove("formula-match", "current-match");
        }
      }
      parents.forEach(parent => parent.normalize());
      groups = [];
      current = -1;
    }

    function describe() {
      const n = groups.length;
      let message = "Type to search";
      if (input.value.trim()) {
        const count = (current < 0 ? "" : (current + 1) + " / ") + n;
        message = n ? count + (n === 1 ? " match" : " matches") + " · " +
          visibleSections + (visibleSections === 1 ? " section" : " sections") : "No matches";
      }
      status.textContent = message;
      previous.disabled = next.disabled = n === 0;
    }

    function apply() {
      clearMarks();
      const words = [...new Set(input.value.toLowerCase().trim().split(/\s+/).filter(Boolean))];
      const escape = word => word.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
      const terms = words.slice().sort((a, b) => b.length - a.length).map(escape);
      if (words.length > 1) terms.unshift(input.value.trim().split(/\s+/).map(escape).join("\\s+"));
      const pattern = terms.length ? new RegExp(terms.join("|"), "giu") : null;
      visibleSections = 0;
      for (const section of sections) {
        const text = section.textContent.toLowerCase();
        section.hidden = !words.every(word => text.includes(word));
        if (section.hidden) continue;
        visibleSections++;
        if (!pattern) continue;
        for (const block of section.querySelectorAll(blocks)) groups.push(...highlight(block, pattern));
      }
      article.hidden = !!pattern && !visibleSections;
      describe();
    }

    function jump(delta) {
      if (!groups.length) return;
      groups[current]?.forEach(el => el.classList.remove("current-match"));
      current = current < 0 && delta < 0 ? groups.length - 1 :
        (current + delta + groups.length) % groups.length;
      const active = groups[current];
      active.forEach(el => el.classList.add("current-match"));
      for (let parent = active[0].parentElement; parent; parent = parent.parentElement) {
        if (parent.tagName === "DETAILS") parent.open = true;
      }
      active[0].scrollIntoView({block: "center", inline: "nearest"});
      describe();
    }

    function clear() {
      input.value = "";
      apply();
    }
    input.addEventListener("input", apply);
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        jump(event.shiftKey ? -1 : 1);
      } else if (event.key === "Escape") {
        event.preventDefault();
        clear();
      }
    });
    previous.addEventListener("click", () => jump(-1));
    next.addEventListener("click", () => jump(1));
    pane.querySelector('[data-search="clear"]').addEventListener("click", () => {
      clear();
      input.focus();
    });
    article.addEventListener("click", event => {
      const anchor = event.target.closest('a[href^="#"]');
      if (anchor && document.getElementById(anchor.hash.slice(1))?.closest("[hidden]")) clear();
    });
  }
  for (const pane of document.querySelectorAll?.(".reading-pane") ?? []) {
    if (pane.querySelector(".reading-search")) attach(pane);
  }
})();
