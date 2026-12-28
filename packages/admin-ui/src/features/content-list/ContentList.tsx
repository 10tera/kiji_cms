import { type ContentStatus, contentStatuses } from "@kiji/core";
import type { CollectionDetail } from "@/data/collections";
import type { ContentPage } from "@/data/contents";
import { errorMessage } from "@/shared/lib/error-message";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import { LoadingMessage } from "@/shared/ui/loading-message";
import { PageNavigation } from "@/shared/ui/page-navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { emptyMessage } from "./content-columns";
import { ContentTable } from "./ContentTable";
import { messages } from "./messages";

interface ContentListProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collection: CollectionDetail | undefined;
  /** 一覧の 1 ページ。取れていなければ undefined */
  page: ContentPage | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  /** 絞り込んでいる状態。絞り込んでいなければ undefined */
  status: ContentStatus | undefined;
  onStatusChange: (status: ContentStatus | undefined) => void;
  /** コンテンツを開くリンク。URL を知っているルートが作る */
  renderContentLink: (id: string, title: string) => React.ReactNode;
  /** 作成の画面を開くリンク */
  createLink: React.ReactNode;
}

/** リスト形式のコンテンツの一覧の画面（オブジェクト形式には一覧がない。ADR 0010）。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function ContentList({
  collection,
  page,
  error,
  onRetry,
  onPageChange,
  status,
  onStatusChange,
  renderContentLink,
  createLink,
}: ContentListProps) {
  const text = useMessages(messages);
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold wrap-anywhere">
          {collection
            ? formatMessage(text.titleOf, { label: collection.label })
            : text.title}
        </h1>
        {collection && createLink}
      </div>
      {collection ? (
        <>
          <ContentTable
            key={collection.id}
            collection={collection}
            contents={page?.contents}
            emptyMessage={emptyMessage(
              page?.totalCount ?? 0,
              status && text.statuses[status],
            )}
            renderContentLink={renderContentLink}
            toolbar={
              <StatusFilter status={status} onStatusChange={onStatusChange} />
            }
          >
            <Unavailable error={error} onRetry={onRetry} />
          </ContentTable>
          {page && <PageNavigation {...page} onPageChange={onPageChange} />}
        </>
      ) : (
        <Unavailable error={error} onRetry={onRetry} />
      )}
    </div>
  );
}

/** 読み込み中か、取得に失敗したときの表示 */
function Unavailable({
  error,
  onRetry,
}: Pick<ContentListProps, "error" | "onRetry">) {
  const text = useMessages(messages);
  return error ? (
    <div role="alert" className="grid justify-items-start gap-3">
      <p>{errorMessage(error)}</p>
      <Button variant="outline" onClick={onRetry}>
        {text.retry}
      </Button>
    </div>
  ) : (
    <LoadingMessage />
  );
}

const ALL = "all";

/** 状態での絞り込み。「公開中」には、下書きのあるものも含む（API の `status` と同じ） */
function StatusFilter({
  status,
  onStatusChange,
}: Pick<ContentListProps, "status" | "onStatusChange">) {
  const text = useMessages(messages);
  const options = [
    { value: ALL, label: text.allStatuses },
    ...contentStatuses.map((value) => ({
      value,
      label: text.statuses[value],
    })),
  ];
  return (
    <Select
      items={options}
      value={status ?? ALL}
      onValueChange={(next) =>
        onStatusChange(contentStatuses.find((value) => value === next))
      }
    >
      <SelectTrigger aria-label={text.filterByStatus}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent aria-label={text.filterByStatus}>
        {options.map(({ value, label }) => (
          <SelectItem key={value} value={value}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
