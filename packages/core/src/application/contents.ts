import * as v from "valibot";
import type { Clock } from "../domain/adapters";
import type { Collection } from "../domain/collection";
import {
  type Content,
  type ContentChanges,
  type ContentListParams,
  type ContentPage,
  type DraftInput,
  type NewContentInput,
  type PublishInput,
  type SlugInput,
  saveDraft as toDraftSaved,
  publishContent as toPublished,
  unpublishContent as toUnpublished,
  type UnpublishInput,
} from "../domain/content";
import {
  type ContentData,
  type ContentStage,
  createContentDataSchema,
  fillInitialValues,
  fitsContentDataLimit,
  maxContentDataBytes,
  pickFields,
} from "../domain/content-data";
import type { Editor } from "../domain/editor";
import { can } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";
import { createRandomSlug } from "../domain/slug";
import { createUuidV7 } from "../domain/uuid-v7";

// コンテンツの管理用のサービス（ADR 0011・0013・0015）。どの操作も最初に `can()` を呼び、許されていなければ `forbidden` を返す（ADR 0020）。
// `collectionName` は URL に使う名前。コレクションがなければ、どの操作も `not_found` を返す。
// 中身は既定のロケールのものだけを扱う（MVP。ADR 0018）

/** オブジェクト形式でスラッグを送られたときの失敗 */
const objectSlugError = {
  code: "invalid_request",
  details: {
    issues: [
      {
        path: ["slug"],
        message: "Content of an object collection cannot have a slug.",
      },
    ],
  },
} as const;

/** コレクションの中の 1 ページ分と、総件数。中身からは、長い文章（テキストエリア）の項目を省く */
export async function listContents(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  collectionName: string,
  { page, limit, orders, status }: ContentListParams,
): Promise<Result<ContentPage, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "content:read")) {
    return err({ code: "forbidden" });
  }
  const collection = await repositories.collections.findByName(collectionName);
  if (!collection) {
    return err({ code: "not_found" });
  }
  // 省いた項目を null で補うと、値がないものと見分けられないので、返すときのフィールド定義からも外す
  const listedFields = collection.fields.filter(
    ({ type }) => type !== "textarea",
  );
  const longTexts = collection.fields.filter(({ type }) => type === "textarea");
  const { contents, totalCount } = await repositories.contents.list({
    collectionId: collection.id,
    locale: await repositories.settings.getDefaultLocale(),
    status,
    // 消したフィールドの値も記事には残っていて（ADR 0011）、下の fitToFields で落とすので、一緒に省く
    omitFieldIds: [
      ...longTexts.map(({ id }) => id),
      ...collection.retiredFieldIds,
    ],
    ...orders,
    limit,
    offset: (page - 1) * limit,
  });
  return ok({
    contents: contents.map((content) =>
      fitToFields({ fields: listedFields }, content),
    ),
    totalCount,
  });
}

/** ID で 1 件引く */
export async function getContent(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  collectionName: string,
  id: string,
): Promise<Result<Content, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "content:read")) {
    return err({ code: "forbidden" });
  }
  const found = await findContent(repositories, collectionName, id);
  return found
    ? ok(fitToFields(found.collection, found.content))
    : err({ code: "not_found" });
}

/**
 * 下書きとして作る。入力は `newContentSchema` を通したものを渡す。中身はここでフィールド定義に沿っているかを確かめる
 * （必須などは公開するときに確かめる。ADR 0011 の論点 5）
 */
export async function createContent(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  collectionName: string,
  { collectionId, slug, data }: NewContentInput,
): Promise<
  Result<
    Content,
    ServiceError<
      | "forbidden"
      | "not_found"
      | "invalid_request"
      | "content_too_large"
      | "validation_failed"
      | "slug_taken"
      | "content_exists"
      | "media_not_found"
    >
  >
> {
  if (!can(editor, "content:create")) {
    return err({ code: "forbidden" });
  }
  const collection = await repositories.collections.findByName(collectionName);
  if (collection?.id !== collectionId) {
    return err({ code: "not_found" });
  }
  // オブジェクト形式は `/v1/:collection` で引き、スラッグを持たない（ADR 0010）。黙って捨てると、効いたと誤解させる
  if (collection.kind === "object" && slug !== undefined) {
    return err(objectSlugError);
  }
  const draft = parseSentData(
    collection,
    fillInitialValues(collection.fields, data),
    "draft",
  );
  if (!draft.ok) {
    return draft;
  }

  const now = clock.now();
  const content = {
    id: createUuidV7(now),
    collectionId: collection.id,
    slug: collection.kind === "object" ? null : (slug ?? createRandomSlug()),
    createdAt: now,
    createdBy: editor.id,
    locale: await repositories.settings.getDefaultLocale(),
    draft: draft.value,
  };
  // スラッグの重なりや 2 件目かどうかを先に引いて確かめると、同時に作られたときに見落とす。DB の制約で見つける
  const inserted = await repositories.contents.insert(content);
  if (!inserted.ok) {
    return inserted;
  }
  return ok({
    ...content,
    published: null,
    // 作ったときの版は必ず 1（ADR 0014）
    version: 1,
    updatedAt: now,
    updatedBy: editor.id,
    publishedAt: null,
    revisedAt: null,
  });
}

type SaveErrorCode =
  | "forbidden"
  | "not_found"
  | "version_conflict"
  | "content_too_large"
  | "validation_failed"
  | "media_not_found";

/** 下書きを保存する。公開中の中身は変えないので、公開するまでサイトには出ない（ADR 0011 の論点 4） */
export async function saveContentDraft(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  collectionName: string,
  id: string,
  { version, data }: DraftInput,
): Promise<Result<Content, ServiceError<SaveErrorCode>>> {
  if (!can(editor, "content:update")) {
    return err({ code: "forbidden" });
  }
  const found = await findContentAt(repositories, collectionName, id, version);
  if (!found.ok) {
    return found;
  }
  const draft = parseSentData(found.value.collection, data, "draft");
  if (!draft.ok) {
    return draft;
  }
  return writeChanges(
    repositories,
    found.value,
    toDraftSaved(found.value.content, draft.value, {
      at: clock.now(),
      by: editor.id,
    }),
  );
}

/**
 * スラッグを変える。下書きとは別に、すぐ公開 API に反映する（ADR 0015 の論点 2）。古いスラッグは引けなくなり、ほかのコンテンツが使える。
 * 中身は変えないので、版も更新日時も変えない（ほかの人が編集中でも、その人の保存は競合しない）
 */
export async function changeContentSlug(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  collectionName: string,
  id: string,
  { slug }: SlugInput,
): Promise<
  Result<
    Content,
    ServiceError<"forbidden" | "not_found" | "invalid_request" | "slug_taken">
  >
> {
  if (!can(editor, "content:update")) {
    return err({ code: "forbidden" });
  }
  const found = await findContent(repositories, collectionName, id);
  if (!found) {
    return err({ code: "not_found" });
  }
  const { collection, content } = found;
  if (collection.kind === "object") {
    return err(objectSlugError);
  }
  const updated = await repositories.contents.updateSlug(content.id, slug);
  return updated.ok
    ? ok(fitToFields(collection, { ...content, slug }))
    : updated;
}

// 公開している間にコレクションが変わったときに、検証し直す回数の上限。続けて何度も変わることはまずない
const MAX_PUBLISH_ATTEMPTS = 5;

/**
 * 公開する。`data` があれば、下書きの保存と公開を 1 回で行い、失敗したら下書きも変えない（ADR 0015 の論点 3）。
 * 省けば今の下書きを公開し、下書きがなければ `no_draft` を返す
 */
export async function publishContent(
  adapters: { repositories: Repositories; clock: Clock },
  editor: Editor,
  collectionName: string,
  id: string,
  input: PublishInput,
): Promise<Result<Content, ServiceError<SaveErrorCode | "no_draft">>> {
  // 中身を送るのは編集でもあるので、公開だけを許された人が中身を書き換えられないように、両方の権限を求める
  if (
    !can(editor, "content:publish") ||
    (input.data !== undefined && !can(editor, "content:update"))
  ) {
    return err({ code: "forbidden" });
  }
  for (let attempt = 0; attempt < MAX_PUBLISH_ATTEMPTS; attempt++) {
    const result = await tryPublish(
      adapters,
      editor,
      collectionName,
      id,
      input,
    );
    if (result !== "collection_changed") {
      return result;
    }
  }
  return err({ code: "version_conflict" });
}

/** 今のフィールド定義で検証して公開する。検証と書き込みの間にコレクションが変わっていれば、何も変えずに `collection_changed` を返す */
async function tryPublish(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  collectionName: string,
  id: string,
  { version, data }: PublishInput,
): Promise<
  | Result<Content, ServiceError<SaveErrorCode | "no_draft">>
  | "collection_changed"
> {
  const found = await findContentAt(repositories, collectionName, id, version);
  if (!found.ok) {
    return found;
  }
  const { collection, content } = found.value;
  if (data === undefined && content.draft === null) {
    return err({ code: "no_draft" });
  }
  const published =
    data === undefined
      ? // 保存済みの下書きには、消したフィールドの値が残っていることがある。それは取り除いて公開する
        parseSentData(
          collection,
          pickFields(collection.fields, content.draft ?? {}),
          "publish",
        )
      : parseSentData(collection, data, "publish");
  if (!published.ok) {
    return published;
  }
  const changes = toPublished(content, published.value, {
    at: clock.now(),
    by: editor.id,
  });
  const written = await repositories.contents.publish(
    content.id,
    content.locale,
    changes,
    content.version,
    collection.version,
  );
  if (written.ok) {
    return ok(applyChanges(found.value, changes));
  }
  const { code, details } = written.error;
  return code === "collection_changed"
    ? code
    : err({ code, ...(details && { details }) });
}

/** 非公開にする。編集中の下書きがあれば下書きを残し、公開中だった中身は捨てる。公開していなければ `not_published` を返す */
export async function unpublishContent(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  editor: Editor,
  collectionName: string,
  id: string,
  { version }: UnpublishInput,
): Promise<
  Result<
    Content,
    ServiceError<
      | "forbidden"
      | "not_found"
      | "version_conflict"
      | "media_not_found"
      | "not_published"
    >
  >
> {
  if (!can(editor, "content:publish")) {
    return err({ code: "forbidden" });
  }
  const found = await findContentAt(repositories, collectionName, id, version);
  if (!found.ok) {
    return found;
  }
  const changes = toUnpublished(found.value.content, {
    at: clock.now(),
    by: editor.id,
  });
  return changes
    ? writeChanges(repositories, found.value, changes)
    : err({ code: "not_published" });
}

/** 完全に消す（ゴミ箱はない。ADR 0011）。確認は画面で行う */
export async function deleteContent(
  { repositories }: { repositories: Repositories },
  editor: Editor,
  collectionName: string,
  id: string,
): Promise<Result<void, ServiceError<"forbidden" | "not_found">>> {
  if (!can(editor, "content:delete")) {
    return err({ code: "forbidden" });
  }
  // ほかのコレクションの ID を渡されても消さないように、コレクションの中から引いて確かめる
  const found = await findContent(repositories, collectionName, id);
  if (!found) {
    return err({ code: "not_found" });
  }
  await repositories.contents.delete(found.content.id);
  return ok(undefined);
}

interface FoundContent {
  readonly collection: Collection;
  readonly content: Content;
}

/** 書き換えるコンテンツを引く。状態や中身を確かめる前に、編集者が見ていた版と違えば止める */
async function findContentAt(
  repositories: Repositories,
  collectionName: string,
  id: string,
  version: number,
): Promise<
  Result<FoundContent, ServiceError<"not_found" | "version_conflict">>
> {
  const found = await findContent(repositories, collectionName, id);
  if (!found) {
    return err({ code: "not_found" });
  }
  return found.content.version === version
    ? ok(found)
    : err({ code: "version_conflict" });
}

/** 書き込んで、書き込んだあとのコンテンツを返す。引いたあとで先に更新されていれば、リポジトリが `version_conflict` を返す */
async function writeChanges(
  repositories: Repositories,
  found: FoundContent,
  changes: ContentChanges,
): Promise<
  Result<
    Content,
    ServiceError<"version_conflict" | "not_found" | "media_not_found">
  >
> {
  const { content } = found;
  const updated = await repositories.contents.update(
    content.id,
    content.locale,
    changes,
    content.version,
  );
  return updated.ok ? ok(applyChanges(found, changes)) : updated;
}

/** 書き込んだあとのコンテンツ */
const applyChanges = (
  { collection, content }: FoundContent,
  changes: ContentChanges,
): Content =>
  fitToFields(collection, {
    ...content,
    ...changes,
    version: content.version + 1,
  });

/**
 * 送られてきた中身の大きさと、フィールド定義に沿っているかを確かめる（必須などは `stage` が `publish` のときだけ）。定義にない項目は、黙って捨てると入力が消えたことに気づけないので拒否する
 * （`createContentDataSchema` が取り除くのは、保存済みの下書きに残った、消したフィールドの値のため）
 */
function parseSentData(
  { fields }: Collection,
  data: Readonly<Record<string, unknown>>,
  stage: ContentStage,
): Result<
  ContentData,
  ServiceError<"content_too_large" | "validation_failed">
> {
  if (!fitsContentDataLimit(data)) {
    return err({
      code: "content_too_large",
      details: { maxBytes: maxContentDataBytes },
    });
  }
  const parsed = v.safeParse(createContentDataSchema(fields, stage), data);
  const fieldIds = new Set(fields.map(({ id }) => id));
  const issues = [
    ...(parsed.issues ?? []).map(({ path, message }) => ({
      path: path?.map(({ key }) => key) ?? [],
      message,
    })),
    ...Object.keys(data)
      .filter((key) => !fieldIds.has(key))
      .map((key) => ({
        path: [key],
        message: "The collection does not have this field.",
      })),
  ];
  return parsed.success && issues.length === 0
    ? ok(parsed.output)
    : err({ code: "validation_failed", details: { issues } });
}

async function findContent(
  repositories: Repositories,
  collectionName: string,
  id: string,
): Promise<FoundContent | null> {
  const collection = await repositories.collections.findByName(collectionName);
  if (!collection) return null;
  const content = await repositories.contents.findById(
    collection.id,
    id,
    await repositories.settings.getDefaultLocale(),
  );
  return content && { collection, content };
}

/** 中身を、今のフィールド定義にあるものだけにする。消したフィールドの値は DB に残っていても返さない（ADR 0011 の論点 5） */
function fitToFields(
  { fields }: Pick<Collection, "fields">,
  content: Content,
): Content {
  return {
    ...content,
    draft: content.draft && pickFields(fields, content.draft),
    published: content.published && pickFields(fields, content.published),
  };
}
