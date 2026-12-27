import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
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
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../../-messages";
import { ImagePicker, type ImagePickerHandle } from "./-ImagePicker";
import { LeaveGuard, type LeaveGuardHandle } from "./-LeaveGuard";
import {
  contentListSearchSchema,
  requireCollectionName,
  requireContentId,
} from "./-params";

export const Route = createFileRoute("/collections/$collection/$id")({
  validateSearch: contentListSearchSchema,
  beforeLoad: ({ params }) => {
    requireCollectionName(params.collection);
    requireContentId(params.id);
  },
  component: EditContent,
});

function EditContent() {
  const text = useMessages(messages);
  const { collection: name, id } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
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
          onDeleted: () =>
            guardRef.current?.moveWhenSettled(
              () =>
                void navigate({
                  to: "/collections/$collection",
                  params: { collection: name },
                  search,
                  // 戻るボタンで、消したものの画面に戻らないようにする
                  replace: true,
                  // 続けて送っている画像があっても、済んだ操作のあとの移動は止めない
                  ignoreBlocker: true,
                }),
            ),
        }}
      />
    </div>
  );
}
