// @kiji/core の公開 API。ここから re-export したものだけを、ほかのパッケージから使う。
export type {
  Adapters,
  Auth,
  Clock,
  Database,
  Editor,
  ResponseCache,
  Storage,
  StoredObject,
} from "./domain/adapters";
