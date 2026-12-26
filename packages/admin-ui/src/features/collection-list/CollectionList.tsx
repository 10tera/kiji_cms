import { useRef, useState } from "react";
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
import { DeleteCollectionDialog } from "./DeleteCollectionDialog";
import { EditCollectionDialog } from "./EditCollectionDialog";
import { messages } from "./messages";
import type { DeleteCollectionInput } from "./use-delete-collection";
import type { UpdateCollectionInput } from "./use-update-collection";

interface CollectionListProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collections: readonly CollectionSummary[] | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  /** 見出しの横に出す操作（作成のボタンなど） */
  actions?: React.ReactNode;
  /** 行の操作の先頭に出す、ほかの画面へのリンク。URL を知っているのはルートなので、受け取って出すだけにする */
  renderRowLinks?: (collection: CollectionSummary) => React.ReactNode;
  /** 表示名と名前の変更を保存する。失敗したら例外を投げる */
  onUpdate: (input: UpdateCollectionInput) => Promise<unknown>;
  /** コレクションを中身ごと削除する。失敗したら例外を投げる */
  onDelete: (input: DeleteCollectionInput) => Promise<unknown>;
}

interface HeadingRefProps {
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

/** コレクションの一覧の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function CollectionList({ actions, ...props }: CollectionListProps) {
  const text = useMessages(messages);
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        {/* 行を消したあとにフォーカスを移せるように、tabIndex を付ける */}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="text-xl font-bold outline-none"
        >
          {text.title}
        </h1>
        {actions}
      </div>
      <CollectionListBody {...props} headingRef={headingRef} />
    </div>
  );
}

function CollectionListBody({
  collections,
  error,
  onRetry,
  ...tableProps
}: Omit<CollectionListProps, "actions"> & HeadingRefProps) {
  const text = useMessages(messages);
  // 一度取れていれば、取り直しに失敗しても一覧を消さない
  if (collections) {
    return <CollectionTable collections={collections} {...tableProps} />;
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

/**
 * 行のボタンから開くダイアログの状態。ダイアログは行の外に置く
 * （行の中に置くと、取り直しで行が消えたときに（ほかの人が削除したなど）、理由を見せないまま閉じてしまう）
 */
function useCollectionDialog() {
  // 開いたときのコレクション。閉じる動きの間も中身を出しておくために、開いているかとは別に持つ。
  // session は開くたびに変わる番号。閉じる動きの途中で開き直しても、前の入力を引き継がないように key にする
  const [target, setTarget] = useState<{
    collection: CollectionSummary;
    session: number;
  }>();
  const [open, setOpen] = useState(false);
  return {
    target,
    open,
    setOpen,
    openFor: (collection: CollectionSummary) => {
      setTarget((previous) => ({
        collection,
        session: (previous?.session ?? 0) + 1,
      }));
      setOpen(true);
    },
  };
}

function CollectionTable({
  collections,
  onUpdate,
  onDelete,
  renderRowLinks,
  headingRef,
}: Pick<CollectionListProps, "onUpdate" | "onDelete" | "renderRowLinks"> &
  HeadingRefProps & {
    collections: readonly CollectionSummary[];
  }) {
  const text = useMessages(messages);
  const editDialog = useCollectionDialog();
  const deleteDialog = useCollectionDialog();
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
                {renderRowLinks?.(collection)}
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={formatMessage(text.edit.openLabel, {
                    label: collection.label,
                  })}
                  onClick={() => editDialog.openFor(collection)}
                >
                  {text.edit.open}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={formatMessage(text.delete.openLabel, {
                    label: collection.label,
                  })}
                  onClick={() => deleteDialog.openFor(collection)}
                >
                  {text.delete.open}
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
      {editDialog.target && (
        <EditCollectionDialog
          key={editDialog.target.session}
          collection={editDialog.target.collection}
          open={editDialog.open}
          onOpenChange={editDialog.setOpen}
          onUpdate={onUpdate}
        />
      )}
      {deleteDialog.target && (
        <DeleteCollectionDialog
          key={deleteDialog.target.session}
          collection={deleteDialog.target.collection}
          open={deleteDialog.open}
          onOpenChange={deleteDialog.setOpen}
          onDelete={onDelete}
          fallbackFocusRef={headingRef}
        />
      )}
    </>
  );
}
