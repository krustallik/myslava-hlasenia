import { useEffect, useRef, useState } from 'react';
import { MAX_PHOTOS, type ErrorName } from './reportRules';
import { shrinkPhoto } from './shrinkPhoto';

export interface Photo {
  file: File;
  preview: string;
}

/** The chosen photographs. Choosing again adds to them, because a phone camera gives one at a time. */
export function usePhotos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ErrorName | null>(null);
  const current = useRef(photos);
  current.current = photos;

  useEffect(() => () => current.current.forEach(({ preview }) => URL.revokeObjectURL(preview)), []);

  const add = async (files: readonly File[]) => {
    const free = MAX_PHOTOS - current.current.length;
    setLoading(true);
    setError(files.length > free ? 'photosMany' : null);
    // One after another: five pictures of 50 megapixels at once are too much for a phone.
    for (const file of files.slice(0, free)) {
      try {
        const small = await shrinkPhoto(file);
        const photo = { file: small, preview: URL.createObjectURL(small) };
        setPhotos((all) => [...all, photo]);
      } catch {
        setError('photos');
      }
    }
    setLoading(false);
  };
  const remove = (photo: Photo) => {
    URL.revokeObjectURL(photo.preview);
    setPhotos((all) => all.filter((other) => other !== photo));
    setError(null);
  };
  return { photos, loading, error, setError, add, remove };
}
