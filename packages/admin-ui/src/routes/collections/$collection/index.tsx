import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { collectionQueryOptions } from "@/data/collections";
import { contentsQueryOptions } from "@/data/contents";
import { ContentList } from "@/features/content-list";
import { useMessages } from "@/shared/lib/i18n";
import { lastPageOf } from "@/shared/lib/last-page";
import { buttonVariants } from "@/shared/ui/button";
import { messages } from "../../-messages";
import { ObjectContent } from "./-ObjectContent";
import { contentListSearchSchema, requireCollectionName } from "./-params";

export const Route = createFileRoute("/collections/$collection/")({
  validateSearch: contentListSearchSchema,
  beforeLoad: ({ params }) => requireCollectionName(params.collection),
  component: Collection,
});

function Collection() {
  const { collection: name } = Route.useParams();
  const { data } = useQuery({
    ...collectionQueryOptions(name),
    // オブジェクト形式はこの URL で編集するので、編集中に取り直さない（失敗すると入力が消える）
    refetchOnReconnect: ({ state }) => state.data?.kind !== "object",
  });
  return data?.kind === "object" ? (
    // 別のコレクションに移ったら、開いていたものを引き継がない
    <ObjectContent key={data.id} name={name} />
  ) : (
    <Contents />
  );
}

/** リスト形式の一覧。形式が分かるまでの読み込み中と、取得の失敗もここで出す */
function Contents() {
  const text = useMessages(messages);
  const { collection: name } = Route.useParams();
  const search = Route.useSearch();
  const { page = 1, status } = search;
  const navigate = Route.useNavigate();
  const collection = useQuery({
    ...collectionQueryOptions(name),
    refetchOnReconnect: ({ state }) => state.data?.kind !== "object",
  });
  const contents = useQuery(contentsQueryOptions(name, { page, status }));
  const lastPage = contents.data && lastPageOf(contents.data);
  // 最後のページの唯一の記事を消したあとなど、件数が減ってなくなったページ
  const pageGone = lastPage !== undefined && page > lastPage;
  return (
    <div className="grid gap-4">
      {/* 前に取った件数は古いかもしれないので、取り直しに成功してから移る（失敗したら、その理由を出す） */}
      {pageGone && contents.isSuccess && contents.fetchStatus === "idle" && (
        <Navigate
          to="/collections/$collection"
          params={{ collection: name }}
          search={{ page: lastPage, status }}
          // 戻るボタンで、なくなったページに戻らないようにする
          replace
        />
      )}
      <Link
        to="/collections"
        className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {text.backToCollections}
      </Link>
      <ContentList
        collection={collection.data}
        page={pageGone ? undefined : contents.data}
        error={collection.error ?? contents.error}
        onRetry={() => {
          void collection.refetch();
          void contents.refetch();
        }}
        onPageChange={(next) =>
          void navigate({ search: { page: next, status } })
        }
        status={status}
        onStatusChange={(next) => void navigate({ search: { status: next } })}
        renderContentLink={(id, title) => (
          <Link
            to="/collections/$collection/$id"
            params={{ collection: name, id }}
            search={search}
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {title}
          </Link>
        )}
        createLink={
          <Link
            to="/collections/$collection/new"
            params={{ collection: name }}
            search={search}
            className={buttonVariants()}
          >
            {text.createContent}
          </Link>
        }
      />
    </div>
  );
}
