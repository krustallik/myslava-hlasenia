import type L from 'leaflet';
import { Link } from 'react-router-dom';
import { MapPopup } from '@shared/map/MapPopup';
import { adminPath } from '@admin/config/adminRoutes';
import type { LampPoint } from '@admin/types/admin';
import { formatOperatorDateTime } from '@admin/utils/formatOperatorDateTime';
import styles from './AdminStreetLightsPage.module.css';

const DOT_RADIUS = 10;
const CLOSE_ZOOM = 17;

interface Props {
  map: L.Map;
  lamp: LampPoint;
  /** Why the window opened, when nobody clicked the lamp. */
  reason?: 'added' | 'asked';
  onClose: () => void;
}

function state({ reportedAt }: LampPoint, added: boolean): string {
  if (added) return 'Lampa je pridaná. Ďalšiu pridáte kliknutím na mapu.';
  return reportedAt ? `Nahlásená od ${formatOperatorDateTime(reportedAt)}.` : 'Nemá žiadne nevybavené hlásenie.';
}

/** The window above a lamp of the map. */
export function LampWindow({ map, lamp, reason, onClose }: Props) {
  const { id, number } = lamp;
  return (
    <MapPopup
      map={map}
      place={lamp}
      lift={DOT_RADIUS}
      zoom={reason === 'asked' ? CLOSE_ZOOM : undefined}
      title={`Lampa ${number}`}
      closeLabel="Zavrieť"
      onClose={onClose}
    >
      <p className={styles.state} role="status">
        {state(lamp, reason === 'added')}
      </p>
      <ul className={styles.links}>
        <li>
          <Link to={adminPath(`reports?lamp=${id}&status=all&view=list`)}>Hlásenia lampy</Link>
        </li>
        <li>
          <Link to={adminPath('street-lights', id, 'edit')}>Upraviť alebo presunúť</Link>
        </li>
        <li>
          <Link to={adminPath('street-lights', id)}>Detail</Link>
        </li>
      </ul>
    </MapPopup>
  );
}
