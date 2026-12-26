import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

// 日時は表示用の文字列で書く（Temporal から表示用の文字列に変える関数は、記事の一覧の画面を作るときに shared/lib に足す）
const articles = [
  {
    id: "01JF0001",
    title: "kiji を Cloudflare で動かす",
    status: "公開",
    updatedAt: "2026-12-20 14:30",
  },
  {
    id: "01JF0002",
    title: "リッチテキストの保存形式について",
    status: "下書き",
    updatedAt: "2026-12-22 09:05",
  },
  {
    id: "01JF0003",
    title: "年末のお知らせ",
    status: "予約",
    updatedAt: "2026-12-24 18:00",
  },
];

const meta = {
  title: "shared/ui/Table",
  component: Table,
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

// 表の内容は caption で説明する（読み上げで、何の表かが伝わる）
export const Default: Story = {
  render: (args) => (
    <Table {...args}>
      <TableCaption>記事の一覧</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>タイトル</TableHead>
          <TableHead>状態</TableHead>
          <TableHead>更新日時</TableHead>
          <TableHead className="text-right">操作</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {articles.map((article) => (
          <TableRow key={article.id}>
            <TableCell className="font-medium">{article.title}</TableCell>
            <TableCell>{article.status}</TableCell>
            <TableCell>{article.updatedAt}</TableCell>
            <TableCell className="text-right">
              {/* 同じ文言のボタンが並ぶので、どの記事のボタンかを aria-label で伝える */}
              <Button
                variant="ghost"
                size="sm"
                aria-label={`「${article.title}」を編集`}
              >
                編集
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={4}>全 {articles.length} 件</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  ),
};

export const Empty: Story = {
  render: (args) => (
    <Table {...args}>
      <TableCaption>記事の一覧</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>タイトル</TableHead>
          <TableHead>状態</TableHead>
          <TableHead>更新日時</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell
            colSpan={3}
            className="h-24 text-center text-muted-foreground"
          >
            記事はまだありません
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
};
