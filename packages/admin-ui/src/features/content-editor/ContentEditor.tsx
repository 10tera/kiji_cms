import { slugSchema } from "@kiji/core";
import { useStore } from "@tanstack/react-form";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { fieldValidator } from "@/shared/lib/field-validator";
import { formatMessage, messagesFor, useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import { FieldError, FieldGroup } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import {
  editingData,
  findPublishProblems,
  isEditable,
  toContentData,
  toFormValues,
} from "./content-form";
import { messages } from "./messages";
import type { SaveContentInput, SaveContentResult } from "./save-content";

interface SaveProps {
  /** 保存か公開をする。失敗したら例外を投げる */
  onSave: (input: SaveContentInput) => Promise<SaveContentResult>;
  /** 新しく作り終えたとき。使う側は、作ったものの編集の画面に移る */
  onCreated?: (id: string) => void;
}

interface ContentEditorProps extends SaveProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collection: CollectionDetail | undefined;
  /** 編集するもの。新しく作るときは "new"、取れていなければ undefined */
  content: ContentDetail | "new" | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
}

/** コンテンツの作成と編集の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function ContentEditor({
  collection,
  content,
  error,
  onRetry,
  ...saveProps
}: ContentEditorProps) {
  const text = useMessages(messages);
  // 一度取れていれば、取り直しに失敗しても入力中のフォームを消さない
  if (collection && content) {
    return (
      <ContentForm
        key={content === "new" ? "new" : content.id}
        collection={collection}
        content={content === "new" ? undefined : content}
        {...saveProps}
      />
    );
  }
  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-bold">{text.title}</h1>
      {error ? (
        <div role="alert" className="grid justify-items-start gap-3">
          <p>{errorMessage(error)}</p>
          <Button variant="outline" onClick={onRetry}>
            {text.retry}
          </Button>
        </div>
      ) : (
        <output className="text-muted-foreground">{text.loading}</output>
      )}
    </div>
  );
}

const validateSlug = fieldValidator(slugSchema, {
  regex: messagesFor(messages).slugPattern,
});

function ContentForm({
  collection: latestCollection,
  content,
  onSave,
  onCreated,
}: SaveProps & {
  collection: CollectionDetail;
  content: ContentDetail | undefined;
}) {
  const text = useMessages(messages);
  // 編集を始めたときのものを使い続ける。途中で取り直されたものに差し替えると、版だけが新しくなってほかの人の更新を
  // 上書きしたり、入力中の欄が消えたりする
  const [collection] = useState(latestCollection);
  const [initialValues] = useState({
    slug: "",
    fields: toFormValues(collection.fields, editingData(content)),
  });
  const [base, setBase] = useState(content);
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [submitError, setSubmitError] = useState<string>();
  /** 押したボタン。検証の厳しさが変わるので、送る前に決めておく */
  const actionRef = useRef<SaveContentInput["action"]>("draft");
  const { fields } = collection;

  const form = useAppForm({
    defaultValues: initialValues,
    validators: {
      // 必須や文字数は、公開するときだけ確かめる（ADR 0011 の論点 5）
      onSubmit: ({ value }) => {
        const errors =
          actionRef.current === "publish"
            ? Object.entries(
                findPublishProblems(
                  fields,
                  toContentData(fields, editingData(base), value.fields),
                ).errors,
              )
            : [];
        return errors.length === 0
          ? undefined
          : {
              fields: Object.fromEntries(
                errors.map(([id, message]) => [`fields.${id}`, message]),
              ),
            };
      },
    },
    onSubmit: async ({ value }) => {
      const action = actionRef.current;
      const data = toContentData(fields, editingData(base), value.fields);
      if (action === "publish") {
        const { blockedBy } = findPublishProblems(fields, data);
        if (blockedBy.length > 0) {
          setSubmitError(
            formatMessage(text.unsupportedRequired, {
              labels: blockedBy.map(({ label }) => label).join("」「"),
            }),
          );
          return;
        }
      }
      let result: SaveContentResult;
      try {
        result = await onSave({
          collection: { id: collection.id, name: collection.name },
          content: base && { id: base.id, version: base.version },
          slug: value.slug === "" ? undefined : value.slug,
          data,
          action,
        });
      } catch (error) {
        setSubmitError(saveErrorMessage(error, base === undefined));
        return;
      }
      if (result.publishError === undefined) {
        toast.success(action === "publish" ? text.published : text.draftSaved);
      } else {
        toast.error(
          formatMessage(text.createdButNotPublished, {
            reason: errorMessage(result.publishError),
          }),
          // 読み終える前に消えないように、閉じるまで出しておく
          { duration: Number.POSITIVE_INFINITY, closeButton: true },
        );
      }
      setBase(result.saved);
      // 送っている間にほかの画面へ移っていたら、引き戻さない（移った先で入力中のものが消える）
      if (!base && mountedRef.current) {
        onCreated?.(result.saved.id);
      }
    },
  });

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  const submit = (action: SaveContentInput["action"]) => {
    actionRef.current = action;
    // onSubmit は欄に誤りがあると呼ばれない。前の失敗の案内が残らないように、ここで消す
    setSubmitError(undefined);
    // 公開で見つかった欄の誤りも消す。残っていると、下書きの保存まで止められる
    for (const { id } of fields.filter(isEditable)) {
      form.setFieldMeta(`fields.${id}`, (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onSubmit: undefined },
      }));
    }
    void form.handleSubmit();
  };

  return (
    <form
      className="grid max-w-3xl gap-6"
      noValidate
      onSubmit={(event) => {
        // 1 行の欄で Enter を押しただけで記事を作ったり保存したりしないように、保存はボタンだけで行う
        event.preventDefault();
      }}
    >
      {/* 作り終えると編集の画面に移り、フォームを作り直す。その間に打った文字が消えないように、作り始めたら入力させない */}
      <fieldset
        disabled={!content && (isSubmitting || base !== undefined)}
        className="grid min-w-0 gap-6"
      >
        <div className="grid gap-2">
          <h1 className="text-xl font-bold wrap-anywhere">
            {formatMessage(base ? text.editTitle : text.createTitle, {
              label: collection.label,
            })}
          </h1>
          {base && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm [&_dt]:text-muted-foreground [&>div]:flex [&>div]:gap-2">
              <div>
                <dt>{text.status}</dt>
                <dd>{text.statuses[base.status]}</dd>
              </div>
              {base.slug !== null && (
                <div>
                  <dt>{text.slug}</dt>
                  <dd className="font-mono wrap-anywhere">{base.slug}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
        <FieldGroup>
          {!content && collection.kind === "list" && (
            <form.AppField
              name="slug"
              validators={{
                onChange: ({ value }) =>
                  value === "" ? undefined : validateSlug({ value }),
              }}
            >
              {(field) => (
                <field.TextField
                  label={text.slug}
                  description={text.slugHint}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              )}
            </form.AppField>
          )}
          {fields.length === 0 && <p>{text.noFields}</p>}
          {fields.map((definition) => {
            const label = definition.required
              ? formatMessage(text.requiredLabel, { label: definition.label })
              : definition.label;
            if (!isEditable(definition)) {
              return (
                <div key={definition.id} className="grid gap-1 text-sm">
                  <p className="font-medium">{label}</p>
                  <p className="text-muted-foreground">{text.unsupported}</p>
                </div>
              );
            }
            const { maxLength } = definition;
            const description = [
              definition.description,
              maxLength !== undefined &&
                formatMessage(text.maxLengthHint, { max: maxLength }),
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <form.AppField
                key={definition.id}
                name={`fields.${definition.id}`}
              >
                {(field) =>
                  definition.type === "text" ? (
                    <field.TextField
                      label={label}
                      description={description}
                      autoComplete="off"
                    />
                  ) : (
                    <field.TextareaField
                      label={label}
                      description={description}
                      rows={8}
                    />
                  )
                }
              </form.AppField>
            );
          })}
        </FieldGroup>
        <FieldError>{submitError}</FieldError>
        <div className="flex gap-3">
          <Button
            variant="outline"
            disabled={isSubmitting}
            onClick={() => submit("draft")}
          >
            {text.saveDraft}
          </Button>
          <Button disabled={isSubmitting} onClick={() => submit("publish")}>
            {text.publish}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}

function saveErrorMessage(error: unknown, creating: boolean): string {
  const text = messagesFor(messages);
  if (creating && error instanceof NetworkError) {
    return text.createUnconfirmed;
  }
  switch (error instanceof ApiError ? error.code : undefined) {
    case "version_conflict":
      return text.versionConflict;
    case "not_found":
      return text.notFound;
    // 公開の前に同じ規則で確かめているので、ここで合わないのは、開いたあとで定義が変わったとき
    case "validation_failed":
      return text.definitionChanged;
    default:
      return errorMessage(error);
  }
}
