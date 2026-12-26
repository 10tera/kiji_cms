import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Input } from "./input";
import { Label } from "./label";

const meta = {
  title: "shared/ui/Dialog",
  component: Dialog,
  render: (args) => (
    <Dialog {...args}>
      <DialogTrigger render={<Button variant="outline" />}>
        スラッグを変更
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>スラッグを変更</DialogTitle>
          <DialogDescription>
            公開中の記事では、変更するとすぐに古い URL が見られなくなります。
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="dialog-story-slug">スラッグ</Label>
          <Input id="dialog-story-slug" defaultValue="hello-world" />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            キャンセル
          </DialogClose>
          <Button>変更する</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
} satisfies Meta<typeof Dialog>;

export default meta;
type Story = StoryObj<typeof meta>;

// ボタンを押すと開く
export const Default: Story = {};

// 開いたときの見た目を、ボタンを押さずに確かめるため
export const Open: Story = {
  args: { defaultOpen: true },
};
