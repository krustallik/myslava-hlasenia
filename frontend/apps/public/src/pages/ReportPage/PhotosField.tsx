import ui from '@/components/ui.module.css';
import { usePreferences } from '@/i18n/Preferences';
import { MAX_PHOTOS, type ErrorName } from './reportRules';
import styles from './ReportForm.module.css';
import type { Photo } from './usePhotos';

interface Props {
  photos: readonly Photo[];
  loading: boolean;
  error: ErrorName | null;
  add: (files: readonly File[]) => Promise<void>;
  remove: (photo: Photo) => void;
}

export function PhotosField({ photos, loading, error, add, remove }: Props) {
  const text = usePreferences().messages.form;
  return (
    <div className={styles.field}>
      <span id="photos-label" className={styles.label}>
        {text.photos} <span className={ui.muted}>({text.optional})</span>
      </span>
      <p id="photos-hint" className={ui.muted}>
        {text.photosHint}
      </p>
      {photos.length > 0 && (
        <ul className={styles.photos}>
          {photos.map((photo, index) => (
            <li key={photo.preview}>
              <img src={photo.preview} alt="" />
              <button
                type="button"
                aria-label={text.removePhoto(index + 1)}
                title={text.removePhoto(index + 1)}
                onClick={() => remove(photo)}
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < MAX_PHOTOS && (
        <label className={`${ui.secondary} ${styles.addPhoto}`}>
          <input
            type="file"
            name="photos"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={loading}
            aria-describedby={error ? 'photos-hint photos-error' : 'photos-hint'}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              // The same file may be chosen again after it was removed.
              event.target.value = '';
              void add(files);
            }}
          />
          <span aria-hidden="true">📷</span> {text.addPhoto}
        </label>
      )}
      <p className={ui.muted} role="status">
        {loading ? text.photoLoading : ''}
      </p>
      {error && (
        <p id="photos-error" className={ui.error} role="alert">
          {text.errors[error]}
        </p>
      )}
    </div>
  );
}
