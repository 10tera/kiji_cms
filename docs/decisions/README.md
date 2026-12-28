# 設計判断の記録（ADR）

設計と重要な方針は人間が決める。AI エージェントは設計判断が必要になると、ここに **ステータス「提案」** の ADR を書いて人間の判断を待つ。人間が承認したものだけが「承認」になり、AI はその範囲内で実装する。

## ステータス

| ステータス | 意味 | 誰が付けるか |
|---|---|---|
| 提案 | AI（または人間）が書いた案。判断待ち | 書いた人 |
| 承認 | 人間が決めた。AI はこれに従って実装する | **人間のみ** |
| 却下 | 採用しない | 人間のみ |
| 置き換え済み（NNNN） | 新しい ADR に置き換えられた | 人間のみ |

判断待ちの一覧は `pnpm decisions`、Claude Code では `/decide` で 1 件ずつ決められる。

- ファイル名: `NNNN-<英語の短い slug>.md`（例: `0001-rich-text-format.md`）
- 書き方: [0000-template.md](0000-template.md) をコピーする
- 承認したら [docs/architecture.md](../architecture.md) の「決定済み事項」と本文に反映し、ADR へのリンクを付ける
- 一度決めた ADR は書き換えない。変えるときは新しい ADR を書き、古い方のステータスを「置き換え済み」にする

## いつ書くか

AGENTS.md の「判断のルール」で「AI が提案し、人間が決める（設計）」に当たるもの。

- テーブル・カラムの設計、API のエンドポイント・リクエスト・レスポンスの形
- アダプタなどのインターフェース設計、新しいパッケージの切り出し
- TODO.md や architecture.md に書かれていない依存パッケージの追加
- architecture.md の「未決事項」の決定

## 一覧

| 番号 | 題名 | ステータス |
|---|---|---|
| [0001](0001-valibot.md) | バリデーションライブラリに Valibot を使う | 承認 |
| [0002](0002-tooling-and-admin-ui-stack.md) | 開発ツールと管理画面の技術スタック、Workflows を使わない方針 | 承認 |
| [0003](0003-css-linting.md) | Biome を外したあとの CSS の lint | 承認 |
| [0004](0004-oxlint-type-aware.md) | oxlint の type-aware linting のために oxlint-tsgolint を追加する | 承認 |
| [0005](0005-temporal-polyfill.md) | Temporal を使える環境と polyfill | 承認 |
| [0006](0006-node-26.md) | 開発と CI の Node を 26 LTS に上げる（0002 の Node 24 を置き換え） | 承認 |
| [0007](0007-adapter-interfaces.md) | アダプタのインターフェースと、API パッケージへの渡し方（`Database` の部分は 0013、`Auth` の戻り値の形は 0025 で置き換え） | 承認 |
| [0008](0008-admin-ui-build.md) | 管理画面を Vite + TanStack Router で作るか、TanStack Start の SPA モードで作るか | 承認 |
| [0009](0009-access-jwt-verification.md) | Cloudflare Access の JWT の検証方法 | 承認 |
| [0010](0010-overview.md) | 全体像（役割・MVP の流れ・画面と API の一覧） | 承認 |
| [0011](0011-domain-model.md) | ドメインモデル（コレクション・フィールド・コンテンツ・メディア・API キー・編集者）（日時のフィールドの種類は 0018、真偽値の既定値は 0027、必須のフィールドを足すときの既定値は 0033 で置き換え） | 承認 |
| [0012](0012-portability.md) | 移植性（Cloudflare・AWS・Google Cloud・Docker） | 承認 |
| [0013](0013-backend-structure.md) | バックエンドの構成（層・リポジトリ・エラー・API の分担） | 承認 |
| [0014](0014-db-design.md) | DB 設計（テーブル・日時・ID・下書きと公開中の中身・楽観ロック）（中身の持ち方は 0018 で置き換え） | 承認 |
| [0015](0015-admin-api.md) | 管理 API の設計（エンドポイント・スラッグ・公開・アップロード・エラー）（401 の扱いは 0030 で例外を追加） | 承認 |
| [0016](0016-public-api.md) | 公開 API の設計（予約語・レスポンス・ページ分け・API キー・CORS） | 承認 |
| [0017](0017-frontend-structure.md) | フロントエンド（管理画面）の構成 | 承認 |
| [0018](0018-i18n-and-timezone.md) | 多言語とタイムゾーン（ロケールの持ち方・設定・日付のフィールド・UI 文言） | 承認 |
| [0019](0019-testing-strategy.md) | テストの方針（層ごとの分担・サービスのテスト・管理画面・実行する場所） | 承認 |
| [0020](0020-permissions.md) | 権限（役割の形・MVP での備え・役割の初期値） | 承認 |
| [0021](0021-rich-text.md) | リッチテキスト（エディタ・保存形式・公開 API での返し方・使える要素） | 承認 |
| [0022](0022-shadcn-ui-setup.md) | shadcn/ui の入れ方（土台のライブラリ・トースト・アイコン・ダークモード・入れる順番） | 承認 |
| [0023](0023-shadcn-ui-style-and-font.md) | shadcn/ui のスタイルとフォント、テーマの CSS の持ち方 | 承認 |
| [0024](0024-cn-package.md) | クラス名をまとめる関数（`cn` パッケージか、`clsx` と `tailwind-merge` か） | 承認 |
| [0025](0025-editor-registration.md) | 編集者の登録と、認証の結果と編集者の型の分け方 | 承認 |
| [0026](0026-media-usage-fields.md) | 画像の使用箇所を、今あるフィールドの分だけ数える（`media_usages` の `field_id`） | 承認 |
| [0027](0027-optional-boolean-default.md) | 真偽値の既定値は、必須のフィールドだけが持つ（0011 の論点 3 の一部を置き換え） | 承認 |
| [0028](0028-admin-media-url.md) | 管理画面で画像を表示する URL | 承認 |
| [0029](0029-content-list-table.md) | コンテンツの一覧の表に TanStack Table を使うか | 承認 |
| [0030](0030-unauthenticated-on-save.md) | 記事の保存のときにログインが切れていたら、読み込み直さずに案内する（0015 の論点 5 の例外。非公開と削除、スラッグの変更、編集画面で画像を選ぶときも対象） | 承認 |
| [0031](0031-internal-error.md) | 予想できない障害（500）の応答の形と、ログに残すもの | 承認 |
| [0032](0032-read-settings.md) | 管理画面がタイムゾーンの設定を読む方法 | 承認 |
| [0033](0033-required-field-default.md) | 必須フィールドの既定値の持ち方と、公開中の記事と食い違うスキーマの変更の拒否 | 承認 |
| [0034](0034-upload-limit-setting.md) | 1 ファイルの上限を設定で変えられるようにする方法 | 承認 |

ADR を作る前の初期の決定事項は [docs/architecture.md](../architecture.md) の「決定済み事項」にまとめてある。
