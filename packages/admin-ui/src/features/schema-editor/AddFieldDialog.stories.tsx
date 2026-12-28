import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  expect,
  fireEvent,
  fn,
  screen,
  userEvent,
  waitFor,
  within,
} from "storybook/test";
import type { CollectionDetail } from "@/data/collections";
import { ApiError } from "@/shared/lib/api-error";
import { Toaster } from "@/shared/ui/sonner";
import { AddFieldDialog } from "./AddFieldDialog";
import type { SaveFieldsInput } from "./use-save-fields";

const title: CollectionDetail["fields"][number] = {
  id: "title",
  type: "text",
  label: "タイトル",
  required: true,
  description: "",
};

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  fields: [title],
  retiredFieldIds: ["summary"],
};

const meta = {
  title: "features/schema-editor/AddFieldDialog",
  component: AddFieldDialog,
  args: {
    collection,
    collectionId: collection.id,
    open: true,
    onOpenChange: fn(),
    onSave: fn<(input: SaveFieldsInput) => Promise<void>>(async () => {}),
    renderWithTimeZone: (render) =>
      render({ status: "ready", timeZone: "America/New_York" }),
  },
  render: (args) => (
    <>
      <AddFieldDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof AddFieldDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function findDialog() {
  const dialog = await screen.findByRole("dialog");
  // 開く動きは透明から始まる。描画が遅れると透明のまま操作が進むので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

type Dialog = Awaited<ReturnType<typeof findDialog>>;

async function chooseType(dialog: Dialog, name: string) {
  await userEvent.click(dialog.getByRole("combobox", { name: "種類" }));
  await userEvent.click(await screen.findByRole("option", { name }));
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
}

async function fillCommon(dialog: Dialog) {
  await userEvent.type(dialog.getByLabelText("表示名"), "項目");
  await userEvent.type(dialog.getByLabelText("ID"), "item");
}

const submit = (dialog: Dialog) =>
  userEvent.click(dialog.getByRole("button", { name: "追加" }));

/** 保存に送ったフィールドのうち、足した 1 つ */
const added = (field: object) =>
  expect.objectContaining({
    id: collection.id,
    version: 3,
    fields: [
      title,
      { id: "item", label: "項目", description: "", required: false, ...field },
    ],
  });

export const Text: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await expect(
      dialog.getByText("種類と ID は、追加したあとで変えられません。"),
    ).toBeVisible();
    await fillCommon(dialog);
    await userEvent.type(dialog.getByLabelText("最大文字数"), "50");
    await submit(dialog);

    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
      added({ type: "text", maxLength: 50 }),
    );
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(screen.getByText("「項目」を追加しました")).toBeVisible(),
    );
  },
};

export const NumberType: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await chooseType(dialog, "数値");
    await expect(dialog.queryByLabelText("最大文字数")).toBeNull();
    await userEvent.click(
      dialog.getByRole("checkbox", { name: "整数だけにする" }),
    );
    await userEvent.type(dialog.getByLabelText("最小値"), "5");
    const max = dialog.getByLabelText("最大値");
    await userEvent.type(max, "1");
    await submit(dialog);
    await waitFor(() =>
      expect(max).toHaveAccessibleDescription(
        /最小値以上の数で入力してください。/,
      ),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await userEvent.type(max, "0");
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "number", integer: true, min: 5, max: 10 }),
      ),
    );
  },
};

export const SelectType: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await chooseType(dialog, "セレクト");
    const options = dialog.getByLabelText("選択肢");
    await submit(dialog);
    await waitFor(() =>
      expect(options).toHaveAccessibleDescription(
        /選択肢を 1 つ以上入力してください。/,
      ),
    );

    await userEvent.type(options, "お知らせ{Enter}日記");
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "select", options: ["お知らせ", "日記"] }),
      ),
    );
  },
};

// 既定値は必須のフィールドだけが持つ（ADR 0033）ので、任意のままなら欄を出さない
export const BooleanType: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await chooseType(dialog, "真偽値");
    await expect(
      dialog.getByRole("checkbox", { name: "必須にする" }),
    ).not.toBeChecked();
    await expect(dialog.queryByLabelText("既定値")).toBeNull();
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "boolean" }),
      ),
    );
  },
};

// 前の種類の欄に残った誤りで、追加が止まらない
export const SwitchTypeWithError: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    const maxLength = dialog.getByLabelText("最大文字数");
    await userEvent.type(maxLength, "abc");
    await waitFor(() => expect(maxLength).toBeInvalid());
    await chooseType(dialog, "画像");
    await submit(dialog);

    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "image" }),
      ),
    );
  },
};

// 使えない ID は、保存する前に理由を出す
export const UnusableId: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    const id = dialog.getByLabelText("ID");
    await userEvent.type(id, "title");
    await waitFor(() =>
      expect(id).toHaveAccessibleDescription(/すでに使われています。/),
    );
    await userEvent.clear(id);
    await userEvent.type(id, "summary");
    await waitFor(() =>
      expect(id).toHaveAccessibleDescription(
        /前に削除したフィールドの ID なので使えません。/,
      ),
    );
    await submit(dialog);
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

export const TooManyFields: Story = {
  args: {
    collection: {
      ...collection,
      fields: Array.from({ length: 100 }, (_, index) => ({
        ...title,
        id: `field${index}`,
      })),
    },
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await submit(dialog);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "フィールドは 100 個までです。",
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

let finish: () => void = () => {};

// 送っている間は、二重に送れず、閉じられもしない
export const Submitting: Story = {
  args: {
    onSave: fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    ),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await submit(dialog);

    await expect(dialog.getByRole("button", { name: "追加" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    finish();
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
  },
};

export const NotFound: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(404, "not_found", "x");
    }),
  },
  play: async () => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await submit(dialog);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "コレクションが見つかりませんでした。",
    );
  },
};

const requireField = (dialog: Dialog) =>
  userEvent.click(dialog.getByRole("checkbox", { name: "必須にする" }));

export const RequiredWithDefault: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await expect(
      dialog.getByRole("checkbox", { name: "必須にする" }),
    ).toHaveAccessibleDescription(
      "公開中の記事があるときは、既定値も決めてください。",
    );
    await requireField(dialog);
    const input = dialog.getByLabelText("既定値");
    await expect(input).toHaveAccessibleDescription(
      /前からある公開中の記事では、公開 API がこの値を返します。/,
    );
    await userEvent.type(input, "無題");
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "text", required: true, default: "無題" }),
      ),
    );
  },
};

// 記事がなければ既定値は要らないので、なくても送る（ADR 0033 の論点 2）
export const RequiredWithoutDefault: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await requireField(dialog);
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "text", required: true }),
      ),
    );
  },
};

// 前の種類の既定値を引き継ぐと、「abc」が真偽値のオフとして保存されてしまう
export const SwitchTypeWithDefault: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await requireField(dialog);
    await userEvent.type(dialog.getByLabelText("既定値"), "abc");
    // 同じ種類を選び直しただけなら消えない
    await chooseType(dialog, "テキスト");
    await expect(dialog.getByLabelText("既定値")).toHaveValue("abc");
    await chooseType(dialog, "真偽値");
    await submit(dialog);
    const choice = dialog.getByRole("combobox", { name: "既定値" });
    await waitFor(() =>
      expect(choice).toHaveAccessibleDescription(/既定値を選んでください。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await userEvent.click(choice);
    await userEvent.click(await screen.findByRole("option", { name: "オン" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "boolean", required: true, default: true }),
      ),
    );
  },
};

export const RequiredDateTime: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await requireField(dialog);
    await chooseType(dialog, "日時");
    const input = dialog.getByLabelText<HTMLInputElement>("既定値");
    // 途中の入力は、ブラウザの外からは作れないので、その状態だけをまねる
    Object.defineProperty(input, "validity", {
      configurable: true,
      value: { badInput: true },
    });
    await submit(dialog);
    await waitFor(() =>
      expect(input).toHaveAccessibleDescription(
        /日付と時刻を最後まで入力するか、空にしてください。/,
      ),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    Object.defineProperty(input, "validity", { value: { badInput: false } });
    await fireEvent.change(input, { target: { value: "2026-12-24T12:00" } });
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({
          type: "datetime",
          required: true,
          default: "2026-12-24T17:00:00.000Z",
        }),
      ),
    );
  },
};

// 途中まで打った日付の誤りが、種類を変えたあとの追加を止めない
export const SwitchTypeWithIncompleteDate: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await requireField(dialog);
    await chooseType(dialog, "日付");
    Object.defineProperty(dialog.getByLabelText("既定値"), "validity", {
      value: { badInput: true },
    });
    await submit(dialog);
    await dialog.findByText("日付を最後まで入力するか、空にしてください。");
    await chooseType(dialog, "画像");
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "image", required: true }),
      ),
    );
  },
};

// 既定値を決める機会がないまま、必須の日時を足さない。任意なら足せる
export const DateTimeWithoutTimeZone: Story = {
  args: {
    renderWithTimeZone: (render) =>
      render({ status: "failed", error: new Error("x"), onRetry: () => {} }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await chooseType(dialog, "日時");
    await requireField(dialog);
    await expect(dialog.getByRole("alert")).toHaveTextContent(
      /読み込めるまで、必須では追加できません。/,
    );
    await submit(dialog);
    await dialog.findByText(/読めていないため、追加しませんでした。/);
    await expect(args.onSave).not.toHaveBeenCalled();

    await requireField(dialog);
    await submit(dialog);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        added({ type: "datetime" }),
      ),
    );
  },
};

const rejectRequired = fn(async () => {
  throw new ApiError(422, "schema_change_rejected", "x", {
    contents: [
      {
        id: "0194a000-0000-7000-8000-0000000000d1",
        slug: "hello",
        locale: "ja",
        status: "published",
        title: "はじめまして",
        problems: [{ fieldId: "item", reason: "required" }],
      },
    ],
    contentCount: 12,
  });
});

// まだないフィールドの値は記事の側で入れられないので、記事の一覧ではなく、足し方を伝える
export const Rejected: Story = {
  args: { onSave: rejectRequired },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await requireField(dialog);
    await submit(dialog);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      /公開中の記事が 12 件あるため、.*既定値を決めるか、任意で追加して/,
    );
    await expect(dialog.queryByText("はじめまして")).toBeNull();
    await expect(args.onOpenChange).not.toHaveBeenCalled();
    await expect(dialog.getByLabelText("表示名")).toHaveValue("項目");
  },
};

export const ImageRejected: Story = {
  args: { onSave: rejectRequired },
  play: async () => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await chooseType(dialog, "画像");
    await requireField(dialog);
    await expect(dialog.queryByLabelText("既定値")).toBeNull();
    await submit(dialog);
    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      /必須の画像は追加できません。任意で追加して/,
    );
  },
};

export const DateTimeWhileLoadingTimeZone: Story = {
  args: { renderWithTimeZone: (render) => render({ status: "loading" }) },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await fillCommon(dialog);
    await chooseType(dialog, "日時");
    await requireField(dialog);
    await submit(dialog);
    await dialog.findByText(/読めていないため、追加しませんでした。/);
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};
