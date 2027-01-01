import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ClipChecksResponse } from "../../domain/api";
import { ClipChecksView } from "./ClipChecksView";

const clipCandidate = {
	id: "c1",
	sourceMediaId: "m1",
	startSeconds: 120,
	endSeconds: 170,
	title: "Example title",
	reason: "Example reason",
	status: "adopted" as const,
};

const response: ClipChecksResponse = {
	clipCandidate,
	styleGuide: { id: "sg1", name: "Example style guide" },
	total: 3,
	items: [
		{
			check: {
				id: "k1",
				clipCandidateId: "c1",
				styleGuideId: "g1",
				itemCode: "duration",
				verdict: "match",
			},
			rule: { itemCode: "duration", targetSeconds: 60 },
			observation: {
				durationSeconds: 50,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			},
		},
		{
			check: {
				id: "k2",
				clipCandidateId: "c1",
				styleGuideId: "g1",
				itemCode: "subtitle_position",
				verdict: "fix",
			},
			rule: { itemCode: "subtitle_position", position: "bottom" },
			observation: {
				durationSeconds: 50,
				subtitlePosition: "top",
				maxSubtitleCharsPerLine: null,
			},
		},
		{
			check: {
				id: "k3",
				clipCandidateId: "c1",
				styleGuideId: "g1",
				itemCode: "subtitle_chars_per_line",
				verdict: "undecided",
			},
			rule: { itemCode: "subtitle_chars_per_line", maxCharsPerLine: 20 },
			observation: {
				durationSeconds: 50,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			},
		},
	],
};

const meta = {
	title: "Screens/ClipChecks/ClipChecksView",
	component: ClipChecksView,
	args: {
		canCheck: true,
		state: { status: "loaded", data: response },
		filter: "all",
		notice: null,
		isBusy: false,
		breadcrumbs: [
			{ label: "素材", href: "/tenants/t1/source-media" },
			{
				label: "切り抜き候補",
				href: "/tenants/t1/source-media/m1/clip-candidates",
			},
			{ label: "基準との照合" },
		],
		sourceMediaUrl: "/api/tenants/t1/source-media/m1/content",
		playback: null,
		correctionTarget: (itemCode) =>
			itemCode === "duration"
				? {
						label: "時間の範囲を直す",
						href: "/tenants/t1/source-media/m1/clip-candidates",
					}
				: {
						label: "字幕を直す",
						href: "/tenants/t1/clip-candidates/c1/subtitles",
					},
		onRetry: () => {},
		onRunChecks: () => {},
		onFilterChange: () => {},
	},
} satisfies Meta<typeof ClipChecksView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Results: Story = {};
export const FixOnly: Story = { args: { filter: "fix" } };
export const NoResults: Story = {
	args: {
		state: { status: "loaded", data: { ...response, items: [], total: 0 } },
	},
};
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "照合の結果を読み込めませんでした。" },
	},
};
