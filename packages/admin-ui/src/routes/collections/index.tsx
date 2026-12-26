import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { collectionsQueryOptions } from "@/data/collections";
import {
  CollectionList,
  CreateCollectionDialog,
  useCreateCollection,
  useDeleteCollection,
  useUpdateCollection,
} from "@/features/collection-list";

export const Route = createFileRoute("/collections/")({
  component: Collections,
});

function Collections() {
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
      actions={
        <CreateCollectionDialog onCreate={createCollection.mutateAsync} />
      }
    />
  );
}
