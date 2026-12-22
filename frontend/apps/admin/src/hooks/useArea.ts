import type { Area } from '@shared/map/area';
import { adminApi } from '@admin/services/adminApi';
import { useAdminRequest } from './useAdminRequest';

/** The border of Myslava for the maps. */
export const useArea = (): Area | null =>
  useAdminRequest(adminApi.getArea, { failure: 'Mapu sa nepodarilo načítať.' }).data;
