import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { SchemaEditor } from "./SchemaEditor";
import type { SaveFieldsInput } from "./use-save-fields";

const common = { required: false, description: "" } as const;

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 1,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  retiredFieldIds: [],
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
    },
    { ...common, id: "cover", label: "カバー画像", type: "image" },
  ],
};

const meta = {
  title: "features/schema-editor/SchemaEditor",
  component: SchemaEditor,
  args: {
    collection,
    error: null,
    onRetry: fn(),
    onSave: fn<(input: SaveFieldsInput) => Promise<void>>(async () => {}),
    renderContentLink: ({ id, title }) => <a href={`#${id}`}>{title}</a>,
    renderWithTimeZone: (render) =>
      render({ status: "ready", timeZone: "America/New_York" }),
  },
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
      ["タイトル", "title", "テキスト", "必須", "編集削除"],
      ["本文", "body", "テキストエリア", "任意", "編集削除"],
      ["価格", "price", "数値", "任意", "編集削除"],
      ["開催日", "eventDate", "日付", "任意", "編集削除"],
      ["開場", "opensAt", "日時", "任意", "編集削除"],
      ["カテゴリ", "category", "セレクト", "任意", "編集削除"],
      ["上に固定", "pinned", "真偽値", "任意", "編集削除"],
      ["カバー画像", "cover", "画像", "任意", "編集削除"],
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

// 行のボタンから、そのフィールドを編集する。閉じると、押したボタンに戻る
export const Edit: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", {
      name: "「本文」を編集",
    });
    await userEvent.click(button);
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(dialog.getByLabelText("表示名"), "2");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(button).toHaveFocus();

    // 途中で閉じたら入力を捨て、開き直すと今の値から始まる
    await userEvent.click(button);
    const reopened = within(await screen.findByRole("dialog"));
    await expect(reopened.getByLabelText("表示名")).toHaveValue("本文");
    await userEvent.type(reopened.getByLabelText("説明文"), "記事の中身");
    await userEvent.click(reopened.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
      id: collection.id,
      name: "blogs",
      version: 1,
      fields: collection.fields.map((field) =>
        field.id === "body" ? { ...field, description: "記事の中身" } : field,
      ),
    });
  },
};

/** 表に出ているフィールドの ID の並び */
function fieldIds(canvasElement: HTMLElement) {
  return within(canvasElement)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[1]?.textContent);
}

// 1 つずつ動かして、すぐ保存する。続けて押せるように、フォーカスは押したボタンに残す
export const Move: Story = {
  args: {
    collection: { ...collection, fields: collection.fields.slice(0, 3) },
  },
  // 保存した内容を、本物の画面と同じように表に反映する
  render: function MoveStory(args) {
    const [current, setCurrent] = useState(args.collection);
    return (
      <SchemaEditor
        {...args}
        collection={current}
        onSave={async (input) => {
          await args.onSave(input);
          setCurrent(
            (previous) =>
              previous && {
                ...previous,
                fields: input.fields.flatMap(({ id }) =>
                  collection.fields.filter((field) => field.id === id),
                ),
                version: input.version + 1,
              },
          );
        }}
      />
    );
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const down = canvas.getByRole("button", { name: "「タイトル」を下へ移動" });
    await expect(
      canvas.getByRole("button", { name: "「タイトル」を上へ移動" }),
    ).toHaveAttribute("aria-disabled", "true");

    down.focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(fieldIds(canvasElement)).toEqual(["body", "title", "price"]),
    );
    await waitFor(() =>
      expect(canvas.getByRole("status")).toHaveTextContent(
        "「タイトル」を 3 件中 2 番目に移動しました",
      ),
    );
    await expect(down).toHaveFocus();

    // 端まで動かすと押せなくなるが、フォーカスは残る
    await userEvent.keyboard("{Enter}");
    await waitFor(() =>
      expect(fieldIds(canvasElement)).toEqual(["body", "price", "title"]),
    );
    await waitFor(() => expect(down).toHaveAttribute("aria-disabled", "true"));
    await expect(down).toHaveFocus();
    await userEvent.keyboard("{Enter}");

    await userEvent.click(
      canvas.getByRole("button", { name: "「タイトル」を上へ移動" }),
    );
    await waitFor(() =>
      expect(fieldIds(canvasElement)).toEqual(["body", "title", "price"]),
    );
    await expect(args.onSave).toHaveBeenCalledTimes(3);
    await expect(args.onSave).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: collection.id, name: "blogs", version: 3 }),
    );
  },
};

let finishMove: () => void = () => {};

// 保存している間は、次の移動も編集も始められない（古い版を送ってしまうため）
export const Moving: Story = {
  args: {
    onSave: fn(
      () =>
        new Promise<void>((resolve) => {
          finishMove = resolve;
        }),
    ),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const down = canvas.getByRole("button", { name: "「本文」を下へ移動" });
    const edit = canvas.getByRole("button", { name: "「本文」を編集" });
    await userEvent.click(down);
    await userEvent.click(down);
    await userEvent.click(edit);
    await expect(args.onSave).toHaveBeenCalledOnce();
    await expect(screen.queryByRole("dialog")).toBeNull();

    finishMove();
    await waitFor(() => expect(edit).toHaveAttribute("aria-disabled", "false"));
  },
};

export const MoveConflict: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(409, "version_conflict", "x");
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "「本文」を下へ移動" }),
    );
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "ほかの人が先に更新したため、移動しませんでした。",
    );

    // 別の操作を始めたら、前の失敗は消す
    await userEvent.click(
      canvas.getByRole("button", { name: "「本文」を編集" }),
    );
    await waitFor(() => expect(canvas.queryByRole("alert")).toBeNull());
  },
};

// 今あるフィールドの最後に足す。閉じると、押したボタンに戻る
export const Add: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole("button", {
      name: "フィールドを追加",
    });
    await userEvent.click(button);
    const dialog = within(await screen.findByRole("dialog"));
    await userEvent.type(dialog.getByLabelText("ID"), "lead");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(button).toHaveFocus();

    // 途中で閉じたら入力を捨て、開き直すと空から始まる
    await userEvent.click(button);
    const reopened = within(await screen.findByRole("dialog"));
    await expect(reopened.getByLabelText("ID")).toHaveValue("");
    await userEvent.type(reopened.getByLabelText("表示名"), "リード文");
    await userEvent.type(reopened.getByLabelText("ID"), "lead");
    await userEvent.click(reopened.getByRole("button", { name: "追加" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
      id: collection.id,
      name: "blogs",
      version: 1,
      fields: [
        ...collection.fields,
        {
          id: "lead",
          label: "リード文",
          type: "text",
          required: false,
          description: "",
        },
      ],
    });
  },
};

// 消すと行のボタンもなくなるので、フォーカスを見出しに移す。やめたときは、押したボタンに戻る
export const Delete: Story = {
  render: function Render(args) {
    const [current, setCurrent] = useState(collection);
    return (
      <SchemaEditor
        {...args}
        collection={current}
        onSave={async ({ fields }) => {
          setCurrent({ ...current, fields, version: current.version + 1 });
        }}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const button = canvas.getByRole("button", { name: "「本文」を削除" });
    await userEvent.click(button);
    await screen.findByRole("alertdialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(button).toHaveFocus();

    await userEvent.click(button);
    const dialog = within(await screen.findByRole("alertdialog"));
    await userEvent.click(dialog.getByRole("button", { name: "削除する" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await expect(canvas.queryByRole("cell", { name: "本文" })).toBeNull();
    await expect(canvas.getByRole("heading", { level: 1 })).toHaveFocus();
  },
};
