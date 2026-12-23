import type { Preview } from "@storybook/react-vite";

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
