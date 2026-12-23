// Runs in the page. 44px is the design target, 24px the WCAG 2.5.8
// spacing test. This is a geometry diagnostic, not a conformance verdict.
export function audit({ mobile, height }) {
  const root = document.documentElement;
  const width = root.clientWidth;
  const describe = (el, r) => ({
    tag: el.tagName.toLowerCase(),
    id: el.id,
    classes: el.getAttribute('class')?.slice(0, 140),
    label: (el.getAttribute('aria-label') || el.innerText || el.title || '').trim().slice(0, 65),
    x: Math.round(r.left),
    y: Math.round(r.top + scrollY),
    width: Math.round(r.width),
    height: Math.round(r.height),
  });
  const overflow = { scrollWidth: root.scrollWidth, clientWidth: width, offenders: [] };
  if (root.scrollWidth > width) {
    for (const el of document.body.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > width + 0.5 && !clipped(el, r)) overflow.offenders.push(describe(el, r));
    }
  }
  function clipped(el, r) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (getComputedStyle(p).overflowX !== 'visible') {
        const pr = p.getBoundingClientRect();
        if (r.right > pr.right + 0.5 || r.left < pr.left - 0.5) return true;
      }
    }
    return false;
  }
  // A header that hides a different column than its rows puts every number under the wrong name.
  const shown = (row) =>
    [...row.cells].filter((c) => getComputedStyle(c).display !== 'none').reduce((n, c) => n + (Number(c.getAttribute('colspan')) || 1), 0);
  const tableColumns = [...document.querySelectorAll('table')].flatMap((t) => {
    const head = t.tHead?.rows[0];
    const row = [...(t.tBodies[0]?.rows ?? [])].find((r) => getComputedStyle(r).display === 'table-row' && r.cells.length > 1);
    if (!head || !row || getComputedStyle(head).display !== 'table-row') return [];
    return shown(head) === shown(row) ? [] : [{ table: t.innerText.slice(0, 60), head: shown(head), row: shown(row) }];
  });
  // Lines of text drawn over each other inside one list row or card.
  const overlaps = [];
  for (const box of document.querySelectorAll('li, article, [class*="card"]')) {
    if (box.querySelector('li, article, svg text, canvas') || box.getBoundingClientRect().top > height || overlaps.length > 20) continue;
    const lines = [];
    const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent.trim() || !n.parentElement.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      if (n.parentElement.closest('.sr-only, [aria-hidden=true]')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      // Lines cut by a clamp or a clipped box still have rects; nobody sees them.
      const clips = [];
      for (let p = n.parentElement; p && p !== box.parentElement; p = p.parentElement)
        if (getComputedStyle(p).overflowY !== 'visible') clips.push(p.getBoundingClientRect());
      const seen = (r) => clips.every((c) => (r.top + r.bottom) / 2 < c.bottom && (r.top + r.bottom) / 2 > c.top && r.left < c.right);
      for (const r of range.getClientRects()) {
        if (!seen(r)) continue;
        // Text cut at the side by an ellipsis ends where its box ends.
        const right = Math.min(r.right, ...clips.map((c) => c.right));
        const left = Math.max(r.left, ...clips.map((c) => c.left));
        if (right - left > 2) lines.push({ n, r: { left, right, top: r.top, bottom: r.bottom, height: r.height } });
      }
    }
    // A coloured label drawn later than a line and reaching into it cuts the letters off.
    for (const el of box.querySelectorAll('*')) {
      // Fixed headings and first columns of a table are meant to lie over what scrolls under them.
      if (el.closest('table')) continue;
      const paint = getComputedStyle(el).backgroundColor;
      if (/^(transparent|rgba\(.*, 0\))$/.test(paint) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      // One box per line: a label that wraps does not cover the words before it.
      for (const c of el.getClientRects())
      for (const { n, r } of lines) {
        if (el.contains(n) || !(n.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        const x = Math.min(r.right, c.right) - Math.max(r.left, c.left);
        const y = Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top);
        if (x > 4 && y > 2)
          overlaps.push({ a: n.textContent.trim().slice(0, 30), b: 'label: ' + el.innerText?.trim().slice(0, 24), y: Math.round(r.top + scrollY) });
      }
    }
    for (let i = 0; i < lines.length; i++)
      for (let j = i + 1; j < lines.length; j++) {
        const [a, b] = [lines[i].r, lines[j].r];
        // Line boxes carry leading: only a deep overlap means the glyphs touch.
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (lines[i].n.parentElement.closest('table') || lines[j].n.parentElement.closest('table')) continue;
        if (lines[i].n !== lines[j].n && x > 4 && y > Math.min(a.height, b.height) * 0.35)
          overlaps.push({ a: lines[i].n.textContent.trim().slice(0, 30), b: lines[j].n.textContent.trim().slice(0, 30), y: Math.round(a.top + scrollY) });
      }
  }
  const targets = [];
  if (mobile) {
    for (const el of document.querySelectorAll(
      'a[href],button,input,textarea,select,summary,[role=button],[role=tab],[role=link],[tabindex]:not([tabindex="-1"])',
    )) {
      const r = el.getBoundingClientRect();
      if (
        !r.width ||
        !r.height ||
        r.bottom <= 0 ||
        r.top >= height ||
        r.left >= width ||
        r.right <= 0 ||
        el.matches(':disabled,[aria-disabled=true]') ||
        !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
        clipped(el, r)
      )
        continue;
      const inline =
        el.matches('a') &&
        getComputedStyle(el).display === 'inline' &&
        [...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      if (y < innerHeight && !el.contains(document.elementFromPoint(x, y))) continue;
      targets.push({ el, r, x, y, inline });
    }
  }
  const smallTargets = [];
  for (const a of targets) {
    const { r, x, y, el } = a;
    if (a.inline || (r.width >= 44 && r.height >= 44)) continue;
    const neighbor = targets.find((b) => {
      if (el.contains(b.el) || b.el.contains(el)) return false;
      if (b.r.width < 24 || b.r.height < 24) return Math.hypot(x - b.x, y - b.y) < 24;
      return Math.hypot(Math.max(b.r.left - x, 0, x - b.r.right), Math.max(b.r.top - y, 0, y - b.r.bottom)) < 12;
    });
    if (neighbor) smallTargets.push({ ...describe(el, r), neighbor: describe(neighbor.el, neighbor.r) });
  }
  return {
    overflow,
    tableColumns,
    overlaps,
    smallTargets,
    title: document.title,
    headings: [...document.querySelectorAll('h1,h2')].slice(0, 8).map((h) => h.innerText),
    notices: [...document.querySelectorAll('[role=alert],[role=status],main p')]
      .map((el) => el.innerText)
      .filter((t) => /無法|錯誤|失敗|尚無|找不到|載入中|暫時|沒有資料/.test(t))
      .slice(0, 10),
  };
}
