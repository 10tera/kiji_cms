import type { Meta, StoryObj } from "@storybook/react-vite";
import { toast } from "sonner";
import { expect, fn, screen, userEvent, within } from "storybook/test";
import { ApiError, NetworkError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { SettingsScreen } from "./SettingsScreen";

const meta = {
  title: "features/settings/SettingsScreen",
  component: SettingsScreen,
  args: {
    maxMediaSize: 10_485_760,
    error: null,
    onRetry: fn(),
    onSave: fn(async () => {}),
  },
  beforeEach: () => {
    // 通知はストーリーをまたいで残るので、前のストーリーのものを消す
    toast.dismiss();
  },
  render: (args) => (
    <>
      <SettingsScreen {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof SettingsScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

const getInput = (canvasElement: HTMLElement) =>
  within(canvasElement).getByLabelText("画像 1 枚の上限（MB）");

async function save(canvasElement: HTMLElement, value: string) {
  const input = getInput(canvasElement);
  await userEvent.clear(input);
  if (value) {
    await userEvent.type(input, value);
  }
  await userEvent.click(
    within(canvasElement).getByRole("button", { name: "保存" }),
  );
}

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(getInput(canvasElement)).toHaveValue("10");
    await expect(getInput(canvasElement)).toHaveAccessibleDescription(
      /下げても、前からある画像は残ります。/,
    );
  },
};

export const Loading: Story = {
  args: { maxMediaSize: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "読み込んでいます…",
    );
    await expect(canvas.queryByRole("textbox")).toBeNull();
  },
};

export const LoadFailed: Story = {
  args: { maxMediaSize: undefined, error: new NetworkError(new TypeError()) },
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "通信できませんでした。",
    );
    await expect(canvas.queryByRole("textbox")).toBeNull();
    await userEvent.click(
      canvas.getByRole("button", { name: "もう一度読み込む" }),
    );
    await expect(args.onRetry).toHaveBeenCalledOnce();
  },
};

/** 保存した値が、次の「変更なし」の基準になる */
export const Saved: Story = {
  play: async ({ args, canvasElement }) => {
    await save(canvasElement, "20");
    await expect(
      await screen.findByText("設定を保存しました"),
    ).toBeInTheDocument();
    await expect(args.onSave).toHaveBeenCalledWith({
      maxMediaSize: 20_971_520,
    });
    await save(canvasElement, "20");
    await expect(
      await screen.findByText("変更はありません"),
    ).toBeInTheDocument();
    await expect(args.onSave).toHaveBeenCalledOnce();
    await save(canvasElement, "10");
    await expect(args.onSave).toHaveBeenCalledTimes(2);
  },
};

export const Unchanged: Story = {
  play: async ({ args, canvasElement }) => {
    await save(canvasElement, "10");
    await expect(
      await screen.findByText("変更はありません"),
    ).toBeInTheDocument();
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

export const Invalid: Story = {
  play: async ({ args, canvasElement }) => {
    for (const value of ["", "0", "51", "1.5", "abc"]) {
      await save(canvasElement, value);
      await expect(getInput(canvasElement)).toBeInvalid();
      await expect(getInput(canvasElement)).toHaveAccessibleDescription(
        /1〜50 の整数で入力してください。/,
      );
    }
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

/** 応答を受け取れなかっただけで保存されていることもあるので、元の値に戻して保存しても送る */
export const SaveFailed: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(403, "forbidden", "x");
    }),
  },
  play: async ({ args, canvasElement }) => {
    await save(canvasElement, "20");
    await expect(
      await within(canvasElement).findByRole("alert"),
    ).toHaveTextContent("この操作をする権限がありません。");
    await expect(getInput(canvasElement)).toHaveValue("20");
    await save(canvasElement, "10");
    await expect(args.onSave).toHaveBeenLastCalledWith({
      maxMediaSize: 10_485_760,
    });
  },
};
