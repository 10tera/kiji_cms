import { contentStatuses } from "@kiji/core";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import * as v from "valibot";
import { collectionQueryOptions } from "@/data/collections";
import { contentsQueryOptions } from "@/data/contents";
import { ContentList } from "@/features/content-list";
import { useMessages } from "@/shared/lib/i18n";
import { buttonVariants } from "@/shared/ui/button";
import { messages } from "../../-messages";
import { requireCollectionName } from "./-params";

const searchSchema = v.object({
  // URL を手で書き換えて壊れていても、画面を出せるように 1 ページ目・絞り込みなしにする
  page: v.optional(
    v.fallback(v.pipe(v.number(), v.integer(), v.minValue(1)), 1),
  ),
  status: v.fallback(v.optional(v.picklist(contentStatuses)), undefined),
});

export const Route = createFileRoute("/collections/$collection/")({
  validateSearch: searchSchema,
  beforeLoad: ({ params }) => requireCollectionName(params.collection),
  component: Contents,
});

function Contents() {
  const text = useMessages(messages);
  const { collection: name } = Route.useParams();
  const { page = 1, status } = Route.useSearch();
  const navigate = Route.useNavigate();
  const collection = useQuery(collectionQueryOptions(name));
  const contents = useQuery(contentsQueryOptions(name, { page, status }));
  return (
    <div className="grid gap-4">
      <Link
        to="/collections"
        className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {text.backToCollections}
      </Link>
      <ContentList
        collection={collection.data}
        page={contents.data}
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
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {title}
          </Link>
        )}
        createLink={
          <Link
            to="/collections/$collection/new"
            params={{ collection: name }}
            className={buttonVariants()}
          >
            {text.createContent}
          </Link>
        }
      />
    </div>
  );
}
