import type { ReactNode } from "react";
import { Download } from "lucide-react";
import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import { Card } from "../../../../components/ui/Card";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { PageHeader } from "../../../../components/ui/PageHeader";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { StatusBadge } from "../../../../components/ui/StatusBadge";
import { formatLocalDateTime } from "../../../../format/date";
import { formatClipTime } from "../../../../format/timecode";
import type { ClipExportFormat } from "../../../../../../src/domain/entity/clipExportJob";
import type {
	ExportCandidate,
	ExportHistoryItem,
	ExportsResponse,
} from "../../domain/api";
import {
	exportFailureReason,
	exportFormatItems,
	exportFormatLabel,
	exportStatusBadge,
} from "../../domain/exportJob";

export type ExportsViewProps = {
	canExecute: boolean;
	state: ResourceState<ExportsResponse>;
	format: ClipExportFormat;
	selectedIds: ReadonlyArray<string>;
	notice: string | null;
	isBusy: boolean;
	downloadPath: (exportId: string) => string;
	onRetry: () => void;
	onFormatChange: (format: ClipExportFormat) => void;
	onToggleCandidate: (candidateId: string) => void;
	onStartExport: () => void;
	onRerun: (job: ExportHistoryItem) => void;
	canRerun?: boolean;
};

function CandidateSelection({
	candidates,
	selectedIds,
	isBusy,
	onToggleCandidate,
}: {
	candidates: ReadonlyArray<ExportCandidate>;
	selectedIds: ReadonlyArray<string>;
	isBusy: boolean;
	onToggleCandidate: (candidateId: string) => void;
}) {
	if (candidates.length === 0) {
		return (
			<EmptyState
				title="採用した候補はありません"
				description="切り抜き候補を採用すると、ここに並びます。"
			/>
		);
	}
	return (
		<ul className="flex flex-col gap-3">
			{candidates.map((candidate) => (
				<li key={candidate.id}>
					<label className="flex flex-wrap items-center gap-3 text-base text-foreground">
						<input
							type="checkbox"
							className="size-4"
							checked={selectedIds.includes(candidate.id)}
							disabled={isBusy}
							onChange={() => onToggleCandidate(candidate.id)}
						/>
						<span className="tabular-nums text-muted-foreground">
							{formatClipTime(candidate.startSeconds)} 〜{" "}
							{formatClipTime(candidate.endSeconds)}
						</span>
						<span>{candidate.title}</span>
					</label>
				</li>
			))}
		</ul>
	);
}

function FormatSelection({
	format,
	isBusy,
	onFormatChange,
}: {
	format: ClipExportFormat;
	isBusy: boolean;
	onFormatChange: (format: ClipExportFormat) => void;
}) {
	return (
		<fieldset className="flex flex-col gap-3">
			<legend className="sr-only">形式</legend>
			{exportFormatItems.map((item) => (
				<label
					key={item.key}
					className="flex items-center gap-3 text-base text-foreground"
				>
					<input
						type="radio"
						name="export-format"
						value={item.key}
						className="size-4"
						checked={format === item.key}
						disabled={isBusy}
						onChange={() => onFormatChange(item.key)}
					/>
					{item.label}
				</label>
			))}
		</fieldset>
	);
}

function HistoryTable({
	history,
	isBusy,
	downloadPath,
	onRerun,
	canRerun,
}: {
	history: ReadonlyArray<ExportHistoryItem>;
	isBusy: boolean;
	downloadPath: (exportId: string) => string;
	onRerun: (job: ExportHistoryItem) => void;
	canRerun: boolean;
}) {
	const columns: ReadonlyArray<DataTableColumn<ExportHistoryItem>> = [
		{
			key: "name",
			header: "名前",
			render: (job) => job.fileName,
		},
		{
			key: "format",
			header: "形式",
			render: (job) => exportFormatLabel(job.format),
		},
		{
			key: "status",
			header: "状態",
			render: (job) => {
				const badge = exportStatusBadge(job.status);
				const reason = exportFailureReason(job.status);
				return (
					<div className="flex flex-col items-start gap-1">
						<StatusBadge tone={badge.tone} label={badge.label} />
						{reason === null ? null : (
							<span className="text-sm text-danger">{reason}</span>
						)}
					</div>
				);
			},
		},
		{
			key: "createdAt",
			header: "作成日時",
			render: (job) => (
				<span className="tabular-nums">
					{formatLocalDateTime(job.createdAt)}
				</span>
			),
		},
		{
			key: "action",
			header: "操作",
			align: "end",
			render: (job) => {
				if (job.status.kind === "completed") {
					return (
						<a
							href={downloadPath(job.id)}
							download
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex min-h-10 items-center gap-2 rounded-md bg-muted px-4 text-base font-bold text-foreground"
						>
							<Download aria-hidden="true" size={16} />
							ダウンロード
						</a>
					);
				}
				if (job.status.kind === "failed") {
					return canRerun ? (
						<Button
							variant="secondary"
							disabled={isBusy}
							onClick={() => onRerun(job)}
						>
							再実行
						</Button>
					) : null;
				}
				return "—";
			},
		},
	];
	return (
		<DataTable
			caption="書き出しの履歴"
			columns={columns}
			rows={history}
			getRowKey={(job) => job.id}
			emptyState={
				<EmptyState
					title="書き出しはまだありません"
					description="採用した候補を選んで書き出すと、ここに履歴が残ります。"
				/>
			}
		/>
	);
}

export function ExportsView({
	canExecute,
	state,
	format,
	selectedIds,
	notice,
	isBusy,
	downloadPath,
	onRetry,
	onFormatChange,
	onToggleCandidate,
	onStartExport,
	onRerun,
	canRerun = true,
}: ExportsViewProps) {
	const header = (action?: ReactNode) => (
		<PageHeader breadcrumbs={[]} title="書き出し" action={action} />
	);
	if (state.status === "loading") {
		return (
			<div className="flex flex-col gap-6">
				{header()}
				<LoadingState />
			</div>
		);
	}
	if (state.status === "failed") {
		return (
			<div className="flex flex-col gap-6">
				{header()}
				<ErrorState message={state.message} onRetry={onRetry} />
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-6 pb-24 md:pb-0">
			{header(
				canExecute ? (
					<Button
						onClick={onStartExport}
						disabled={isBusy || selectedIds.length === 0}
					>
						書き出しを開始
					</Button>
				) : undefined,
			)}
			{notice === null ? null : (
				<p
					role="alert"
					className="rounded-md bg-danger-background p-3 text-base text-danger"
				>
					{notice}
				</p>
			)}
			<div className="grid grid-cols-1 gap-6 md:grid-cols-2">
				<Card title="採用候補">
					<CandidateSelection
						candidates={state.data.adoptedCandidates}
						selectedIds={selectedIds}
						isBusy={isBusy}
						onToggleCandidate={onToggleCandidate}
					/>
				</Card>
				<Card title="形式">
					<FormatSelection
						format={format}
						isBusy={isBusy}
						onFormatChange={onFormatChange}
					/>
				</Card>
			</div>
			<Card title="書き出しの履歴">
				<HistoryTable
					history={state.data.history}
					isBusy={isBusy}
					downloadPath={downloadPath}
					onRerun={onRerun}
					canRerun={canRerun}
				/>
			</Card>
		</div>
	);
}
