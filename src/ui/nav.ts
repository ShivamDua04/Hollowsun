/** Arrow-key movement between controls, by position on screen. */
export function moveFocus(root: HTMLElement, code: string): boolean {
  const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[code];
  if (!dir) return false;
  const all = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]')].filter((e) => e.offsetParent !== null);
  const now = document.activeElement as HTMLElement;
  if (!all.length) return false;
  if (!all.includes(now)) { all[0].focus(); return true; }
  const mid = (e: HTMLElement) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  const [x, y] = mid(now);
  let best: HTMLElement | null = null, score = Infinity;
  for (const e of all) {
    if (e === now) continue;
    const [ex, ey] = mid(e), along = (ex - x) * dir[0] + (ey - y) * dir[1], across = Math.abs((ex - x) * dir[1]) + Math.abs((ey - y) * dir[0]);
    if (along < 3) continue;
    const s = along + across * 2.4;
    if (s < score) { score = s; best = e; }
  }
  best?.focus();
  best?.scrollIntoView({ block: 'nearest' });
  return true;
}
