import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  Navigate,
  useBlocker,
} from "@tanstack/react-router";
import * as v from "valibot";
import { mediaListQueryOptions } from "@/data/media";
import {
  MediaList,
  MediaUploader,
  useUploadMedia,
} from "@/features/media-library";
import { useMessages } from "@/shared/lib/i18n";
import { lastPageOf } from "@/shared/lib/last-page";
import { messages } from "../-messages";

const searchSchema = v.object({
  // URL を手で書き換えて壊れていても、画面を出せるように 1 ページ目にする
  page: v.optional(
    v.fallback(v.pipe(v.number(), v.integer(), v.minValue(1)), 1),
  ),
});

export const Route = createFileRoute("/media/")({
  validateSearch: searchSchema,
  component: Media,
});

function Media() {
  const text = useMessages(messages);
  const { page = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data, error, refetch, isSuccess, fetchStatus } = useQuery(
    mediaListQueryOptions(page),
  );
  const lastPage = data && lastPageOf(data);
  // 画像を消したあとで「戻る」で開いたときなど、件数が減ってなくなったページ
  const pageGone = lastPage !== undefined && page > lastPage;
  const {
    maxSize,
    refetchMaxSize,
    uploads,
    isUploading,
    upload,
    retry,
    clear,
  } = useUploadMedia();
  useBlocker({
    // ページ送りでは画面が残るので、聞かない
    shouldBlockFn: ({ current, next }) =>
      isUploading &&
      current.pathname !== next.pathname &&
      !window.confirm(text.leaveUploading),
    // タブを閉じるときの確認は、画面を離れたあとも要るので、useUploadMedia が出す
    enableBeforeUnload: false,
  });
  return (
    <>
      {/* 前に取った件数は古いかもしれないので、取り直しに成功してから移る（失敗したら、その理由を出す） */}
      {pageGone && isSuccess && fetchStatus === "idle" && (
        <Navigate
          to="/media"
          search={{ page: lastPage }}
          // 戻るボタンで、なくなったページに戻らないようにする
          replace
        />
      )}
      <MediaList
        page={pageGone ? undefined : data}
        error={error}
        onRetry={() => {
          void refetch();
          refetchMaxSize();
        }}
        onPageChange={(next) => void navigate({ search: { page: next } })}
        renderMediaLink={(id, children) => (
          <Link
            to="/media/$id"
            params={{ id }}
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {children}
          </Link>
        )}
        uploader={
          <MediaUploader
            maxSize={maxSize}
            uploads={uploads}
            isUploading={isUploading}
            onUpload={upload}
            onRetry={retry}
            onClear={clear}
          />
        }
      />
    </>
  );
}
