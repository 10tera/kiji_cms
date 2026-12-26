import type { PublishedContent } from "../domain/content";
import { toPublicData } from "../domain/content-data";
import type { PublicRepositories } from "../domain/repositories";
import { err, ok, type Result, type ServiceError } from "../domain/result";

// 公開 API のための読み取りのサービス（ADR 0010・0011・0016）。公開中の中身だけを、既定のロケールで返す（MVP。ADR 0018）

/**
 * 公開中のコンテンツ 1 件。`collectionName` は URL に使う名前。リスト形式はスラッグを渡し、オブジェクト形式は null を渡す。
 * 見つからない理由（コレクションがない・形式が違う・記事がない・公開していない）は区別しない。
 * 区別すると、下書きがあることが外から分かってしまう。
 * `requestedLocales` はリクエストで指定されたロケール（なければ空）。既定のロケールのほかは、対応するまで（Phase 2）
 * `invalid_request` で断る。無視すると、別の言語のページに既定のロケールの中身が黙って混ざる（ADR 0018 の論点 2）
 */
export async function getPublishedContent(
  { repositories }: { repositories: PublicRepositories },
  collectionName: string,
  slug: string | null,
  requestedLocales: readonly string[],
): Promise<
  Result<PublishedContent, ServiceError<"invalid_request" | "not_found">>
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
  if (!collection || (collection.kind === "object") !== (slug === null)) {
    return err({ code: "not_found" });
  }
  const content = await repositories.contents.findPublished(
    collection.id,
    slug,
    locale,
  );
  return content
    ? ok({ ...content, data: toPublicData(collection.fields, content.data) })
    : err({ code: "not_found" });
}
