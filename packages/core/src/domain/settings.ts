import * as v from "valibot";
import { maxMediaSizeSchema } from "./media";

/** 設定の変更の検証（ADR 0034）。変えられる項目は今は 1 つだけなので、必須にして、何も変えない本文を断る */
export const settingsChangesSchema = v.strictObject({
  maxMediaSize: maxMediaSizeSchema,
});
export type SettingsChanges = v.InferOutput<typeof settingsChangesSchema>;
