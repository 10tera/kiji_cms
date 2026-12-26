import { parseResponse } from "hono/client";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import type { AdminApiClient } from "@/shared/infrastructure/admin-api";

export interface SaveContentInput {
  /** 編集を始めたときに見ていたコレクション */
  collection: Pick<CollectionDetail, "id" | "name">;
  /** 書き換えるコンテンツと、編集を始めたときの版。新しく作るときは undefined */
  content: Pick<ContentDetail, "id" | "version"> | undefined;
  /** 作るときに指定するスラッグ。省くと自動で振られる */
  slug: string | undefined;
  /** 中身の全体。省いた項目は値がなくなる */
  data: Readonly<Record<string, unknown>>;
  action: "draft" | "publish";
}

export interface SaveContentResult {
  saved: ContentDetail;
  /** 作成は済んだが、続けて行った公開に失敗したときの理由 */
  publishError?: unknown;
}

/**
 * 下書きとして保存するか、公開する。API は必ず下書きとして作るので（ADR 0015）、新しく作って公開するときは 2 回に分けて送る。
 * 2 回目だけが失敗したら、例外にせずに作ったものを返す（例外にすると、もう一度押したときに 2 つ目を作ってしまう）
 */
export async function saveContent(
  client: AdminApiClient,
  { collection, content, slug, data, action }: SaveContentInput,
): Promise<SaveContentResult> {
  const api = client.api.collections[":collection"].contents;
  if (content) {
    const request = {
      param: { collection: collection.name, id: content.id },
      json: { version: content.version, data },
    };
    return {
      saved: await parseResponse(
        action === "publish"
          ? api[":id"].publish.$post(request)
          : api[":id"].draft.$put(request),
      ),
    };
  }
  const created = await parseResponse(
    api.$post({
      param: { collection: collection.name },
      json: { collectionId: collection.id, slug, data },
    }),
  );
  if (action === "draft") {
    return { saved: created };
  }
  try {
    return {
      saved: await parseResponse(
        api[":id"].publish.$post({
          param: { collection: collection.name, id: created.id },
          json: { version: created.version },
        }),
      ),
    };
  } catch (error) {
    return { saved: created, publishError: error };
  }
}
