import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useRef } from "react";
import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { useRowDialog } from "@/shared/lib/use-row-dialog";
import { Button } from "@/shared/ui/button";
import { FieldError } from "@/shared/ui/field";
import { LoadingMessage } from "@/shared/ui/loading-message";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { AddFieldDialog } from "./AddFieldDialog";
import type { RenderContentLink } from "./ConflictList";
import { DeleteFieldDialog } from "./DeleteFieldDialog";
import { EditFieldDialog } from "./EditFieldDialog";
import type { MoveDirection } from "./field-edits";
import { messages } from "./messages";
import type { RenderWithTimeZone } from "./time-zone";
import { useMoveField } from "./use-move-field";
import type { SaveFieldsInput } from "./use-save-fields";

interface SchemaEditorProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collection: CollectionDetail | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  /** フィールド定義を保存する。失敗したら例外を投げる */
  onSave: (input: SaveFieldsInput) => Promise<unknown>;
  /** 保存を断られたときに見せる記事の、編集画面を開くリンク。URL はルートが決める */
  renderContentLink: RenderContentLink;
  /** 日時のフィールドを追加・編集するときに使う、CMS のタイムゾーンの取得 */
  renderWithTimeZone: RenderWithTimeZone;
}

/** コレクションのフィールドの定義の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function SchemaEditor({
  collection,
  error,
  onRetry,
  onSave,
  renderContentLink,
  renderWithTimeZone,
}: SchemaEditorProps) {
  const text = useMessages(messages);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // 取り直しでコレクションがなくなったと分かったら、前に取れた内容は見せない（もうないものを、あるように見せてしまう）
  if (error instanceof ApiError && error.code === "not_found") {
    return (
      <SchemaEditorFrame title={text.title}>
        <p role="alert">{text.notFound}</p>
      </SchemaEditorFrame>
    );
  }
  // ほかの失敗では、一度取れていれば画面を消さない
  if (collection) {
    return (
      <SchemaEditorFrame
        title={formatMessage(text.titleOf, { label: collection.label })}
        headingRef={headingRef}
      >
        <FieldTable
          collection={collection}
          onSave={onSave}
          renderContentLink={renderContentLink}
          renderWithTimeZone={renderWithTimeZone}
          headingRef={headingRef}
        />
      </SchemaEditorFrame>
    );
  }
  return (
    <SchemaEditorFrame title={text.title}>
      {error ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{errorMessage(error)}</p>
          <Button variant="outline" onClick={onRetry}>
            {text.retry}
          </Button>
        </div>
      ) : (
        <LoadingMessage />
      )}
    </SchemaEditorFrame>
  );
}

function SchemaEditorFrame({
  title,
  headingRef,
  children,
}: {
  title: string;
  headingRef?: React.RefObject<HTMLHeadingElement | null>;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-4">
      <h1
        ref={headingRef}
        // フィールドを消したあとに、フォーカスを移す先にする
        tabIndex={-1}
        className="text-xl font-bold wrap-anywhere outline-none"
      >
        {title}
      </h1>
      {children}
    </div>
  );
}

function FieldTable({
  collection,
  onSave,
  renderContentLink,
  renderWithTimeZone,
  headingRef,
}: {
  collection: CollectionDetail;
  onSave: SchemaEditorProps["onSave"];
  renderContentLink: RenderContentLink;
  /** 日時のフィールドを追加・編集するときに使う、CMS のタイムゾーンの取得 */
  renderWithTimeZone: RenderWithTimeZone;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const text = useMessages(messages);
  // 編集を始めたときのコレクション（版を含む）も、フィールドと一緒に取っておく
  const editDialog = useRowDialog<{
    collection: CollectionDetail;
    field: CollectionDetail["fields"][number];
  }>();
  const addDialog = useRowDialog<{ collectionId: string }>();
  const deleteDialog = useRowDialog<{
    collectionId: string;
    field: CollectionDetail["fields"][number];
  }>();
  const { moving, status, error, clearError, move } = useMoveField(
    collection,
    onSave,
  );
  return (
    <>
      <FieldError>{error}</FieldError>
      {/* 変わったときに読み上げられるように、入れ物は最初から置いておく */}
      <output className="sr-only">{status}</output>
      <Button
        className="justify-self-start"
        // 並べ替えを保存している間に足すと、古い版を送って自分の更新と競合する
        disabled={moving}
        focusableWhenDisabled
        onClick={() => {
          clearError();
          addDialog.openFor({ collectionId: collection.id });
        }}
      >
        {text.add.open}
      </Button>
      <Table>
        {/* 見出しと同じ内容なので、画面には出さずに読み上げにだけ使う */}
        <TableCaption className="sr-only">{text.caption}</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>{text.columns.label}</TableHead>
            <TableHead>{text.columns.id}</TableHead>
            <TableHead>{text.columns.type}</TableHead>
            <TableHead>{text.columns.required}</TableHead>
            <TableHead className="text-right">{text.columns.actions}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {collection.fields.map((field, index) => (
            <TableRow key={field.id}>
              <TableCell className="font-medium">{field.label}</TableCell>
              <TableCell className="font-mono">{field.id}</TableCell>
              <TableCell>{text.types[field.type]}</TableCell>
              <TableCell>
                {field.required ? text.isRequired : text.optional}
              </TableCell>
              <TableCell className="text-right">
                <MoveButton
                  direction="up"
                  label={field.label}
                  atEdge={index === 0}
                  moving={moving}
                  onMove={() => void move(field, "up")}
                />
                <MoveButton
                  direction="down"
                  label={field.label}
                  atEdge={index === collection.fields.length - 1}
                  moving={moving}
                  onMove={() => void move(field, "down")}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={formatMessage(text.edit.openLabel, {
                    label: field.label,
                  })}
                  // 並べ替えを保存している間に開くと、古い版から編集を始めてしまう
                  disabled={moving}
                  focusableWhenDisabled
                  onClick={() => {
                    // 移動の失敗を残すと、このあとの編集が失敗したように見える
                    clearError();
                    editDialog.openFor({ collection, field });
                  }}
                >
                  {text.edit.open}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={formatMessage(text.delete.openLabel, {
                    label: field.label,
                  })}
                  disabled={moving}
                  focusableWhenDisabled
                  onClick={() => {
                    clearError();
                    deleteDialog.openFor({
                      collectionId: collection.id,
                      field,
                    });
                  }}
                >
                  {text.delete.open}
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {collection.fields.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={5}
                className="h-24 text-center text-muted-foreground"
              >
                {text.empty}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      {addDialog.target && (
        <AddFieldDialog
          key={addDialog.target.session}
          collection={collection}
          collectionId={addDialog.target.item.collectionId}
          open={addDialog.open}
          onOpenChange={addDialog.setOpen}
          onSave={onSave}
          renderWithTimeZone={renderWithTimeZone}
        />
      )}
      {editDialog.target && (
        <EditFieldDialog
          key={editDialog.target.session}
          collection={editDialog.target.item.collection}
          field={editDialog.target.item.field}
          open={editDialog.open}
          onOpenChange={editDialog.setOpen}
          onSave={onSave}
          renderContentLink={renderContentLink}
          renderWithTimeZone={renderWithTimeZone}
        />
      )}
      {deleteDialog.target && (
        <DeleteFieldDialog
          key={deleteDialog.target.session}
          collection={collection}
          collectionId={deleteDialog.target.item.collectionId}
          field={deleteDialog.target.item.field}
          open={deleteDialog.open}
          onOpenChange={deleteDialog.setOpen}
          onSave={onSave}
          fallbackFocusRef={headingRef}
        />
      )}
    </>
  );
}

function MoveButton({
  direction,
  label,
  atEdge,
  moving,
  onMove,
}: {
  direction: MoveDirection;
  /** 動かすフィールドの表示名 */
  label: string;
  /** これ以上その向きに動かせないか */
  atEdge: boolean;
  /** どれかのフィールドを動かしている途中か */
  moving: boolean;
  onMove: () => void;
}) {
  const text = useMessages(messages);
  const Icon = direction === "up" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={formatMessage(text.move[direction], { label })}
      disabled={atEdge || moving}
      // 押したあとも同じボタンに留まり、キーボードで続けて動かせるようにする
      focusableWhenDisabled
      // 動かすたびに全部のボタンがちらつかないように、薄くするのは端のものだけにする
      className={atEdge ? "opacity-50" : undefined}
      onClick={onMove}
    >
      <Icon aria-hidden />
    </Button>
  );
}
