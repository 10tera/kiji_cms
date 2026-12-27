import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef } from "react";
import { collectionQueryOptions } from "@/data/collections";
import {
  ContentEditor,
  type ContentEditorHandle,
  useSaveContent,
} from "@/features/content-editor";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../../-messages";
import { ImagePicker, type ImagePickerHandle } from "./-ImagePicker";
import { LeaveGuard, type LeaveGuardHandle } from "./-LeaveGuard";
import { contentListSearchSchema, requireCollectionName } from "./-params";

export const Route = createFileRoute("/collections/$collection/new")({
  validateSearch: contentListSearchSchema,
  beforeLoad: ({ params }) => requireCollectionName(params.collection),
  component: NewContent,
});

function NewContent() {
  const text = useMessages(messages);
  const { collection: name } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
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
      <Link
        to="/collections/$collection"
        params={{ collection: name }}
        search={search}
        className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {text.backToContents}
      </Link>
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
          guardRef.current?.moveWhenSettled(
            () =>
              void navigate({
                to: "/collections/$collection/$id",
                params: { collection: name, id },
                search,
                // 戻るボタンで、作り終えた作成の画面に戻らないようにする
                replace: true,
                // 続けて送っている画像があっても、済んだ操作のあとの移動は止めない
                ignoreBlocker: true,
              }),
          )
        }
      />
    </div>
  );
}
