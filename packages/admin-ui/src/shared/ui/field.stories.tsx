import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox } from "./checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "./field";
import { Input } from "./input";
import { Switch } from "./switch";

// 欄の見た目の部品。フォームの値と結ぶときは form.tsx の useAppForm を使う。
// ここでは、複数の欄を FieldSet でまとめる形と、横に並べる形（orientation="horizontal"）を見る
const meta = {
  title: "shared/ui/Field",
  component: Field,
  render: () => (
    <FieldGroup className="w-96">
      <Field>
        <FieldLabel htmlFor="field-story-name">コレクション名</FieldLabel>
        <Input id="field-story-name" aria-describedby="field-story-name-desc" />
        <FieldDescription id="field-story-name-desc">
          英小文字で始め、英小文字・数字・-・_ だけを使えます。
        </FieldDescription>
      </Field>
      <FieldSeparator />
      <FieldSet>
        <FieldLegend>表示する列</FieldLegend>
        <Field orientation="horizontal">
          <Checkbox id="field-story-status" defaultChecked />
          <FieldLabel htmlFor="field-story-status">状態</FieldLabel>
        </Field>
        <Field orientation="horizontal">
          <Checkbox id="field-story-updated" />
          <FieldLabel htmlFor="field-story-updated">更新日時</FieldLabel>
        </Field>
      </FieldSet>
      <FieldSeparator />
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="field-story-public">公開 API で返す</FieldLabel>
          <FieldDescription id="field-story-public-desc">
            オフにすると、公開中の記事も公開 API から読めなくなります。
          </FieldDescription>
        </FieldContent>
        <Switch
          id="field-story-public"
          aria-describedby="field-story-public-desc"
          defaultChecked
        />
      </Field>
    </FieldGroup>
  ),
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
