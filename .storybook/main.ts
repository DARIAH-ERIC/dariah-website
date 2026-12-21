import type { StorybookConfig } from "@storybook/nextjs-vite";

const config: StorybookConfig = {
	addons: [],
	core: {
		disableTelemetry: true,
		disableWhatsNewNotifications: true,
	},
	features: {
		/**
		 * The docgen server reads component types through typescript 7's sync api, which takes the file descriptor of a
		 * child process pipe from node's internal `stdout._handle` - which bun does not have, so under bun it fails and
		 * leaves stories without docgen. Until bun has it, docgen runs in the builder instead, with `react-docgen`.
		 *
		 * @see {@link https://github.com/oven-sh/bun/issues/39747}
		 */
		docgenServer: false,
		/** Renders async server components, e.g. the code blocks in `components/rich-text.tsx`. */
		experimentalRSC: true,
	},
	framework: "@storybook/nextjs-vite",
	staticDirs: ["../public"],
	stories: ["../stories/**/*.stories.tsx"],
	/**
	 * The default `react-docgen`, not `react-docgen-typescript`: that one runs on typescript's javascript api, which
	 * typescript 7 no longer ships.
	 */
	typescript: {
		reactDocgen: "react-docgen",
	},
};

export default config;
