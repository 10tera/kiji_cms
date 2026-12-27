import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  expect,
  fn,
  mocked,
  screen,
  userEvent,
  waitFor,
  within,
} from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { ChangeSlugDialog } from "./ChangeSlugDialog";

const meta = {
  title: "features/content-editor/ChangeSlugDialog",
  component: ChangeSlugDialog,
  args: {
    collectionName: "blogs",
    slug: "hello",
    isPublished: true,
    disabled: false,
    onSubmit: fn(async () => {}),
    describeError: () => "通信できませんでした。",
  },
} satisfies Meta<typeof ChangeSlugDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

async function openDialog(canvasElement: HTMLElement) {
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: "スラッグを変更" }),
  );
  const element = await screen.findByRole("dialog", { name: "スラッグを変更" });
  await waitFor(() => expect(element).toBeVisible());
  const dialog = within(element);
  const slug = dialog.getByLabelText("スラッグ");
  return {
    dialog,
    slug,
    submit: dialog.getByRole("button", { name: "変更する" }),
    retype: async (value: string) => {
      await userEvent.clear(slug);
      await userEvent.type(slug, value);
    },
  };
}

const expectClosed = () =>
  waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

// 公開中なら、変える前に、古い URL が使えなくなることを警告する
export const PublishedWarning: Story = {
  play: async ({ canvasElement, args }) => {
    const { dialog, slug, submit, retype } = await openDialog(canvasElement);
    await expect(slug).toHaveValue("hello");
    await expect(dialog.getByRole("status")).toBeEmptyDOMElement();
    await retype("renamed");
    await expect(
      dialog.getByText(
        "公開 API の URL が /v1/blogs/hello から /v1/blogs/renamed に変わります。",
      ),
    ).toBeVisible();
    await expect(dialog.getByRole("status")).toHaveTextContent(
      "古い URL はすぐに 404 になる",
    );
    await userEvent.click(submit);
    await expectClosed();
    await expect(args.onSubmit).toHaveBeenCalledExactlyOnceWith("renamed");
  },
};

export const Draft: Story = {
  args: { isPublished: false },
  play: async ({ canvasElement }) => {
    const { dialog, retype } = await openDialog(canvasElement);
    await retype("renamed");
    await expect(dialog.queryByText(/公開 API の URL が/)).toBeNull();
    await expect(dialog.getByRole("status")).toHaveTextContent(
      "開いたあとで公開されていた場合は",
    );
  },
};

// ほかの人が変えていて画面のスラッグが古いことがあるので、同じスラッグでも送る
export const SameSlug: Story = {
  play: async ({ canvasElement, args }) => {
    const { submit } = await openDialog(canvasElement);
    await userEvent.click(submit);
    await expectClosed();
    await expect(args.onSubmit).toHaveBeenCalledExactlyOnceWith("hello");
  },
};

// 使えない文字と空は、送らずに欄で伝える。閉じて開き直すと、今のスラッグから始める
export const Invalid: Story = {
  play: async ({ canvasElement, args }) => {
    const { slug, submit, retype } = await openDialog(canvasElement);
    await retype("Hello");
    await waitFor(() =>
      expect(slug).toHaveAccessibleDescription(
        /英小文字・数字・「-」・「_」だけで入力してください。/,
      ),
    );
    await userEvent.clear(slug);
    await userEvent.click(submit);
    await waitFor(() =>
      expect(slug).toHaveAccessibleDescription(/(^|\s)入力してください。/),
    );
    await expect(args.onSubmit).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    await expectClosed();
    await expect((await openDialog(canvasElement)).slug).toHaveValue("hello");
  },
};

export const Failed: Story = {
  play: async ({ canvasElement, args }) => {
    // args に書くと、始まる前のモックの初期化で消えるので、ここで設定する
    mocked(args.onSubmit)
      .mockRejectedValueOnce(new ApiError(409, "slug_taken", "x"))
      .mockRejectedValueOnce(new NetworkError(undefined));
    const { dialog, slug, submit, retype } = await openDialog(canvasElement);
    await retype("news");
    await userEvent.click(submit);
    await waitFor(() =>
      expect(slug).toHaveAccessibleDescription(
        /このスラッグはすでに使われています。/,
      ),
    );
    await userEvent.type(slug, "2");
    await expect(slug).toBeValid();
    await userEvent.click(submit);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await expect(slug).toHaveValue("news2");

    // 欄の誤りで送れなかったときは、前の失敗の案内を残さない
    await userEvent.type(slug, "!");
    await userEvent.click(submit);
    await waitFor(() =>
      expect(dialog.queryByText("通信できませんでした。")).toBeNull(),
    );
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
    const { dialog, submit, retype } = await openDialog(canvasElement);
    await retype("renamed");
    await userEvent.click(submit);
    await expect(submit).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(dialog.getByRole("button", { name: "キャンセル" }));
    // 閉じる動き（100 ms）の間は残って見えるので、それより長く待って確かめる
    await new Promise((resolve) => setTimeout(resolve, 300));
    await expect(screen.getByRole("dialog")).toBeVisible();

    finish();
    await expectClosed();
    await expect(args.onSubmit).toHaveBeenCalledOnce();
  },
};

let fail: (error: unknown) => void = () => {};

// 送っている間に画面を離れたあとで失敗したら、移った先で伝える
export const FailedAfterLeaving: Story = {
  args: {
    onSubmit: fn(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    ),
  },
  render: function Render(args) {
    const [left, setLeft] = useState(false);
    return (
      <>
        {!left && <ChangeSlugDialog {...args} />}
        <button type="button" onClick={() => setLeft(true)}>
          離れる
        </button>
        <Toaster />
      </>
    );
  },
  play: async ({ canvasElement }) => {
    const leave = within(canvasElement).getByRole("button", { name: "離れる" });
    const { submit, retype } = await openDialog(canvasElement);
    await retype("renamed");
    await userEvent.click(submit);
    // 「戻る」などで離れたことにする（ダイアログの外は、マウスでは押せない）
    leave.click();
    await expectClosed();
    fail(new NetworkError(undefined));
    await expect(
      await screen.findByText(
        /スラッグを変更できたかを確かめられませんでした。/,
      ),
    ).toBeInTheDocument();
  },
};
