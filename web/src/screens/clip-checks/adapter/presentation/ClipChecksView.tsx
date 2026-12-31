import type { ReactNode } from "react";
import {
	CheckCircle2,
	CircleAlert,
	Clock,
	Film,
	ListChecks,
} from "lucide-react";
import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import {
	type Breadcrumb,
	PageHeader,
} from "../../../../components/ui/PageHeader";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { StatusBadge } from "../../../../components/ui/StatusBadge";
import { formatClipTime } from "../../../../format/timecode";
import type { ClipChecksResponse, ClipCheckRow } from "../../domain/api";
import {
	type CheckCounts,
	type CheckFilter,
	checkFilterItems,
	checkItemLabel,
	checkVerdictBadge,
	countChecks,
	describeObservation,
	describeRule,
	filterChecks,
} from "../../domain/clipCheckRow";

export type ClipChecksViewProps = {
	state: ResourceState<ClipChecksResponse>;
	filter: CheckFilter;
	notice: string | null;
	isBusy: boolean;
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	/** The path of one style guide, where a `fix` verdict is corrected. */
	styleGuidePath: (styleGuideId: string) => string;
	onRetry: () => void;
	onRunChecks: () => void;
	onFilterChange: (filter: CheckFilter) => void;
};

const filterIcon: Record<CheckFilter, typeof ListChecks> = {
	all: ListChecks,
	match: CheckCircle2,
	fix: CircleAlert,
	undecided: Clock,
};

function FilterCards({
	counts,
	filter,
	onFilterChange,
}: {
	counts: CheckCounts;
	filter: CheckFilter;
	onFilterChange: (filter: CheckFilter) => void;
}) {
	return (
		<div className="grid grid-cols-2 gap-3">
			{checkFilterItems.map((item) => {
				const Icon = filterIcon[item.key];
				const selected = item.key === filter;
				return (
					<button
						key={item.key}
						type="button"
						aria-pressed={selected}
						onClick={() => onFilterChange(item.key)}
						className={`flex flex-col gap-2 rounded-lg border p-4 text-left ${selected ? "border-foreground bg-selected" : "border-border bg-background"}`}
					>
						<span className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
							<Icon aria-hidden="true" size={16} />
							{item.label}
						</span>
						<span className="text-2xl font-bold text-foreground">
							{counts[item.key]}
						</span>
					</button>
				);
			})}
		</div>
	);
}

function ChecksTable({
	rows,
	filter,
	styleGuidePath,
}: {
	rows: ReadonlyArray<ClipCheckRow>;
	filter: CheckFilter;
	styleGuidePath: (styleGuideId: string) => string;
}) {
	const columns: ReadonlyArray<DataTableColumn<ClipCheckRow>> = [
		{
			key: "item",
			header: "項目",
			render: (row) => (
				<span className="font-bold">{checkItemLabel(row.check.itemCode)}</span>
			),
		},
		{
			key: "rule",
			header: "基準",
			render: (row) => describeRule(row.rule),
		},
		{
			key: "observed",
			header: "候補",
			render: (row) => describeObservation(row.check.itemCode, row.observation),
		},
		{
			key: "verdict",
			header: "結果",
			render: (row) => {
				const badge = checkVerdictBadge(row.check.verdict);
				return <StatusBadge tone={badge.tone} label={badge.label} />;
			},
		},
		{
			key: "target",
			header: "直す先",
			align: "end",
			render: (row) =>
				row.check.verdict === "fix" ? (
					<a
						href={styleGuidePath(row.check.styleGuideId)}
						className="font-bold text-primary underline"
					>
						制作基準
					</a>
				) : (
					"—"
				),
		},
	];
	return (
		<DataTable
			caption="基準との照合の結果"
			columns={columns}
			rows={rows}
			getRowKey={(row) => row.check.id}
			emptyState={
				<EmptyState
					title={
						filter === "all"
							? "照合の結果はまだありません"
							: "この結果はありません"
					}
					description={
						filter === "all"
							? "照合を開始すると、基準の項目ごとに結果が表示されます。"
							: undefined
					}
				/>
			}
		/>
	);
}

export function ClipChecksView({
	state,
	filter,
	notice,
	isBusy,
	breadcrumbs,
	styleGuidePath,
	onRetry,
	onRunChecks,
	onFilterChange,
}: ClipChecksViewProps) {
	const header = (action?: ReactNode) => (
		<PageHeader
			breadcrumbs={breadcrumbs}
			title="基準との照合"
			action={action}
		/>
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
	const { clipCandidate, items } = state.data;
	const clipDurationSeconds =
		clipCandidate.endSeconds - clipCandidate.startSeconds;
	return (
		<div className="flex flex-col gap-6 pb-24 md:pb-0">
			{header(
				<Button onClick={onRunChecks} disabled={isBusy}>
					照合を開始
				</Button>,
			)}
			{notice === null ? null : (
				<p
					role="alert"
					className="rounded-md bg-danger-background p-3 text-base text-danger"
				>
					{notice}
				</p>
			)}
			<div className="grid gap-6 md:grid-cols-2">
				<div className="sticky top-0 z-10 flex flex-col gap-3 bg-background md:static">
					<div className="flex aspect-video items-center justify-center rounded-lg border border-border bg-muted">
						<Film
							aria-hidden="true"
							size={48}
							className="text-muted-foreground"
						/>
					</div>
					<p className="text-base tabular-nums text-muted-foreground">
						00:00:00 / {formatClipTime(clipDurationSeconds)}
					</p>
				</div>
				<FilterCards
					counts={countChecks(items)}
					filter={filter}
					onFilterChange={onFilterChange}
				/>
			</div>
			<ChecksTable
				rows={filterChecks(items, filter)}
				filter={filter}
				styleGuidePath={styleGuidePath}
			/>
		</div>
	);
}
