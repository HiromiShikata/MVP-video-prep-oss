import { Film, Plus, Trash2 } from "lucide-react";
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
import { formatClipTime } from "../../../../format/timecode";
import type { ClipSubtitlesResponse } from "../../domain/api";
import type {
	EditableSubtitleLine,
	SubtitleLineField,
} from "../../domain/subtitleLineEdit";

export type SubtitleEditorViewProps = {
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
};

const inputClassName =
	"h-10 rounded-md border border-border bg-background px-3 text-base tabular-nums text-foreground disabled:bg-muted";

export function SubtitleEditorView({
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
	const { clipCandidate } = state.data;
	const clipDurationSeconds =
		clipCandidate.endSeconds - clipCandidate.startSeconds;
	return (
		<div className="flex flex-col gap-6 pb-24 md:pb-0">
			<PageHeader
				breadcrumbs={breadcrumbs}
				title="字幕の編集"
				action={
					<Button onClick={hasDraft ? onSave : onCreateDraft} disabled={isBusy}>
						{hasDraft ? "保存" : "下書きを作成"}
					</Button>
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
				{hasDraft ? (
					<ol className="flex flex-col gap-3">
						{lines.map((line, index) => (
							<li
								key={line.key}
								className="flex flex-col gap-2 rounded-lg border border-border bg-background p-3"
							>
								<div className="flex flex-wrap items-center gap-2">
									<span className="w-8 tabular-nums text-muted-foreground">
										{index + 1}
									</span>
									<input
										aria-label={`${index + 1}行目の開始`}
										className={`${inputClassName} w-40`}
										value={line.startText}
										disabled={isBusy}
										onChange={(event) =>
											onLineChange(index, "startText", event.target.value)
										}
									/>
									<span aria-hidden="true" className="text-muted-foreground">
										〜
									</span>
									<input
										aria-label={`${index + 1}行目の終了`}
										className={`${inputClassName} w-40`}
										value={line.endText}
										disabled={isBusy}
										onChange={(event) =>
											onLineChange(index, "endText", event.target.value)
										}
									/>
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
			{hasDraft ? (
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
