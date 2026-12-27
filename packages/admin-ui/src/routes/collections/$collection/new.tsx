import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { collectionQueryOptions } from "@/data/collections";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../../-messages";
import { NewContent } from "./-NewContent";
import { contentListSearchSchema, requireCollectionName } from "./-params";

export const Route = createFileRoute("/collections/$collection/new")({
  validateSearch: contentListSearchSchema,
  beforeLoad: ({ params }) => requireCollectionName(params.collection),
  component: New,
});

function New() {
  const text = useMessages(messages);
  const { collection: name } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useQuery({
    ...collectionQueryOptions(name),
    // 形式を知りたいだけなので、分かったら取らない。最新のものは中の画面が、編集を始める前に取る
    enabled: ({ state }) => state.data === undefined,
  });
  // オブジェクト形式の作成の画面は、コレクションの URL にある（ADR 0010）
  if (data?.kind === "object") {
    return (
      <Navigate
        to="/collections/$collection"
        params={{ collection: name }}
        replace
      />
    );
  }
  return (
    <NewContent
      key={name}
      name={name}
      backLink={
        <Link
          to="/collections/$collection"
          params={{ collection: name }}
          search={search}
          className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {text.backToContents}
        </Link>
      }
      onCreated={(id) =>
        void navigate({
          to: "/collections/$collection/$id",
          params: { collection: name, id },
          search,
          // 戻るボタンで、作り終えた作成の画面に戻らないようにする
          replace: true,
          // 続けて送っている画像があっても、済んだ操作のあとの移動は止めない
          ignoreBlocker: true,
        })
      }
    />
  );
}
