import type { Meta, StoryObj } from "@storybook/react-vite";
import { StyleGuideDetailView } from "./StyleGuideDetailView";

const guide = {
	id: "g1",
	tenantId: "t1",
	name: "Example style guide",
	updatedAt: "2026-12-31T01:15:00Z",
};

const rules = [
	{
		id: "r1",
		styleGuideId: "g1",
		status: "confirmed" as const,
		value: { itemCode: "duration" as const, targetSeconds: 75 },
	},
	{
		id: "r2",
		styleGuideId: "g1",
		status: "draft" as const,
		value: {
			itemCode: "subtitle_position" as const,
			position: "bottom" as const,
		},
	},
];

const videos = [
	{
		id: "v1",
		styleGuideId: "g1",
		fileKey: "reference/v1",
		durationSeconds: 540,
		kind: "finished" as const,
	},
];

const breadcrumbs = [
	{ label: "制作基準", href: "/tenants/t1/style-guides" },
	{ label: "制作基準の詳細" },
];

const meta = {
	title: "Screens/StyleGuides/StyleGuideDetailView",
	component: StyleGuideDetailView,
	args: {
		canEdit: true,
		guide: { status: "loaded", data: guide },
		rules: { status: "loaded", data: rules },
		referenceVideos: { status: "loaded", data: videos },
		tab: "rules",
		breadcrumbs,
		onSelectTab: () => {},
		onRetry: () => {},
		onEdit: () => {},
		onRegisterReferenceVideo: () => {},
	},
} satisfies Meta<typeof StyleGuideDetailView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RulesWithoutData: Story = {
	args: {
		rules: { status: "loaded", data: [] },
	},
};
export const RulesWithData: Story = {};
export const RulesLoading: Story = {
	args: { rules: { status: "loading" } },
};
export const RulesFailed: Story = {
	args: {
		rules: { status: "failed", message: "項目を読み込めませんでした。" },
	},
};
export const ReferenceVideosWithoutData: Story = {
	args: {
		tab: "reference-videos",
		referenceVideos: { status: "loaded", data: [] },
	},
};
export const ReferenceVideosWithData: Story = {
	args: { tab: "reference-videos" },
};
