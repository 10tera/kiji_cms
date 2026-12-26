import { useState } from "react";
import type { CollectionSummary } from "@/data/collections";
import { errorMessage } from "@/shared/lib/error-message";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { EditCollectionDialog } from "./EditCollectionDialog";
import { messages } from "./messages";
import type { UpdateCollectionInput } from "./use-update-collection";

interface CollectionListProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collections: readonly CollectionSummary[] | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  /** 見出しの横に出す操作（作成のボタンなど） */
  actions?: React.ReactNode;
  /** 表示名と名前の変更を保存する。失敗したら例外を投げる */
  onUpdate: (input: UpdateCollectionInput) => Promise<unknown>;
}

/** コレクションの一覧の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function CollectionList({ actions, ...props }: CollectionListProps) {
  const text = useMessages(messages);
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold">{text.title}</h1>
        {actions}
      </div>
      <CollectionListBody {...props} />
    </div>
  );
}

function CollectionListBody({
  collections,
  error,
  onRetry,
  onUpdate,
}: Omit<CollectionListProps, "actions">) {
  const text = useMessages(messages);
  // 一度取れていれば、取り直しに失敗しても一覧を消さない
  if (collections) {
    return <CollectionTable collections={collections} onUpdate={onUpdate} />;
  }
  if (error) {
    return (
      <div role="alert" className="grid justify-items-start gap-3">
        <p>{errorMessage(error)}</p>
        <Button variant="outline" onClick={onRetry}>
          {text.retry}
        </Button>
      </div>
    );
  }
  return <output className="text-muted-foreground">{text.loading}</output>;
}

function CollectionTable({
  collections,
  onUpdate,
}: {
  collections: readonly CollectionSummary[];
  onUpdate: CollectionListProps["onUpdate"];
}) {
  const text = useMessages(messages);
  // 編集を始めたときのコレクション。閉じる動きの間も中身を出しておくために、開いているかとは別に持つ。
  // ダイアログを行の中に置くと、取り直しで行が消えたときに（ほかの人が削除したなど）、理由を見せないまま閉じてしまう
  // session は開くたびに変わる番号。閉じる動きの途中で開き直しても、前の入力を引き継がないように key にする
  const [editing, setEditing] = useState<{
    collection: CollectionSummary;
    session: number;
  }>();
  const [editOpen, setEditOpen] = useState(false);
  return (
    <>
      <Table>
        {/* 見出しと同じ内容なので、画面には出さずに読み上げにだけ使う */}
        <TableCaption className="sr-only">{text.caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{text.columns.label}</TableHead>
            <TableHead>{text.columns.name}</TableHead>
            <TableHead>{text.columns.kind}</TableHead>
            <TableHead className="text-right">{text.columns.actions}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {collections.map((collection) => (
            <TableRow key={collection.id}>
              <TableCell className="font-medium">{collection.label}</TableCell>
              <TableCell className="font-mono">{collection.name}</TableCell>
              <TableCell>{text.kinds[collection.kind]}</TableCell>
              <TableCell className="text-right">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={formatMessage(text.edit.openLabel, {
                    label: collection.label,
                  })}
                  onClick={() => {
                    setEditing((previous) => ({
                      collection,
                      session: (previous?.session ?? 0) + 1,
                    }));
                    setEditOpen(true);
                  }}
                >
                  {text.edit.open}
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {collections.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={4}
                className="h-24 text-center text-muted-foreground"
              >
                {text.empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {editing && (
        <EditCollectionDialog
          key={editing.session}
          collection={editing.collection}
          open={editOpen}
          onOpenChange={setEditOpen}
          onUpdate={onUpdate}
        />
      )}
    </>
  );
}
