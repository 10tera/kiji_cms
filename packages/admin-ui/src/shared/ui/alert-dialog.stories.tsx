import type { Meta, StoryObj } from "@storybook/react-vite";
import { Trash2Icon } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog";
import { Button } from "./button";

// 削除のように取り消せない操作の前に出す確認。外側を押しても閉じず、
// 「キャンセル」か実行のボタンを選ばせる
const meta = {
  title: "shared/ui/AlertDialog",
  component: AlertDialog,
  render: (args) => (
    <AlertDialog {...args}>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        削除
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive">
            <Trash2Icon aria-hidden />
          </AlertDialogMedia>
          <AlertDialogTitle>
            「はじめての記事」を削除しますか？
          </AlertDialogTitle>
          <AlertDialogDescription>
            削除した記事は元に戻せません。公開中なら、公開 API
            からもすぐに消えます。
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>キャンセル</AlertDialogCancel>
          <AlertDialogAction variant="destructive">削除する</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  ),
} satisfies Meta<typeof AlertDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

// ボタンを押すと開く
export const Default: Story = {};

// 開いたときの見た目を、ボタンを押さずに確かめるため
export const Open: Story = {
  args: { defaultOpen: true },
};
