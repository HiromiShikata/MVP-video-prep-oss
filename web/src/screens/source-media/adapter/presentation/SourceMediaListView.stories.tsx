import type { Meta, StoryObj } from "@storybook/react-vite";
import { SourceMediaListView } from "./SourceMediaListView";

const rows = [
	{
		id: "m1",
		tenantId: "t1",
		name: "Example recording A",
		fileKey: "source/m1",
		durationSeconds: 3725,
		processingState: { kind: "completed" as const },
		rightsConfirmedAt: "2026-12-30T09:00:00Z",
		registeredByTenantUserId: "u1",
		registeredAt: "2026-12-30T09:00:00Z",
		retentionExpiresAt: "2027-01-29T09:00:00Z",
		proposedClipCandidateCount: 2,
		fixCheckCount: 0,
	},
	{
		id: "m2",
		tenantId: "t1",
		name: "Example recording B",
		fileKey: "source/m2",
		durationSeconds: 900,
		processingState: {
			kind: "failed" as const,
			reason: "transcription_failed",
			reasonCode: "service_failed" as const,
		},
		rightsConfirmedAt: "2026-12-31T01:00:00Z",
		registeredByTenantUserId: "u1",
		registeredAt: "2026-12-31T01:00:00Z",
		retentionExpiresAt: "2027-01-30T01:00:00Z",
		proposedClipCandidateCount: 0,
		fixCheckCount: 1,
	},
];

const meta = {
	title: "Screens/SourceMedia/SourceMediaListView",
	component: SourceMediaListView,
	args: {
		canRegister: true,
		state: { status: "loaded", data: rows },
		onRetry: () => {},
		onRegister: () => {},
		onOpen: () => {},
	},
} satisfies Meta<typeof SourceMediaListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};
export const Empty: Story = { args: { state: { status: "loaded", data: [] } } };
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "素材を読み込めませんでした。" },
	},
};
export const FailedWithPermission: Story = {
	args: {
		state: { status: "loaded", data: rows.slice(1) },
		canRerun: true,
		onRerun: () => {},
	},
};
export const FailedWithoutPermission: Story = {
	args: { state: { status: "loaded", data: rows.slice(1) }, canRerun: false },
};
