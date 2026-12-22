import { Link } from 'react-router-dom';
import type { Lamp } from '@/api/mapData';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import { CardFrame } from './CardFrame';
import styles from './MapPage.module.css';

export function LampCard({ lamp, onClose }: { lamp: Lamp; onClose: () => void }) {
  const { messages, formatDate } = usePreferences();
  const text = messages.map;
  return (
    <CardFrame title={text.lampNumber(lamp.number)} onClose={onClose}>
      {lamp.reportedAt && <p className={styles.notice}>{text.alreadyReported(formatDate(lamp.reportedAt))}</p>}
      <Link className={lamp.reportedAt ? ui.secondary : ui.primary} to={`/report?lamp=${lamp.id}`}>
        {text.reportLamp}
      </Link>
    </CardFrame>
  );
}
