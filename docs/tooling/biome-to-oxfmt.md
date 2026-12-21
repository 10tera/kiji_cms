# Biome のフォーマット設定と oxfmt の対応

Biome（2.4）から oxfmt（0.83）への移行で、Biome のフォーマット設定と import の並べ替えを oxfmt で再現した結果。設定は [.oxfmtrc.json](../../.oxfmtrc.json)。lint 側は [biome-to-oxlint.md](biome-to-oxlint.md)。

確認日: 2026-12-22

## フォーマット

`oxfmt --migrate=biome` で `biome.json` から移した。Biome の既定値（行幅 80、末尾のカンマは `all`、アロー関数の引数は常に括弧など）も明示している。

| Biome | oxfmt |
|---|---|
| `indentStyle: "space"`、`indentWidth: 2` | `useTabs: false`、`tabWidth: 2` |
| `quoteStyle: "double"` | `singleQuote: false`、`jsxSingleQuote: false` |
| `semicolons: "always"` | `semi: true` |
| `lineWidth`（既定 80） | `printWidth: 80` |
| `trailingCommas`（既定 `all`） | `trailingComma: "all"` |
| `arrowParentheses`（既定 `always`） | `arrowParens: "always"` |
| `bracketSpacing`・`bracketSameLine`・`quoteProperties` の既定 | `bracketSpacing: true`・`bracketSameLine: false`・`quoteProps: "as-needed"` |

## import の並べ替え（Biome の `organizeImports`）

oxfmt の `sortImports` と、oxlint の `sort-imports`・`import/no-duplicates` ルールで分担する。

| Biome の挙動 | 再現方法 |
|---|---|
| import 文を「Node.js の組み込み → 外部パッケージ → エイリアス（`@/` など）→ 親ディレクトリ → 同じディレクトリ」の順に並べる | oxfmt の `sortImports.groups`。`import type` は値の import と分けずに同じグループで並べる |
| グループの間に空行を入れない | `sortImports.newlinesBetween: false` |
| `{ }` の中の名前を、大文字・小文字を区別せずに並べる | oxlint の `sort-imports`（`ignoreDeclarationSort: true`、`ignoreCase: true`）。自動修正（`oxlint --fix`）で直る。数字を含む名前の順序だけは違う（下の「再現できない違い」） |
| 同じモジュールからの import を 1 文にまとめる（`import type` も `{ type X, y }` の形でまとめる） | oxlint の `import/no-duplicates`（`prefer-inline: true`）。自動修正で直る |

### 再現できない違い

- **空行の扱い**: Biome は空行で区切られた import を、状況によってまたいで並べ替える。oxfmt はどちらかに決める必要があるので、空行を区切りとして扱い、またいでは並べ替えない（`partitionByNewline: true`）ことにした。書いた人が意図して空けたまとまりを崩さず、今のコードにも差分が出ない
- **副作用 import（`import "./x.css"` など）の扱い**: Biome は副作用 import を区切りとして扱い、その前後をまたいで import を動かさない。oxfmt は副作用 import の位置こそ動かさないが、ほかの import はそれをまたいで動かすので、モジュールを評価する順番が変わることがある（CSS の読み込み順、polyfill の初期化順など）。順番を保ちたい副作用 import の前後には空行を入れる（`partitionByNewline: true` なので、空行をまたいでは並べ替えない）。今のコード（`frontend/src/app/layout.tsx`・`frontend/src/stories/Button.tsx`）には影響しない
- **数字を含む名前の順序**: Biome は自然順（`item2, item10`）で並べるが、oxlint の `sort-imports` は 1 文字ずつ比べる（`item10, item2`）。Biome と oxlint を両方動かしている間に数字を含む名前を import すると、両者の指摘が食い違う。Biome を外せば解消する
- **`node:` を付けない組み込みモジュール**（`"path"` など）: oxfmt は組み込みとして先頭のグループに入れ、Biome は外部パッケージとして扱う。kiji では `node:` を付けて書けばよい
- **`export { }` の中の名前の並べ替え**: Biome は並べ替えるが、oxfmt と oxlint には相当する機能がない。並べ替えなくても誤りにはならないので、代わりは用意しない

## 対象にするファイル

Biome は `files.includes` で指定したファイル（TypeScript・JSON・CSS）だけを整形していた。oxfmt は、`.gitignore` と `ignorePatterns` で除いたもの以外をすべて対象にする。

- **Markdown は対象から外す**（`**/*.md`）。oxfmt は表の列幅を揃えるので、日本語の長い表で差分が大きくなる。AGENTS.md や docs/architecture.md など人間が管理するファイルも書き換わってしまう。Markdown も整形するかどうかは、必要になったら人間が決める
- **package.json のキーは並べ替えない**（`sortPackageJson: false`）。Biome は並べ替えていなかった
- `pnpm-lock.yaml` は pnpm が書くので外す
- `.claude/` は人間が管理する設定なので外す（Markdown を外すのと同じ理由）
- Biome の対象外だった `backend/tsconfig.json` などの JSON や YAML も整形の対象になる。整形し直すのは「既存コードを oxfmt で整形し直す」タスクで行う
