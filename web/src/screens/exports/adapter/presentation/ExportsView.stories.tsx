import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ExportsResponse } from "../../domain/api";
import { ExportsView } from "./ExportsView";

const response: ExportsResponse = {
	adoptedCandidates: [
		{ id: "c1", title: "Example title A", startSeconds: 120, endSeconds: 180 },
		{ id: "c2", title: "Example title B", startSeconds: 600, endSeconds: 660 },
	],
	history: [
		{
			id: "e1",
			tenantId: "t1",
			sourceMediaId: "media-1",
			clipCandidateId: null,
			format: "srt",
			status: { kind: "completed" },
			fileKey: "exports/t1/e1.srt",
			fileName: "Example title.srt",
			createdAt: "2026-12-31T04:05:00Z",
			clipCandidateIds: ["c1"],
		},
		{
			id: "e2",
			tenantId: "t1",
			sourceMediaId: "media-1",
			clipCandidateId: null,
			format: "csv",
			status: { kind: "failed", reason: "Example failure reason" },
			fileKey: null,
			fileName: "Example title ほか 1 件.csv",
			createdAt: "2026-12-31T05:00:00Z",
			clipCandidateIds: ["c1", "c2"],
		},
	],
};

const meta = {
	title: "Screens/Exports/ExportsView",
	component: ExportsView,
	args: {
		canExecute: true,
		state: { status: "loaded", data: response },
		format: "srt",
		selectedIds: ["c1"],
		notice: null,
		isBusy: false,
		downloadPath: (exportId: string) => `/api/tenants/t1/exports/${exportId}`,
		onRetry: () => {},
		onFormatChange: () => {},
		onToggleCandidate: () => {},
		onStartExport: () => {},
		onRerun: () => {},
	},
} satisfies Meta<typeof ExportsView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const History: Story = {};
export const NothingSelected: Story = { args: { selectedIds: [] } };
export const Empty: Story = {
	args: {
		state: { status: "loaded", data: { adoptedCandidates: [], history: [] } },
		selectedIds: [],
	},
};
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "書き出しを読み込めませんでした。" },
	},
};
export const RerunRefused: Story = {
	args: { notice: "再実行できませんでした。" },
};
export const FailedWithPermission: Story = {
	args: {
		canRerun: true,
		state: {
			status: "loaded",
			data: {
				...response,
				history: response.history.map((job) =>
					job.id === "e2"
						? {
								...job,
								status: {
									kind: "failed" as const,
									reason:
										"Export file could not be stored. Run the export again.",
									reasonCode: "export_storage_failed" as const,
								},
							}
						: job,
				),
			},
		},
	},
};
export const FailedWithoutPermission: Story = {
	args: { canRerun: false },
};
