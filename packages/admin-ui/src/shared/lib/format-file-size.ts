const KILOBYTE = 1024;
const MEGABYTE = 1024 * KILOBYTE;

/** バイト数を、読みやすい単位にする。上限の「10 MB」と同じ数え方（1 MB = 1024 KB）にそろえる */
export function formatFileSize(bytes: number): string {
  return bytes < MEGABYTE
    ? `${Math.ceil(bytes / KILOBYTE)} KB`
    : `${Math.floor((bytes / MEGABYTE) * 10) / 10} MB`;
}
