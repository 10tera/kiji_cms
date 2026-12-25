// フォームの欄のエラーをいつ、どう見せるかの計算。TanStack Form の欄の状態（meta）だけから決める純粋な関数にして、
// 部品（shared/ui/form.tsx）から切り離して単体テストする

/** 欄のエラーの判定に使う、TanStack Form の欄の状態のうちの必要なところ */
export interface FieldErrorMeta {
  isTouched: boolean;
  errors: readonly unknown[];
}

/** 画面に出すエラー（FieldError がそのまま受け取れる形） */
export interface FieldErrorView {
  invalid: boolean;
  errors: { message: string }[];
}

/**
 * 欄のエラーを、触ったあと（フォーカスを外した・入力した）か送信を試みたあとにだけ見せる。
 * 開いた直後から「入力してください」を並べないため。送信すると TanStack Form は全部の欄を触った扱いにするので、
 * 送信を試みたあとも isTouched だけで判定できる。
 * エラーは Valibot（Standard Schema）の issue（message を持つオブジェクト）か、validators に関数を書いたときの
 * 文字列で届くので、どちらも { message } にそろえ、同じ文言は 1 つにまとめる
 */
export function fieldErrorView(meta: FieldErrorMeta): FieldErrorView {
  if (!meta.isTouched) {
    return { invalid: false, errors: [] };
  }
  const messages = new Set<string>();
  for (const error of meta.errors) {
    const message = errorMessage(error);
    if (message) {
      messages.add(message);
    }
  }
  const errors = [...messages].map((message) => ({ message }));
  return { invalid: errors.length > 0, errors };
}

function errorMessage(error: unknown): string | undefined {
  if (typeof error === "string") {
    return error || undefined;
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message || undefined;
  }
  return undefined;
}
