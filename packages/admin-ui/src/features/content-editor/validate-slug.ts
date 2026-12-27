import { slugSchema } from "@kiji/core";
import { fieldValidator } from "@/shared/lib/field-validator";
import { messagesFor } from "@/shared/lib/i18n";
import { messages } from "./messages";

/** スラッグの欄の検証。作るときに空を許すかは、使う側で決める */
export const validateSlug = fieldValidator(slugSchema, {
  regex: messagesFor(messages).slugPattern,
});
