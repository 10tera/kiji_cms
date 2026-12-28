/** 日時の既定値の入力に使う、CMS のタイムゾーン（ADR 0032）。取得はルートで行う */
export type TimeZoneState =
  | { status: "loading" }
  | { status: "failed"; error: unknown; onRetry: () => void }
  | { status: "ready"; timeZone: string };

/** タイムゾーンを取り、その状態で中身を描く。ダイアログを開くたびに取り直し、取れたら閉じるまで変えない */
export type RenderWithTimeZone = (
  render: (state: TimeZoneState) => React.ReactNode,
) => React.ReactNode;
