import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, screen, userEvent, waitFor, within } from "storybook/test";
import * as v from "valibot";
import { FieldGroup } from "./field";
import { useAppForm } from "./form";

// Valibot の既定のエラーの文言は英語なので、スキーマに日本語の文言を書く
const articleSchema = v.object({
  title: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(1, "タイトルを入力してください"),
    v.maxLength(100, "タイトルは 100 文字以内で入力してください"),
  ),
  summary: v.pipe(
    v.string(),
    v.maxLength(200, "概要は 200 文字以内で入力してください"),
  ),
  publishedOn: v.string(),
  category: v.picklist(["news", "blog"]),
  pinned: v.boolean(),
});

type Article = v.InferOutput<typeof articleSchema>;

function ArticleForm({ defaultValues }: { defaultValues: Article }) {
  const [submitted, setSubmitted] = useState<Article>();
  const form = useAppForm({
    defaultValues,
    validators: { onChange: articleSchema },
    // validators のスキーマの変換（v.trim）は value に反映されないので、送る前に parse を通す（form.tsx の注意を参照）
    onSubmit: ({ value }) => setSubmitted(v.parse(articleSchema, value)),
  });
  return (
    <form
      className="grid w-96 gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.AppField name="title">
          {(field) => <field.TextField label="タイトル" />}
        </form.AppField>
        <form.AppField name="summary">
          {(field) => (
            <field.TextareaField
              label="概要"
              description="一覧と検索結果に出ます。200 文字まで。"
            />
          )}
        </form.AppField>
        <form.AppField name="publishedOn">
          {(field) => <field.DateField label="掲載日" />}
        </form.AppField>
        <form.AppField name="category">
          {(field) => (
            <field.SelectField
              label="分類"
              description="一覧の絞り込みに使います。"
              options={[
                { value: "news", label: "お知らせ" },
                { value: "blog", label: "ブログ" },
              ]}
            />
          )}
        </form.AppField>
        <form.AppField name="pinned">
          {(field) => (
            <field.CheckboxField
              label="一覧の上に固定する"
              description="新しい記事より先に出ます。"
            />
          )}
        </form.AppField>
      </FieldGroup>
      <form.AppForm>
        <form.SubmitButton className="justify-self-start">
          保存
        </form.SubmitButton>
      </form.AppForm>
      {submitted && (
        <output className="text-sm text-muted-foreground">
          送信した値: {JSON.stringify(submitted)}
        </output>
      )}
    </form>
  );
}

const meta = {
  title: "shared/ui/Form",
  component: ArticleForm,
  args: {
    defaultValues: {
      title: "",
      summary: "",
      publishedOn: "",
      category: "news",
      pinned: false,
    },
  },
} satisfies Meta<typeof ArticleForm>;

export default meta;
type Story = StoryObj<typeof meta>;

// 何も入れずに「保存」を押すと、タイトルの欄にエラーが出る
export const Default: Story = {};

// 値が条件を満たさないときの見た目。触ったあとにだけエラーを出すので、開いた直後はまだ出ない。
// 欄を編集するか「保存」を押すと出る
export const TooLong: Story = {
  args: {
    defaultValues: {
      title: "あ".repeat(101),
      summary: "",
      publishedOn: "",
      category: "news",
      pinned: false,
    },
  },
};

// 選択の欄は、ラベルと説明が読み上げに伝わり、選んだ値が送られる
export const SelectOption: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const select = canvas.getByRole("combobox", { name: "分類" });
    await expect(select).toHaveTextContent("お知らせ");
    await expect(select).toHaveAccessibleDescription(
      "一覧の絞り込みに使います。",
    );

    await userEvent.type(canvas.getByLabelText("タイトル"), "年末のお知らせ");
    await userEvent.click(select);
    await userEvent.click(
      await screen.findByRole("option", { name: "ブログ" }),
    );
    await userEvent.click(canvas.getByRole("button", { name: "保存" }));

    await expect(await canvas.findByText(/送信した値/)).toHaveTextContent(
      '"category":"blog"',
    );
  },
};

// 日付は `2026-12-24` の形の文字列で送られる
export const EnterDate: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("タイトル"), "年末のお知らせ");
    await userEvent.type(canvas.getByLabelText("掲載日"), "2026-12-24");
    await userEvent.click(canvas.getByRole("button", { name: "保存" }));
    await expect(await canvas.findByText(/送信した値/)).toHaveTextContent(
      '"publishedOn":"2026-12-24"',
    );
  },
};

// ラベルを押しても切り替わり、真偽値で送られる
export const CheckOption: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const checkbox = canvas.getByRole("checkbox", {
      name: "一覧の上に固定する",
    });
    await expect(checkbox).not.toBeChecked();
    await userEvent.click(canvas.getByText("一覧の上に固定する"));
    await expect(checkbox).toBeChecked();

    await userEvent.type(canvas.getByLabelText("タイトル"), "年末のお知らせ");
    await userEvent.click(canvas.getByRole("button", { name: "保存" }));
    await expect(await canvas.findByText(/送信した値/)).toHaveTextContent(
      '"pinned":true',
    );
  },
};

// 開いたままで終え、選択肢の一覧も a11y のチェックの対象にする
export const SelectOpen: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole("combobox", { name: "分類" }),
    );
    const list = await screen.findByRole("listbox", { name: "分類" });
    await waitFor(() => expect(list).toBeVisible());
  },
};
