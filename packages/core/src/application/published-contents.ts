import type { Collection } from "../domain/collection";
import type {
  PublishedContent,
  PublishedContentPage,
  PublishedContentParams,
  PublishedListParams,
} from "../domain/content";
import { toPublicData } from "../domain/content-data";
import type { PublicRepositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";

// 公開 API のための読み取りのサービス（ADR 0010・0011・0016）。公開中の中身だけを、既定のロケールで返す（MVP。ADR 0018）。
// - `collectionName` は URL に使う名前
// - 見つからない理由（コレクションがない・形式が違う・記事がない・公開していない）は区別せず、どれも `not_found` にする。
//   区別すると、下書きがあることが外から分かってしまう
// - `locale` に既定のロケールのほかを指定されたら、対応するまで（Phase 2）
//   `invalid_request` で断る。無視すると、別の言語のページに既定のロケールの中身が黙って混ざる（ADR 0018 の論点 2）

type PublicReadError = ServiceError<"invalid_request" | "not_found">;

/** リスト形式のコレクションの、公開中のコンテンツ 1 件 */
export async function getPublishedContent(
  { repositories }: { repositories: PublicRepositories },
  collectionName: string,
  slug: string,
  { locale: requestedLocales }: PublishedContentParams,
): Promise<Result<PublishedContent, PublicReadError>> {
  const target = await findTarget(
    repositories,
    collectionName,
    requestedLocales,
  );
  if (!target.ok) return target;
  const { collection, locale } = target.value;
  if (collection.kind !== "list") {
    return err({ code: "not_found" });
  }
  return findContent(repositories, collection, slug, locale);
}

/**
 * コレクションの公開中のコンテンツ。リスト形式は一覧の 1 ページ分、オブジェクト形式はその 1 件（`params` は使わない）。
 * 公開中の記事がないとき、リスト形式は空の一覧、オブジェクト形式は `not_found` になる
 */
export async function getPublishedCollection(
  { repositories }: { repositories: PublicRepositories },
  collectionName: string,
  { locale: requestedLocales, orders, limit, offset }: PublishedListParams,
): Promise<
  Result<
    | { readonly kind: "object"; readonly content: PublishedContent }
    | { readonly kind: "list"; readonly page: PublishedContentPage },
    PublicReadError
  >
> {
  const target = await findTarget(
    repositories,
    collectionName,
    requestedLocales,
  );
  if (!target.ok) return target;
  const { collection, locale } = target.value;
  if (collection.kind === "object") {
    const found = await findContent(repositories, collection, null, locale);
    return found.ok ? ok({ kind: "object", content: found.value }) : found;
  }
  const { contents, totalCount } = await repositories.contents.listPublished({
    collectionId: collection.id,
    locale,
    ...orders,
    limit,
    offset,
  });
  return ok({
    kind: "list",
    page: {
      contents: contents.map((content) => fitToFields(collection, content)),
      totalCount,
    },
  });
}

async function findTarget(
  repositories: PublicRepositories,
  collectionName: string,
  requestedLocales: readonly string[],
): Promise<
  Result<{ collection: Collection; locale: string }, PublicReadError>
> {
  const [collection, locale] = await Promise.all([
    repositories.collections.findByName(collectionName),
    repositories.settings.getDefaultLocale(),
  ]);
  if (requestedLocales.some((requested) => requested !== locale)) {
    return err({
      code: "invalid_request",
      details: {
        issues: [
          {
            path: ["locale"],
            message: "Only the default locale is supported.",
          },
        ],
      },
    });
  }
  return collection ? ok({ collection, locale }) : err({ code: "not_found" });
}

async function findContent(
  repositories: PublicRepositories,
  collection: Collection,
  slug: string | null,
  locale: string,
): Promise<Result<PublishedContent, PublicReadError>> {
  const content = await repositories.contents.findPublished(
    collection.id,
    slug,
    locale,
  );
  return content
    ? ok(fitToFields(collection, content))
    : err({ code: "not_found" });
}

/** 中身を今のフィールド定義に合わせ、値がなければ既定値か null にする（ADR 0011 の論点 5） */
function fitToFields(
  { fields }: Collection,
  content: PublishedContent,
): PublishedContent {
  return { ...content, data: toPublicData(fields, content.data) };
}
