/**
 * メディアなどのファイルの保存先。S3 互換 API の形に揃える（ADR 0007）。
 *
 * 署名付き URL は持たない。R2 のバインディングでは作れず、作るにはシークレットが増えるため。
 * メディアは Worker のルートが `get` して返す。
 */
export interface Storage {
  put(
    key: string,
    body: ReadableStream | ArrayBuffer,
    options: { contentType: string },
  ): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  delete(key: string): Promise<void>;
}

export interface StoredObject {
  body: ReadableStream;
  contentType: string;
  size: number;
}
