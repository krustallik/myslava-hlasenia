import { API_BASE } from '@shared/apiBase';

/**
 * Tells the server that somebody opened the site, and nothing about who it was. A page loaded again or returned to is
 * not another opening; the browser itself knows that, so nothing has to be remembered in it.
 */
export function countVisit(): void {
  const [opening] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  if (opening?.type !== 'navigate') return;
  // Only a number in the statistics; the visitor must not notice when it fails.
  fetch(`${API_BASE}/visits`, { method: 'POST', keepalive: true }).catch(() => undefined);
}
