import type { Area } from '@shared/map/area';

const [west, south, east, north] = [21.19, 48.69, 21.22, 48.72];

/** A square in place of the real border of Myslava. */
export const AREA: Area = {
  boundary: [
    [west, south],
    [east, south],
    [east, north],
    [west, north],
    [west, south],
  ],
  bounds: { west, south, east, north },
};
