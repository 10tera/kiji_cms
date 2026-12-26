import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ApiError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { EditCollectionDialog } from "./EditCollectionDialog";

const meta = {
  title: "features/collection-list/EditCollectionDialog",
  component: EditCollectionDialog,
  args: {
    collection: {
      id: "0194a000-0000-7000-8000-0000000000c1",
      name: "blogs",
      label: "ブログ",
      kind: "list",
      version: 3,
      createdAt: "2026-12-24T00:00:00.000Z",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
    open: true,
    onOpenChange: fn(),
    onUpdate: fn(async () => {}),
  },
  render: (args) => (
    <>
      <EditCollectionDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof EditCollectionDialog>;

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

export const Open: Story = {
  play: async () => {
    const dialog = await findDialog();
    await expect(dialog.getByLabelText("表示名")).toHaveValue("ブログ");
    await expect(dialog.getByLabelText("名前")).toHaveValue("blogs");
    await waitFor(() =>
      expect(
        dialog.getByText("形式はリスト形式です。形式は変えられません。"),
      ).toBeVisible(),
    );
    await expect(dialog.queryByText(/404/)).toBeNull();
  },
};

export const SaveLabel: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "日記");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(args.onUpdate).toHaveBeenCalledExactlyOnceWith({
        name: "blogs",
        changes: {
          id: "0194a000-0000-7000-8000-0000000000c1",
          version: 3,
          label: "日記",
        },
      }),
    );
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(screen.getByText("「日記」を保存しました")).toBeVisible(),
    );
  },
};

// 名前を変えると、保存する前に URL が変わることを警告する
export const RenameWarning: Story = {
  play: async () => {
    const dialog = await findDialog();
    const name = dialog.getByLabelText("名前");
    await retype(name, "posts");
    await expect(dialog.getByRole("status")).toHaveTextContent(
      "公開 API の URL が /v1/blogs から /v1/posts に変わります。古い URL はすぐに 404 になる",
    );

    await retype(name, "blogs");
    await expect(dialog.getByRole("status")).toBeEmptyDOMElement();
  },
};

export const NothingChanged: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onUpdate).not.toHaveBeenCalled();
  },
};

// 入力を消さずに、開き直すよう伝える
export const VersionConflict: Story = {
  args: {
    onUpdate: fn(async () => {
      throw new ApiError(409, "version_conflict", "x");
    }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "日記");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "ほかの人が先に更新しました。このダイアログを閉じて、一覧で最新の内容を確かめてから、編集し直してください。",
    );
    await expect(dialog.getByLabelText("表示名")).toHaveValue("日記");
    await expect(args.onOpenChange).not.toHaveBeenCalled();
  },
};

// ほかの人が名前を変えたときも、古い名前では引けないので not_found になる
export const NotFound: Story = {
  args: {
    onUpdate: fn(async () => {
      throw new ApiError(404, "not_found", "x");
    }),
  },
  play: async () => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "日記");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "ほかの人が名前を変えたか、削除した可能性があります。",
    );
  },
};

export const NameTaken: Story = {
  args: {
    onUpdate: fn(async () => {
      throw new ApiError(409, "name_taken", "x");
    }),
  },
  play: async () => {
    const dialog = await findDialog();
    const name = dialog.getByLabelText("名前");
    await retype(name, "news");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(name).toHaveAccessibleDescription(
        /この名前はすでに使われています。/,
      ),
    );
    await userEvent.type(name, "2");
    await expect(name).toBeValid();
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  args: {
    onUpdate: fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "日記");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(dialog.getByRole("button", { name: "保存" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    finish();
    await waitFor(() => expect(args.onOpenChange).toHaveBeenCalledWith(false));
  },
};
