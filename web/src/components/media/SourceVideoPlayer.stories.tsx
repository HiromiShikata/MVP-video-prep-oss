import type { Meta, StoryObj } from "@storybook/react-vite";
import { SourceVideoPlayer } from "./SourceVideoPlayer";

const meta = {
	title: "Components/Media/SourceVideoPlayer",
	component: SourceVideoPlayer,
	args: {
		src: "/api/tenants/t1/source-media/m1/content",
		label: "元の動画",
		playback: null,
		cues: [{ startSeconds: 0, endSeconds: 600, text: "Example subtitle line" }],
		subtitlePosition: "bottom",
	},
} satisfies Meta<typeof SourceVideoPlayer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SubtitleOnTop: Story = {
	args: { subtitlePosition: "top" },
};
