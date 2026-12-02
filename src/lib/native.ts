import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export type SaveResult = 'shared' | 'downloaded';

/**
 * Saves a backup file.
 * - In the Android/iOS app a browser-style download does nothing, so the file is written to the
 *   app cache and handed to the phone's own share sheet (Drive, Files, WhatsApp, e-mail ...).
 * - In a normal browser it is a regular file download.
 */
export async function saveBackupFile(fileName: string, text: string): Promise<SaveResult> {
  if (Capacitor.isNativePlatform()) {
    const written = await Filesystem.writeFile({
      path: fileName,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: fileName, dialogTitle: fileName, files: [written.uri] });
    return 'shared';
  }
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

/** Copies text to the clipboard. Returns false when the system blocks it. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/** True when the user simply closed the share sheet. */
export const isShareCancel = (error: unknown): boolean =>
  /cancel|dismiss/i.test(error instanceof Error ? error.message : String(error));
