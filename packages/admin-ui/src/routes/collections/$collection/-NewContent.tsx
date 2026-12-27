import { useQuery } from "@tanstack/react-query";
import { useRef } from "react";
import { collectionQueryOptions } from "@/data/collections";
import {
  ContentEditor,
  type ContentEditorHandle,
  useSaveContent,
} from "@/features/content-editor";
import { ImagePicker, type ImagePickerHandle } from "./-ImagePicker";
import { LeaveGuard, type LeaveGuardHandle } from "./-LeaveGuard";

/** 記事の作成の画面。前後の移動先は、リスト形式とオブジェクト形式で違うので、使う側が決める */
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
  const collection = useQuery({
    ...collectionQueryOptions(name),
    // 編集中の取り直しは使わないうえに、失敗すると入力中のフォームが消えるので、行わない
    refetchOnReconnect: false,
  });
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
        // フォームは開いたときの定義で作るので、前に取った古い定義では始めない
        collection={
          collection.isFetchedAfterMount && collection.isSuccess
            ? collection.data
            : undefined
        }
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
