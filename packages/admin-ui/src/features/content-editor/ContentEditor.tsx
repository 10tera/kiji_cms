import { useStore } from "@tanstack/react-form";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { toast } from "sonner";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import {
  ApiError,
  isUnauthenticated,
  NetworkError,
} from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { fieldErrorView } from "@/shared/lib/field-error";
import { formatMessage, messagesFor, useMessages } from "@/shared/lib/i18n";
import { messages as sharedMessages } from "@/shared/lib/messages";
import { Button } from "@/shared/ui/button";
import { DateTimeField } from "@/shared/ui/date-time-field";
import { FieldError, FieldGroup } from "@/shared/ui/field";
import { useAppForm } from "@/shared/ui/form";
import { LoadingMessage } from "@/shared/ui/loading-message";
import { ChangeSlugDialog } from "./ChangeSlugDialog";
import { ConfirmActionDialog } from "./ConfirmActionDialog";
import {
  booleanOptions,
  editingData,
  fieldHint,
  findDateTimeProblems,
  findProblems,
  hasChanges,
  hasDateTimeField,
  selectOptions,
  toContentData,
  toDateTime,
  toFormValues,
  toImage,
} from "./content-form";
import { ImageField } from "./ImageField";
import type { SendingKind } from "./LeaveDialog";
import { messages } from "./messages";
import type { SaveContentInput, SaveContentResult } from "./save-content";
import type {
  ChangeSlugInput,
  DeleteContentInput,
  UnpublishContentInput,
} from "./use-content-actions";
import { validateSlug } from "./validate-slug";

/** 画面を離れてよいかを、使う側（ルート）が調べるためのもの */
export interface ContentEditorHandle {
  /** 保存していない変更があるか。送っている途中のものも、まだ保存していないとみなす */
  hasUnsavedChanges: () => boolean;
  /** 送っている途中のもの。なければ undefined */
  sending: () => SendingKind | undefined;
}

/** 画像を選ぶダイアログに渡すもの */
export interface ImagePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (mediaId: string) => void;
}

interface SaveProps {
  ref?: React.Ref<ContentEditorHandle>;
  /** 保存か公開をする。失敗したら例外を投げる */
  onSave: (input: SaveContentInput) => Promise<SaveContentResult>;
  /** 画像を選ぶダイアログ。画像の機能を知っているルートが作る */
  renderImagePicker: (props: ImagePickerProps) => React.ReactNode;
  /** 新しく作り終えたとき。使う側は、作ったものの編集の画面に移る */
  onCreated?: (id: string) => void;
  /** 今あるものへの操作。編集の画面でだけ渡す */
  actions?: ContentActions;
}

interface ContentActions {
  /** 非公開にする。失敗したら例外を投げる */
  onUnpublish: (input: UnpublishContentInput) => Promise<ContentDetail>;
  /** スラッグを変える。失敗したら例外を投げる */
  onChangeSlug: (input: ChangeSlugInput) => Promise<ContentDetail>;
  /** 削除する。失敗したら例外を投げる */
  onDelete: (input: DeleteContentInput) => Promise<unknown>;
  /** 削除し終えたとき。使う側は、一覧に移る */
  onDeleted: () => void;
}

interface ContentEditorProps extends SaveProps {
  /** 取れていなければ undefined（読み込み中か、取得に失敗した） */
  collection: CollectionDetail | undefined;
  /** 編集するもの。新しく作るときは "new"、取れていなければ undefined */
  content: ContentDetail | "new" | undefined;
  /** CMS のタイムゾーン。取れていなければ undefined。日時のフィールドがなければ、待たずに開く */
  timeZone: string | undefined;
  /** 取得の失敗。なければ null */
  error: unknown;
  onRetry: () => void;
}

/** コンテンツの作成と編集の画面。取得の状態は受け取るだけにして、取得そのものはルートで行う */
export function ContentEditor({
  collection,
  content,
  timeZone,
  error,
  onRetry,
  ...saveProps
}: ContentEditorProps) {
  const text = useMessages(messages);
  // 一度取れていれば、取り直しに失敗しても入力中のフォームを消さない
  if (
    collection &&
    content &&
    (timeZone !== undefined || !hasDateTimeField(collection))
  ) {
    return (
      <ContentForm
        key={content === "new" ? "new" : content.id}
        collection={collection}
        content={content === "new" ? undefined : content}
        // 日時のフィールドがなければ使わない
        timeZone={timeZone ?? ""}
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
        <LoadingMessage />
      )}
    </div>
  );
}

function ContentForm({
  collection: latestCollection,
  content,
  timeZone: latestTimeZone,
  onSave,
  renderImagePicker,
  onCreated,
  actions,
  ref,
}: SaveProps & {
  collection: CollectionDetail;
  content: ContentDetail | undefined;
  timeZone: string;
}) {
  const text = useMessages(messages);
  // 編集を始めたときのものを使い続ける。途中で取り直されたものに差し替えると、版だけが新しくなってほかの人の更新を
  // 上書きしたり、入力中の欄が消えたり、入力した日時の意味が変わったりする
  const [collection] = useState(latestCollection);
  const [timeZone] = useState(latestTimeZone);
  const [initialValues] = useState({
    slug: "",
    fields: toFormValues(collection.fields, editingData(content), timeZone),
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
  /** 途中まで打った日付と日時の欄。値は空なので、欄の値からは分からない */
  const incompleteRef = useRef<HTMLInputElement[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  /** 最後に保存した欄の値（まだ保存していなければ初期値） */
  const savedValuesRef = useRef(initialValues);
  /** 削除し終えたか。残っている入力は保存できないので、離れるときに確認しない */
  const deletedRef = useRef(false);
  /** 非公開・削除・スラッグの変更を送っている途中か */
  const actingRef = useRef(false);
  const act = async (action: () => Promise<void>) => {
    actingRef.current = true;
    try {
      await action();
    } finally {
      actingRef.current = false;
    }
  };
  /** 画像を選んでいる欄。閉じる動きの間も、選んだ先が変わらないように残す */
  const [pickingId, setPickingId] = useState("");
  /** 保存しようとして、見つからなかった画像。その画像を選んでいる間だけ、欄に誤りを出す */
  const [missingMediaIds, setMissingMediaIds] = useState<readonly unknown[]>(
    [],
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { fields } = collection;

  const form = useAppForm({
    defaultValues: initialValues,
    validators: {
      // 必須や文字数は、公開するときだけ確かめる（ADR 0011 の論点 5）。数として読めない入力・途中までの日付・
      // 1 つに決まらない日時は、下書きでも保存できる値にならないので止める
      onSubmit: ({ value }) => {
        const input = [
          fields,
          editingData(base),
          value.fields,
          timeZone,
        ] as const;
        const errors = {
          ...findProblems(fields, toContentData(...input), actionRef.current),
          ...findDateTimeProblems(...input),
        };
        const messageByName = {
          ...Object.fromEntries(
            Object.entries(errors).map(([id, message]) => [
              `fields.${id}`,
              message,
            ]),
          ),
          ...Object.fromEntries(
            incompleteRef.current.map(({ name, type }) => [
              name,
              type === "date"
                ? text.problems.incompleteDate
                : messagesFor(sharedMessages).dateTime.incomplete,
            ]),
          ),
        };
        return Object.keys(messageByName).length === 0
          ? undefined
          : { fields: messageByName };
      },
    },
    onSubmit: async ({ value }) => {
      const action = actionRef.current;
      const data = toContentData(
        fields,
        editingData(base),
        value.fields,
        timeZone,
      );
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
        setSubmitError(
          saveErrorMessage(error, base === undefined, collection.kind),
        );
        setMissingMediaIds((previous) => missingMediaIdsOf(error) ?? previous);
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
      setMissingMediaIds([]);
      savedValuesRef.current = value;
      // 送っている間にほかの画面へ移っていたら、引き戻さない（移った先で入力中のものが消える）
      if (!base && mountedRef.current) {
        onCreated?.(result.saved.id);
      }
    },
  });

  const findIncompleteInputs = () =>
    [...(formRef.current?.elements ?? [])]
      .filter((element) => element instanceof HTMLInputElement)
      .filter(({ validity }) => validity.badInput);

  useImperativeHandle(ref, () => ({
    sending: () =>
      form.state.isSubmitting
        ? "save"
        : actingRef.current
          ? "action"
          : undefined,
    hasUnsavedChanges: () => {
      if (deletedRef.current) {
        return false;
      }
      const { slug, fields: values } = form.state.values;
      const saved = savedValuesRef.current;
      return (
        slug !== saved.slug ||
        hasChanges(values, saved.fields) ||
        findIncompleteInputs().length > 0
      );
    },
  }));

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  const submit = (action: SaveContentInput["action"]) => {
    actionRef.current = action;
    incompleteRef.current = findIncompleteInputs();
    // onSubmit は欄に誤りがあると呼ばれない。前の失敗の案内が残らないように、ここで消す
    setSubmitError(undefined);
    // 公開で見つかった欄の誤りも消す。残っていると、下書きの保存まで止められる
    for (const { id } of fields) {
      form.setFieldMeta(`fields.${id}`, (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onSubmit: undefined },
      }));
    }
    void form.handleSubmit();
  };

  return (
    <form
      ref={formRef}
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
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-bold wrap-anywhere outline-none"
          >
            {formatMessage(base ? text.editTitle : text.createTitle, {
              label: collection.label,
            })}
          </h1>
          {base && (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm [&_dt]:text-muted-foreground [&>div]:flex [&>div]:items-center [&>div]:gap-2">
              <div>
                <dt>{text.status}</dt>
                <dd>{text.statuses[base.status]}</dd>
              </div>
              {base.slug !== null && (
                <div>
                  <dt>{text.slug}</dt>
                  <dd className="font-mono wrap-anywhere">{base.slug}</dd>
                  {actions && (
                    <dd>
                      <ChangeSlugDialog
                        collectionName={collection.name}
                        slug={base.slug}
                        isPublished={base.published !== null}
                        disabled={isSubmitting}
                        onSubmit={(slug) =>
                          act(async () => {
                            const changed = await actions.onChangeSlug({
                              collectionName: collection.name,
                              id: base.id,
                              slug,
                            });
                            // 版は取り込まない。ほかの人の更新を含む新しい版になっていると、次の保存で上書きしてしまう
                            setBase(
                              (latest) =>
                                latest && { ...latest, slug: changed.slug },
                            );
                          })
                        }
                        describeError={actionErrorMessage}
                      />
                    </dd>
                  )}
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
            // 真偽値の欄にはいつも値があるので、必須とは書かない（「オンにする必要がある」と読めてしまう）
            const label =
              definition.required && definition.type !== "boolean"
                ? formatMessage(text.requiredLabel, { label: definition.label })
                : definition.label;
            const common = {
              label,
              description: fieldHint(definition, timeZone),
            };
            return (
              <form.AppField
                key={definition.id}
                name={`fields.${definition.id}`}
              >
                {(field) => {
                  switch (definition.type) {
                    case "text":
                    case "number":
                      return <field.TextField {...common} autoComplete="off" />;
                    case "textarea":
                      return <field.TextareaField {...common} rows={8} />;
                    case "date":
                      return <field.DateField {...common} />;
                    case "datetime":
                      return (
                        <DateTimeField
                          {...common}
                          name={field.name}
                          timeZone={timeZone}
                          value={toDateTime(field.state.value)}
                          onChange={field.handleChange}
                          onBlur={field.handleBlur}
                          error={fieldErrorView(field.state.meta)}
                        />
                      );
                    case "select":
                      return (
                        <field.SelectField
                          {...common}
                          options={selectOptions(
                            definition,
                            initialValues.fields[definition.id],
                          )}
                        />
                      );
                    case "boolean":
                      return definition.required ? (
                        <field.CheckboxField {...common} />
                      ) : (
                        <field.SelectField
                          {...common}
                          options={booleanOptions()}
                        />
                      );
                    case "image": {
                      const image = toImage(field.state.value);
                      return (
                        <ImageField
                          {...common}
                          value={image}
                          onChange={field.handleChange}
                          onPick={() => {
                            setPickingId(definition.id);
                            setPickerOpen(true);
                          }}
                          error={
                            image && missingMediaIds.includes(image.mediaId)
                              ? {
                                  invalid: true,
                                  errors: [
                                    { message: text.problems.imageGone },
                                  ],
                                }
                              : fieldErrorView(field.state.meta)
                          }
                        />
                      );
                    }
                    default:
                      // 種類を足して書き忘れたら、型チェックで気づけるようにする
                      return definition satisfies never;
                  }
                }}
              </form.AppField>
            );
          })}
        </FieldGroup>
        <FieldError>{submitError}</FieldError>
        <div className="flex flex-wrap gap-3">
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
          {base && actions && (
            // 押し間違えないように、保存と公開から離す
            <div className="flex flex-wrap gap-3 sm:ml-auto">
              <ConfirmActionDialog
                available={base.published !== null}
                disabled={isSubmitting}
                openLabel={text.unpublish.open}
                title={text.unpublish.title}
                description={
                  base.draft
                    ? text.unpublish.descriptionWithDraft
                    : text.unpublish.description
                }
                submitLabel={text.unpublish.submit}
                onSubmit={() =>
                  act(async () => {
                    // 残る中身は編集を始めたものと同じなので、欄と「最後に保存した値」は変えない
                    setBase(
                      await actions.onUnpublish({
                        collectionName: collection.name,
                        id: base.id,
                        version: base.version,
                      }),
                    );
                    // 前の保存の失敗が、非公開の失敗に見えないようにする
                    setSubmitError(undefined);
                    toast.success(text.unpublish.done);
                  })
                }
                describeError={actionErrorMessage}
                failedAfterLeaving={text.unpublish.failedAfterLeaving}
                fallbackFocusRef={headingRef}
              />
              <ConfirmActionDialog
                available
                disabled={isSubmitting}
                openLabel={text.delete.open}
                title={text.delete.title}
                description={
                  base.published
                    ? text.delete.descriptionPublished
                    : text.delete.description
                }
                submitLabel={text.delete.submit}
                onSubmit={() =>
                  act(async () => {
                    await actions.onDelete({
                      collectionName: collection.name,
                      id: base.id,
                    });
                    deletedRef.current = true;
                    toast.success(text.delete.done);
                    // 送っている間にほかの画面へ移っていたら、引き戻さない
                    if (mountedRef.current) {
                      actions.onDeleted();
                    }
                  })
                }
                describeError={actionErrorMessage}
                failedAfterLeaving={
                  collection.kind === "object"
                    ? text.object.deleteFailedAfterLeaving
                    : text.delete.failedAfterLeaving
                }
                fallbackFocusRef={headingRef}
              />
            </div>
          )}
        </div>
      </fieldset>
      {fields.some(({ type }) => type === "image") &&
        renderImagePicker({
          open: pickerOpen,
          onOpenChange: setPickerOpen,
          onSelect: (mediaId) => {
            // 画像を変えても、代替テキストは残す（2026-12-27 に人間が決定）
            form.setFieldValue(`fields.${pickingId}`, (previous) => ({
              mediaId,
              alt: toImage(previous)?.alt ?? "",
            }));
            setPickerOpen(false);
          },
        })}
    </form>
  );
}

/** 保存の失敗が、選んだ画像がなくなっていたためなら、その画像の ID を返す。ほかの失敗なら undefined */
function missingMediaIdsOf(error: unknown): readonly unknown[] | undefined {
  if (!(error instanceof ApiError) || error.code !== "media_not_found") {
    return undefined;
  }
  const { details } = error;
  return "mediaIds" in details && Array.isArray(details.mediaIds)
    ? details.mediaIds
    : [];
}

/** 非公開・削除・スラッグの変更の失敗の文言 */
function actionErrorMessage(error: unknown): string {
  const text = messagesFor(messages);
  if (isUnauthenticated(error)) {
    return text.actionLoginExpired;
  }
  switch (error instanceof ApiError ? error.code : undefined) {
    // 版を送るのは非公開だけ
    case "version_conflict":
      return text.unpublish.versionConflict;
    case "not_found":
      return text.alreadyGone;
    default:
      return errorMessage(error);
  }
}

function saveErrorMessage(
  error: unknown,
  creating: boolean,
  kind: CollectionDetail["kind"],
): string {
  const text = messagesFor(messages);
  if (isUnauthenticated(error)) {
    return text.loginExpired;
  }
  if (creating && error instanceof NetworkError) {
    return kind === "object"
      ? text.object.createUnconfirmed
      : text.createUnconfirmed;
  }
  switch (error instanceof ApiError ? error.code : undefined) {
    case "version_conflict":
      return text.versionConflict;
    case "not_found":
      return text.notFound;
    // 2 件目を作れないオブジェクト形式でだけ起きる
    case "content_exists":
      return text.object.exists;
    // 公開の前に同じ規則で確かめているので、ここで合わないのは、開いたあとで定義が変わったとき
    case "validation_failed":
      return text.definitionChanged;
    default:
      return errorMessage(error);
  }
}
