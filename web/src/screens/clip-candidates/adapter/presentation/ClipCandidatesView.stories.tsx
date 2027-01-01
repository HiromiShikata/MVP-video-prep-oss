import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ClipCandidate } from "../../../../../../src/domain/entity/clipCandidate";
import { ClipCandidatesView } from "./ClipCandidatesView";

const candidates: ReadonlyArray<ClipCandidate> = [
	{
		id: "c1",
		sourceMediaId: "m1",
		startSeconds: 120,
		endSeconds: 180,
		title: "Example title A",
		reason: "Example reason A",
		status: "proposed",
	},
	{
		id: "c2",
		sourceMediaId: "m1",
		startSeconds: 600,
		endSeconds: 660,
		title: "Example title B",
		reason: "Example reason B",
		status: "adopted",
	},
];

const sourceMedia = { id: "m1", name: "Example source", durationSeconds: 3600 };

const transcript = [
	{ startMs: 0, endMs: 4000, text: "Example transcript line one." },
	{ startMs: 4000, endMs: 9000, text: "Example transcript line two." },
];

const meta = {
	title: "Screens/ClipCandidates/ClipCandidatesView",
	component: ClipCandidatesView,
	args: {
		canCreateCandidates: true,
		canEditCandidates: true,
		state: { status: "loaded", data: { sourceMedia, items: candidates } },
		transcript: { status: "loaded", data: transcript },
		tab: "proposed",
		notice: null,
		rangeError: null,
		isBusy: false,
		sourceMediaListPath: "/tenants/t1/source-media",
		onRetry: () => {},
		onTabChange: () => {},
		onCreateCandidates: () => {},
		onDecide: () => {},
		onReviseRange: () => {},
		sourceMediaUrl: "/api/tenants/t1/source-media/m1/content",
		playback: null,
		onPlayCandidate: () => {},
		onOpenSubtitles: () => {},
		onOpenChecks: () => {},
	},
} satisfies Meta<typeof ClipCandidatesView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};
export const AdoptedTab: Story = { args: { tab: "adopted" } };
export const Empty: Story = {
	args: {
		state: { status: "loaded", data: { sourceMedia, items: [] } },
		transcript: { status: "loaded", data: [] },
	},
};
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: {
			status: "failed",
			message: "切り抜き候補を読み込めませんでした。",
		},
	},
};
export const RefusedTime: Story = {
	args: {
		rangeError: {
			candidateId: "c1",
			message: "終了は開始より後にします。",
		},
	},
};
export const ProcessingFailed: Story = {
	args: {
		processingState: {
			kind: "failed",
			reason: "AI service failed. Run it again.",
			reasonCode: "service_failed",
		},
		canRerun: true,
		onRerun: () => {},
	},
};
export const ProcessingFailedWithoutPermission: Story = {
	args: {
		processingState: {
			kind: "failed",
			reason: "AI service failed. Run it again.",
			reasonCode: "service_failed",
		},
		canRerun: false,
	},
};
