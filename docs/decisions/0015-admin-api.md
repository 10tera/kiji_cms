# 0015: 管理 API の設計（エンドポイント・スラッグ・公開・アップロード・エラー）

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-24
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-24、会話で決定）
- 関連: TODO.md「設計フェーズ」の「管理 API の設計」、Phase 1、[ADR 0010](0010-overview.md)、[ADR 0011](0011-domain-model.md)、[ADR 0013](0013-backend-structure.md)、[ADR 0014](0014-db-design.md)

## 背景

**決めてほしいこと:** 管理 API のエンドポイント、リクエスト・レスポンス・エラーの形。

管理 API は、管理画面と同じホスト（`admin.<domain>`）の `/api/*` で動く。Cloudflare Access の内側にあり、使うのは管理画面だけ。ここまでの ADR で決めた画面と操作を、API の形にする。

この ADR も会話で論点ごとに決めた。

## エンドポイント

**編集者**

| メソッドとパス | 内容 |
|---|---|
| `GET /api/me` | ログイン中の編集者 |

**コレクション**（`:collection` は URL に使う名前。画面のパスとそろえる）

| メソッドとパス | 内容 |
|---|---|
| `GET /api/collections` | 一覧 |
| `POST /api/collections` | 作成 |
| `GET /api/collections/:collection` | 1 つ（フィールド定義を含む） |
| `PATCH /api/collections/:collection` | 表示名・名前・フィールド定義の更新（`version` を送る） |
| `DELETE /api/collections/:collection` | 中身ごと削除（名前の入力による確認は画面で行う） |

**コンテンツ**

| メソッドとパス | 内容 |
|---|---|
| `GET /api/collections/:collection/contents` | 一覧（ページ分け、日時での並べ替え、状態での絞り込み） |
| `POST /api/collections/:collection/contents` | 作成（下書きとして） |
| `GET /api/collections/:collection/contents/:id` | 1 件（下書きと公開中の中身、`version`） |
| `PUT /api/collections/:collection/contents/:id/draft` | 下書きを保存 |
| `PATCH /api/collections/:collection/contents/:id/slug` | スラッグを変える（論点 2） |
| `POST /api/collections/:collection/contents/:id/publish` | 公開（論点 3） |
| `POST /api/collections/:collection/contents/:id/unpublish` | 非公開にする（下書きに戻す） |
| `DELETE /api/collections/:collection/contents/:id` | 削除 |

オブジェクト形式も同じエンドポイントを使う。一覧は 0 件か 1 件になり、2 件目は作れない（DB でも守る。[ADR 0014](0014-db-design.md)）。

**メディア**

| メソッドとパス | 内容 |
|---|---|
| `POST /api/media` | アップロード（論点 4） |
| `GET /api/media` | 一覧 |
| `GET /api/media/:id` | 1 枚（使用箇所を含む） |
| `DELETE /api/media/:id` | 削除（使われていれば 409 と使用箇所を返す） |

**API キー**

| メソッドとパス | 内容 |
|---|---|
| `GET /api/api-keys` | 一覧（名前と先頭の数文字だけ。値そのものは返さない） |
| `POST /api/api-keys` | 発行（このレスポンスでだけ値を返す） |
| `DELETE /api/api-keys/:id` | 失効（行は残して失効日時を入れる） |

細かいパラメータや、レスポンスの項目の細部は実装の細部として決める。

## 論点と決定

### 1. API の形

- 選択肢: (A) REST（リソースごとの URL と HTTP のメソッド）で JSON をやりとりする（提案者の推奨）／(B) RPC 形式（操作ごとに 1 つの URL）
- **決定: A**。公開・非公開のような状態を変える操作だけ、`/publish` のような動詞の URL にする。管理画面からの型付きの呼び出し方は「フロントエンドの構成」で決める

### 2. スラッグを変えたとき、いつ公開 API に反映するか

スラッグは記事の行に 1 つだけあり、下書きと公開中で別々には持たない（[ADR 0014](0014-db-design.md)）。

- 選択肢: (A) スラッグの変更は下書きとは別の操作にし、すぐ公開 API に反映する（提案者の推奨）／(B) スラッグも下書きと公開中で別々に持ち、公開したときに反映する
- **決定: A**。スラッグは中身ではなく住所なので、中身の下書きと分ける。公開中の記事なら「古い URL はすぐ 404 になります」と画面で警告する

### 3. 「保存して公開」をどう呼ぶか

- 選択肢: (A) 公開は今の下書きを公開するだけにし、画面は保存してから公開を呼ぶ（2 回のリクエスト）／(B) 公開のリクエストに中身を含められるようにし、保存して公開を 1 回で行う（提案者の推奨）
- **決定: B**。1 回の `batch` で済み、保存は通ったのに公開で失敗した、という中途半端な状態が起きない。中身を省けば、今の下書きをそのまま公開する

### 4. 画像のアップロードの送り方

- 選択肢: (A) `multipart/form-data`／(B) リクエストの本文にファイルをそのまま入れ、ファイル名・幅・高さはクエリで送る（提案者の推奨）
- 人間の問い: 普通は署名付き URL でアップロードするのではないか。署名付き URL は、ブラウザが R2・S3 に直接送るための方式で、大きなファイルを Worker を通さずに送れる。ただし、R2 の S3 API のアクセスキー（シークレット）とバケットの CORS の設定が要る（R2 のバインディングからは作れない）。中身の確認は保存したあとになり、途中でやめると登録されないファイルが残るので掃除の仕組みも要る。[ADR 0007](0007-adapter-interfaces.md) で `Storage` に署名付き URL を持たせないと決めたことも変わる。MVP は画像だけで上限が 10 MB なので、利点がほとんど効かない
- 人間の問い: 画像を複数送ると上限を超えないか。Workers の本文の上限（無料プランで 100 MB）は 1 回のリクエストにかかる。1 枚につき 1 回のリクエストで送るので、何枚送っても超えない
- **決定: B**。MVP では Worker を通す。署名付き URL は、大きなファイル（動画など）を扱うときに見直す
  - 管理画面は、ほかの管理 API と同じく Access のログインした状態で送る。Worker は Access の JWT で送った人を確かめ、R2 のバインディングで保存する。署名付き URL は使わない
  - 1 枚につき 1 回のリクエストで送る。管理画面は同時に 3 本程度までにして順に送り、ファイルごとに成功・失敗を見せる
  - 本文の長さは Content-Length で分かるので、R2 にそのまま流し込む（長さの分からないストリームは R2 が拒否するので、Content-Length がなければ拒否する）
  - 幅と高さはブラウザで測って送る。送るのはログイン済みの編集者なので、その値を信じる
  - 種類は、Content-Type だけでなくファイルの先頭のバイトでも確かめる（SVG などを弾く）

### 5. エラーの形

```json
{
  "error": {
    "code": "version_conflict",
    "message": "The content was updated elsewhere.",
    "details": {}
  }
}
```

- 選択肢: (A) 上のような独自の形（提案者の推奨）／(B) RFC 9457（Problem Details）
- **決定: A**。`code` は機械が見分ける固定の文字列、`message` は開発者向けの英語の説明。画面は `code` から i18n で文言を出す。公開 API も同じ形にするかは「公開 API の設計」で決める

| ステータス | 場面 | `code` の例 |
|---|---|---|
| 400 | リクエストの形が不正 | `invalid_request` |
| 401 | 認証できない | `unauthenticated` |
| 404 | 見つからない | `not_found` |
| 409 | 競合 | `version_conflict`、`slug_taken`、`name_taken`、`media_in_use`（`details` に使用箇所） |
| 422 | 中身がスキーマに合わない／スキーマの変更が公開中の記事と食い違う | `validation_failed`（`details` にフィールドごとの理由）、`schema_change_rejected`（`details` に満たさない記事の一覧。[ADR 0011](0011-domain-model.md) の論点 5） |

- 401: ふだんは Access が Worker より前でログインさせるので、Worker まで来て 401 になるのは Access のセッションが切れたときか設定のミス。管理画面は 401 を受けたらページを読み込み直して、Access のログインに戻す

### 6. `version`・ページ分け・キー名

- **決定（提案者の推奨どおり）**
  - `version` は本文の JSON に入れて送る（`If-Match` ヘッダーは使わない）
  - ページ分けは `?page=2&limit=20` の形にし、レスポンスに総件数を含める。`limit` の上限は 100
  - JSON のキー名は camelCase（`createdAt` など。DB のカラムは snake_case）

## 影響

- docs/architecture.md の「認証・セキュリティ」の管理系に、REST の形、エラーの形、401 の扱い、アップロードの方式を反映する
- TODO.md の Phase 1 のスキーマ管理・コンテンツ管理・メディア・API キーのタスクを、このエンドポイントの形に合わせる。管理画面の 401 の扱いと、同時に 3 本までのアップロードを足す。署名付き URL は Phase 2 以降に置く
