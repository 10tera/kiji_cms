import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import {
  type CollectionDetail,
  collectionQueryOptions,
} from "@/data/collections";
import {
  ContentEditor,
  type ContentEditorHandle,
  useSaveContent,
} from "@/features/content-editor";
import { ImagePicker, type ImagePickerHandle } from "./-ImagePicker";
import { LeaveGuard, type LeaveGuardHandle } from "./-LeaveGuard";

/**
 * 記事の作成の画面。前後の移動先は、リスト形式とオブジェクト形式で違うので、使う側が決める。
 * 開いたときの定義を持ち続けるので、別のコレクションに移ったら、使う側が `key` で作り直す
 */
export function NewContent({
  name,
  backLink,
  onCreated,
}: {
  /** コレクションの名前 */
  name: string;
  backLink: React.ReactNode;
  /** 作り終えたあとの、編集の画面への移動。この画面に残っているときだけ呼ぶ */
  onCreated: (id: string) => void;
}) {
  /** 入力を始めたときの定義。取り直しに失敗しても、取れなくなっても、入力中のフォームを消さないように持っておく */
  const [opened, setOpened] = useState<CollectionDetail>();
  const collection = useQuery({
    ...collectionQueryOptions(name),
    // 入力中の取り直しは使わないので、始めたらもう取らない
    enabled: opened === undefined,
  });
  // フォームは開いたときの定義で作るので、前に取った古い定義では始めない
  if (
    opened === undefined &&
    collection.isFetchedAfterMount &&
    collection.isSuccess
  ) {
    setOpened(collection.data);
  }
  const saveContent = useSaveContent();
  const editorRef = useRef<ContentEditorHandle>(null);
  const pickerRef = useRef<ImagePickerHandle>(null);
  const guardRef = useRef<LeaveGuardHandle>(null);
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
        collection={opened}
        content="new"
        error={collection.error}
        onRetry={() => void collection.refetch()}
        onSave={saveContent.mutateAsync}
        renderImagePicker={(props) => (
          <ImagePicker ref={pickerRef} {...props} />
        )}
        onCreated={(id) =>
          guardRef.current?.moveWhenSettled(() => onCreated(id))
        }
      />
    </div>
  );
}
