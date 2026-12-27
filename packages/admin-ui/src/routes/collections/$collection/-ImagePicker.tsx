import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useState } from "react";
import { mediaListQueryOptions } from "@/data/media";
import type {
  ContentEditorHandle,
  ImagePickerProps,
} from "@/features/content-editor";
import { MediaPickerDialog, useUploadMedia } from "@/features/media-library";
import { useMessages } from "@/shared/lib/i18n";
import { lastPageOf } from "@/shared/lib/last-page";
import { messages } from "../../-messages";
import type { LeaveGuardHandle } from "./-LeaveGuard";

// 記事の編集中なので、ログインが切れても読み込み直さない（入力が消える。ADR 0030）
const meta = { keepPageOnUnauthenticated: true };

/** 記事の編集画面で、メディアの一覧から画像を選ぶ */
export function ImagePicker({
  editorRef,
  guardRef,
  open,
  ...props
}: ImagePickerProps & {
  editorRef: React.RefObject<ContentEditorHandle | null>;
  guardRef: React.RefObject<LeaveGuardHandle | null>;
}) {
  const text = useMessages(messages);
  const [page, setPage] = useState(1);
  const { data, error, refetch, isSuccess, fetchStatus } = useQuery({
    ...mediaListQueryOptions(page),
    enabled: open,
    placeholderData: keepPreviousData,
    meta,
  });
  // 件数が減ってなくなったページなら、メディアの画面と同じく、画像のある最後のページに移る
  const lastPage = data && lastPageOf(data);
  if (
    lastPage !== undefined &&
    page > lastPage &&
    isSuccess &&
    fetchStatus === "idle"
  ) {
    setPage(lastPage);
  }
  const uploading = useUploadMedia(meta);
  useBlocker({
    // 保存していない変更があれば LeaveGuard が確認するので、2 回は聞かない。確認の順は決まっていないので、
    // これから聞く場合（変更がある）と、もう聞いた場合の両方を見る
    shouldBlockFn: () =>
      uploading.isUploading &&
      !editorRef.current?.hasUnsavedChanges() &&
      !guardRef.current?.hasAsked() &&
      !window.confirm(text.leaveUploading),
    // タブを閉じるときの確認は、useUploadMedia が出す
    enableBeforeUnload: false,
  });
  return (
    <MediaPickerDialog
      {...props}
      open={open}
      page={data}
      error={error}
      onRetry={() => void refetch()}
      onPageChange={setPage}
      uploading={{
        ...uploading,
        upload: (files) => {
          // 送った画像は 1 ページ目の先頭に出る
          setPage(1);
          uploading.upload(files);
        },
        retry: (upload) => {
          setPage(1);
          uploading.retry(upload);
        },
      }}
    />
  );
}
