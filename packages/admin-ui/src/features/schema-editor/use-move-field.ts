import { useState } from "react";
import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
import { errorMessage } from "@/shared/lib/error-message";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { type MoveDirection, moveField } from "./field-edits";
import { messages } from "./messages";
import type { SaveFieldsInput } from "./use-save-fields";

/** フィールドを 1 つずつ動かして、すぐ保存する操作。保存の結果は、画面に出す文言で返す */
export function useMoveField(
  collection: CollectionDetail,
  onSave: (input: SaveFieldsInput) => Promise<unknown>,
) {
  const text = useMessages(messages);
  /** 保存している途中か。続けて送ると、古い版を送って自分の更新と競合するので、その間は次の操作をさせない */
  const [moving, setMoving] = useState(false);
  /** 動かした結果。並びが変わったことは画面で分かるので、読み上げにだけ使う */
  const [status, setStatus] = useState<string>();
  const [error, setError] = useState<string>();

  const move = async (
    field: CollectionDetail["fields"][number],
    direction: MoveDirection,
  ) => {
    const fields = moveField(collection.fields, field.id, direction);
    if (!fields) {
      return;
    }
    const { id, name, version } = collection;
    setMoving(true);
    setStatus(undefined);
    setError(undefined);
    try {
      await onSave({ id, name, version, fields });
      setStatus(
        formatMessage(text.move.moved, {
          label: field.label,
          position: fields.indexOf(field) + 1,
          count: fields.length,
        }),
      );
    } catch (failure) {
      const code = failure instanceof ApiError ? failure.code : undefined;
      setError(
        code === "version_conflict"
          ? text.move.versionConflict
          : code === "not_found"
            ? text.notFound
            : errorMessage(failure),
      );
    } finally {
      setMoving(false);
    }
  };

  return { moving, status, error, clearError: () => setError(undefined), move };
}
