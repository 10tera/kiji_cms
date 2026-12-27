import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, screen, userEvent, waitFor } from "storybook/test";
import { LeaveDialog } from "./LeaveDialog";

const meta = {
  title: "features/content-editor/LeaveDialog",
  component: LeaveDialog,
  args: { open: true, sending: undefined, onStay: fn(), onLeave: fn() },
} satisfies Meta<typeof LeaveDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

const findButton = async (name: string) => {
  const button = await screen.findByRole("button", { name });
  await waitFor(() => expect(button).toBeVisible());
  return button;
};

export const Stay: Story = {
  play: async ({ args }) => {
    await userEvent.click(await findButton("編集を続ける"));
    await expect(args.onStay).toHaveBeenCalledOnce();
    await expect(args.onLeave).not.toHaveBeenCalled();
  },
};

export const Leave: Story = {
  play: async ({ args }) => {
    await userEvent.click(await findButton("保存せずに移動"));
    await expect(args.onLeave).toHaveBeenCalledOnce();
    await expect(args.onStay).not.toHaveBeenCalled();
  },
};

// 送ったものは取り消せないので、別の文言にする
export const Sending: Story = {
  args: { sending: "save" },
  play: async ({ args }) => {
    await expect(
      await screen.findByRole("alertdialog", {
        name: "まだ保存が終わっていません",
      }),
    ).toBeInTheDocument();
    await userEvent.click(await findButton("移動する"));
    await expect(args.onLeave).toHaveBeenCalledOnce();
  },
};

export const Acting: Story = {
  args: { sending: "action" },
  play: async ({ args }) => {
    await expect(
      await screen.findByRole("alertdialog"),
    ).toHaveAccessibleDescription(
      /送った非公開や削除は、移動しても取り消されません。/,
    );
    await userEvent.click(await findButton("この画面で待つ"));
    await expect(args.onStay).toHaveBeenCalledOnce();
  },
};

export const Uploading: Story = {
  args: { sending: "upload" },
  play: async ({ args }) => {
    await expect(
      await screen.findByRole("alertdialog", { name: "画像を送っています" }),
    ).toBeInTheDocument();
    await userEvent.click(await findButton("移動する"));
    await expect(args.onLeave).toHaveBeenCalledOnce();
  },
};

// 迷って Esc を押したときは、入力が消えないほうにする
export const Escape: Story = {
  play: async ({ args }) => {
    await findButton("編集を続ける");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(args.onStay).toHaveBeenCalledOnce());
    await expect(args.onLeave).not.toHaveBeenCalled();
  },
};
