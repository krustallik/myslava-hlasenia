import { useEffect, useRef, useState } from 'react';
import { ReportPhotoImage } from '@admin/components/ReportPhoto/ReportPhoto';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail, ReportPhoto } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './AdminReportPage.module.css';

interface Props {
  report: ReportDetail;
  onPublished: (part: Pick<ReportDetail, 'photos' | 'events'>) => void;
}

export function ReportPhotos({ report, onPublished }: Props) {
  const [open, setOpen] = useState<ReportPhoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The tick shows at once; a slow connection must not look like a click that did nothing.
  const [sending, setSending] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  if (report.photos.length === 0) return null;

  const publish = async (photo: ReportPhoto, isPublic: boolean) => {
    setError(null);
    setSending(photo.id);
    try {
      const { photos, events } = await adminApi.publishReportPhoto(report.id, photo.id, isPublic);
      onPublished({ photos, events });
    } catch (cause) {
      setError(errorMessage(cause, 'Zmenu sa nepodarilo uložiť'));
    } finally {
      setSending(null);
    }
  };
  return (
    <section className={shared.card}>
      <h2 className={styles.title}>Fotografie</h2>
      {report.kind === 'disorder' && (
        <p className={shared.muted}>Pred zverejnením skontrolujte, či na nich nie sú tváre alebo čitateľné ŠPZ.</p>
      )}
      <ul className={styles.photos}>
        {report.photos.map((photo, index) => (
          <li key={photo.id}>
            <button type="button" className={styles.photo} onClick={() => setOpen(photo)}>
              <ReportPhotoImage
                reportId={report.id}
                photo={photo}
                size="small"
                label={`Zväčšiť fotografiu ${index + 1}`}
              />
            </button>
            {report.kind === 'disorder' && (
              <label className={shared.checkboxRow}>
                <input
                  type="checkbox"
                  checked={sending === photo.id ? !photo.isPublic : photo.isPublic}
                  disabled={sending !== null}
                  onChange={(event) => void publish(photo, event.target.checked)}
                />
                <span>Na mape</span>
              </label>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p className={shared.error} role="alert">
          {error}
        </p>
      )}
      <dialog ref={dialog} className={styles.dialog} aria-label="Fotografia" onClose={() => setOpen(null)}>
        {open && (
          <>
            <ReportPhotoImage reportId={report.id} photo={open} size="full" label="Fotografia od obyvateľa" />
            <button type="button" className={shared.buttonSecondary} onClick={() => dialog.current?.close()}>
              Zavrieť
            </button>
          </>
        )}
      </dialog>
    </section>
  );
}
