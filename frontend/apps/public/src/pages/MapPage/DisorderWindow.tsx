import { categoryOf } from '@shared/reportNames';
import { publicPhotoUrl, type Disorder } from '@/api/mapData';
import { StatusBadge } from '@/components/StatusBadge';
import { usePreferences } from '@/i18n/Preferences';
import { PlaceWindow, type WindowProps } from './PlaceWindow';
import styles from './MapPage.module.css';

const SIGN_RADIUS = 18;

export function DisorderWindow({ disorder, ...props }: WindowProps & { disorder: Disorder }) {
  const { locale, messages, formatDate } = usePreferences();
  const text = messages.map;
  const category = categoryOf('disorder', disorder.category);
  return (
    <PlaceWindow
      {...props}
      place={disorder}
      lift={SIGN_RADIUS}
      title={
        <>
          <span aria-hidden="true">{category.icon}</span> {category[locale]}
        </>
      }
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
    </PlaceWindow>
  );
}
