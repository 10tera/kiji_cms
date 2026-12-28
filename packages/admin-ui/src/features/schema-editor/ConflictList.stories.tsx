import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";
import { ConflictList } from "./ConflictList";

const base = { slug: "hello", locale: "ja", status: "published" } as const;

const meta = {
  title: "features/schema-editor/ConflictList",
  component: ConflictList,
  args: {
    conflicts: {
      contents: [
        {
          ...base,
          id: "a1",
          title: "はじめまして",
          problems: [{ fieldId: "price", reason: "min" }],
        },
        {
          ...base,
          id: "a2",
          title: null,
          status: "published_with_draft",
          problems: [
            { fieldId: "price", reason: "max" },
            { fieldId: "price", reason: "integer" },
          ],
        },
        {
          ...base,
          id: "a3",
          slug: null,
          title: null,
          problems: [{ fieldId: "price", reason: "required" }],
        },
      ],
      contentCount: 3,
    },
    renderContentLink: ({ id, title }) => <a href={`#${id}`}>{title}</a>,
  },
} satisfies Meta<typeof ConflictList>;

export default meta;
type Story = StoryObj<typeof meta>;

// 題名がなければスラッグを、それもなければ題名がないことを出す
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "公開中の記事 3 件が、新しい設定に合わないため、保存しませんでした。",
    );
    const list = within(
      canvas.getByRole("list", { name: "新しい設定に合わない記事" }),
    );
    await expect(
      list.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual([
      "はじめまして最小値より小さい値です",
      "hello最大値より大きい値です、整数ではありません下書きがあります。公開すると、下書きの内容がすべて公開されます。",
      "（題名なし）値がありません",
    ]);
    await expect(canvas.queryByText(/だけを表示しています。/)).toBeNull();
  },
};

export const Limited: Story = {
  args: { conflicts: { ...meta.args.conflicts, contentCount: 250 } },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(
        "更新が新しい順に、3 件だけを表示しています。",
      ),
    ).toBeVisible();
  },
};

// 書き換えた選択肢は、保存するまで記事の側で選べないので、直す順番を伝える
export const RemovedOption: Story = {
  args: {
    conflicts: {
      contents: [
        {
          ...base,
          id: "a1",
          title: "はじめまして",
          problems: [{ fieldId: "category", reason: "options" }],
        },
      ],
      contentCount: 1,
    },
  },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(/選択肢を書き換えるときは、/),
    ).toBeVisible();
  },
};
