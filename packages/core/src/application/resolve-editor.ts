import type { AuthIdentity, Clock } from "../domain/adapters";
import type { Editor } from "../domain/editor";
import type { EditorRole } from "../domain/permissions";
import type { Repositories } from "../domain/repositories";
import { createUuidV7 } from "../domain/uuid-v7";

// 初めてアクセスした編集者の役割。MVP では全員が管理者（ADR 0020）。Phase 3 で役割を使い分け始めたら、あとから来た人は
// `editor` から始める（初期値を決める設定は Phase 3「チーム利用」で作る）
const INITIAL_ROLE: EditorRole = "admin";

/**
 * 認証の結果から DB の編集者を引く（ADR 0025）。管理 API の認証のミドルウェアが、リクエストのたびに呼ぶ。
 * - いなければ登録する。同じ人の初めてのリクエストが同時に来ても 1 人になるように、登録は衝突を無視し、そのあとで引き直す
 * - いて、メールアドレスが変わっていれば更新する（作成者・更新者の表示が古くならないように）。書き込みはこの 2 つのときだけ
 */
export async function resolveEditor(
  { repositories, clock }: { repositories: Repositories; clock: Clock },
  identity: AuthIdentity,
): Promise<Editor> {
  const { editors } = repositories;
  const found = await editors.findByAuthId(identity.authId);
  if (found) {
    if (found.email === identity.email) {
      return found;
    }
    await editors.updateEmail(found.id, identity.email);
    return { ...found, email: identity.email };
  }

  const now = clock.now();
  const id = createUuidV7(now);
  await editors.insertIfAbsent({
    id,
    authId: identity.authId,
    email: identity.email,
    role: INITIAL_ROLE,
    createdAt: now,
  });
  const registered = await editors.findByAuthId(identity.authId);
  if (!registered) {
    // 登録した直後に引けないのは DB の障害なので、予想できる失敗（Result）ではなく例外にする（ADR 0013）。
    // ログに残るので、認証の情報は入れない（ADR 0031）
    throw new Error(`編集者を登録したのに引けませんでした: ${id}`);
  }
  return registered;
}
