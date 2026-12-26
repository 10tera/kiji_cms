import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { SchemaEditor } from "./SchemaEditor";

const common = { required: false, description: "" };

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  fields: [
    { ...common, id: "title", label: "タイトル", type: "text", required: true },
    { ...common, id: "body", label: "本文", type: "textarea" },
    { ...common, id: "price", label: "価格", type: "number", integer: true },
    { ...common, id: "eventDate", label: "開催日", type: "date" },
    { ...common, id: "opensAt", label: "開場", type: "datetime" },
    {
      ...common,
      id: "category",
      label: "カテゴリ",
      type: "select",
      options: ["お知らせ", "日記"],
    },
    {
      ...common,
      id: "pinned",
      label: "上に固定",
      type: "boolean",
      default: false,
    },
    { ...common, id: "cover", label: "カバー画像", type: "image" },
  ],
};

const meta = {
  title: "features/schema-editor/SchemaEditor",
  component: SchemaEditor,
  args: { collection, error: null, onRetry: fn() },
} satisfies Meta<typeof SchemaEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

// 定義の順に、すべての種類を日本語の名前で出す
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole("heading", { level: 1, name: "「ブログ」のフィールド" }),
    ).toBeVisible();
    const table = within(
      canvas.getByRole("table", { name: "フィールドの一覧" }),
    );
    const rows = table.getAllByRole("row").slice(1);
    await expect(
      rows.map((row) =>
        within(row)
          .getAllByRole("cell")
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      ["タイトル", "title", "テキスト", "必須"],
      ["本文", "body", "テキストエリア", "任意"],
      ["価格", "price", "数値", "任意"],
      ["開催日", "eventDate", "日付", "任意"],
      ["開場", "opensAt", "日時", "任意"],
      ["カテゴリ", "category", "セレクト", "任意"],
      ["上に固定", "pinned", "真偽値", "任意"],
      ["カバー画像", "cover", "画像", "任意"],
    ]);
  },
};

export const Empty: Story = {
  args: { collection: { ...collection, fields: [] } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText("フィールドはまだありません"),
    ).toBeVisible();
  },
};

export const Loading: Story = {
  args: { collection: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent(
      "読み込んでいます…",
    );
  },
};

export const LoadFailed: Story = {
  args: {
    collection: undefined,
    error: new NetworkError(new TypeError("Failed to fetch")),
  },
  play: async ({ canvasElement, args }) => {
    const alert = within(canvasElement).getByRole("alert");
    await expect(alert).toHaveTextContent("通信できませんでした。");
    await userEvent.click(
      within(alert).getByRole("button", { name: "もう一度読み込む" }),
    );
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};

// 一度取れたあとの取り直しに失敗しても、フィールドは残す
export const RefetchFailed: Story = {
  args: { error: new ApiError(500, undefined, "x") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("title")).toBeVisible();
    await expect(canvas.queryByRole("alert")).toBeNull();
  },
};

// 取り直しでコレクションがなくなったと分かったら、前に取れた内容は見せない
export const NotFound: Story = {
  args: { error: new ApiError(404, "not_found", "x") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "コレクションが見つかりませんでした。",
    );
    await expect(canvas.queryByRole("table")).toBeNull();
  },
};
