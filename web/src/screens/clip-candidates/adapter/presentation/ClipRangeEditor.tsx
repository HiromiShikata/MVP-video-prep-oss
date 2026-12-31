import { useState, type KeyboardEvent } from "react";
import { formatClipTime } from "../../../../format/timecode";
import type { ClipRangeText } from "../../domain/clipRangeText";

export type ClipRangeEditorProps = {
	candidateId: string;
	startSeconds: number;
	endSeconds: number;
	disabled: boolean;
	onCommit: (text: ClipRangeText) => void;
};

const inputClassName =
	"h-10 w-28 rounded-md border border-border bg-background px-3 text-base tabular-nums text-foreground disabled:bg-muted";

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
		<div className="flex items-center gap-2" data-candidate-id={candidateId}>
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
				onChange={(event) => setText({ ...text, endText: event.target.value })}
				onBlur={commit}
				onKeyDown={commitOnEnter}
			/>
		</div>
	);
}
