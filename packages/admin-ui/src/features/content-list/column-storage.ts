import * as v from "valibot";
import type { ColumnVisibility } from "./content-columns";

// 表示する列の選択は、コレクションごとに localStorage に覚える（ADR 0029）。使えない環境（Cookie をすべてブロックしている、
// 容量の上限など）では、読むだけで例外になることがある。覚えられなくても一覧は使えるので、例外にしない

type ColumnStorage = Pick<Storage, "getItem" | "setItem">;

const chosenSchema = v.record(v.string(), v.boolean());

/** 名前は変えられ、消した名前は使い回せるので、コレクションの ID で分ける */
const storageKey = (collectionId: string) =>
  `kiji:content-columns:${collectionId}`;

/** 選んだ列を読む。選んでいないか、読めなければ undefined */
export function loadColumns(
  collectionId: string,
  storage: () => ColumnStorage = () => localStorage,
): ColumnVisibility | undefined {
  try {
    const saved = storage().getItem(storageKey(collectionId));
    const parsed = v.safeParse(chosenSchema, JSON.parse(saved ?? "null"));
    return parsed.success ? parsed.output : undefined;
  } catch {
    return undefined;
  }
}

/** 選んだ列を覚える */
export function saveColumns(
  collectionId: string,
  visibility: ColumnVisibility,
  storage: () => ColumnStorage = () => localStorage,
): void {
  try {
    storage().setItem(storageKey(collectionId), JSON.stringify(visibility));
  } catch {
    // 画面を開いている間の選択は、コンポーネントが持っている
  }
}
