import type { Lamp } from '@/api/mapData';
import { Link } from 'react-router-dom';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import { PlaceWindow, type WindowProps } from './PlaceWindow';
import styles from './MapPage.module.css';

const LAMP_RADIUS = 10;

export function LampWindow({ lamp, ...props }: WindowProps & { lamp: Lamp }) {
  const { messages, formatDate } = usePreferences();
  const text = messages.map;
  return (
    <PlaceWindow {...props} place={lamp} lift={LAMP_RADIUS} title={text.lampNumber(lamp.number)}>
      {lamp.reportedAt && <p className={styles.notice}>{text.alreadyReported(formatDate(lamp.reportedAt))}</p>}
      <Link className={lamp.reportedAt ? ui.secondary : ui.primary} to={`/report?lamp=${lamp.id}`}>
        {text.reportLamp}
      </Link>
    </PlaceWindow>
  );
}
