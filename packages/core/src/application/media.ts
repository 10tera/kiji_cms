import type { Clock, Storage } from "../domain/adapters";
import type { Editor } from "../domain/editor";
import {
  detectImageType,
  IMAGE_HEAD_LENGTH,
  imageExtension,
} from "../domain/image-type";
import {
  createMediaKey,
  MAX_MEDIA_SIZE,
  type Media,
  type MediaUploadParams,
} from "../domain/media";
import { can } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";
import { createUuidV7 } from "../domain/uuid-v7";

// メディアの管理用のサービス（ADR 0011・0015）。どの操作も最初に `can()` を呼び、許されていなければ `forbidden` を返す（ADR 0020）

/** 送られてきたファイル。`body` は長さが `size` のストリーム（R2 は長さの分からないストリームを拒否する） */
export interface UploadedFile {
  readonly contentType: string;
  /** バイト数（Content-Length）。0 より大きい */
  readonly size: number;
  readonly body: ReadableStream<Uint8Array>;
}

/** 画像を 1 枚アップロードする。`params` は `mediaUploadParamsSchema` を通したものを渡す */
export async function uploadMedia(
  {
    repositories,
    storage,
    clock,
  }: { repositories: Repositories; storage: Storage; clock: Clock },
  editor: Editor,
  params: MediaUploadParams,
  file: UploadedFile,
): Promise<
  Result<
    Media,
    ServiceError<"forbidden" | "file_too_large" | "unsupported_media_type">
  >
> {
  if (!can(editor, "media:upload")) {
    return err({ code: "forbidden" });
  }
  if (file.size > MAX_MEDIA_SIZE) {
    return err({
      code: "file_too_large",
      details: { maxSize: MAX_MEDIA_SIZE },
    });
  }

  // 全体をメモリに載せずに先頭だけを確かめるため、ストリームを 2 つに分け、片方で先頭を読んでもう片方を保存する
  const [headStream, body] = file.body.tee();
  const type = detectImageType(await readHead(headStream));
  // 名乗った種類と中身が違うものも断る（ADR 0015 の論点 4）
  if (type === null || type !== essence(file.contentType)) {
    // 分けた両方をやめると、残りを読まずに終えられる
    void body.cancel();
    return err({ code: "unsupported_media_type" });
  }

  const now = clock.now();
  const media: Media = {
    id: createUuidV7(now),
    key: createMediaKey(imageExtension(type)),
    ...params,
    contentType: type,
    size: file.size,
    createdAt: now,
    createdBy: editor.id,
  };
  // 先に登録すると、保存に失敗したときに、ファイルのない画像が一覧に出て記事でも選べてしまう
  await storage.put(media.key, body, { contentType: type });
  try {
    await repositories.media.insert(media);
  } catch (error) {
    if (!(await isRegistered({ repositories, storage }, media, error))) {
      throw error;
    }
  }
  return ok(media);
}

/**
 * 登録が例外で終わったときに、本当に登録されていないかを確かめ、されていなければ保存したファイルを消す。
 * DB に書けたのに応答だけが失われることがあり、確かめずに消すと、ファイルのない画像が一覧に残ってしまう。
 * 確かめられないか消せなければファイルを残し、あとで手で消せるように、キーをエラーに残す
 */
async function isRegistered(
  { repositories, storage }: { repositories: Repositories; storage: Storage },
  { id, key }: Media,
  cause: unknown,
): Promise<boolean> {
  try {
    if (await repositories.media.findById(id)) return true;
    await storage.delete(key);
    return false;
  } catch (error) {
    throw new AggregateError(
      [cause, error],
      `メディアの登録に失敗し、保存したファイルが残っている可能性がある: ${key}`,
      { cause: error },
    );
  }
}

/** 先頭の `IMAGE_HEAD_LENGTH` バイトまでを読む。一度に届く量は決まっていないので、足りるまで読む */
async function readHead(
  stream: ReadableStream<Uint8Array>,
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const head = new Uint8Array(IMAGE_HEAD_LENGTH);
  let length = 0;
  while (length < IMAGE_HEAD_LENGTH) {
    // oxlint-disable-next-line no-await-in-loop -- 前の続きを順に読む
    const { done, value } = await reader.read();
    if (done) break;
    const part = value.subarray(0, IMAGE_HEAD_LENGTH - length);
    head.set(part, length);
    length += part.length;
  }
  // tee の片方の cancel は、もう片方も終わるまで完了しないので待たない
  void reader.cancel();
  return head.subarray(0, length);
}

/** Content-Type から、パラメータ（`; charset=` など）を除いた種類だけを取り出す */
function essence(contentType: string): string {
  return (contentType.split(";")[0] ?? "").trim().toLowerCase();
}
