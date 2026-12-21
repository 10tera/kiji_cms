# Biome の recommended と oxlint の対応

Biome（2.4）から oxlint（1.98）への移行で、Biome の recommended ルールを oxlint のルールと突き合わせた結果。設定は [.oxlintrc.json](../../.oxlintrc.json)。

確認日: 2026-12-22（oxlint-tsgolint 7.1）

## まとめ

対象は、Biome の recommended のうち、どのプロジェクトでも有効になる約 200 件と、依存パッケージに応じて有効になる「ドメイン別」のルール（下の節）。

| 区分 | 件数 | 扱い |
|---|---:|---|
| oxlint の既定（correctness / suspicious）で有効 | 約 90 | そのまま |
| oxlint では既定で無効だったので、`.oxlintrc.json` で有効にした | 約 55 | 追加済み |
| 型情報が必要なので、type-aware linting（[ADR 0004](../decisions/0004-oxlint-type-aware.md)）で有効にした | 3 | 下の「型情報を使うルール」 |
| oxlint に相当するルールがない | 15 | 下の表。TypeScript のコンパイラで代わりに検出できるものもある |
| CSS のルール | 24 | oxlint は CSS を検査しない。Biome を外したあとは検査しない（[ADR 0003](../decisions/0003-css-linting.md)） |
| GraphQL のルール | 3 | kiji は GraphQL を使わないので不要 |
| Biome 固有（Biome の設定・抑制コメントに関するもの） | 3 | 不要 |

## 追加時に挙動を合わせたもの

| Biome | oxlint | 調整 |
|---|---|---|
| `noUnusedVariables` / `noUnusedImports` / `noUnusedFunctionParameters` | `no-unused-vars` | `args: "all"`、`_` で始まる名前は除外 |
| `noEmptyInterface` | `typescript/no-empty-object-type` | supertype を 1 つだけ継承する空の interface は許可（Biome と同じ）。`typescript/no-empty-interface` は非推奨で検出が重複するので使わない |
| `noInvalidUseBeforeDeclaration` | `no-use-before-define` | 関数・クラス・型の巻き上げと、後ろで宣言したモジュール直下の変数を関数の中から参照することは許可。同じスコープで宣言より前に使う場合だけを検出（Biome と同じ） |
| `noConfusingLabels` | `no-labels` | ループに付けたラベルは許可（`allowLoop`） |
| `noUselessFragments` | `react/jsx-no-useless-fragment` | `<>{children}</>` は許可（`allowExpressions`） |
| `noUselessUndefinedInitialization` | `unicorn/no-useless-undefined` | 関数の引数とアロー関数の本体の `undefined` は検出しない。戻り値の型注釈がない関数の `return undefined` は検出するので、Biome より少し厳しい（ESLint の `no-undef-init` は oxlint にない） |
| `noInvalidBuiltinInstantiation` | `no-new-native-nonconstructor`（既定で有効）、`unicorn/new-for-builtins` | `new` を付けてはいけない組み込み（Symbol・BigInt）と、`new` が必要な組み込み（Map など）の両方を検出 |
| `noFlatMapIdentity` | `unicorn/prefer-array-flat` | |
| `noConstantMathMinMaxClamp` | `oxc/bad-min-max-func` | 既定で有効 |
| `noTsIgnore` | `typescript/ban-ts-comment` | |
| `noGlobalIsNan` / `noGlobalIsFinite` | `unicorn/prefer-number-properties` | |

## 一部だけ代わりになるもの

| Biome | oxlint | 違い |
|---|---|---|
| `noAssignInExpressions` | `no-cond-assign`（既定で有効） | 条件式の中の代入だけを検出する。それ以外の式の中の代入は検出しない |
| `useArrowFunction` | `prefer-arrow-callback` | コールバックとして渡す関数式だけを検出する。変数に代入する関数式は検出しない |

## 採用しなかったもの

| Biome | oxlint の候補 | 理由 |
|---|---|---|
| `noRedeclare` | `no-redeclare` | `const X = …` と `type X = …` を同じ名前で宣言する TypeScript の定石を誤検知する。本当の再宣言は TypeScript のコンパイラが検出する |
| — | `no-empty` | Biome の recommended に相当がない（Biome の `noEmptyBlock` は CSS 用、JS 用の `noEmptyBlockStatements` は recommended ではない） |
| — | `no-inner-declarations` | 既定の挙動が Biome と逆（ブロック内の関数宣言を検出し、`var` を検出しない）。代わりに `no-var` を有効にした |
| `useGoogleFontDisplay` | `nextjs/google-font-display` | Next.js は廃止予定 |

## 型情報を使うルール（[ADR 0004](../decisions/0004-oxlint-type-aware.md)）

| Biome | oxlint |
|---|---|
| `useOptionalChain` | `typescript/prefer-optional-chain` |
| `useExportType` | `typescript/consistent-type-exports` |
| `useLiteralKeys` | `typescript/dot-notation`（今の tsconfig は `noPropertyAccessFromIndexSignature` を使っていない。使う場合は `allowIndexSignaturePropertyAccess` を確認する） |

これらは型情報がないと何も検出しない。`.oxlintrc.json` の `options.typeAware: true` で常に型情報を使って実行する（`oxlint-tsgolint` が必要）。これにより、oxlint が既定（correctness / suspicious）で有効にしている型情報のルール（`typescript/no-floating-promises` など）も動く。

## ドメイン別のルール

Biome 2 は package.json の依存を見て、ドメイン別の recommended ルールを自動で有効にする。

- **react**（`useExhaustiveDependencies`・`useHookAtTopLevel`・`useJsxKeyInIterable`・`noChildrenProp`・`noRenderReturnValue`・`noDangerouslySetInnerHtml`・`noDangerouslySetInnerHtmlWithChildren`・`noArrayIndexKey`）: oxlint 側ですべて有効（correctness の既定、または追加済み）
- **next**（`noImgElement`・`noHeadElement` など）: Next.js は廃止予定なので、oxlint の nextjs プラグインは読み込まない

## oxlint に相当するルールがないもの

`noSvgWithoutTitle`、`noEmptyTypeParameters`、`noThisInStatic`、`noUselessStringRaw`、`useSimpleNumberKeys`、`noStringCaseMismatch`、`noVoidTypeReturn`、`noDynamicNamespaceImportAccess`、`noDuplicateParameters`（構文エラーとして検出される）、`noImplicitAnyLet`（`noImplicitAny` を有効にした TypeScript が検出する）、`noRedundantUseStrict`、`noSuspiciousSemicolonInJsx`、`noUselessContinue`、`noOctalEscape`、`noUselessUndefinedInitialization` の完全な代わり（上の表のとおり近いルールで代替）

## CSS のルール（oxlint では検査されない）

`useGenericFontNames`、`noImportantStyles`、`noInvalidDirectionInLinearGradient`、`noInvalidGridAreas`、`noInvalidPositionAtImportRule`、`noMissingVarFunction`、`noUnknownFunction`、`noUnknownMediaFeatureName`、`noUnknownProperty`、`noUnknownPseudoClass`、`noUnknownPseudoElement`、`noUnknownTypeSelector`、`noUnknownUnit`、`noUnmatchableAnbSelector`、`noDescendingSpecificity`、`noDuplicateAtImportRules`、`noDuplicateCustomProperties`、`noDuplicateFontNames`、`noDuplicateProperties`、`noDuplicateSelectorsKeyframeBlock`、`noEmptyBlock`、`noImportantInKeyframe`、`noShorthandPropertyOverrides`、`noUnknownAtRules`
