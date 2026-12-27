import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { collectionQueryOptions } from "@/data/collections";
import { contentQueryOptions } from "@/data/contents";
import {
  ContentEditor,
  type ContentEditorHandle,
  useDeleteContent,
  useSaveContent,
  useUnpublishContent,
} from "@/features/content-editor";
import { ImagePicker, type ImagePickerHandle } from "./-ImagePicker";
import { LeaveGuard, type LeaveGuardHandle } from "./-LeaveGuard";

/** 記事 1 つの編集の画面。前後の移動先は、リスト形式とオブジェクト形式で違うので、使う側が決める */
export function EditContent({
  name,
  id,
  backLink,
  onDeleted,
}: {
  /** コレクションの名前 */
  name: string;
  id: string;
  backLink: React.ReactNode;
  /** 消し終えたあとの移動。この画面に残っているときだけ呼ぶ */
  onDeleted: () => void;
}) {
  const collection = useQuery({
    ...collectionQueryOptions(name),
    refetchOnReconnect: false,
  });
  const content = useQuery({
    ...contentQueryOptions(name, id),
    // 編集中の取り直しは使わないうえに、失敗すると ready が倒れて入力が消えるので、行わない
    refetchOnReconnect: false,
  });
  const saveContent = useSaveContent();
  const unpublishContent = useUnpublishContent();
  const deleteContent = useDeleteContent();
  const editorRef = useRef<ContentEditorHandle>(null);
  const pickerRef = useRef<ImagePickerHandle>(null);
  const guardRef = useRef<LeaveGuardHandle>(null);
  // フォームは開いたときの中身と版で始めるので、前に取った古いもので始めると、保存で必ず競合する。取り直しの成功を待つ
  // （isFetchedAfterMount は失敗でも true になる）
  const ready =
    collection.isFetchedAfterMount &&
    collection.isSuccess &&
    content.isFetchedAfterMount &&
    content.isSuccess;
  return (
    <div className="grid gap-4">
      {backLink}
      <LeaveGuard
        ref={guardRef}
        editorRef={editorRef}
        pickerRef={pickerRef}
        saveFailed={saveContent.isError}
      />
      <ContentEditor
        ref={editorRef}
        collection={ready ? collection.data : undefined}
        content={ready ? content.data : undefined}
        error={collection.error ?? content.error}
        onRetry={() => {
          void collection.refetch();
          void content.refetch();
        }}
        onSave={saveContent.mutateAsync}
        renderImagePicker={(props) => (
          <ImagePicker ref={pickerRef} {...props} />
        )}
        actions={{
          onUnpublish: unpublishContent.mutateAsync,
          onDelete: deleteContent.mutateAsync,
          onDeleted: () => guardRef.current?.moveWhenSettled(onDeleted),
        }}
      />
    </div>
  );
}
