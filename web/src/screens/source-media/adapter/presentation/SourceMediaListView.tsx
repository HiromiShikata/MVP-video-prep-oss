import { Plus } from "lucide-react";
import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { StatusBadge } from "../../../../components/ui/StatusBadge";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { formatTimecode } from "../../../../format/timecode";
import { formatLocalDateTime } from "../../../../format/date";
import { processingFailureReason } from "../../../../domain/processingFailure";
import {
	type SourceMediaListItem,
	processingStateView,
} from "../../domain/sourceMediaListRow";

export type SourceMediaListViewProps = {
	canRegister: boolean;
	state: ResourceState<ReadonlyArray<SourceMediaListItem>>;
	onRetry: () => void;
	onRegister: () => void;
	onOpen: (sourceMediaId: string) => void;
	canRerun?: boolean;
	onRerun?: (sourceMediaId: string) => void;
};

const columns = (
	onOpen: (sourceMediaId: string) => void,
	canRerun: boolean,
	onRerun: (sourceMediaId: string) => void,
): ReadonlyArray<DataTableColumn<SourceMediaListItem>> => [
	{ key: "name", header: "名前", render: (row) => row.name },
	{
		key: "duration",
		header: "尺",
		render: (row) => formatTimecode(row.durationSeconds),
	},
	{
		key: "state",
		header: "状態",
		render: (row) => {
			const view = processingStateView(row.processingState);
			return (
				<div className="flex flex-col items-start gap-1">
					<StatusBadge tone={view.tone} label={view.label} />
					{row.processingState.kind === "failed" ? (
						<span className="text-sm text-danger">
							{processingFailureReason(row.processingState)}
						</span>
					) : null}
				</div>
			);
		},
	},
	{
		key: "proposedClipCandidateCount",
		header: "確認待ち",
		render: (row) => (
			<span className="tabular-nums">{row.proposedClipCandidateCount}</span>
		),
	},
	{
		key: "fixCheckCount",
		header: "直す",
		render: (row) => <span className="tabular-nums">{row.fixCheckCount}</span>,
	},
	{
		key: "registeredAt",
		header: "登録日",
		render: (row) => formatLocalDateTime(row.registeredAt),
	},
	{
		key: "action",
		header: "操作",
		align: "end",
		render: (row) => (
			<div className="flex justify-end gap-2">
				<Button variant="secondary" onClick={() => onOpen(row.id)}>
					開く
				</Button>
				{canRerun && row.processingState.kind === "failed" ? (
					<Button variant="secondary" onClick={() => onRerun(row.id)}>
						再実行
					</Button>
				) : null}
			</div>
		),
	},
];

export function SourceMediaListView({
	canRegister,
	state,
	onRetry,
	onRegister,
	onOpen,
	canRerun = false,
	onRerun = () => {},
}: SourceMediaListViewProps) {
	const registerButton = (
		<Button onClick={onRegister}>
			<Plus aria-hidden="true" size={18} />
			素材を登録
		</Button>
	);
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				breadcrumbs={[]}
				title="素材"
				action={canRegister ? registerButton : undefined}
			/>
			{state.status === "loading" ? <LoadingState /> : null}
			{state.status === "failed" ? (
				<ErrorState message={state.message} onRetry={onRetry} />
			) : null}
			{state.status === "loaded" ? (
				<DataTable
					caption="素材の一覧"
					columns={columns(onOpen, canRerun, onRerun)}
					rows={state.data}
					getRowKey={(row) => row.id}
					emptyState={
						<EmptyState
							title="素材はまだありません"
							description="録画を登録すると、切り抜き候補を作れます。"
							action={canRegister ? registerButton : undefined}
						/>
					}
				/>
			) : null}
		</div>
	);
}
