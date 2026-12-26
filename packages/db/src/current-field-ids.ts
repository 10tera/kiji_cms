import { type SQL, sql } from "drizzle-orm";
import { collections } from "./schema";

/**
 * コレクションに今あるフィールドの ID を選ぶ文。記事の JSON には消したフィールドの値も残るので、使用箇所を記録するときに絞り込む（ADR 0026）。
 * 使う側と同じ文や `batch` の中で読む。アプリで先に読むと、その間にフィールドが消されたときに、消したフィールドの分も記録してしまう
 */
export function selectCurrentFieldIds(collectionId: SQL): SQL {
  return sql`SELECT json_extract(definition.value, '$.id') AS id FROM ${collections}, json_each(${collections.fields}) AS definition WHERE ${collections.id} = ${collectionId}`;
}
