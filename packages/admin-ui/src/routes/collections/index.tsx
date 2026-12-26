import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { collectionsQueryOptions } from "@/data/collections";
import {
  CollectionList,
  CreateCollectionDialog,
  useCreateCollection,
  useDeleteCollection,
  useUpdateCollection,
} from "@/features/collection-list";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { buttonVariants } from "@/shared/ui/button";
import { messages } from "../-messages";

export const Route = createFileRoute("/collections/")({
  component: Collections,
});

function Collections() {
  const text = useMessages(messages);
  const { data, error, refetch } = useQuery(collectionsQueryOptions());
  const createCollection = useCreateCollection();
  const updateCollection = useUpdateCollection();
  const deleteCollection = useDeleteCollection();
  return (
    <CollectionList
      collections={data}
      error={error}
      onRetry={() => void refetch()}
      onUpdate={updateCollection.mutateAsync}
      onDelete={deleteCollection.mutateAsync}
      renderRowLinks={({ name, label }) => (
        <>
          <Link
            to="/collections/$collection"
            params={{ collection: name }}
            aria-label={formatMessage(text.contentsLinkLabel, { label })}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            {text.contentsLink}
          </Link>
          <Link
            to="/collections/$collection/schema"
            params={{ collection: name }}
            aria-label={formatMessage(text.schemaLinkLabel, { label })}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            {text.schemaLink}
          </Link>
        </>
      )}
      actions={
        <CreateCollectionDialog onCreate={createCollection.mutateAsync} />
      }
    />
  );
}
