import { categoryOf } from '@shared/reportNames';
import { publicPhotoUrl, type Disorder } from '@/api/mapData';
import { StatusBadge } from '@/components/StatusBadge';
import { usePreferences } from '@/i18n/Preferences';
import { CardFrame } from './CardFrame';
import styles from './MapPage.module.css';

export function DisorderCard({ disorder, onClose }: { disorder: Disorder; onClose: () => void }) {
  const { locale, messages, formatDate } = usePreferences();
  const text = messages.map;
  const category = categoryOf('disorder', disorder.category);
  return (
    <CardFrame
      title={
        <>
          <span aria-hidden="true">{category.icon}</span> {category[locale]}
        </>
      }
      onClose={onClose}
    >
      <p className={styles.small}>
        <StatusBadge status={disorder.status} /> {text.reportedOn(formatDate(disorder.submittedAt))}
        {disorder.closedAt && `, ${text.solvedOn(formatDate(disorder.closedAt))}`}
      </p>
      {disorder.description && <p className={styles.text}>{disorder.description}</p>}
      {disorder.publicNote && (
        <p className={styles.text}>
          <strong>{text.officeSays}:</strong> {disorder.publicNote}
        </p>
      )}
      {disorder.photos.length > 0 && (
        <ul className={styles.photos}>
          {disorder.photos.map(({ id }, index) => (
            <li key={id}>
              <a href={publicPhotoUrl(id, 'full')} target="_blank" rel="noreferrer">
                <img src={publicPhotoUrl(id, 'small')} alt={text.photo(index + 1)} loading="lazy" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </CardFrame>
  );
}
