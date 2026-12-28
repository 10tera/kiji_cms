import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { contentsQueryOptions } from "@/data/contents";
import { ContentEditor, useSaveContent } from "@/features/content-editor";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../../-messages";
import { EditContent } from "./-EditContent";
import { NewContent } from "./-NewContent";

/**
 * オブジェクト形式のコレクションの画面。一覧を挟まずに、ただ 1 つのコンテンツの編集（まだなければ作成）の画面を、コレクションの URL で
 * 開く（ADR 0010）
 */
export function ObjectContent({ name }: { name: string }) {
  const text = useMessages(messages);
  const navigate = useNavigate();
  /** 開いているもの。まだなければ作成の "new"、あるかを確かめるまでは undefined */
  const [opened, setOpened] = useState<string>();
  const contents = useQuery({
    ...contentsQueryOptions(name, { page: 1 }),
    // 作り終えたときなどの取り直しで、確認が出ている間に画面を差し替えないように、確かめたらもう見ない
    enabled: opened === undefined,
  });
  const saveContent = useSaveContent();
  // 前に取った一覧は古いかもしれないので、取り直しの成功を待つ（isFetchedAfterMount は失敗でも true になる）
  if (
    opened === undefined &&
    contents.isFetchedAfterMount &&
    contents.isSuccess
  ) {
    setOpened(contents.data.contents[0]?.id ?? "new");
  }

  const backLink = (
    <Link
      to="/collections"
      className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {text.backToCollections}
    </Link>
  );
  if (opened === undefined) {
    return (
      <div className="grid gap-4">
        {backLink}
        {/* 読み込み中と、取得の失敗を出す */}
        <ContentEditor
          collection={undefined}
          content={undefined}
          timeZone={undefined}
          error={contents.error}
          onRetry={() => void contents.refetch()}
          onSave={saveContent.mutateAsync}
          renderImagePicker={() => null}
        />
      </div>
    );
  }
  if (opened === "new") {
    return <NewContent name={name} backLink={backLink} onCreated={setOpened} />;
  }
  return (
    <EditContent
      name={name}
      id={opened}
      backLink={backLink}
      onDeleted={() =>
        void navigate({
          to: "/collections",
          // 戻るボタンで、消したものの画面に戻らないようにする
          replace: true,
          // 続けて送っている画像があっても、済んだ操作のあとの移動は止めない
          ignoreBlocker: true,
        })
      }
    />
  );
}
