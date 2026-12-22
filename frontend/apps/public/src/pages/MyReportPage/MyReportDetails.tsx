import { useEffect, useState } from 'react';
import type { Area } from '@shared/map/area';
import { PlacePreview } from '@shared/map/PlacePreview';
import { categoryOf } from '@shared/reportNames';
import { getMyPhoto, type MyReport } from '@/api/reports';
import { StatusBadge } from '@/components/StatusBadge';
import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import styles from './MyReportDetails.module.css';

/** A photograph only the sender may see: it needs the secret, which an ordinary <img> cannot send. */
function MyPhoto({ token, id, label }: { token: string; id: string; label: string }) {
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    let wanted = true;
    let created: string | null = null;
    getMyPhoto(token, id).then(
      (photo) => {
        if (!wanted) return;
        created = URL.createObjectURL(photo);
        setAddress(created);
      },
      () => undefined,
    );
    return () => {
      wanted = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [token, id]);
  return address && <img src={address} alt={label} />;
}

interface Props {
  token: string;
  report: MyReport;
  area: Area | null;
}

export function MyReportDetails({ token, report, area }: Props) {
  const { locale, theme, messages, formatDate } = usePreferences();
  const { mine: text, form, map } = messages;
  const { kind, latitude, longitude, status } = report;
  const category = categoryOf(kind, report.category);
  const contact = [
    [form.phone, report.phone],
    [form.email, report.email],
    [form.name, report.name],
  ].filter(([, value]) => value);
  return (
    <>
      <section className={ui.card}>
        <h2>
          {text.status}: <StatusBadge status={status} />
        </h2>
        {report.publicNote && (
          <p className={styles.text}>
            <strong>{map.officeSays}:</strong> {report.publicNote}
          </p>
        )}
        <h3 className={ui.subtitle}>{text.history}</h3>
        <ol className={styles.history}>
          {report.history.map(({ at, status: then }) => (
            <li key={at}>
              {formatDate(at)} <StatusBadge status={then} />
            </li>
          ))}
        </ol>
      </section>
      <section className={ui.card}>
        <h2>{text.details}</h2>
        <p>
          <span aria-hidden="true">{category.icon}</span> {category[locale]}
          {report.inventoryNumber && ` – ${map.lampNumber(report.inventoryNumber)}`}
        </p>
        {report.description && <p className={styles.text}>{report.description}</p>}
        {area && (
          <div className={ui.preview} role="img" aria-label={text.place}>
            <PlacePreview
              area={area}
              theme={theme}
              point={{
                id: 0,
                latitude,
                longitude,
                look: kind === 'lamp' ? 'lamp' : status,
                icon: kind === 'lamp' ? undefined : category.icon,
                label: text.place,
              }}
            />
          </div>
        )}
        {report.photos.length > 0 && (
          <div className={styles.photos}>
            {report.photos.map((id, index) => (
              <MyPhoto key={id} token={token} id={id} label={map.photo(index + 1)} />
            ))}
          </div>
        )}
        {report.personalDataRemovedAt ? (
          <p>{text.removed(formatDate(report.personalDataRemovedAt))}</p>
        ) : (
          <dl className={styles.contact}>
            {contact.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </>
  );
}
