import { useState } from "react";
import { type MediaDetail, mediaFileUrl } from "@/data/media";
import { ApiError } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { formatFileSize } from "@/shared/lib/format-file-size";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import { LoadingMessage } from "@/shared/ui/loading-message";
import { DeleteMediaDialog } from "./DeleteMediaDialog";
import { messages } from "./messages";

type Usage = MediaDetail["usages"][number];

interface MediaDetailViewProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  media: MediaDetail | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  /** 削除する。失敗したら例外を投げる */
  onDelete: (id: string) => Promise<unknown>;
  /** 削除し終えたとき。使う側は、一覧の画面に移る */
  onDeleted: () => void;
  /** コンテンツを開くリンク。URL を知っているルートが作る */
  renderUsageLink: (usage: Usage, label: string) => React.ReactNode;
}

/** 画像 1 枚の画面。使っているコンテンツを見せ、使われていなければ削除できる */
export function MediaDetailView({
  media,
  error,
  onRetry,
  onDelete,
  onDeleted,
  renderUsageLink,
}: MediaDetailViewProps) {
  const text = useMessages(messages);
  const [deleting, setDeleting] = useState(false);
  // ほかの人が消していたら、前に取った内容を見せない
  const isGone = error instanceof ApiError && error.code === "not_found";
  if (!media || isGone) {
    return (
      <div className="grid gap-4">
        <h1 className="text-xl font-bold">{text.title}</h1>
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
      </div>
    );
  }
  return (
    <div className="grid justify-items-start gap-4">
      <h1 className="text-xl font-bold wrap-anywhere">{media.filename}</h1>
      <img
        src={mediaFileUrl(media.id)}
        alt={media.filename}
        width={media.width}
        height={media.height}
        className="h-auto max-h-[60vh] w-auto max-w-full rounded-md bg-muted object-contain"
      />
      <p className="text-sm text-muted-foreground">
        {formatMessage(text.summary, {
          width: media.width,
          height: media.height,
          size: formatFileSize(media.size),
        })}
      </p>
      <Usages media={media} renderUsageLink={renderUsageLink} />
      {media.usageCount === 0 && (
        <Button variant="destructive" onClick={() => setDeleting(true)}>
          {text.delete.open}
        </Button>
      )}
      <DeleteMediaDialog
        media={media}
        open={deleting}
        onOpenChange={setDeleting}
        onDelete={onDelete}
        onDeleted={onDeleted}
      />
    </div>
  );
}

function Usages({
  media: { usages, usageCount },
  renderUsageLink,
}: Pick<MediaDetailViewProps, "renderUsageLink"> & { media: MediaDetail }) {
  const text = useMessages(messages).usages;
  return (
    <section className="grid gap-2 text-sm">
      <h2 className="text-base font-bold">{text.title}</h2>
      {usageCount === 0 ? (
        <p>{text.none}</p>
      ) : (
        <>
          <ul className="grid gap-1">
            {usages.map((usage) => (
              <li key={usage.contentId} className="wrap-anywhere">
                {renderUsageLink(
                  usage,
                  // オブジェクト形式はスラッグがなく、1 件しかない
                  usage.slug === null
                    ? usage.collection.label
                    : formatMessage(text.item, {
                        collection: usage.collection.label,
                        slug: usage.slug,
                      }),
                )}
              </li>
            ))}
          </ul>
          {usageCount > usages.length && (
            <p>
              {formatMessage(text.more, { count: usageCount - usages.length })}
            </p>
          )}
          <p className="text-muted-foreground">{text.cannotDelete}</p>
        </>
      )}
    </section>
  );
}
