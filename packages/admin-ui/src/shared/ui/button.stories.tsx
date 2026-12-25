import type { Meta, StoryObj } from "@storybook/react-vite";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "./button";

const meta = {
  title: "shared/ui/Button",
  component: Button,
  args: { children: "保存する" },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: (args) => (
    <div className="flex flex-wrap gap-2">
      <Button {...args} variant="default">
        保存する
      </Button>
      <Button {...args} variant="secondary">
        下書きに戻す
      </Button>
      <Button {...args} variant="outline">
        プレビュー
      </Button>
      <Button {...args} variant="ghost">
        キャンセル
      </Button>
      <Button {...args} variant="destructive">
        削除する
      </Button>
      <Button {...args} variant="link">
        詳しく見る
      </Button>
    </div>
  ),
};

export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-wrap items-center gap-2">
      <Button {...args} size="xs">
        とても小さい
      </Button>
      <Button {...args} size="sm">
        小さい
      </Button>
      <Button {...args} size="default">
        ふつう
      </Button>
      <Button {...args} size="lg">
        大きい
      </Button>
    </div>
  ),
};

export const WithIcon: Story = {
  render: (args) => (
    <Button {...args}>
      <PlusIcon data-icon="inline-start" />
      記事を追加
    </Button>
  ),
};

// アイコンだけのボタンは、読み上げ用の名前を aria-label で付ける
export const IconOnly: Story = {
  render: (args) => (
    <Button {...args} variant="outline" size="icon" aria-label="削除する">
      <Trash2Icon />
    </Button>
  ),
};

export const Disabled: Story = {
  args: { disabled: true },
};
