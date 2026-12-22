import { sendForFile } from './adminHttp';

function nameOf(response: Response): string | undefined {
  return response.headers.get('Content-Disposition')?.match(/filename="([\w.-]{1,255})"/)?.[1];
}

/** Fetches the file with the session of the admin and lets the browser save it. */
export async function downloadFile(path: string, fallbackName: string, init?: RequestInit): Promise<void> {
  const response = await sendForFile(path, init);
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = nameOf(response) ?? fallbackName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}
