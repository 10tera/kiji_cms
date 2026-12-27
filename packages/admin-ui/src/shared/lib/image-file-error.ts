/** 画像を送る前に、ブラウザで見つけた問題。値は、文言（messages.ts）のキー */
export type ImageFileProblem =
  | "fileTooLarge"
  | "unsupportedMediaType"
  | "unreadableImage";

/** 選んだファイルを、画像として送れない。同じファイルでやり直しても結果は変わらない */
export class ImageFileError extends Error {
  override readonly name = "ImageFileError";
  readonly reason: ImageFileProblem;

  constructor(reason: ImageFileProblem, options?: ErrorOptions) {
    super(`The image cannot be uploaded: ${reason}.`, options);
    this.reason = reason;
  }
}
