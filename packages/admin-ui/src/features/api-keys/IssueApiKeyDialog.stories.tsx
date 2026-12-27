import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  expect,
  fn,
  mocked,
  screen,
  spyOn,
  userEvent,
  waitFor,
  within,
} from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { IssueApiKeyDialog } from "./IssueApiKeyDialog";

const KEY = "kiji_abcdefghjkmnpqrstuvwxyz23456789abcdefgh";

const meta = {
  title: "features/api-keys/IssueApiKeyDialog",
  component: IssueApiKeyDialog,
  args: {
    onIssue: fn(async ({ name }) => ({
      id: "0194a000-0000-7000-8000-0000000000a1",
      name,
      keyPrefix: "kiji_abcdefgh",
      createdAt: "2026-12-24T00:00:00.000Z",
      revokedAt: null,
      key: KEY,
    })),
    onKeyShownChange: fn(),
    isLeaving: () => false,
    onKeyLost: fn(),
  },
} satisfies Meta<typeof IssueApiKeyDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function openDialog(canvasElement: HTMLElement) {
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: "API キーを発行" }),
  );
  const dialog = await screen.findByRole("dialog");
  // 開く動きは透明から始まるので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

async function issue(canvasElement: HTMLElement, name = "本番サイト用") {
  const dialog = await openDialog(canvasElement);
  await userEvent.type(dialog.getByLabelText("名前"), name);
  await userEvent.click(dialog.getByRole("button", { name: "発行" }));
  return dialog;
}

export const Open: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openDialog(canvasElement);
    await expect(dialog.queryByRole("alert")).toBeNull();
  },
};

export const Invalid: Story = {
  play: async ({ canvasElement, args }) => {
    const dialog = await openDialog(canvasElement);
    await userEvent.click(dialog.getByRole("button", { name: "発行" }));
    await expect(dialog.getByLabelText("名前")).toHaveAccessibleDescription(
      /入力してください。/,
    );
    await expect(args.onIssue).not.toHaveBeenCalled();
  },
};

// 値を見せている間は、専用のボタンでだけ閉じる。閉じたら、値はもう見られない
export const Issue: Story = {
  play: async ({ canvasElement, args }) => {
    const dialog = await issue(canvasElement, " 本番サイト用 ");
    await expect(await dialog.findByText(KEY)).toBeVisible();
    // 前後の空白は取る
    await expect(args.onIssue).toHaveBeenCalledExactlyOnceWith({
      name: "本番サイト用",
    });
    await expect(args.onKeyShownChange).toHaveBeenLastCalledWith(true);
    await expect(
      dialog.getByRole("heading", { name: "API キーを発行しました" }),
    ).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await userEvent.click(document.body, { pointerEventsCheck: 0 });
    const popup = screen.getByRole("dialog");
    // 閉じる動きの途中でもまだ見えているので、閉じ始めていないことを確かめる
    await expect(popup).toHaveAttribute("data-open");
    await expect(dialog.queryByRole("button", { name: "閉じる" })).toBeNull();

    await userEvent.click(
      dialog.getByRole("button", { name: "保管したので閉じる" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await expect(args.onKeyShownChange).toHaveBeenLastCalledWith(false);

    const reopened = await openDialog(canvasElement);
    await expect(reopened.queryByText(KEY)).toBeNull();
    await expect(reopened.getByLabelText("名前")).toHaveValue("");
  },
};

export const Copy: Story = {
  play: async ({ canvasElement }) => {
    const writeText = spyOn(navigator.clipboard, "writeText");
    writeText.mockRejectedValueOnce(new DOMException("x", "NotAllowedError"));
    writeText.mockResolvedValueOnce();
    const dialog = await issue(canvasElement);
    const copy = await dialog.findByRole("button", { name: "コピー" });
    await userEvent.click(copy);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "コピーできませんでした。",
    );
    await expect(window.getSelection()?.toString()).toBe(KEY);

    await userEvent.click(copy);
    await waitFor(() =>
      expect(dialog.getByRole("status")).toHaveTextContent("コピーしました"),
    );
    await expect(dialog.queryByRole("alert")).toBeNull();
    await expect(writeText).toHaveBeenLastCalledWith(KEY);
  },
};

// 断られたときは発行されていないので、理由だけを出す
export const Refused: Story = {
  play: async ({ canvasElement, args }) => {
    // args に書くと、始まる前のモックの初期化で消えるので、ここで設定する
    mocked(args.onIssue).mockRejectedValueOnce(
      new ApiError(403, "forbidden", "x"),
    );
    const dialog = await issue(canvasElement);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "この操作をする権限がありません。",
    );
    await expect(dialog.getByLabelText("名前")).toHaveValue("本番サイト用");
    await expect(args.onKeyShownChange).not.toHaveBeenCalled();
  },
};

// 応答を受け取れなかったときは、値の分からないキーが残っているかもしれない
export const UnknownResult: Story = {
  play: async ({ canvasElement, args }) => {
    mocked(args.onIssue).mockRejectedValueOnce(
      new NetworkError(new TypeError("Failed to fetch")),
    );
    const dialog = await issue(canvasElement);
    const message = /「本番サイト用」が増えていたら、.*失効させてください。/;
    await expect(await dialog.findByRole("alert")).toHaveTextContent(message);

    mocked(args.onIssue).mockRejectedValueOnce(
      new ApiError(500, undefined, "x"),
    );
    await userEvent.click(dialog.getByRole("button", { name: "発行" }));
    await waitFor(() => expect(args.onIssue).toHaveBeenCalledTimes(2));
    await expect(await dialog.findByRole("alert")).toHaveTextContent(message);
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  play: async ({ canvasElement, args }) => {
    mocked(args.onIssue).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          finish = () => reject(new ApiError(403, "forbidden", "x"));
        }),
    );
    const dialog = await issue(canvasElement);
    await expect(dialog.getByRole("button", { name: "発行" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect(screen.getByRole("dialog")).toHaveAttribute("data-open");

    finish();
    await expect(await dialog.findByRole("alert")).toBeVisible();
  },
};
