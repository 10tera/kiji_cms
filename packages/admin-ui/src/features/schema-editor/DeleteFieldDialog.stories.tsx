import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  expect,
  fn,
  mocked,
  screen,
  userEvent,
  waitFor,
  within,
} from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { DeleteFieldDialog } from "./DeleteFieldDialog";
import type { SaveFieldsInput } from "./use-save-fields";

const common = { type: "text", required: false, description: "" } as const;
const title = { ...common, id: "title", label: "タイトル" };
const lead = { ...common, id: "lead", label: "リード文" };

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  retiredFieldIds: [],
  fields: [title, lead],
};

const meta = {
  title: "features/schema-editor/DeleteFieldDialog",
  component: DeleteFieldDialog,
  args: {
    collection,
    collectionId: collection.id,
    field: lead,
    open: true,
    onOpenChange: fn(),
    onSave: fn<(input: SaveFieldsInput) => Promise<void>>(async () => {}),
    fallbackFocusRef: { current: null },
  },
  render: (args) => (
    <>
      <DeleteFieldDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof DeleteFieldDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function findDialog() {
  const dialog = await screen.findByRole("alertdialog", {
    name: "「リード文」を削除しますか？",
  });
  // 開く動きは透明から始まる。描画が遅れると透明のまま操作が進むので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  const queries = within(dialog);
  return {
    dialog: queries,
    submit: queries.getByRole("button", { name: "削除する" }),
  };
}

// うっかり Enter を押しても消えないように、フォーカスは「キャンセル」から始まる
export const Open: Story = {
  play: async () => {
    const { dialog } = await findDialog();
    await expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      "このフィールド（ID: lead）は、公開 API と管理画面に出なくなります。元に戻せません。同じ ID のフィールドを作り直すこともできません。",
    );
    await waitFor(() =>
      expect(dialog.getByRole("button", { name: "キャンセル" })).toHaveFocus(),
    );
  },
};

export const Delete: Story = {
  play: async ({ args }) => {
    const { submit } = await findDialog();
    await userEvent.click(submit);

    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
      id: collection.id,
      name: "blogs",
      version: 3,
      fields: [title],
    });
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(screen.getByText("「リード文」を削除しました")).toBeVisible(),
    );
  },
};

export const Cancel: Story = {
  play: async ({ args }) => {
    const { dialog } = await findDialog();
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    await expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

// 開いている間に消えていた
export const AlreadyDeleted: Story = {
  args: { collection: { ...collection, version: 4, fields: [title] } },
  play: async ({ args }) => {
    const { dialog, submit } = await findDialog();
    await userEvent.click(submit);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "すでに削除されています。",
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

// 開いている間に、同じ名前の別のコレクションに変わっていたら、同じ ID のフィールドがあっても消さない
export const CollectionReplaced: Story = {
  args: {
    collection: { ...collection, id: "0194a000-0000-7000-8000-0000000000c2" },
  },
  play: async ({ args }) => {
    const { dialog, submit } = await findDialog();
    await userEvent.click(submit);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "コレクションが見つかりませんでした。",
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

// 開いている間に表示名が変わっていたら、今の表示名で確かめてもらう
export const Renamed: Story = {
  args: { field: { ...lead, label: "前の名前" } },
  play: async () => {
    await findDialog();
  },
};

export const NotFound: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(404, "not_found", "x");
    }),
  },
  play: async ({ args }) => {
    const { dialog, submit } = await findDialog();
    await userEvent.click(submit);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "コレクションが見つかりませんでした。",
    );
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

// 失敗したら、そのままやり直せる
export const Retry: Story = {
  play: async ({ args }) => {
    // args に書くと、始まる前のモックの初期化で消えるので、ここで設定する
    mocked(args.onSave).mockRejectedValueOnce(
      new NetworkError(new TypeError("Failed to fetch")),
    );
    const { dialog, submit } = await findDialog();
    await userEvent.click(submit);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await userEvent.click(submit);
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onSave).toHaveBeenCalledTimes(2);
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  args: {
    onSave: fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  },
  play: async ({ args }) => {
    const { dialog, submit } = await findDialog();
    await userEvent.click(submit);
    await userEvent.click(submit);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    await expect(args.onOpenChange).not.toHaveBeenCalled();
    await expect(args.onSave).toHaveBeenCalledOnce();

    finish();
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
  },
};
