import { useEffect, useState } from 'react';
import { adminApi } from '@admin/services/adminApi';
import type { ReportPhoto } from '@admin/types/reports';

/** Loaded with the session of the admin; a plain <img> could not renew an expired one. */
export function ReportPhotoImage({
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
