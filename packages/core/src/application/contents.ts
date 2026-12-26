import * as v from "valibot";
import type { Clock } from "../domain/adapters";
import type { Collection } from "../domain/collection";
import type {
  Content,
  ContentListParams,
  ContentPage,
  NewContentInput,
} from "../domain/content";
import {
  type ContentData,
  createContentDataSchema,
  fillInitialValues,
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

/** コレクションの中の 1 ページ分と、総件数 */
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
  const { contents, totalCount } = await repositories.contents.list({
    collectionId: collection.id,
    locale: await repositories.settings.getDefaultLocale(),
    status,
    ...orders,
    limit,
    offset: (page - 1) * limit,
  });
  return ok({
    contents: contents.map((content) => fitToFields(collection, content)),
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
  { slug, data }: NewContentInput,
): Promise<
  Result<
    Content,
    ServiceError<
      | "forbidden"
      | "not_found"
      | "invalid_request"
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
  if (!collection) {
    return err({ code: "not_found" });
  }
  // オブジェクト形式は `/v1/:collection` で引き、スラッグを持たない（ADR 0010）。黙って捨てると、効いたと誤解させる
  if (collection.kind === "object" && slug !== undefined) {
    return err({
      code: "invalid_request",
      details: {
        issues: [
          {
            path: ["slug"],
            message: "Content of an object collection cannot have a slug.",
          },
        ],
      },
    });
  }
  const draft = parseSentData(
    collection,
    fillInitialValues(collection.fields, data),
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

/**
 * 送られてきた中身を、下書きとして確かめる。定義にない項目は、黙って捨てると入力が消えたことに気づけないので拒否する
 * （`createContentDataSchema` が取り除くのは、保存済みの下書きに残った、消したフィールドの値のため）
 */
function parseSentData(
  { fields }: Collection,
  data: Readonly<Record<string, unknown>>,
): Result<ContentData, ServiceError<"validation_failed">> {
  const parsed = v.safeParse(createContentDataSchema(fields, "draft"), data);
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
): Promise<{ collection: Collection; content: Content } | null> {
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
function fitToFields({ fields }: Collection, content: Content): Content {
  return {
    ...content,
    draft: content.draft && pickFields(fields, content.draft),
    published: content.published && pickFields(fields, content.published),
  };
}
