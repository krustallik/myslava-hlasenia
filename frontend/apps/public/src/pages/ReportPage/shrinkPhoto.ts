const LONGEST_SIDE = 2000;

/**
 * A smaller JPEG without the place and the phone written in the original. Phones make pictures of 5 to 10 MB,
 * which is slow to send over mobile data. Fails when the browser cannot open the file.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  const picture = await createImageBitmap(file);
  try {
    const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext('2d');
    // An old phone may have no memory left for the drawing; the server makes the picture smaller then.
    if (!context) return file;
    // JPEG has no transparency; without this it would turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } finally {
    picture.close();
  }
}
