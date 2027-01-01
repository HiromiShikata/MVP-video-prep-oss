import type { ReactNode } from "react";
import { Check, Play, Scissors, X } from "lucide-react";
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
import { SourceVideoPlayer } from "../../../../components/media/SourceVideoPlayer";
import type { PlaybackRequest } from "../../../../components/media/playback";
import { Tabs } from "../../../../components/ui/Tabs";
import { formatClipTime } from "../../../../format/timecode";
import type {
	ClipCandidate,
	ClipCandidateStatus,
} from "../../../../../../src/domain/entity/clipCandidate";
import type { TranscriptSegment } from "../../../../../../src/domain/entity/sourceMediaTranscript";
import type { SourceMediaSummary } from "../../domain/api";
import type { ProcessingState } from "../../../../../../src/domain/entity/processingState";
import { processingFailureReason } from "../../../../domain/processingFailure";
import {
	clipCandidateDecisions,
	clipCandidateStatusBadge,
	clipCandidateTabs,
	filterClipCandidatesByStatus,
} from "../../domain/clipCandidateList";
import type { ClipRangeText } from "../../domain/clipRangeText";
import { ClipRangeEditor } from "./ClipRangeEditor";

export type ClipCandidatesViewData = {
	sourceMedia: SourceMediaSummary;
	items: ReadonlyArray<ClipCandidate>;
};

export type ClipCandidatesViewProps = {
	canEditCandidates: boolean;
	canCreateCandidates: boolean;
	state: ResourceState<ClipCandidatesViewData>;
	transcript: ResourceState<ReadonlyArray<TranscriptSegment>>;
	tab: ClipCandidateStatus;
	/** A message about the last change, such as a refused time or a failed request. */
	notice: string | null;
	/** A refused time, shown at the time field of its candidate. */
	rangeError: { candidateId: string; message: string } | null;
	isBusy: boolean;
	sourceMediaListPath: string;
	onRetry: () => void;
	onTabChange: (tab: ClipCandidateStatus) => void;
	onCreateCandidates: () => void;
	onDecide: (clipCandidateId: string, decision: "adopt" | "exclude") => void;
	onReviseRange: (clipCandidateId: string, text: ClipRangeText) => void;
	/** The registered video, played in the player above the candidates. */
	sourceMediaUrl: string;
	/** The range the player shows; a new object seeks it. */
	playback: PlaybackRequest | null;
	onPlayCandidate: (candidate: ClipCandidate) => void;
	/** Opens the subtitle draft of an adopted candidate. */
	onOpenSubtitles: (clipCandidateId: string) => void;
	/** Opens the check of an adopted candidate against the style guide. */
	onOpenChecks: (clipCandidateId: string) => void;
	processingState?: ProcessingState;
	canRerun?: boolean;
	onRerun?: () => void;
};

const emptyTitle: Record<ClipCandidateStatus, string> = {
	proposed: "確認待ちの候補はありません",
	adopted: "採用した候補はありません",
	excluded: "除外した候補はありません",
};

function TranscriptPanel({
	transcript,
}: {
	transcript: ClipCandidatesViewProps["transcript"];
}) {
	if (transcript.status === "loading") {
		return <LoadingState />;
	}
	if (transcript.status === "failed") {
		return <ErrorState message={transcript.message} />;
	}
	if (transcript.data.length === 0) {
		return (
			<EmptyState
				title="文字起こしはまだありません"
				description="素材の文字起こしが終わると、ここに表示されます。"
			/>
		);
	}
	return (
		<ol className="flex max-h-80 flex-col gap-2 overflow-y-auto">
			{transcript.data.map((segment) => (
				<li
					key={`${segment.startMs}-${segment.endMs}`}
					className="flex gap-3 text-base text-foreground"
				>
					<span className="shrink-0 tabular-nums text-muted-foreground">
						{formatClipTime(Math.floor(segment.startMs / 1000))}
					</span>
					<span>{segment.text}</span>
				</li>
			))}
		</ol>
	);
}

function ClipCandidatesTable({
	candidates,
	tab,
	rangeError,
	canEdit,
	isBusy,
	onDecide,
	onReviseRange,
	onPlayCandidate,
	onOpenSubtitles,
	onOpenChecks,
}: {
	candidates: ReadonlyArray<ClipCandidate>;
	tab: ClipCandidateStatus;
	rangeError: ClipCandidatesViewProps["rangeError"];
	/** Whether the user may adopt, exclude or correct the candidates. */
	canEdit: boolean;
	isBusy: boolean;
	onDecide: ClipCandidatesViewProps["onDecide"];
	onReviseRange: ClipCandidatesViewProps["onReviseRange"];
	onPlayCandidate: ClipCandidatesViewProps["onPlayCandidate"];
	onOpenSubtitles: ClipCandidatesViewProps["onOpenSubtitles"];
	onOpenChecks: ClipCandidatesViewProps["onOpenChecks"];
}) {
	const columns: ReadonlyArray<DataTableColumn<ClipCandidate>> = [
		{
			key: "title",
			header: "題名案",
			render: (candidate) => (
				<span className="block min-w-[12rem] font-bold">{candidate.title}</span>
			),
		},
		{
			key: "range",
			header: "時刻",
			render: (candidate) => (
				<ClipRangeEditor
					candidateId={candidate.id}
					startSeconds={candidate.startSeconds}
					endSeconds={candidate.endSeconds}
					disabled={isBusy || !canEdit}
					error={
						rangeError?.candidateId === candidate.id ? rangeError.message : null
					}
					onCommit={(text) => onReviseRange(candidate.id, text)}
				/>
			),
		},
		{
			key: "reason",
			header: "理由",
			render: (candidate) => candidate.reason,
		},
		{
			key: "status",
			header: "状態",
			render: (candidate) => {
				const badge = clipCandidateStatusBadge(candidate.status);
				return (
					<div className="whitespace-nowrap">
						<StatusBadge tone={badge.tone} label={badge.label} />
					</div>
				);
			},
		},
		{
			key: "action",
			header: "操作",
			align: "end",
			render: (candidate) => (
				<div className="flex justify-end gap-2 whitespace-nowrap">
					<Button
						variant="secondary"
						disabled={isBusy}
						onClick={() => onPlayCandidate(candidate)}
					>
						<Play aria-hidden="true" size={16} />
						再生
					</Button>
					{candidate.status === "adopted" ? (
						<>
							<Button
								variant="secondary"
								disabled={isBusy}
								onClick={() => onOpenSubtitles(candidate.id)}
							>
								<Scissors aria-hidden="true" size={16} />
								字幕
							</Button>
							<Button
								variant="secondary"
								disabled={isBusy}
								onClick={() => onOpenChecks(candidate.id)}
							>
								照合
							</Button>
						</>
					) : null}
					{canEdit
						? clipCandidateDecisions(candidate.status).map((decision) =>
								decision === "adopt" ? (
									<Button
										key={decision}
										variant="secondary"
										disabled={isBusy}
										onClick={() => onDecide(candidate.id, "adopt")}
									>
										<Check aria-hidden="true" size={16} />
										採用
									</Button>
								) : (
									<Button
										key={decision}
										variant="secondary"
										disabled={isBusy}
										onClick={() => onDecide(candidate.id, "exclude")}
									>
										<X aria-hidden="true" size={16} />
										除外
									</Button>
								),
							)
						: null}
				</div>
			),
		},
	];
	return (
		<DataTable
			caption="切り抜き候補の一覧"
			columns={columns}
			rows={candidates}
			getRowKey={(candidate) =>
				`${candidate.id}:${candidate.startSeconds}:${candidate.endSeconds}`
			}
			emptyState={<EmptyState title={emptyTitle[tab]} />}
		/>
	);
}

export function ClipCandidatesView({
	canEditCandidates,
	canCreateCandidates,
	state,
	transcript,
	tab,
	notice,
	rangeError,
	isBusy,
	sourceMediaListPath,
	onRetry,
	onTabChange,
	onCreateCandidates,
	onDecide,
	onReviseRange,
	sourceMediaUrl,
	playback,
	onPlayCandidate,
	onOpenSubtitles,
	onOpenChecks,
	processingState,
	canRerun = true,
	onRerun = () => {},
}: ClipCandidatesViewProps) {
	const header = (action?: ReactNode) => (
		<PageHeader
			breadcrumbs={[
				{ label: "素材", href: sourceMediaListPath },
				{ label: "切り抜き候補" },
			]}
			title="切り抜き候補"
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
	return (
		<div className="flex flex-col gap-6 pb-24 md:pb-0">
			{header(
				canCreateCandidates ? (
					<Button onClick={onCreateCandidates} disabled={isBusy}>
						候補を作成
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
			{processingState?.kind === "failed" ? (
				<div
					role="alert"
					className="flex items-center gap-3 rounded-md bg-danger-background p-3 text-base text-danger"
				>
					<span>{processingFailureReason(processingState)}</span>
					{canRerun ? (
						<Button variant="secondary" onClick={onRerun}>
							再実行
						</Button>
					) : null}
				</div>
			) : null}
			<div className="grid grid-cols-1 gap-6 md:grid-cols-2">
				<SourceVideoPlayer
					src={sourceMediaUrl}
					label="元の動画"
					playback={playback}
				/>
				<Card title="文字起こし">
					<TranscriptPanel transcript={transcript} />
				</Card>
			</div>
			<Tabs
				label="切り抜き候補の状態"
				items={clipCandidateTabs}
				selectedKey={tab}
				onSelect={(key) => onTabChange(key as ClipCandidateStatus)}
			/>
			<ClipCandidatesTable
				candidates={filterClipCandidatesByStatus(items, tab)}
				tab={tab}
				rangeError={rangeError}
				canEdit={canEditCandidates}
				isBusy={isBusy}
				onDecide={onDecide}
				onReviseRange={onReviseRange}
				onPlayCandidate={onPlayCandidate}
				onOpenSubtitles={onOpenSubtitles}
				onOpenChecks={onOpenChecks}
			/>
		</div>
	);
}
