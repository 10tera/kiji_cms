import type { ImageValue } from "@kiji/core";
import {
  columnVisibilityFeature,
  createColumnHelper,
  metaHelper,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { cn } from "cn";
import { useState } from "react";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail, ContentPage } from "@/data/contents";
import { mediaFileUrl } from "@/data/media";
import { useMessages } from "@/shared/lib/i18n";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { loadColumns, saveColumns } from "./column-storage";
import {
  columnFields,
  columnVisibility,
  fieldCellImage,
  fieldCellText,
  fieldColumnId,
} from "./content-columns";
import { contentTitle } from "./content-title";
import { ImageThumbnail } from "./ImageThumbnail";
import { messages } from "./messages";

interface ContentTableProps {
  collection: CollectionDetail;
  /** 取れていなければ undefined。その間も、列は選べる */
  contents: ContentPage["contents"] | undefined;
  /** 当てはまるものがないときに、表の中に出す文言 */
  emptyMessage: string;
  /** コンテンツを開くリンク。URL を知っているルートが作る */
  renderContentLink: (id: string, title: string) => React.ReactNode;
  /** 表の上の、列の選択の隣に置くもの */
  toolbar: React.ReactNode;
  /** 取れていない間に、表の代わりに出すもの */
  children: React.ReactNode;
}

// 並べ替え・絞り込み・ページ分けは API が行うので、表には列の表示だけを任せる（ADR 0029）
const features = tableFeatures({
  columnVisibilityFeature,
  columnMeta: metaHelper<{
    headClassName?: string;
    cellClassName?: string;
    /** 画像の列だけが持つ。セルに出す画像を返す */
    image?: (content: ContentDetail) => ImageValue | null;
  }>(),
});
const helper = createColumnHelper<typeof features, ContentDetail>();

/** 見出しの列の ID */
const TITLE = "title";

/** 描くたびに新しい配列を渡すと、表が行を作り直し続けるので、同じものを使う */
const NO_CONTENTS: ContentDetail[] = [];

// 横にスクロールしても、どの記事か分かるように固定する。下を通る列が透けないように、行の背景と同じ色を重ねずに塗る
const PINNED =
  "sticky left-0 z-10 bg-background group-hover/row:bg-[color-mix(in_oklab,var(--muted)_50%,var(--background))]";
/** 長い値は 1 行で切る。全文は編集画面で見る */
const ONE_LINE = "max-w-64 truncate";

/** コンテンツの一覧の表と、表示する列の選択。使う側は、コレクションごとに key を変える */
export function ContentTable({
  collection,
  contents,
  emptyMessage,
  renderContentLink,
  toolbar,
  children,
}: ContentTableProps) {
  const text = useMessages(messages);
  const [chosen, setChosen] = useState(() => loadColumns(collection.id));
  const visibility = columnVisibility(collection.fields, chosen);

  // ここにセルの部品を書くと、列を作り直したときに部品も作り直されて、リンクのフォーカスが外れたり、画像を読み直したりする。
  // 列は文字列か画像の値を返すだけにし、リンクと画像は行を描くところで付ける
  const columns = helper.columns([
    helper.accessor(
      (content) => contentTitle(collection.fields, content) ?? text.untitled,
      {
        id: TITLE,
        header: text.columns.title,
        enableHiding: false,
        meta: {
          headClassName: PINNED,
          cellClassName: cn(
            PINNED,
            "max-w-80 min-w-48 font-medium wrap-anywhere whitespace-normal",
          ),
        },
      },
    ),
    helper.accessor(({ slug }) => slug ?? "", {
      id: "slug",
      header: text.columns.slug,
      meta: { cellClassName: cn(ONE_LINE, "font-mono") },
    }),
    helper.accessor(({ status }) => text.statuses[status], {
      id: "status",
      header: text.columns.status,
    }),
    ...columnFields(collection.fields).map((field) =>
      field.type === "image"
        ? helper.display({
            id: fieldColumnId(field.id),
            header: field.label,
            meta: {
              headClassName: ONE_LINE,
              image: (content) => fieldCellImage(field, content),
            },
          })
        : helper.accessor((content) => fieldCellText(field, content), {
            id: fieldColumnId(field.id),
            header: field.label,
            meta: { headClassName: ONE_LINE, cellClassName: ONE_LINE },
          }),
    ),
  ]);

  const table = useTable({
    features,
    columns,
    data: contents ?? NO_CONTENTS,
    getRowId: ({ id }) => id,
    state: { columnVisibility: visibility },
    onColumnVisibilityChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(visibility) : updater;
      setChosen(next);
      saveColumns(collection.id, next);
    },
  });
  const { rows } = table.getRowModel();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {toolbar}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="outline" className="ml-auto" />}
          >
            {text.chooseColumns}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto max-w-72">
            {table
              .getAllLeafColumns()
              .filter((column) => column.getCanHide())
              .map((column) => (
                <DropdownMenuCheckboxItem
                  key={column.id}
                  className="wrap-anywhere"
                  checked={visibility[column.id] ?? false}
                  onCheckedChange={(checked) =>
                    column.toggleVisibility(checked)
                  }
                >
                  {String(column.columnDef.header)}
                </DropdownMenuCheckboxItem>
              ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {contents ? (
        <Table>
          {/* 見出しと同じ内容なので、画面には出さずに読み上げにだけ使う */}
          <TableCaption className="sr-only">{text.caption}</TableCaption>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id} className="group/row">
                {group.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    className={header.column.columnDef.meta?.headClassName}
                  >
                    {String(header.column.columnDef.header)}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className="group/row">
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={cell.column.columnDef.meta?.cellClassName}
                  >
                    {cell.column.id === TITLE ? (
                      <div className="*:line-clamp-2">
                        {renderContentLink(row.id, String(cell.getValue()))}
                      </div>
                    ) : cell.column.columnDef.meta?.image ? (
                      <ImageCell
                        image={cell.column.columnDef.meta.image(row.original)}
                      />
                    ) : (
                      String(cell.getValue())
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="h-24 text-center text-muted-foreground"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      ) : (
        children
      )}
    </>
  );
}

/** 画像の列のセルの中身。画像がなければ空にする */
function ImageCell({ image }: { image: ImageValue | null }) {
  return (
    image && (
      <ImageThumbnail src={mediaFileUrl(image.mediaId)} alt={image.alt} />
    )
  );
}
