import type { CollectionSummary } from "@/data/collections";
import { errorMessage } from "@/shared/lib/error-message";
import { useMessages } from "@/shared/lib/i18n";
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

interface CollectionListProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collections: readonly CollectionSummary[] | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  /** 見出しの横に出す操作（作成のボタンなど） */
  actions?: React.ReactNode;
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
}: Omit<CollectionListProps, "actions">) {
  const text = useMessages(messages);
  // 一度取れていれば、取り直しに失敗しても一覧を消さない
  if (collections) {
    return <CollectionTable collections={collections} />;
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
}: {
  collections: readonly CollectionSummary[];
}) {
  const text = useMessages(messages);
  return (
    <Table>
      {/* 見出しと同じ内容なので、画面には出さずに読み上げにだけ使う */}
      <TableCaption className="sr-only">{text.caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{text.columns.label}</TableHead>
          <TableHead>{text.columns.name}</TableHead>
          <TableHead>{text.columns.kind}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {collections.map((collection) => (
          <TableRow key={collection.id}>
            <TableCell className="font-medium">{collection.label}</TableCell>
            <TableCell className="font-mono">{collection.name}</TableCell>
            <TableCell>{text.kinds[collection.kind]}</TableCell>
          </TableRow>
        ))}
        {collections.length === 0 && (
          <TableRow>
            <TableCell
              colSpan={3}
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
