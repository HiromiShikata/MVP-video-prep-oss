import tailwindcss from "@tailwindcss/vite";
import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
	stories: ["../web/src/**/*.stories.@(ts|tsx)"],
	addons: [],
	framework: { name: "@storybook/react-vite", options: {} },
	viteFinal: async (viteConfig) => ({
		...viteConfig,
		plugins: [...(viteConfig.plugins ?? []), tailwindcss()],
	}),
};

export default config;
