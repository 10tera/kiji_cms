import { collectionNameSchema } from "@kiji/core";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import * as v from "valibot";
import { collectionQueryOptions } from "@/data/collections";
import { SchemaEditor, useSaveFields } from "@/features/schema-editor";
import { useMessages } from "@/shared/lib/i18n";
import { messages } from "../../-messages";

export const Route = createFileRoute("/collections/$collection/schema")({
  // URL の名前は管理 API のパスに入る。`/` や `?` を含む名前を渡すと別のパスを呼んでしまうので、先に弾く
  beforeLoad: ({ params }) => {
    if (!v.is(collectionNameSchema, params.collection)) {
      throw notFound();
    }
  },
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
      />
    </div>
  );
}
