import { detectImageType, IMAGE_HEAD_LENGTH } from "@kiji/core";
import { ImageFileError } from "@/shared/lib/image-file-error";

/** 送れる画像の拡張子（2026-12-26 に人間が決定） */
const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp|gif|avif)$/i;

export interface PreparedImage {
  filename: string;
  /** 選んだファイルの中身そのまま。`type` は中身から見分けた種類 */
  blob: Blob;
  width: number;
  height: number;
}

type MeasureImage = (blob: Blob) => Promise<{ width: number; height: number }>;

/** 画像を復号して、向きを直したあとの幅と高さを測る。`<img>` で見えるとおりの値になる */
const measureInBrowser: MeasureImage = async (blob) => {
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  // 画素はメモリを多く使うので、すぐに手放す
  bitmap.close();
  return { width, height };
};

/**
 * 選んだファイルが送れる画像かを確かめ、送るのに要る種類・幅・高さを調べる。中身は変えず、撮影場所などの
 * メタデータ（EXIF）も消さない（2026-12-26 に人間が決定）。送れなければ `ImageFileError` を投げる。
 * `maxSize` は設定の上限（バイト）。分からなければ undefined を渡し、大きさの確認はサーバーに任せる（ADR 0034）。
 * `measure` はテストで差し替えるためのもの
 */
export async function prepareImage(
  file: File,
  maxSize: number | undefined,
  measure: MeasureImage = measureInBrowser,
): Promise<PreparedImage> {
  if (!IMAGE_EXTENSION.test(file.name)) {
    throw new ImageFileError("unsupportedMediaType");
  }
  if (maxSize !== undefined && file.size > maxSize) {
    throw new ImageFileError("fileTooLarge");
  }
  // ブラウザが拡張子から決める file.type は、中身と食い違うことがある。食い違うと API が断るので、中身から見分ける
  const type = detectImageType(await readHead(file));
  if (type === null) {
    throw new ImageFileError("unsupportedMediaType");
  }
  const blob = file.slice(0, file.size, type);
  try {
    return { filename: file.name, blob, ...(await measure(blob)) };
  } catch (error) {
    throw new ImageFileError("unreadableImage", { cause: error });
  }
}

/** 選んだあとで消されたり変えられたりしたファイルは、読めずに失敗する */
async function readHead(file: File): Promise<Uint8Array> {
  try {
    return new Uint8Array(await file.slice(0, IMAGE_HEAD_LENGTH).arrayBuffer());
  } catch (error) {
    throw new ImageFileError("unreadableImage", { cause: error });
  }
}
