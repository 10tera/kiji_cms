import { mediaFileUrl, type MediaPage, type MediaSummary } from "@/data/media";
import { errorMessage } from "@/shared/lib/error-message";
import { formatFileSize } from "@/shared/lib/format-file-size";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import { PageNavigation } from "@/shared/ui/page-navigation";
import { messages } from "./messages";

interface MediaBrowserProps {
  /** 一覧の 1 ページ。取れていなければ undefined（読み込み中か、取得に失敗した） */
  page: MediaPage | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  /** 画像 1 枚を開くリンクか、選ぶボタン。使う側が作る */
  renderMediaLink: (id: string, children: React.ReactNode) => React.ReactNode;
  /** アップロードの部品 */
  uploader: React.ReactNode;
  /** 取得の失敗の文言。画面に合わせた案内にするときに渡す */
  describeError?: (error: unknown) => string;
}

/** メディアの一覧の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function MediaList(props: MediaBrowserProps) {
  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-bold">{useMessages(messages).title}</h1>
      <MediaBrowser {...props} />
    </div>
  );
}

/** 画像の一覧とアップロード。画面と、画像を選ぶダイアログで使う */
export function MediaBrowser({
  page,
  error,
  onRetry,
  onPageChange,
  renderMediaLink,
  uploader,
  describeError = errorMessage,
}: MediaBrowserProps) {
  const text = useMessages(messages);
  return (
    <div className="grid gap-4">
      {uploader}
      {/* 前に取れた一覧が出ていても、取り直しに失敗したことが分かるようにする */}
      {error ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{describeError(error)}</p>
          <Button variant="outline" onClick={onRetry}>
            {text.retry}
          </Button>
        </div>
      ) : null}
      {page ? (
        <>
          {page.media.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">
              {page.totalCount === 0 ? text.empty : text.emptyPage}
            </p>
          ) : (
            <ul
              aria-label={text.listLabel}
              className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-4"
            >
              {page.media.map((media) => (
                <li key={media.id} className="grid content-start gap-1 text-sm">
                  {renderMediaLink(media.id, <Thumbnail media={media} />)}
                  <p className="text-muted-foreground">
                    {formatMessage(text.summary, {
                      width: media.width,
                      height: media.height,
                      size: formatFileSize(media.size),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <PageNavigation {...page} onPageChange={onPageChange} />
        </>
      ) : (
        !error && (
          <output className="text-muted-foreground">{text.loading}</output>
        )
      )}
    </div>
  );
}

function Thumbnail({ media }: { media: MediaSummary }) {
  return (
    <>
      {/* 元の大きさの画像を読むので、見えるまで読み込まない（ADR 0028）。名前は下に出すので、読み上げでは重ねない */}
      <img
        src={mediaFileUrl(media.id)}
        alt=""
        loading="lazy"
        className="mb-1 aspect-square w-full rounded-md bg-muted object-contain"
      />
      <span className="line-clamp-2 wrap-anywhere">{media.filename}</span>
    </>
  );
}
