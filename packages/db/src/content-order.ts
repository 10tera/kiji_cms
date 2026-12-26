import type { ContentListQuery } from "@kiji/core";
import { asc, desc } from "drizzle-orm";
import { contentLocales, contents } from "./schema";

const orderColumns = {
  createdAt: contents.createdAt,
  updatedAt: contentLocales.updatedAt,
  publishedAt: contentLocales.publishedAt,
  revisedAt: contentLocales.revisedAt,
};

/** 一覧の並び順。日時が同じものの順が決まらないと、ページをまたいで重なったり抜けたりするので、ID も使う */
export function contentOrder({
  orderBy,
  direction,
}: Pick<ContentListQuery, "orderBy" | "direction">) {
  const order = direction === "asc" ? asc : desc;
  return [order(orderColumns[orderBy]), order(contents.id)];
}
