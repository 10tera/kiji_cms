import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  notFound,
  useRouter,
} from "@tanstack/react-router";
import * as v from "valibot";
import { mediaQueryOptions } from "@/data/media";
import { MediaDetailView, useDeleteMedia } from "@/features/media-library";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../-messages";

const idSchema = v.pipe(v.string(), v.uuid());

export const Route = createFileRoute("/media/$id")({
  // URL の値は管理 API のパスに入るので、ID の形でなければ先に弾く
  beforeLoad: ({ params }) => {
    if (!v.is(idSchema, params.id)) {
      throw notFound();
    }
  },
  component: MediaItem,
});

function MediaItem() {
  const text = useMessages(messages);
  const { id } = Route.useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data, error, refetch } = useQuery(mediaQueryOptions(id));
  const deleteMedia = useDeleteMedia();
  return (
    <div className="grid gap-4">
      <Link
        to="/media"
        className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {text.backToMedia}
      </Link>
      <MediaDetailView
        media={data}
        error={error}
        onRetry={() => void refetch()}
        onDelete={deleteMedia.mutateAsync}
        onDeleted={async () => {
          // 応答を待つ間に「戻る」などで別の画面に移っていたら、引き戻さない
          if (router.matchRoute({ to: "/media/$id", params: { id } })) {
            await router.navigate({ to: "/media" });
          }
          // この画面で使っている間に消すと取り直してしまうので、移ったあとで消す
          queryClient.removeQueries({
            queryKey: mediaQueryOptions(id).queryKey,
          });
        }}
        renderUsageLink={({ contentId, collection }, label) => (
          <Link
            to="/collections/$collection/$id"
            params={{ collection: collection.name, id: contentId }}
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {label}
          </Link>
        )}
      />
    </div>
  );
}
