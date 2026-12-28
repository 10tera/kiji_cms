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
import { EditFieldDialog } from "./EditFieldDialog";

const field: CollectionDetail["fields"][number] = {
  id: "title",
  type: "text",
  label: "タイトル",
  required: true,
  description: "短めに",
};

const collection: CollectionDetail = {
  id: "0194a000-0000-7000-8000-0000000000c1",
  name: "blogs",
  label: "ブログ",
  kind: "list",
  version: 3,
  createdAt: "2026-12-24T00:00:00.000Z",
  updatedAt: "2026-12-24T00:00:00.000Z",
  retiredFieldIds: [],
  fields: [field],
};

const meta = {
  title: "features/schema-editor/EditFieldDialog",
  component: EditFieldDialog,
  args: {
    collection,
    field,
    open: true,
    onOpenChange: fn(),
    onSave: fn(async () => {}),
    renderContentLink: ({ id, title }) => <a href={`#${id}`}>{title}</a>,
    renderWithTimeZone: (render) =>
      render({ status: "ready", timeZone: "America/New_York" }),
  },
  render: (args) => (
    <>
      <EditFieldDialog {...args} />
      <Toaster />
    </>
  ),
} satisfies Meta<typeof EditFieldDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** ダイアログはストーリーの外（body の直下）に出るので、画面全体から探す */
async function findDialog() {
  const dialog = await screen.findByRole("dialog");
  // 開く動きは透明から始まる。描画が遅れると透明のまま操作が進むので、見えるまで待ってから始める
  await waitFor(() => expect(dialog).toBeVisible());
  return within(dialog);
}

async function retype(input: HTMLElement, value: string) {
  await userEvent.clear(input);
  await userEvent.type(input, value);
}

// ID と種類は見せるだけで、欄を置かない
export const Open: Story = {
  play: async () => {
    const dialog = await findDialog();
    await expect(
      dialog.getByText(
        "ID は title、種類はテキストです。ID と種類は変えられません。",
      ),
    ).toBeVisible();
    await expect(
      dialog.getAllByRole("textbox").map((input) => input.getAttribute("name")),
    ).toEqual(["label", "description", "maxLength", "default"]);
    await expect(
      dialog.getByRole("checkbox", { name: "必須にする" }),
    ).toBeChecked();
    await expect(dialog.getByLabelText("表示名")).toHaveValue("タイトル");
    await expect(dialog.getByLabelText("説明文")).toHaveValue("短めに");
  },
};

export const Save: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.clear(dialog.getByLabelText("説明文"));
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
        id: collection.id,
        name: "blogs",
        version: 3,
        fields: [{ ...field, label: "題名", description: "" }],
      }),
    );
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    // 浮かび上がる途中は透明なので、見えるまで待つ
    await waitFor(() =>
      expect(screen.getByText("「題名」を保存しました")).toBeVisible(),
    );
  },
};

export const NothingChanged: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

export const Invalid: Story = {
  play: async ({ args }) => {
    const dialog = await findDialog();
    const label = dialog.getByLabelText("表示名");
    await userEvent.clear(label);
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(label).toHaveAccessibleDescription(/入力してください。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

// 入力を消さずに、開き直すよう伝える
export const VersionConflict: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(409, "version_conflict", "x");
    }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "ほかの人が先に更新しました。このダイアログを閉じて、最新の内容を確かめてから、編集し直してください。",
    );
    await expect(dialog.getByLabelText("表示名")).toHaveValue("題名");
    await expect(args.onOpenChange).not.toHaveBeenCalled();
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
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(dialog.getByRole("button", { name: "保存" })).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    finish();
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
  },
};

// 同じ名前で作り直されたときは、画面は新しいコレクションのまま残るので、なくなったのはコレクションだと伝える
export const NotFound: Story = {
  args: {
    onSave: fn(async () => {
      throw new ApiError(404, "not_found", "x");
    }),
  },
  play: async () => {
    const dialog = await findDialog();
    await retype(dialog.getByLabelText("表示名"), "題名");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "コレクションが見つかりませんでした。",
    );
  },
};

// 説明文が長くても、ダイアログは画面に収まり、中をスクロールして保存できる
export const LongDescription: Story = {
  args: { field: { ...field, description: "行\n".repeat(200) } },
  play: async ({ args }) => {
    await findDialog();
    const { top, bottom } = screen.getByRole("dialog").getBoundingClientRect();
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);

    const save = screen.getByRole("button", { name: "保存" });
    save.scrollIntoView();
    await expect(save.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      window.innerHeight,
    );
    await userEvent.click(save);
    await waitFor(() => expect(args.onOpenChange).toHaveBeenCalledWith(false));
  },
};

const category: CollectionDetail["fields"][number] = {
  id: "category",
  type: "select",
  label: "分類",
  required: true,
  description: "",
  options: ["お知らせ", "日記"],
};

async function choose(
  dialog: Awaited<ReturnType<typeof findDialog>>,
  label: string,
  option: string,
) {
  await userEvent.click(dialog.getByRole("combobox", { name: label }));
  await userEvent.click(await screen.findByRole("option", { name: option }));
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
}

// 選択肢は、足すことも消すこともできる。既定値は、今の欄の選択肢から選ぶ
export const Options: Story = {
  args: {
    collection: { ...collection, fields: [field, category] },
    field: category,
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const options = dialog.getByLabelText("選択肢");
    await expect(options).toHaveAccessibleDescription(
      /その下書きは、選び直すまで公開できません。/,
    );
    await expect(options).toHaveValue("お知らせ\n日記");
    await userEvent.type(options, "{Enter}日記");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(options).toHaveAccessibleDescription(/同じ選択肢があります。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await retype(options, "お知らせ{Enter}告知");
    await choose(dialog, "既定値", "告知");
    await retype(options, "お知らせ{Enter}コラム");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(
        dialog.getByRole("combobox", { name: "既定値" }),
      ).toHaveAccessibleDescription(/選択肢にありません。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await choose(dialog, "既定値", "コラム");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith({
        id: collection.id,
        name: "blogs",
        version: 3,
        fields: [
          field,
          { ...category, options: ["お知らせ", "コラム"], default: "コラム" },
        ],
      }),
    );
  },
};

const pinned: CollectionDetail["fields"][number] = {
  id: "pinned",
  type: "boolean",
  label: "上に固定",
  required: false,
  description: "",
};

// 必須の真偽値には、既定値を必ず決めてもらう（ADR 0027 の論点 3）
export const RequireBoolean: Story = {
  args: { collection: { ...collection, fields: [pinned] }, field: pinned },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.click(dialog.getByRole("checkbox", { name: "必須にする" }));
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(
        dialog.getByRole("combobox", { name: "既定値" }),
      ).toHaveAccessibleDescription(/既定値を選んでください。/),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    await choose(dialog, "既定値", "オフ");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          fields: [{ ...pinned, required: true, default: false }],
        }),
      ),
    );
  },
};

// 既定値の誤りを出したあとでも、必須を外せば保存でき、既定値は送らない
export const BackToOptional: Story = {
  args: {
    collection: { ...collection, fields: [{ ...field, default: "無題" }] },
    field: { ...field, default: "無題" },
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.type(dialog.getByLabelText("最大文字数"), "1");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(dialog.getByLabelText("既定値")).toBeInvalid());
    await expect(args.onSave).not.toHaveBeenCalled();

    const required = dialog.getByRole("checkbox", { name: "必須にする" });
    await userEvent.click(required);
    await expect(required).toHaveAccessibleDescription(
      /任意にすると、既定値はなくなります。/,
    );
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          fields: [{ ...field, required: false, maxLength: 1 }],
        }),
      ),
    );
  },
};

const eventDate: CollectionDetail["fields"][number] = {
  id: "eventDate",
  type: "date",
  label: "開催日",
  required: true,
  description: "",
  default: "2026-12-24",
};

// 途中まで打った日付を空と取り違えると、既定値を黙って消してしまう
export const IncompleteDate: Story = {
  args: {
    collection: { ...collection, fields: [eventDate] },
    field: eventDate,
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const input = dialog.getByLabelText<HTMLInputElement>("既定値");
    // 途中の入力は、ブラウザの外からは作れないので、その状態だけをまねる
    Object.defineProperty(input, "validity", {
      configurable: true,
      value: { badInput: true },
    });
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(input).toHaveAccessibleDescription(
        /日付を最後まで入力するか、空にしてください。/,
      ),
    );
    await expect(args.onSave).not.toHaveBeenCalled();

    // 打ち終えたら、そのまま保存できる
    Object.defineProperty(input, "validity", { value: { badInput: false } });
    await fireEvent.change(input, { target: { value: "2027-01-01" } });
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          fields: [{ ...eventDate, default: "2027-01-01" }],
        }),
      ),
    );
  },
};

let isFixed = false;

// 合わない記事を見せて入力を残し、直したあとで同じ内容を保存できる
export const Rejected: Story = {
  args: {
    // 新しい設定に合わない記事は、1 回目のあとで直したことにする
    onSave: fn(async () => {
      if (isFixed) {
        return;
      }
      isFixed = true;
      throw new ApiError(422, "schema_change_rejected", "x", {
        contents: [
          {
            id: "a1",
            slug: "hello",
            locale: "ja",
            status: "published",
            title: "長い題名",
            problems: [{ fieldId: "title", reason: "max_length" }],
          },
        ],
        contentCount: 1,
      });
    }),
  },
  beforeEach: () => {
    isFixed = false;
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await userEvent.type(dialog.getByLabelText("最大文字数"), "3");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));

    await expect(await dialog.findByRole("alert")).toHaveTextContent(
      "公開中の記事 1 件が、新しい設定に合わないため、保存しませんでした。",
    );
    await expect(dialog.getByRole("link", { name: "長い題名" })).toBeVisible();
    await expect(dialog.getByLabelText("最大文字数")).toHaveValue("3");
    await expect(args.onOpenChange).not.toHaveBeenCalled();

    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onOpenChange).toHaveBeenCalledExactlyOnceWith(false),
    );
    await expect(dialog.queryByRole("alert")).toBeNull();
    await expect(args.onSave).toHaveBeenCalledTimes(2);
  },
};

const startsAt: CollectionDetail["fields"][number] = {
  id: "startsAt",
  type: "datetime",
  label: "開始日時",
  required: true,
  description: "",
  default: "2026-12-24T17:00:30.000Z",
};

export const DateTime: Story = {
  args: {
    collection: { ...collection, fields: [startsAt] },
    field: startsAt,
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const input = dialog.getByLabelText<HTMLInputElement>("既定値");
    const save = dialog.getByRole("button", { name: "保存" });
    // 途中までの入力は、空と取り違えて既定値を消さない
    Object.defineProperty(input, "validity", {
      configurable: true,
      value: { badInput: true },
    });
    await userEvent.click(save);
    await waitFor(() =>
      expect(input).toHaveAccessibleDescription(
        /日付と時刻を最後まで入力するか、空にしてください。/,
      ),
    );
    Object.defineProperty(input, "validity", { value: { badInput: false } });

    // 2 回ある時刻は、選ぶまで保存しない
    await fireEvent.change(input, { target: { value: "2026-11-01T01:30" } });
    await userEvent.click(save);
    await waitFor(() =>
      expect(input).toHaveAccessibleDescription(
        /1 回目と 2 回目のどちらかを選んでください。/,
      ),
    );
    await expect(args.onSave).not.toHaveBeenCalled();
    await userEvent.click(
      dialog.getByRole("radio", { name: "2 回目（UTC-05:00）" }),
    );
    await userEvent.click(save);
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          fields: [{ ...startsAt, default: "2026-11-01T06:30:00.000Z" }],
        }),
      ),
    );
  },
};

// タイムゾーンが読めなくても、ほかの設定は変えられ、既定値は元のまま送る
export const DateTimeWithoutTimeZone: Story = {
  args: {
    ...DateTime.args,
    renderWithTimeZone: (render) =>
      render({ status: "failed", error: new Error("x"), onRetry: () => {} }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    await expect(dialog.queryByLabelText("既定値")).toBeNull();
    await retype(dialog.getByLabelText("表示名"), "開始");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledWith(
        expect.objectContaining({ fields: [{ ...startsAt, label: "開始" }] }),
      ),
    );
  },
};

const optionalStartsAt: CollectionDetail["fields"][number] = {
  id: "startsAt",
  type: "datetime",
  label: "開始日時",
  required: false,
  description: "",
};

// 既定値を決める機会がないまま、必須にして保存しない
export const RequireWhileLoadingTimeZone: Story = {
  args: {
    collection: { ...collection, fields: [optionalStartsAt] },
    field: optionalStartsAt,
    renderWithTimeZone: (render) => render({ status: "loading" }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const required = dialog.getByRole("checkbox", { name: "必須にする" });
    await userEvent.click(required);
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await expect(
      await dialog.findByText(
        /タイムゾーンを読めていないため、保存しませんでした。/,
      ),
    ).toBeVisible();
    await expect(args.onSave).not.toHaveBeenCalled();

    // 任意のままなら、ほかの設定は変えられる
    await userEvent.click(required);
    await retype(dialog.getByLabelText("表示名"), "開始");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          fields: [{ ...optionalStartsAt, label: "開始" }],
        }),
      ),
    );
  },
};

// 読めなかったときも同じ
export const RequireWithoutTimeZone: Story = {
  args: {
    collection: { ...collection, fields: [optionalStartsAt] },
    field: optionalStartsAt,
    renderWithTimeZone: (render) =>
      render({ status: "failed", error: new Error("x"), onRetry: () => {} }),
  },
  play: async ({ args }) => {
    const dialog = await findDialog();
    const required = dialog.getByRole("checkbox", { name: "必須にする" });
    await userEvent.click(required);
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await expect(
      await dialog.findByText(
        /タイムゾーンを読めていないため、保存しませんでした。/,
      ),
    ).toBeVisible();
    await expect(args.onSave).not.toHaveBeenCalled();

    // 任意のままなら、ほかの設定は変えられる
    await userEvent.click(required);
    await retype(dialog.getByLabelText("表示名"), "開始");
    await userEvent.click(dialog.getByRole("button", { name: "保存" }));
    await waitFor(() =>
      expect(args.onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          fields: [{ ...optionalStartsAt, label: "開始" }],
        }),
      ),
    );
  },
};
