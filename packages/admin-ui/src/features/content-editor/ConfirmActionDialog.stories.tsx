import type { Meta, StoryObj } from "@storybook/react-vite";
import { useRef } from "react";
import {
  expect,
  fn,
  mocked,
  screen,
  userEvent,
  waitFor,
  within,
} from "storybook/test";
import { ConfirmActionDialog } from "./ConfirmActionDialog";

const meta = {
  title: "features/content-editor/ConfirmActionDialog",
  component: ConfirmActionDialog,
  args: {
    available: true,
    disabled: false,
    openLabel: "削除",
    title: "このコンテンツを削除しますか？",
    description: "元に戻せません。",
    submitLabel: "削除する",
    onSubmit: fn(async () => {}),
    describeError: () => "通信できませんでした。",
    failedAfterLeaving: "削除できませんでした。",
    fallbackFocusRef: { current: null },
  },
  render: function Render(args) {
    const headingRef = useRef<HTMLHeadingElement>(null);
    return (
      <>
        <h1 ref={headingRef} tabIndex={-1}>
          見出し
        </h1>
        <ConfirmActionDialog {...args} fallbackFocusRef={headingRef} />
      </>
    );
  },
} satisfies Meta<typeof ConfirmActionDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

async function openDialog(canvasElement: HTMLElement) {
  const trigger = within(canvasElement).getByRole("button", { name: "削除" });
  await userEvent.click(trigger);
  const dialog = await screen.findByRole("alertdialog", {
    name: "このコンテンツを削除しますか？",
  });
  await waitFor(() => expect(dialog).toBeVisible());
  const queries = within(dialog);
  return {
    trigger,
    dialog: queries,
    cancel: queries.getByRole("button", { name: "キャンセル" }),
    submit: queries.getByRole("button", { name: "削除する" }),
  };
}

const expectClosed = () =>
  waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

export const Cancel: Story = {
  play: async ({ canvasElement, args }) => {
    const { trigger, cancel } = await openDialog(canvasElement);
    await expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(
      "元に戻せません。",
    );
    await userEvent.click(cancel);
    await expectClosed();
    await waitFor(() => expect(trigger).toHaveFocus());
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

// 済むと開くボタンが消えることがあるので、フォーカスは見出しに移す
export const Submit: Story = {
  play: async ({ canvasElement, args }) => {
    const { submit } = await openDialog(canvasElement);
    await userEvent.click(submit);
    await expectClosed();
    await expect(args.onSubmit).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(within(canvasElement).getByRole("heading")).toHaveFocus(),
    );
  },
};

// 失敗したら理由を出してそのままやり直せる。閉じて開き直すと、前の理由は出さない
export const Retry: Story = {
  play: async ({ canvasElement, args }) => {
    // args に書くと、始まる前のモックの初期化で消えるので、ここで設定する
    mocked(args.onSubmit)
      .mockRejectedValueOnce(new Error("x"))
      .mockRejectedValueOnce(new Error("x"));
    const first = await openDialog(canvasElement);
    await userEvent.click(first.submit);
    await expect(await first.dialog.findByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await userEvent.click(first.submit);
    await waitFor(() => expect(args.onSubmit).toHaveBeenCalledTimes(2));
    await expect(await first.dialog.findByRole("alert")).toBeVisible();
    await userEvent.click(first.cancel);
    await expectClosed();

    const second = await openDialog(canvasElement);
    await expect(second.dialog.queryByRole("alert")).toBeNull();
    await userEvent.click(second.submit);
    await expectClosed();
    await expect(args.onSubmit).toHaveBeenCalledTimes(3);
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  args: {
    onSubmit: fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  },
  play: async ({ canvasElement, args }) => {
    const { submit, cancel } = await openDialog(canvasElement);
    await userEvent.click(submit);
    await expect(submit).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(submit);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(cancel);
    await expect(screen.getByRole("alertdialog")).toBeVisible();

    finish();
    await expectClosed();
    await expect(args.onSubmit).toHaveBeenCalledOnce();
  },
};
