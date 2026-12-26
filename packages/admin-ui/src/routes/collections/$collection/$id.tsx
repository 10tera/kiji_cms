import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef } from "react";
import { collectionQueryOptions } from "@/data/collections";
import { contentQueryOptions } from "@/data/contents";
import {
  ContentEditor,
  type ContentEditorHandle,
  useSaveContent,
} from "@/features/content-editor";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../../-messages";
import { LeaveGuard } from "./-LeaveGuard";
import { requireCollectionName, requireContentId } from "./-params";

export const Route = createFileRoute("/collections/$collection/$id")({
  beforeLoad: ({ params }) => {
    requireCollectionName(params.collection);
    requireContentId(params.id);
  },
  component: EditContent,
});

function EditContent() {
  const text = useMessages(messages);
  const { collection: name, id } = Route.useParams();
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
  const editorRef = useRef<ContentEditorHandle>(null);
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
        className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {text.backToContents}
      </Link>
      <LeaveGuard editorRef={editorRef} saveFailed={saveContent.isError} />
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
      />
    </div>
  );
}
