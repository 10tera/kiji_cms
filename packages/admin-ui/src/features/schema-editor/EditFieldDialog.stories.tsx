import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { EditFieldDialog } from "./EditFieldDialog";

const field: CollectionDetail["fields"][number] = {
  id: "title",
  type: "text",
  label: "タイトル",
  required: true,
  description: "短めに",
};

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  retiredFieldIds: [],
  fields: [field],
};

const meta = {
  title: "features/schema-editor/EditFieldDialog",
  component: EditFieldDialog,
  args: {
    collection,
    field,
    open: true,
    onOpenChange: fn(),
    onSave: fn(async () => {}),
  },
  render: (args) => (
    <>
      <EditFieldDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof EditFieldDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function findDialog() {
  const dialog = await screen.findByRole("dialog");
  // 開く動きは透明から始まる。描画が遅れると透明のまま操作が進むので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

async function retype(input: HTMLElement, value: string) {
  await userEvent.clear(input);
  await userEvent.type(input, value);
}

// ID と種類は見せるだけで、欄を置かない
export const Open: Story = {
  play: async () => {
    const dialog = await findDialog();
    await expect(
      dialog.getByText(
        "ID は title、種類はテキストです。ID と種類は変えられません。",
      ),
    ).toBeVisible();
    await expect(
      dialog.getAllByRole("textbox").map((input) => input.getAttribute("name")),
    ).toEqual(["label", "description"]);
    await expect(dialog.getByLabelText("表示名")).toHaveValue("タイトル");
    await expect(dialog.getByLabelText("説明文")).toHaveValue("短めに");
  },
};

export const Save: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.clear(dialog.getByLabelText("説明文"));
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
        id: collection.id,
        name: "blogs",
        version: 3,
        fields: [{ ...field, label: "題名", description: "" }],
      }),
    );
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(screen.getByText("「題名」を保存しました")).toBeVisible(),
    );
  },
};

export const NothingChanged: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

export const Invalid: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    const label = dialog.getByLabelText("表示名");
    await userEvent.clear(label);
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(label).toHaveAccessibleDescription(/入力してください。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

// 入力を消さずに、開き直すよう伝える
export const VersionConflict: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(409, "version_conflict", "x");
    }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "ほかの人が先に更新しました。このダイアログを閉じて、最新の内容を確かめてから、編集し直してください。",
    );
    await expect(dialog.getByLabelText("表示名")).toHaveValue("題名");
    await expect(args.onOpenChange).not.toHaveBeenCalled();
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
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(dialog.getByRole("button", { name: "保存" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    finish();
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
  },
};

// 同じ名前で作り直されたときは、画面は新しいコレクションのまま残るので、なくなったのはコレクションだと伝える
export const NotFound: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(404, "not_found", "x");
    }),
  },
  play: async () => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "コレクションが見つかりませんでした。",
    );
  },
};

// 説明文が長くても、ダイアログは画面に収まり、中をスクロールして保存できる
export const LongDescription: Story = {
  args: { field: { ...field, description: "行\n".repeat(200) } },
  play: async ({ args }) => {
    await findDialog();
    const { top, bottom } = screen.getByRole("dialog").getBoundingClientRect();
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);

    const save = screen.getByRole("button", { name: "保存" });
    save.scrollIntoView();
    await expect(save.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      window.innerHeight,
    );
    await userEvent.click(save);
    await waitFor(() => expect(args.onOpenChange).toHaveBeenCalledWith(false));
  },
};

const category: CollectionDetail["fields"][number] = {
  id: "category",
  type: "select",
  label: "分類",
  required: true,
  description: "",
  options: ["お知らせ", "日記"],
};

// 今ある選択肢は見せるだけにし、最後に足せる
export const AddOptions: Story = {
  args: {
    collection: { ...collection, fields: [field, category] },
    field: category,
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const current = within(dialog.getByRole("list", { name: "今の選択肢" }));
    await expect(
      current.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual(["お知らせ", "日記"]);

    const newOptions = dialog.getByLabelText("追加する選択肢");
    await userEvent.type(newOptions, "日記");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(newOptions).toHaveAccessibleDescription(/同じ選択肢があります。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await retype(newOptions, "告知{Enter}コラム");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
        id: collection.id,
        name: "blogs",
        version: 3,
        fields: [
          field,
          { ...category, options: ["お知らせ", "日記", "告知", "コラム"] },
        ],
      }),
    );
  },
};
