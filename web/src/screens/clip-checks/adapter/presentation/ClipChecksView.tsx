import type { ReactNode } from "react";
import { CheckCircle2, CircleAlert, Clock, ListChecks } from "lucide-react";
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
import { SourceVideoPlayer } from "../../../../components/media/SourceVideoPlayer";
import type { PlaybackRequest } from "../../../../components/media/playback";
import type { StyleRuleValue } from "../../../../../../src/domain/entity/styleGuideRule";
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

/** Where a `fix` verdict is corrected: the candidate time range or its subtitles. */
export type CorrectionTarget = { label: string; href: string };

export type ClipChecksViewProps = {
	canCheck: boolean;
	state: ResourceState<ClipChecksResponse>;
	filter: CheckFilter;
	notice: string | null;
	isBusy: boolean;
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	/** The registered video, played over the candidate's range. */
	sourceMediaUrl: string;
	playback: PlaybackRequest | null;
	/** The screen that corrects a `fix` verdict for one criterion. */
	correctionTarget: (itemCode: StyleRuleValue["itemCode"]) => CorrectionTarget;
	onRetry: () => void;
	onRunChecks: () => void;
	/** The style guide name the checks ran against, shown in the header. */
	styleGuideName?: string | null;
	/** True after a run found no style guide to check against. */
	styleGuideMissing?: boolean;
	/** Where the user creates a style guide, for the empty state. */
	styleGuidesHref?: string;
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

function CorrectionLink({ target }: { target: CorrectionTarget }) {
	return (
		<a href={target.href} className="font-bold text-primary underline">
			{target.label}
		</a>
	);
}

function ChecksTable({
	rows,
	filter,
	correctionTarget,
}: {
	rows: ReadonlyArray<ClipCheckRow>;
	filter: CheckFilter;
	correctionTarget: (itemCode: StyleRuleValue["itemCode"]) => CorrectionTarget;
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
					<CorrectionLink target={correctionTarget(row.check.itemCode)} />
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
	canCheck,
	state,
	filter,
	notice,
	isBusy,
	breadcrumbs,
	correctionTarget,
	sourceMediaUrl,
	playback,
	onRetry,
	onRunChecks,
	onFilterChange,
	styleGuideName = null,
	styleGuideMissing = false,
	styleGuidesHref = "/",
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
	const { items } = state.data;
	if (styleGuideMissing) {
		return (
			<div className="flex flex-col gap-6">
				{header()}
				<div className="flex flex-col gap-3 rounded-md border border-border p-6">
					<p className="text-base text-foreground">
						照合する制作基準がありません。先に制作基準を作成してください。
					</p>
					<a
						href={styleGuidesHref}
						className="font-bold text-primary underline"
					>
						制作基準の一覧へ
					</a>
				</div>
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-6 pb-24 md:pb-0">
			{header(
				canCheck ? (
					<Button onClick={onRunChecks} disabled={isBusy}>
						照合を開始
					</Button>
				) : undefined,
			)}
			{styleGuideName === null ? null : (
				<p className="text-sm text-muted-foreground">
					制作基準: {styleGuideName}
				</p>
			)}
			{notice === null ? null : (
				<p
					role="alert"
					className="rounded-md bg-danger-background p-3 text-base text-danger"
				>
					{notice}
				</p>
			)}
			<div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-start">
				<div className="sticky top-0 z-10 flex flex-col gap-3 bg-background md:static">
					<SourceVideoPlayer
						src={sourceMediaUrl}
						label="切り抜き候補の元の動画"
						playback={playback}
					/>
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
				correctionTarget={correctionTarget}
			/>
		</div>
	);
}
