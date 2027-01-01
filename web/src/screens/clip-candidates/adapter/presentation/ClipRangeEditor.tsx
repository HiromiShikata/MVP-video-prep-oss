import { useState, type KeyboardEvent } from "react";
import { formatClipTime } from "../../../../format/timecode";
import type { ClipRangeText } from "../../domain/clipRangeText";

export type ClipRangeEditorProps = {
	candidateId: string;
	startSeconds: number;
	endSeconds: number;
	disabled: boolean;
	/** The message for a refused time, shown under the two fields. */
	error: string | null;
	onCommit: (text: ClipRangeText) => void;
};

const inputClassName =
	"h-10 w-24 rounded-md border border-border bg-background px-3 text-base tabular-nums text-foreground disabled:bg-muted";

/**
 * The start and end of a candidate as two text fields. A change is sent when
 * the field loses focus or Enter is pressed; the parent re-keys this editor
 * after each save, so the fields always show the saved times.
 */
export function ClipRangeEditor({
	candidateId,
	startSeconds,
	endSeconds,
	disabled,
	error,
	onCommit,
}: ClipRangeEditorProps) {
	const savedText: ClipRangeText = {
		startText: formatClipTime(startSeconds),
		endText: formatClipTime(endSeconds),
	};
	const [text, setText] = useState<ClipRangeText>(savedText);
	const commit = () => {
		if (
			text.startText !== savedText.startText ||
			text.endText !== savedText.endText
		) {
			onCommit(text);
		}
	};
	const commitOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === "Enter") {
			commit();
		}
	};
	return (
		<div className="flex flex-col gap-1" data-candidate-id={candidateId}>
			<div className="flex items-center gap-2">
				<input
					aria-label="開始"
					className={inputClassName}
					value={text.startText}
					disabled={disabled}
					onChange={(event) =>
						setText({ ...text, startText: event.target.value })
					}
					onBlur={commit}
					onKeyDown={commitOnEnter}
				/>
				<span aria-hidden="true" className="text-muted-foreground">
					〜
				</span>
				<input
					aria-label="終了"
					className={inputClassName}
					value={text.endText}
					disabled={disabled}
					onChange={(event) =>
						setText({ ...text, endText: event.target.value })
					}
					onBlur={commit}
					onKeyDown={commitOnEnter}
				/>
			</div>
			{error === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{error}
				</p>
			)}
		</div>
	);
}
