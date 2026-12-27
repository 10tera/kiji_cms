/** アップロードできる画像の種類（ADR 0011 の論点 7）と、キーに付ける拡張子。SVG はスクリプトを埋め込めるので入れない */
const extensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
} as const;

export type ImageType = keyof typeof extensions;

/** 種類を見分けるのに読む、ファイルの先頭のバイト数。AVIF の互換性のある形式の一覧（ふつうは数個）が余裕をもって入る長さにする */
export const IMAGE_HEAD_LENGTH = 256;

/** アップロードできる種類の Content-Type */
export const imageTypes = Object.keys(extensions);

export const imageExtensions = Object.values(extensions);

export function imageExtension(type: ImageType): string {
  return extensions[type];
}

/** ファイルの先頭のバイトから画像の種類を見分ける。アップロードできる種類でなければ null */
export function detectImageType(head: Uint8Array): ImageType | null {
  // 1 バイトを 1 文字にして、文字列として比べる
  const text = String.fromCharCode(...head.subarray(0, IMAGE_HEAD_LENGTH));
  if (text.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (text.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (text.startsWith("GIF87a") || text.startsWith("GIF89a")) {
    return "image/gif";
  }
  if (text.startsWith("RIFF") && text.startsWith("WEBP", 8)) {
    return "image/webp";
  }
  return isAvif(head, text) ? "image/avif" : null;
}

/**
 * AVIF は、先頭の ftyp ボックス（長さ 4・"ftyp" 4・主な形式 4・版 4・互換性のある形式 4 ずつ）に avif（静止画）か
 * avis（アニメーション）がある。主な形式が mif1 で、avif を互換性のある形式に書くファイルもあるので、両方を見る。
 * 同じ箱を使う HEIC や MP4 は、どちらも持たない
 */
function isAvif(head: Uint8Array, text: string): boolean {
  if (head.length < 16 || !text.startsWith("ftyp", 4)) return false;
  const boxLength = new DataView(head.buffer, head.byteOffset).getUint32(0);
  const end = Math.min(boxLength, text.length);
  for (let at = 8; at + 4 <= end; at += 4) {
    // 12 バイト目からの 4 バイトは版で、形式の名前ではない
    if (at !== 12 && /^avi[fs]$/.test(text.slice(at, at + 4))) return true;
  }
  return false;
}
