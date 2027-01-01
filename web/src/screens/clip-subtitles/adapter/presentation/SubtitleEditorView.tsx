import { Play, Plus, Trash2 } from "lucide-react";
import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	type Breadcrumb,
	PageHeader,
} from "../../../../components/ui/PageHeader";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import type {
	PlaybackRequest,
	SubtitleCue,
} from "../../../../components/media/playback";
import { SourceVideoPlayer } from "../../../../components/media/SourceVideoPlayer";
import type { SubtitlePosition } from "../../../../../../src/domain/entity/styleGuideRule";
import type { ClipSubtitlesResponse } from "../../domain/api";
import type {
	EditableSubtitleLine,
	SubtitleLineField,
} from "../../domain/subtitleLineEdit";

export type SubtitleEditorViewProps = {
	canEdit: boolean;
	state: ResourceState<ClipSubtitlesResponse>;
	lines: ReadonlyArray<EditableSubtitleLine>;
	/** The message of each line that has a problem, keyed by its zero-based index. */
	lineErrors: Readonly<Record<number, string>>;
	notice: string | null;
	isBusy: boolean;
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	onRetry: () => void;
	onCreateDraft: () => void;
	onSave: () => void;
	onLineChange: (
		index: number,
		field: SubtitleLineField,
		value: string,
	) => void;
	onAddLine: () => void;
	onRemoveLine: (index: number) => void;
	/** The registered video, played over the candidate's range. */
	sourceMediaUrl: string;
	playback: PlaybackRequest | null;
	/** The saved lines on the video's timeline, shown over the picture. */
	cues: ReadonlyArray<SubtitleCue>;
	subtitlePosition: SubtitlePosition;
	/** Plays the range from the start of the line at this index. */
	onPlayLine: (index: number) => void;
};

const inputClassName =
	"h-10 rounded-md border border-border bg-background px-3 text-base tabular-nums text-foreground disabled:bg-muted";

export function SubtitleEditorView({
	canEdit,
	state,
	lines,
	lineErrors,
	notice,
	isBusy,
	breadcrumbs,
	onRetry,
	onCreateDraft,
	onSave,
	onLineChange,
	onAddLine,
	onRemoveLine,
	sourceMediaUrl,
	playback,
	cues,
	subtitlePosition,
	onPlayLine,
}: SubtitleEditorViewProps) {
	if (state.status === "loading") {
		return (
			<div className="flex flex-col gap-6">
				<PageHeader breadcrumbs={breadcrumbs} title="字幕の編集" />
				<LoadingState />
			</div>
		);
	}
	if (state.status === "failed") {
		return (
			<div className="flex flex-col gap-6">
				<PageHeader breadcrumbs={breadcrumbs} title="字幕の編集" />
				<ErrorState message={state.message} onRetry={onRetry} />
			</div>
		);
	}
	const hasDraft = state.data.draft !== null;
	return (
		<div className="flex flex-col gap-6 pb-24 md:pb-0">
			<PageHeader
				breadcrumbs={breadcrumbs}
				title="字幕の編集"
				action={
					canEdit ? (
						<Button
							onClick={hasDraft ? onSave : onCreateDraft}
							disabled={isBusy}
						>
							{hasDraft ? "保存" : "下書きを作成"}
						</Button>
					) : undefined
				}
			/>
			{notice === null ? null : (
				<p
					role="alert"
					className="rounded-md bg-danger-background p-3 text-base text-danger"
				>
					{notice}
				</p>
			)}
			<div className="grid grid-cols-1 gap-6 md:grid-cols-2">
				<div className="sticky top-0 z-10 flex flex-col gap-3 bg-background md:static">
					<SourceVideoPlayer
						src={sourceMediaUrl}
						label="字幕の元の動画"
						playback={playback}
						cues={cues}
						subtitlePosition={subtitlePosition}
					/>
				</div>
				{hasDraft ? (
					<ol className="flex flex-col gap-3">
						{lines.map((line, index) => (
							<li
								key={line.key}
								className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
							>
								<div className="flex items-center gap-2">
									<span className="w-8 shrink-0 tabular-nums text-muted-foreground">
										{index + 1}
									</span>
									<input
										aria-label={`${index + 1}行目の開始`}
										className={`${inputClassName} min-w-0 flex-1 md:w-40 md:flex-none`}
										value={line.startText}
										disabled={isBusy}
										onChange={(event) =>
											onLineChange(index, "startText", event.target.value)
										}
									/>
									<span
										aria-hidden="true"
										className="shrink-0 text-muted-foreground"
									>
										〜
									</span>
									<input
										aria-label={`${index + 1}行目の終了`}
										className={`${inputClassName} min-w-0 flex-1 md:w-40 md:flex-none`}
										value={line.endText}
										disabled={isBusy}
										onChange={(event) =>
											onLineChange(index, "endText", event.target.value)
										}
									/>
								</div>
								<div className="flex items-center gap-2">
									<Button
										variant="secondary"
										disabled={isBusy}
										onClick={() => onPlayLine(index)}
									>
										<Play aria-hidden="true" size={16} />
										再生
									</Button>
									<Button
										variant="secondary"
										aria-label={`${index + 1}行目を削除`}
										disabled={isBusy}
										onClick={() => onRemoveLine(index)}
										className="ml-auto"
									>
										<Trash2 aria-hidden="true" size={16} />
									</Button>
								</div>
								<input
									aria-label={`${index + 1}行目の文字`}
									className={`${inputClassName} w-full`}
									value={line.text}
									disabled={isBusy}
									onChange={(event) =>
										onLineChange(index, "text", event.target.value)
									}
								/>
								{lineErrors[index] === undefined ? null : (
									<p className="text-sm text-danger">{lineErrors[index]}</p>
								)}
							</li>
						))}
					</ol>
				) : (
					<EmptyState
						title="字幕がありません"
						description="下書きを作成すると、文字起こしから字幕の行が作られます。"
					/>
				)}
			</div>
			{hasDraft && canEdit ? (
				<div>
					<Button variant="secondary" onClick={onAddLine} disabled={isBusy}>
						<Plus aria-hidden="true" size={16} />
						行を追加
					</Button>
				</div>
			) : null}
		</div>
	);
}
