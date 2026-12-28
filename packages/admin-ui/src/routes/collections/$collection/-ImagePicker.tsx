import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useImperativeHandle, useState } from "react";
import { mediaListQueryOptions } from "@/data/media";
import type { ImagePickerProps } from "@/features/content-editor";
import { MediaPickerDialog, useUploadMedia } from "@/features/media-library";
import { lastPageOf } from "@/shared/lib/last-page";

// 記事の編集中なので、ログインが切れても読み込み直さない（入力が消える。ADR 0030）
const meta = { keepPageOnUnauthenticated: true };

export interface ImagePickerHandle {
  /** 画像を送っている途中か。離れるときの確認（LeaveGuard）が使う */
  isUploading: () => boolean;
}

/** 記事の編集画面で、メディアの一覧から画像を選ぶ */
export function ImagePicker({
  ref,
  open,
  ...props
}: ImagePickerProps & {
  ref?: React.Ref<ImagePickerHandle>;
}) {
  const [page, setPage] = useState(1);
  const { data, error, refetch, isSuccess, fetchStatus, isPlaceholderData } =
    useQuery({
      ...mediaListQueryOptions(page),
      enabled: open,
      placeholderData: keepPreviousData,
      meta,
    });
  // オフラインで取れないページに移ったら、前のページを出したままにせず、読み込めないことを伝える
  const isWaitingForNetwork = isPlaceholderData && fetchStatus === "paused";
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
  const uploading = useUploadMedia({ ...meta, enabled: open });
  const { isUploading } = uploading;
  useImperativeHandle(ref, () => ({ isUploading: () => isUploading }));
  return (
    <MediaPickerDialog
      {...props}
      open={open}
      page={isWaitingForNetwork ? undefined : data}
      error={error}
      onRetry={() => {
        void refetch();
        uploading.refetchMaxSize();
      }}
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
