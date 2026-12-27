import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { lastPageOf } from "@/shared/lib/last-page";
import { Button } from "@/shared/ui/button";
import { messages } from "./messages";

interface PageNavigationProps {
  /** 今のページ（1 から） */
  page: number;
  /** 1 ページの件数 */
  limit: number;
  totalCount: number;
  onPageChange: (page: number) => void;
}

/** 一覧のページ送り。1 ページに収まるなら出さない */
export function PageNavigation({
  page,
  limit,
  totalCount,
  onPageChange,
}: PageNavigationProps) {
  const text = useMessages(messages);
  const pageCount = lastPageOf({ totalCount, limit });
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
