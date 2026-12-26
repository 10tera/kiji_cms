import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config";

// ストーリーをテストとして本物のブラウザ（Chromium）で流す（ADR 0019 の論点 3）。表示・play の操作と、
// a11y のチェック（.storybook/preview.ts の a11y.test）を確かめる。
// ブラウザを使うので遅く、リポジトリのルートの vitest.config.mts（`pnpm verify` が流す）には入れずに、
// この設定を `pnpm test:ui` で流す（CI では別のジョブ）。
// 管理画面と同じ Vite の設定（Tailwind CSS・React Compiler・`@/` のエイリアス）の上で動かす
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          plugins: [
            // 作業ディレクトリによらないように、.storybook はこのファイルからの絶対パスで渡す
            storybookTest({
              configDir: `${import.meta.dirname}/.storybook`,
              // Storybook の画面のテストのパネルから起動するときに使う（`pnpm test:ui` では使わない）
              storybookScript: "pnpm storybook",
            }),
          ],
          test: {
            name: "storybook",
            browser: {
              enabled: true,
              headless: true,
              provider: playwright(),
              instances: [{ browser: "chromium" }],
            },
          },
        },
      ],
    },
  }),
);
