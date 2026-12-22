import { useEffect, useRef, useState } from 'react';
import { adminApi } from '@admin/services/adminApi';
import shared from '@admin/styles/adminShared.module.css';
import type { ReportDetail, ReportPhoto } from '@admin/types/reports';
import { errorMessage } from '@admin/utils/errorMessage';
import styles from './AdminReportPage.module.css';

/** Loaded with the session of the admin; a plain <img> could not renew an expired one. */
function PhotoImage({
  reportId,
  photo,
  size,
  label,
}: {
  reportId: number;
  photo: ReportPhoto;
  size: 'small' | 'full';
  label: string;
}) {
  const [address, setAddress] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let wanted = true;
    let created: string | null = null;
    adminApi.getReportPhoto(reportId, photo.id, size).then(
      (blob) => {
        if (!wanted) return;
        created = URL.createObjectURL(blob);
        setAddress(created);
      },
      () => wanted && setFailed(true),
    );
    return () => {
      wanted = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [reportId, photo.id, size]);
  if (failed) return <span role="alert">Fotografia sa nenačítala.</span>;
  return address ? (
    <img src={address} alt={label} width={photo.width} height={photo.height} />
  ) : (
    <span>Načítavam…</span>
  );
}

export function ReportPhotos({ report, onChange }: { report: ReportDetail; onChange: (report: ReportDetail) => void }) {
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
      onChange(await adminApi.publishReportPhoto(report.id, photo.id, isPublic));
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
              <PhotoImage reportId={report.id} photo={photo} size="small" label={`Zväčšiť fotografiu ${index + 1}`} />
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
            <PhotoImage reportId={report.id} photo={open} size="full" label="Fotografia od obyvateľa" />
            <button type="button" className={shared.buttonSecondary} onClick={() => dialog.current?.close()}>
              Zavrieť
            </button>
          </>
        )}
      </dialog>
    </section>
  );
}
