import type { ApiKey } from "./api-key";
import type { Collection, CollectionChanges } from "./collection";
import type {
  Content,
  ContentChanges,
  ContentListQuery,
  ContentPage,
  NewContent,
  PublishedContent,
  PublishedContentPage,
} from "./content";
import type { Editor } from "./editor";
import type { Media, MediaPage, MediaUsages } from "./media";
import type { Result, ServiceError } from "./result";
import type { SchemaChangeConflicts } from "./schema-change";

/**
 * 管理用のリポジトリの束（ADR 0013）。サービスは DB に直接触れず、ここにあるリポジトリを通して読み書きする。
 * リポジトリはひとまとまりのデータ（集約）ごとに 1 つ作り、複数の書き込みは保存のメソッドの中で 1 回の `batch` にする。
 * 実装（Drizzle）は `packages/db` に置き、Worker などの入口で組み立てて `Adapters` に入れる。
 *
 * 集約ごとのリポジトリは、それを使う機能を作るときに足していく。
 */
export interface Repositories {
  apiKeys: ApiKeyRepository;
  editors: EditorRepository;
  collections: CollectionRepository;
  contents: ContentRepository;
  media: MediaRepository;
  settings: SettingsRepository;
}

/** 公開 API のキーの、管理用のリポジトリ（ADR 0014・0016） */
export interface ApiKeyRepository {
  /** 失効したものも含めて、新しい順に返す */
  list(): Promise<ApiKey[]>;
  /** 作る。キーの値は渡さず、ハッシュだけを渡す */
  insert(apiKey: ApiKey, keyHash: string): Promise<void>;
  /** 失効日時を入れる。すでに失効していれば変えない。なければ `not_found` */
  revoke(
    id: string,
    revokedAt: Temporal.Instant,
  ): Promise<Result<void, ServiceError<"not_found">>>;
}

/** 公開中の記事と食い違うので、スキーマを変えられない（ADR 0033） */
export interface SchemaChangeRejection extends ServiceError<"schema_change_rejected"> {
  readonly details: SchemaChangeConflicts;
}

/** コレクションのリポジトリ（ADR 0011・0013・0014） */
export interface CollectionRepository {
  /** すべてのコレクションを、作った順に返す */
  list(): Promise<Collection[]>;
  /** URL に使う名前で引く。いなければ null */
  findByName(name: string): Promise<Collection | null>;
  /** 作る。版は 1 から始める（ADR 0014）。同じ名前のコレクションがあれば `name_taken` を返す */
  insert(
    collection: Omit<Collection, "version">,
  ): Promise<Result<void, ServiceError<"name_taken">>>;
  /**
   * 名前・表示名・フィールド定義を変える。版は `readVersion` + 1 にする。
   * - 読んだあとで、ほかの人が先に更新していれば `version_conflict`
   * - `changes.check` の条件を満たさない公開中の記事があれば `schema_change_rejected`（`details` にその一覧と総件数）。
   *   確かめている間に公開された記事も見落とさない
   * - 変えた名前がほかのコレクションと重なれば `name_taken`
   * - 読んだあとで消されていれば `not_found`
   */
  update(
    id: string,
    changes: CollectionChanges,
    readVersion: number,
  ): Promise<
    Result<
      Collection,
      | ServiceError<"version_conflict" | "name_taken" | "not_found">
      | SchemaChangeRejection
    >
  >;
  /** 中身（コンテンツ）ごと消す（ADR 0011）。なければ何もしない */
  delete(id: string): Promise<void>;
}

/**
 * コンテンツのリポジトリ（ADR 0011・0013・0014・0018）。中身はロケールごとに持つので、読むときはロケールを渡す。
 * 中身がフィールド定義に沿っているかは確かめないので、書くときは検証を通ったものを渡す
 */
export interface ContentRepository {
  /** コレクションの中の一覧と総件数。日時が同じもの（公開日時がないものどうしを含む）は ID の順に並べる */
  list(query: ContentListQuery): Promise<ContentPage>;
  /** コレクションの中から ID で引く。ほかのコレクションのものや、そのロケールの中身がないものは null */
  findById(
    collectionId: string,
    id: string,
    locale: string,
  ): Promise<Content | null>;
  /**
   * 下書きとして作り、今あるフィールドで使っている画像を `media_usages` に記録する（ADR 0026）。失敗したら何も残らない。
   * - 同じコレクションに同じスラッグがあれば `slug_taken`
   * - スラッグなし（オブジェクト形式）で、すでに 1 件あれば `content_exists`
   * - 今あるフィールドの画像がメディア一覧になければ `media_not_found`（`details.mediaIds` に、ないものの ID）
   * - コレクションが消されていれば `not_found`
   */
  insert(
    content: NewContent,
  ): Promise<
    Result<
      void,
      ServiceError<
        "slug_taken" | "content_exists" | "media_not_found" | "not_found"
      >
    >
  >;
  /**
   * 1 つのロケールの中身を書き換え、版を `readVersion` + 1 にする。`changes` は `saveDraft` などで作る。
   * 同じ `batch` で `media_usages` を入れ直すので、失敗したらどちらも変わらない。
   * - 読んだあとで、ほかの人が先に更新していれば `version_conflict`
   * - 読んだあとで消されていれば `not_found`
   * - 今あるフィールドの画像がメディア一覧になければ `media_not_found`（`details.mediaIds` に、ないものの ID）
   */
  update(
    id: string,
    locale: string,
    changes: ContentChanges,
    readVersion: number,
  ): Promise<
    Result<
      void,
      ServiceError<"version_conflict" | "not_found" | "media_not_found">
    >
  >;
  /**
   * `update` と同じ書き込みで公開する。`collectionVersion` は、公開する中身を検証したときのコレクションの版。
   * 検証したあとでコレクションが変わっていれば、何も変えずに `collection_changed` を返す（検証し直してもらう。ADR 0033）
   */
  publish(
    id: string,
    locale: string,
    changes: ContentChanges,
    readVersion: number,
    collectionVersion: number,
  ): Promise<
    Result<
      void,
      ServiceError<
        | "version_conflict"
        | "not_found"
        | "media_not_found"
        | "collection_changed"
      >
    >
  >;
  /**
   * スラッグを変える。中身・版・更新日時は変えない。
   * - 同じコレクションのほかのコンテンツが使っていれば `slug_taken`
   * - 消されていれば `not_found`
   */
  updateSlug(
    id: string,
    slug: string,
  ): Promise<Result<void, ServiceError<"slug_taken" | "not_found">>>;
  /** すべてのロケールの中身ごと消す（ADR 0011）。使っていたメディアは「使われていない」扱いになる。なければ何もしない */
  delete(id: string): Promise<void>;
}

/** メディアのメタデータのリポジトリ（ADR 0011・0014）。ファイルの中身は `Storage` に置き、ここでは触れない */
export interface MediaRepository {
  /** 新しい順の一覧と総件数 */
  list(query: { limit: number; offset: number }): Promise<MediaPage>;
  findById(id: string): Promise<Media | null>;
  /** 使っているコンテンツ。どれかのロケールの下書きか公開中の中身で使っていれば、1 件として返す */
  listUsages(id: string): Promise<MediaUsages>;
  insert(media: Media): Promise<void>;
  /**
   * 消し、消したものを返す（呼ぶ側が `key` でファイルを消せるように）。
   * - 使われていれば消さずに `media_in_use`（`details` に使用箇所と総件数。弾いた直後に使われなくなると空のことがあり、もう一度消せば消える）
   * - なければ `not_found`
   */
  delete(id: string): Promise<
    Result<
      Media,
      | ServiceError<"not_found">
      | (ServiceError<"media_in_use"> & {
          readonly details: MediaUsages;
        })
    >
  >;
}

/** 編集者のリポジトリ（ADR 0025） */
export interface EditorRepository {
  /** 認証基盤での ID で引く。いなければ null */
  findByAuthId(authId: string): Promise<Editor | null>;
  /**
   * 登録する。同じ `authId` の編集者がすでにいれば何もしない（同じ人の初めてのリクエストが同時に来て、片方が先に登録した
   * ときに失敗にしないため）。登録されたかどうかは返さないので、呼んだあとで `findByAuthId` で引き直す
   */
  insertIfAbsent(editor: Editor): Promise<void>;
  /** メールアドレスを変える */
  updateEmail(id: string, email: string): Promise<void>;
}

/** CMS 全体の設定のリポジトリ（ADR 0018）。設定ごとのメソッドは、それを使う機能を作るときに足していく */
export interface SettingsRepository {
  /** 既定のロケール。MVP のコンテンツは、このロケールの中身だけを使う */
  getDefaultLocale(): Promise<string>;
  /** CMS のタイムゾーン（IANA の名前）。日時の表示と入力に使う（ADR 0032） */
  getTimeZone(): Promise<string>;
  /** アップロードできる画像 1 枚の上限（バイト。ADR 0034） */
  getMaxMediaSize(): Promise<number>;
  setMaxMediaSize(value: number, updatedAt: Temporal.Instant): Promise<void>;
}

/**
 * 公開 API 用のリポジトリの束（ADR 0013）。**読み取りのメソッドだけを持つ**（公開 API は読み取り専用。AGENTS.md の不変条件）。
 * 管理用の束をそのまま渡さず、別に組み立てる（`packages/db` の `createPublicRepositories`）。管理用と同じ読み取りは、そのメソッドだけを包む。
 * public-worker に渡す束には、実行時にも書き込みのメソッドがない（R2 を `readOnlyStorage` で包むのと同じ考え方）。
 * 公開 API は `published`（と公開時刻を過ぎた `scheduled`）だけを返すので、その絞り込みもこの束のメソッドの中で行う。
 */
// 管理用の束が書き込みのメソッドを持つので、公開用の束（`PublicAdapters`）を管理 API に渡すと型エラーになる
// （adapters/index.test.ts）
export interface PublicRepositories {
  apiKeys: PublicApiKeyRepository;
  collections: Pick<CollectionRepository, "findByName">;
  contents: PublicContentRepository;
  settings: Pick<SettingsRepository, "getDefaultLocale">;
}

/** 公開中のコンテンツだけを読むリポジトリ（ADR 0011・0013） */
export interface PublicContentRepository {
  /**
   * コレクションの中からスラッグで引く。オブジェクト形式の 1 件は、スラッグに null を渡す。
   * ないもの・公開していないもの・そのロケールの中身がないものは null
   */
  findPublished(
    collectionId: string,
    slug: string | null,
    locale: string,
  ): Promise<PublishedContent | null>;
  /** コレクションの中の、公開中のものの一覧と総件数。日時が同じものは ID の順に並べる */
  listPublished(
    query: Omit<ContentListQuery, "status" | "omitFieldIds">,
  ): Promise<PublishedContentPage>;
}

/** 公開 API が照合に使う API キーのリポジトリ（ADR 0016） */
export interface PublicApiKeyRepository {
  /** このハッシュのキーがあり、失効していないか */
  isActive(keyHash: string): Promise<boolean>;
}
