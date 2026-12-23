import { vi } from 'vitest';

/** What Leaflet needs and jsdom lacks. Import this file before anything that imports Leaflet. */
Object.defineProperty(SVGSVGElement.prototype, 'createSVGRect', { configurable: true, value: () => ({}) });
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 });
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 });
// Otherwise Leaflet takes two quick clicks of a test for a double tap of a finger.
vi.stubGlobal('L_NO_TOUCH', true);
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    disconnect() {}
  },
);
