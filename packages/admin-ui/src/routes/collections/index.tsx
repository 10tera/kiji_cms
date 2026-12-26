import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { collectionsQueryOptions } from "@/data/collections";
import { CollectionList } from "@/features/collection-list";

export const Route = createFileRoute("/collections/")({
  component: Collections,
});

function Collections() {
  const { data, error, refetch } = useQuery(collectionsQueryOptions());
  return (
    <CollectionList
      collections={data}
      error={error}
      onRetry={() => void refetch()}
    />
  );
}
