import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  type CollectionDetail,
  collectionQueryOptions,
} from "@/data/collections";
import { type ContentDetail, contentQueryOptions } from "@/data/contents";
import {
  ContentEditor,
  type ContentEditorHandle,
  useChangeSlug,
  useDeleteContent,
  useSaveContent,
  useUnpublishContent,
} from "@/features/content-editor";
import { ImagePicker, type ImagePickerHandle } from "./-ImagePicker";
import { LeaveGuard, type LeaveGuardHandle } from "./-LeaveGuard";
import { useEditorSettings } from "./-use-editor-settings";

/**
 * 記事 1 つの編集の画面。前後の移動先は、リスト形式とオブジェクト形式で違うので、使う側が決める。
 * 開いたものを持ち続けるので、別の記事に移ったら、使う側が `key` で作り直す
 */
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
  /** 編集を始めたときのもの。取り直しに失敗しても、取れなくなっても、入力中のフォームを消さないように持っておく */
  const [opened, setOpened] = useState<{
    collection: CollectionDetail;
    content: ContentDetail;
    timeZone: string | undefined;
  }>();
  // 編集中の取り直しは使わないので、始めたらもう取らない
  const enabled = opened === undefined;
  const collection = useQuery({ ...collectionQueryOptions(name), enabled });
  const content = useQuery({ ...contentQueryOptions(name, id), enabled });
  const settings = useEditorSettings(collection.data, !enabled);
  const saveContent = useSaveContent();
  const unpublishContent = useUnpublishContent();
  const changeSlug = useChangeSlug();
  const deleteContent = useDeleteContent();
  const editorRef = useRef<ContentEditorHandle>(null);
  const pickerRef = useRef<ImagePickerHandle>(null);
  const guardRef = useRef<LeaveGuardHandle>(null);
  // フォームは開いたときの中身と版で始めるので、前に取った古いもので始めると、保存で必ず競合する。取り直しの成功を待つ
  // （isFetchedAfterMount は失敗でも true になる）
  if (
    opened === undefined &&
    collection.isFetchedAfterMount &&
    collection.isSuccess &&
    content.isFetchedAfterMount &&
    content.isSuccess &&
    settings.isReady
  ) {
    setOpened({
      collection: collection.data,
      content: content.data,
      timeZone: settings.timeZone,
    });
  }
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
        collection={opened?.collection}
        content={opened?.content}
        timeZone={opened?.timeZone}
        error={collection.error ?? content.error ?? settings.error}
        onRetry={() => {
          void collection.refetch();
          void content.refetch();
          void settings.refetch();
        }}
        onSave={saveContent.mutateAsync}
        renderImagePicker={(props) => (
          <ImagePicker ref={pickerRef} {...props} />
        )}
        actions={{
          onUnpublish: unpublishContent.mutateAsync,
          onChangeSlug: changeSlug.mutateAsync,
          onDelete: deleteContent.mutateAsync,
          onDeleted: () => guardRef.current?.moveWhenSettled(onDeleted),
        }}
      />
    </div>
  );
}
