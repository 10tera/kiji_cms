import type { CollectionDetail } from "@/data/collections";
import type { ContentPage } from "@/data/contents";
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
import { contentTitle } from "./content-title";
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
  /** コンテンツを開くリンク。URL を知っているルートが作る */
  renderContentLink: (id: string, title: string) => React.ReactNode;
  /** 作成の画面を開くリンク。作れないときは出さない */
  createLink: React.ReactNode;
}

/** コンテンツの一覧の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function ContentList({
  collection,
  page,
  error,
  onRetry,
  onPageChange,
  renderContentLink,
  createLink,
}: ContentListProps) {
  const text = useMessages(messages);
  // オブジェクト形式は 1 件しか作れない（ADR 0010）
  const canCreate = collection?.kind === "list" || page?.totalCount === 0;
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-bold wrap-anywhere">
          {collection
            ? formatMessage(text.titleOf, { label: collection.label })
            : text.title}
        </h1>
        {collection && canCreate && createLink}
      </div>
      {collection && page ? (
        <>
          <ContentTable
            collection={collection}
            page={page}
            renderContentLink={renderContentLink}
          />
          <Pages page={page} onPageChange={onPageChange} />
        </>
      ) : error ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{errorMessage(error)}</p>
          <Button variant="outline" onClick={onRetry}>
            {text.retry}
          </Button>
        </div>
      ) : (
        <output className="text-muted-foreground">{text.loading}</output>
      )}
    </div>
  );
}

function ContentTable({
  collection,
  page,
  renderContentLink,
}: {
  collection: CollectionDetail;
  page: ContentPage;
  renderContentLink: ContentListProps["renderContentLink"];
}) {
  const text = useMessages(messages);
  const hasSlug = collection.kind === "list";
  return (
    <Table>
      {/* 見出しと同じ内容なので、画面には出さずに読み上げにだけ使う */}
      <TableCaption className="sr-only">{text.caption}</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{text.columns.title}</TableHead>
          {hasSlug && <TableHead>{text.columns.slug}</TableHead>}
          <TableHead>{text.columns.status}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {page.contents.map((content) => (
          <TableRow key={content.id}>
            <TableCell className="min-w-48 font-medium wrap-anywhere whitespace-normal">
              {renderContentLink(
                content.id,
                contentTitle(collection.fields, content) ?? text.untitled,
              )}
            </TableCell>
            {hasSlug && (
              <TableCell className="font-mono">{content.slug}</TableCell>
            )}
            <TableCell>{text.statuses[content.status]}</TableCell>
          </TableRow>
        ))}
        {page.contents.length === 0 && (
          <TableRow>
            <TableCell
              colSpan={hasSlug ? 3 : 2}
              className="h-24 text-center text-muted-foreground"
            >
              {page.totalCount === 0 ? text.empty : text.emptyPage}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}

function Pages({
  page: { page, limit, totalCount },
  onPageChange,
}: Pick<ContentListProps, "onPageChange"> & { page: ContentPage }) {
  const text = useMessages(messages);
  const pageCount = Math.max(1, Math.ceil(totalCount / limit));
  if (pageCount === 1 && page === 1) {
    return null;
  }
  return (
    <nav
      aria-label={text.pages.label}
      className="flex items-center justify-end gap-3 text-sm"
    >
      <span>
        {formatMessage(text.pages.position, { page, pageCount, totalCount })}
      </span>
      <Button
        variant="outline"
        disabled={page <= 1}
        focusableWhenDisabled
        // 件数が減って今のページがなくなっていたら、最後のページに戻す
        onClick={() => onPageChange(Math.min(page - 1, pageCount))}
      >
        {text.pages.previous}
      </Button>
      <Button
        variant="outline"
        disabled={page >= pageCount}
        focusableWhenDisabled
        onClick={() => onPageChange(page + 1)}
      >
        {text.pages.next}
      </Button>
    </nav>
  );
}
