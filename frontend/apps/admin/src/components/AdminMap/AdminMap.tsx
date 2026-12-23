import { useOutletContext } from 'react-router-dom';
import type { ComponentProps } from 'react';
import { BaseMap } from '@shared/map/BaseMap';
import type { AdminTheme } from '@admin/hooks/useAdminTheme';

const LABELS = { zoomIn: 'Priblížiť', zoomOut: 'Oddialiť' };

/** The map of Myslava in the look the administrator has chosen. */
export function AdminMap(props: Pick<ComponentProps<typeof BaseMap>, 'area' | 'view' | 'onReady'>) {
  const theme = useOutletContext<AdminTheme>();
  return <BaseMap {...props} theme={theme} labels={LABELS} />;
}
