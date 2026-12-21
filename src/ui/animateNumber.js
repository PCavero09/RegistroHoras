export function animateNumberElement(el, from, to, formatFn, durationMs = 380) {
  if (!el) return;
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReduced || Math.abs(to - from) < 0.001) {
    el.textContent = formatFn(to);
    return;
  }

  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / durationMs);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = from + (to - from) * eased;
    el.textContent = formatFn(current);
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
