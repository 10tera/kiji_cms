import type { Preview } from "@storybook/react-vite";
// 画面と同じスタイル（Tailwind CSS）をストーリーにも当てる。当てないと、a11y の確認（コントラストなど）が実際の画面と食い違う
import "../src/app/styles.css";

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    a11y: {
      // "todo": 違反をテストの UI に表示するだけにする。"error" で落とせるのは、@storybook/addon-vitest でストーリーをテストとして流すときだけ
      test: "todo",
    },
  },
};

export default preview;
