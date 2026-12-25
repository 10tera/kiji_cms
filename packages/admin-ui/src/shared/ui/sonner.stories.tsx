import type { Meta, StoryObj } from "@storybook/react-vite";
import { toast } from "sonner";
import { Button } from "./button";
import { Toaster } from "./sonner";

// 画面ではルートのレイアウトに Toaster を 1 つだけ置き、どこからでも toast() で出す。
// ストーリーでは、そのレイアウトの代わりにここで Toaster を置く
const meta = {
  title: "shared/ui/Toaster",
  component: Toaster,
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => toast("下書きを保存しました")}>
        ふつう
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.success("記事を公開しました", {
            description: "公開 API からすぐに読めます。",
          })
        }
      >
        成功
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          toast.error("保存できませんでした", {
            description:
              "ほかの人が先に更新しています。読み込み直してください。",
          })
        }
      >
        エラー
      </Button>
      <Toaster {...args} />
    </div>
  ),
} satisfies Meta<typeof Toaster>;

export default meta;
type Story = StoryObj<typeof meta>;

// ボタンを押すとトーストが出る
export const Default: Story = {};

// 出たときの見た目を、ボタンを押さずに確かめるため（a11y のチェックの対象にもなる）
export const Shown: Story = {
  play: () => {
    toast.success("記事を公開しました", {
      description: "公開 API からすぐに読めます。",
    });
  },
};
