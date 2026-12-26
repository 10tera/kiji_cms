import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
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
import { messages } from "./messages";

interface SchemaEditorProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collection: CollectionDetail | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
}

/** コレクションのフィールドの定義の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function SchemaEditor({
  collection,
  error,
  onRetry,
}: SchemaEditorProps) {
  const text = useMessages(messages);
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
      >
        <FieldTable fields={collection.fields} />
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
        <output className="text-muted-foreground">{text.loading}</output>
      )}
    </SchemaEditorFrame>
  );
}

function SchemaEditorFrame({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-bold wrap-anywhere">{title}</h1>
      {children}
    </div>
  );
}

function FieldTable({ fields }: Pick<CollectionDetail, "fields">) {
  const text = useMessages(messages);
  return (
    <Table>
      {/* 見出しと同じ内容なので、画面には出さずに読み上げにだけ使う */}
      <TableCaption className="sr-only">{text.caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{text.columns.label}</TableHead>
          <TableHead>{text.columns.id}</TableHead>
          <TableHead>{text.columns.type}</TableHead>
          <TableHead>{text.columns.required}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {fields.map((field) => (
          <TableRow key={field.id}>
            <TableCell className="font-medium">{field.label}</TableCell>
            <TableCell className="font-mono">{field.id}</TableCell>
            <TableCell>{text.types[field.type]}</TableCell>
            <TableCell>
              {field.required ? text.required : text.optional}
            </TableCell>
          </TableRow>
        ))}
        {fields.length === 0 && (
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
  );
}
