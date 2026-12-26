import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { CreateCollectionDialog } from "./CreateCollectionDialog";

const meta = {
  title: "features/collection-list/CreateCollectionDialog",
  component: CreateCollectionDialog,
  args: { onCreate: fn(async () => {}) },
  render: (args) => (
    <>
      <CreateCollectionDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof CreateCollectionDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function openDialog(canvasElement: HTMLElement) {
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: "コレクションを作成" }),
  );
  const dialog = await screen.findByRole("dialog");
  // 開く動きは透明から始まる。描画が遅れると透明のまま操作が進むので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

type Dialog = Awaited<ReturnType<typeof openDialog>>;

async function fillAndSubmit(dialog: Dialog, label: string, name: string) {
  await userEvent.type(dialog.getByLabelText("表示名"), label);
  await userEvent.type(dialog.getByLabelText("名前"), name);
  await userEvent.click(dialog.getByRole("button", { name: "作成" }));
}

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog.getByLabelText("形式")).toHaveTextContent("リスト形式");
    // 開いた直後は、まだエラーを出さない
    await expect(dialog.queryByRole("alert")).toBeNull();
  },
};

export const Create: Story = {
  play: async ({ canvasElement, args }) => {
    const dialog = await openDialog(canvasElement);
    await userEvent.click(dialog.getByLabelText("形式"));
    await userEvent.click(
      await screen.findByRole("option", { name: "オブジェクト形式" }),
    );
    await fillAndSubmit(dialog, " サイトの概要 ", "about");

    // 表示名の前後の空白は取り、フィールドは空で作る
    await expect(args.onCreate).toHaveBeenCalledExactlyOnceWith({
      label: "サイトの概要",
      name: "about",
      kind: "object",
      fields: [],
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(screen.getByText("「サイトの概要」を作成しました")).toBeVisible(),
    );
  },
};

export const Invalid: Story = {
  play: async ({ canvasElement, args }) => {
    const dialog = await openDialog(canvasElement);
    const name = dialog.getByLabelText("名前");
    await userEvent.click(dialog.getByRole("button", { name: "作成" }));
    await expect(dialog.getAllByText("入力してください。")).toHaveLength(2);

    await userEvent.type(name, "Blogs");
    await expect(name).toHaveAccessibleDescription(
      /英小文字で始め、英小文字・数字・「-」・「_」だけで入力してください。/,
    );

    await userEvent.clear(name);
    await userEvent.type(name, "media");
    await expect(name).toHaveAccessibleDescription(/この名前は使えません。/);
    await expect(args.onCreate).not.toHaveBeenCalled();
  },
};

export const NameTaken: Story = {
  args: {
    onCreate: fn(async () => {
      throw new ApiError(409, "name_taken", "x");
    }),
  },
  play: async ({ canvasElement, args }) => {
    const dialog = await openDialog(canvasElement);
    await fillAndSubmit(dialog, "ブログ", "blogs");

    const name = dialog.getByLabelText("名前");
    await waitFor(() =>
      expect(name).toHaveAccessibleDescription(
        /この名前はすでに使われています。/,
      ),
    );
    await expect(dialog.getByLabelText("表示名")).toHaveValue("ブログ");

    // 名前を直すとエラーが消え、もう一度送れる
    await userEvent.type(name, "2");
    await expect(name).toBeValid();
    await userEvent.click(dialog.getByRole("button", { name: "作成" }));
    await waitFor(() => expect(args.onCreate).toHaveBeenCalledTimes(2));
  },
};

export const RequestFailed: Story = {
  args: {
    onCreate: fn(async () => {
      throw new NetworkError(new TypeError("Failed to fetch"));
    }),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await fillAndSubmit(dialog, "ブログ", "blogs");

    // 入力を残したまま、理由を出す
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await expect(dialog.getByLabelText("名前")).toHaveValue("blogs");

    // 開き直すと、入力も理由も消える
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const reopened = await openDialog(canvasElement);
    await expect(reopened.getByLabelText("名前")).toHaveValue("");
    await expect(reopened.queryByRole("alert")).toBeNull();
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  args: {
    onCreate: fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await fillAndSubmit(dialog, "ブログ", "blogs");

    await expect(dialog.getByRole("button", { name: "作成" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    // 閉じる動きの途中でもまだ見えているので、見えるかだけでなく、閉じ始めていないこと（data-open）も確かめる
    const popup = screen.getByRole("dialog");
    await expect(popup).toHaveAttribute("data-open");
    await expect(popup).toBeVisible();

    finish();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  },
};
