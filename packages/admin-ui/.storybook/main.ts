import type { StorybookConfig } from "@storybook/react-vite";

// 管理画面のコンポーネントのカタログ。Vite の設定は packages/admin-ui/vite.config.ts をそのまま使う
const config: StorybookConfig = {
  // MDX のドキュメントはまだ書かないので、ストーリーだけを対象にする（MDX を足すときにここと knip の設定を見直す）
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  addons: [
    "@storybook/addon-a11y",
    "@storybook/addon-docs",
    // ストーリーをテストとして流す（packages/admin-ui/vitest.config.ts、`pnpm test:ui`。ADR 0019）
    "@storybook/addon-vitest",
  ],
  // メディアのストーリーの画像。置かないと Vite が画像の代わりに index.html を返し、そこから管理画面の本体まで
  // 読み込むので、テストの途中で依存の事前変換がやり直されて落ちることがある
  staticDirs: ["./public"],
  framework: "@storybook/react-vite",
  // 開発ツールから外部に利用状況を送らない
  core: { disableTelemetry: true },
};

export default config;
