import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ExternalLinkIcon } from "lucide-react";
import { collectionQueryOptions } from "@/data/collections";
import { SchemaEditor, useSaveFields } from "@/features/schema-editor";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { messages } from "../../-messages";
import { requireCollectionName } from "./-params";
import { TimeZoneLoader } from "./-TimeZoneLoader";

export const Route = createFileRoute("/collections/$collection/schema")({
  beforeLoad: ({ params }) => requireCollectionName(params.collection),
  component: Schema,
});

function Schema() {
  const text = useMessages(messages);
  const { collection: name } = Route.useParams();
  const { data, error, refetch } = useQuery(collectionQueryOptions(name));
  const saveFields = useSaveFields();
  return (
    <div className="grid gap-4">
      <Link
        to="/collections"
        className="justify-self-start rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {text.backToCollections}
      </Link>
      <SchemaEditor
        collection={data}
        error={error}
        onRetry={() => void refetch()}
        onSave={saveFields.mutateAsync}
        // 直してから保存し直せるように、ダイアログの入力を残したまま、別のタブで開く
        renderContentLink={({ id, title }) => (
          <Link
            to="/collections/$collection/$id"
            params={{ collection: name, id }}
            target="_blank"
            aria-label={formatMessage(text.contentInNewTab, { title })}
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {title}
            <ExternalLinkIcon aria-hidden className="ml-1 inline size-3.5" />
          </Link>
        )}
        renderWithTimeZone={(render) => <TimeZoneLoader render={render} />}
      />
    </div>
  );
}
