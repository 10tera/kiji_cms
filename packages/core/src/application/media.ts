import type { Clock, Storage, StoredObject } from "../domain/adapters";
import type { Editor } from "../domain/editor";
import {
  detectImageType,
  IMAGE_HEAD_LENGTH,
  imageExtension,
} from "../domain/image-type";
import {
  createMediaKey,
  type Media,
  type MediaListParams,
  type MediaPage,
  type MediaUploadParams,
  type MediaUsages,
} from "../domain/media";
import { can } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";
import { createUuidV7 } from "../domain/uuid-v7";

// メディアの管理用のサービス（ADR 0011・0015）。どの操作も最初に `can()` を呼び、許されていなければ `forbidden` を返す（ADR 0020）

/** メディア 1 件と、使っているコンテンツ */
export interface MediaDetail extends Media, MediaUsages {}

/** 新しい順の 1 ページ分と、総件数 */
export async function listMedia(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  { page, limit }: MediaListParams,
): Promise<Result<MediaPage, ServiceError<"forbidden">>> {
  if (!can(editor, "media:read")) {
    return err({ code: "forbidden" });
  }
  return ok(
    await repositories.media.list({ limit, offset: (page - 1) * limit }),
  );
}

export async function getMedia(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  id: string,
): Promise<Result<MediaDetail, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "media:read")) {
    return err({ code: "forbidden" });
  }
  const media = await repositories.media.findById(id);
  if (!media) {
    return err({ code: "not_found" });
  }
  return ok({ ...media, ...(await repositories.media.listUsages(id)) });
}

/** 画像のファイルを読む。登録があってもファイルがなければ `not_found` にする（ADR 0028） */
export async function getMediaFile(
  { repositories, storage }: { repositories: Repositories; storage: Storage },
  editor: Editor,
  id: string,
): Promise<Result<StoredObject, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "media:read")) {
    return err({ code: "forbidden" });
  }
  const media = await repositories.media.findById(id);
  const file = media && (await storage.get(media.key));
  return file ? ok(file) : err({ code: "not_found" });
}

/** 消す。使われていれば消さずに `media_in_use`（`details` に使用箇所）を返す */
export async function deleteMedia(
  { repositories, storage }: { repositories: Repositories; storage: Storage },
  editor: Editor,
  id: string,
): Promise<
  Result<void, ServiceError<"forbidden" | "not_found" | "media_in_use">>
> {
  if (!can(editor, "media:delete")) {
    return err({ code: "forbidden" });
  }
  // 途中で失敗しても、どのファイルかが分かるように、先にキーを引いておく
  const media = await repositories.media.findById(id);
  if (!media) {
    return err({ code: "not_found" });
  }
  // 使われているかは DB が判定するので、DB から先に消す。ファイルから消すと、使われている画像の中身を失う
  const deleted = await repositories.media.delete(id).catch((error) => {
    // 応答だけが失われて、登録は消えていることもある
    throw new Error(
      `メディアの削除に失敗した。登録（${id}）が残っていれば、ファイルは使われているので消さないこと: ${media.key}`,
      { cause: error },
    );
  });
  if (!deleted.ok) {
    return deleted;
  }
  await storage.delete(media.key).catch((error) => {
    throw new Error(
      `メディアの登録は消したが、ファイルを消せなかった: ${media.key}`,
      { cause: error },
    );
  });
  return ok(undefined);
}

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
  const maxSize = await repositories.settings.getMaxMediaSize();
  if (file.size > maxSize) {
    return err({ code: "file_too_large", details: { maxSize } });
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
