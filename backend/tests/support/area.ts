import { area, type Position } from '../../src/domain/area.js';

/** Metres in a degree of latitude, in Myslava. */
export const DEGREE = 111_200;

const [longitude, latitude] = area.boundary.reduce((north, point) => (point[1] > north[1] ? point : north));

/** The place so many metres to the north of the northernmost point of the border. */
export const behindTheBorder = (metres: number): Position => ({ latitude: latitude + metres / DEGREE, longitude });
